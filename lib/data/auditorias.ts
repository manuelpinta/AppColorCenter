import type { Pool, RowDataPacket } from "mysql2/promise"
import { ClientError } from "@/lib/client-error"
import {
  CAMPOS_AJUSTABLES,
  type Auditoria,
  type AuditoriaAjuste,
  type AuditoriaAjusteWithEmpresa,
  type AuditoriaDetalle,
  type AuditoriaDetalleWithEmpresa,
  type AuditoriaEquipoEncontrado,
  type AuditoriaEquipoEncontradoWithEmpresa,
  type AuditoriaEquipoResumen,
  type AuditoriaItem,
  type AuditoriaItemWithEmpresa,
  type AuditoriaWithEmpresa,
  type AuditoriaEncontradoPayload,
  type CampoAjustable,
  type Equipo,
  type EstadoAjuste,
  type EstadoAuditoria,
  type EstadoEquipoEncontrado,
  type ResultadoAuditoriaItem,
  type SemaforoAuditoria,
  type TipoEquipo,
  type UsoComputadora,
} from "@/lib/types"
import type { EmpresaId } from "@/lib/db"
import { getPool, getEmpresaIdsForDataLayer, getEmpresaIdsToSearch } from "@/lib/db"
import { buildEquipoCompositeId, parseId } from "./ids"
import { actualizarEquipo, getEquipoById } from "./equipos"
import { actualizarComputadora, getComputadoraByEquipoId, getComputadoraSchemaCapabilities } from "./computadora"
import { getSucursalesByEmpresa, getSucursalesByEmpresaConCerradas } from "./sucursales"
import { timed, withTimeout, getEmpresaQueryTimeoutMs } from "./timing"
import { getCachedIf, cacheKeyForEmpresas, invalidateCachedList } from "./cache"
import { withTransaction } from "./transaction"
import { hasColumn } from "./schema-columns"
import { calcularSemaforoCierre } from "@/lib/auditoria-semaforo"
import { notificarCierreAuditoria } from "@/lib/auditoria-alertas"

const AUDITORIAS_CACHE_KEY = "auditoriasAllBases"

const MODULO_NO_HABILITADO =
  "El módulo de auditoría no está habilitado en esta empresa (falta ejecutar docs/schema-auditoria.sql)"

const ESTADOS_EQUIPO: readonly Equipo["estado"][] = ["Operativo", "Mantenimiento", "Inactivo", "Fuera de Servicio"]
const USOS_COMPUTADORA: readonly UsoComputadora[] = ["Color Center", "Punto de Venta"]

const DATETIME_FMT = "'%Y-%m-%d %H:%i:%s'"
const DATE_FMT = "'%Y-%m-%d'"

type Rows<T> = (T & RowDataPacket)[]

function errCode(err: unknown): string | undefined {
  return err && typeof err === "object" && "code" in err ? (err as NodeJS.ErrnoException).code : undefined
}

function isMissingTable(err: unknown): boolean {
  return errCode(err) === "ER_NO_SUCH_TABLE"
}

/** Escrituras / lecturas puntuales: si faltan las tablas, error legible en lugar de 500. */
async function guardTables<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    if (isMissingTable(err)) throw new ClientError(MODULO_NO_HABILITADO, 409)
    throw err
  }
}

/** Listados: si faltan las tablas en esta base, se devuelve vacío. */
async function orEmpty<T>(fn: () => Promise<T[]>): Promise<T[]> {
  try {
    return await fn()
  } catch (err) {
    if (isMissingTable(err)) return []
    throw err
  }
}

function invalidateAuditorias() {
  invalidateCachedList(AUDITORIAS_CACHE_KEY)
}

function str(value: unknown): string | null {
  return value == null ? null : String(value)
}

function insertIdOf(result: unknown): number {
  return (result as { insertId: number }).insertId
}

// ---------------------------------------------------------------------
// Resumen de equipo (JOINs compartidos por items y ajustes)
// ---------------------------------------------------------------------

type EquipoResumenRow = {
  eq_id: number | null
  eq_sucursal_id: number | null
  eq_tipo: string | null
  eq_marca: string | null
  eq_modelo: string | null
  eq_numero_serie: string | null
  eq_estado: string | null
  eq_uso: string | null
}

async function equipoResumenSql(pool: Pool, alias: string): Promise<{ select: string; joins: string }> {
  const { usoColumn } = await getComputadoraSchemaCapabilities(pool)
  return {
    select: `e.id AS eq_id, e.sucursal_id AS eq_sucursal_id, te.nombre AS eq_tipo, m.nombre AS eq_marca,
             mo.nombre AS eq_modelo, e.numero_serie AS eq_numero_serie, ee.nombre AS eq_estado,
             ${usoColumn ? "ec.uso" : "NULL"} AS eq_uso`,
    joins: `LEFT JOIN equipos e ON e.id = ${alias}.equipo_id
            LEFT JOIN cat_tipos_equipo te ON te.id = e.tipo_equipo_id
            LEFT JOIN marcas_equipo m ON m.id = e.marca_id
            LEFT JOIN modelos_equipo mo ON mo.id = e.modelo_id
            LEFT JOIN cat_estados_equipo ee ON ee.id = e.estado_id
            ${usoColumn ? "LEFT JOIN equipo_computadora ec ON ec.equipo_id = e.id" : ""}`,
  }
}

function mapEquipoResumen(row: EquipoResumenRow): AuditoriaEquipoResumen | null {
  if (row.eq_id == null) return null
  const tipo = (row.eq_tipo as TipoEquipo | null) ?? null
  return {
    sucursal_id: str(row.eq_sucursal_id),
    tipo_equipo: tipo,
    marca: row.eq_marca ?? null,
    modelo: row.eq_modelo ?? null,
    numero_serie: row.eq_numero_serie ?? null,
    estado: (row.eq_estado as Equipo["estado"] | null) ?? null,
    uso_computadora:
      tipo === "Equipo de Computo" ? (row.eq_uso === "Punto de Venta" ? "Punto de Venta" : "Color Center") : null,
  }
}

// ---------------------------------------------------------------------
// Auditorías
// ---------------------------------------------------------------------

type AuditoriaRow = {
  id: number
  sucursal_id: number
  auditor_id: number | null
  auditor_nombre: string | null
  fecha_inicio: string
  fecha_cierre: string | null
  estado: string
  notas: string | null
  created_at: string | null
  updated_at: string | null
  total_items: unknown
  revisados: unknown
  encontrados: unknown
  no_encontrados: unknown
  ajustes_pendientes: unknown
  encontrados_pendientes: unknown
  semaforo: string | null
}

function parseSemaforo(value: string | null, estado: string): SemaforoAuditoria | null {
  if (value === "Completa" || value === "Diferencias" || value === "Seguimiento" || value === "Pendiente") {
    return value
  }
  if (estado === "En curso") return "Pendiente"
  return null
}

async function auditoriaSelectSql(pool: Pool): Promise<string> {
  const semaforoSql = (await hasColumn(pool, "auditorias.semaforo")) ? "a.semaforo" : "NULL"
  return `
  SELECT a.id, a.sucursal_id, a.auditor_id, NULLIF(TRIM(u.nombre), '') AS auditor_nombre,
         DATE_FORMAT(a.fecha_inicio, ${DATE_FMT}) AS fecha_inicio,
         DATE_FORMAT(a.fecha_cierre, ${DATE_FMT}) AS fecha_cierre,
         a.estado, ${semaforoSql} AS semaforo, a.notas,
         DATE_FORMAT(a.created_at, ${DATETIME_FMT}) AS created_at,
         DATE_FORMAT(a.updated_at, ${DATETIME_FMT}) AS updated_at,
         COALESCE(it.total_items, 0) AS total_items,
         COALESCE(it.revisados, 0) AS revisados,
         COALESCE(it.encontrados, 0) AS encontrados,
         COALESCE(it.no_encontrados, 0) AS no_encontrados,
         COALESCE(aj.ajustes_pendientes, 0) AS ajustes_pendientes,
         COALESCE(enc.encontrados_pendientes, 0) AS encontrados_pendientes
  FROM auditorias a
  LEFT JOIN usuarios u ON u.id = a.auditor_id
  LEFT JOIN (
    SELECT auditoria_id,
           COUNT(*) AS total_items,
           SUM(resultado <> 'Pendiente') AS revisados,
           SUM(resultado = 'Encontrado') AS encontrados,
           SUM(resultado = 'No encontrado') AS no_encontrados
    FROM auditoria_items GROUP BY auditoria_id
  ) it ON it.auditoria_id = a.id
  LEFT JOIN (
    SELECT auditoria_id, COUNT(*) AS ajustes_pendientes
    FROM auditoria_ajustes WHERE estado = 'Pendiente' GROUP BY auditoria_id
  ) aj ON aj.auditoria_id = a.id
  LEFT JOIN (
    SELECT auditoria_id, COUNT(*) AS encontrados_pendientes
    FROM auditoria_equipos_encontrados WHERE estado = 'Pendiente' GROUP BY auditoria_id
  ) enc ON enc.auditoria_id = a.id
`
}

function mapAuditoriaRow(row: AuditoriaRow): Auditoria {
  const estado = (row.estado as EstadoAuditoria) ?? "En curso"
  return {
    id: String(row.id),
    sucursal_id: String(row.sucursal_id),
    auditor_id: str(row.auditor_id),
    auditor_nombre: row.auditor_nombre ?? null,
    fecha_inicio: row.fecha_inicio ?? "",
    fecha_cierre: row.fecha_cierre ?? null,
    estado,
    semaforo: parseSemaforo(row.semaforo, estado),
    notas: row.notas ?? null,
    created_at: row.created_at ?? "",
    updated_at: row.updated_at ?? "",
    total_items: Number(row.total_items ?? 0),
    revisados: Number(row.revisados ?? 0),
    encontrados: Number(row.encontrados ?? 0),
    no_encontrados: Number(row.no_encontrados ?? 0),
    ajustes_pendientes: Number(row.ajustes_pendientes ?? 0),
    encontrados_pendientes: Number(row.encontrados_pendientes ?? 0),
  }
}

async function queryAuditorias(pool: Pool, where: string, params: unknown[] = []): Promise<Auditoria[]> {
  const select = await auditoriaSelectSql(pool)
  const [rows] = await pool.query<Rows<AuditoriaRow>>(
    `${select} ${where} ORDER BY a.fecha_inicio DESC, a.id DESC`,
    params
  )
  return (Array.isArray(rows) ? rows : []).map(mapAuditoriaRow)
}

/** Auditorías de una base. [] si la base aún no tiene las tablas. */
export async function getAuditorias(pool: Pool): Promise<Auditoria[]> {
  return orEmpty(() => queryAuditorias(pool, ""))
}

export async function getAuditoriasBySucursalId(pool: Pool, sucursalId: string): Promise<Auditoria[]> {
  return orEmpty(() => queryAuditorias(pool, "WHERE a.sucursal_id = ?", [sucursalId]))
}

/** null si no existe o si la base aún no tiene las tablas. */
export async function getAuditoriaById(pool: Pool, auditoriaId: string): Promise<Auditoria | null> {
  const list = await orEmpty(() => queryAuditorias(pool, "WHERE a.id = ?", [auditoriaId]))
  return list[0] ?? null
}

async function requireAuditoria(pool: Pool, auditoriaId: string): Promise<Auditoria> {
  const auditoria = await getAuditoriaById(pool, auditoriaId)
  if (!auditoria) throw new ClientError("Auditoría no encontrada", 404)
  return auditoria
}

async function requireAuditoriaEnCurso(pool: Pool, auditoriaId: string): Promise<Auditoria> {
  const auditoria = await requireAuditoria(pool, auditoriaId)
  if (auditoria.estado === "Cerrada") throw new ClientError("La auditoría está cerrada", 409)
  return auditoria
}

// ---------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------

type ItemRow = EquipoResumenRow & {
  id: number
  auditoria_id: number
  equipo_id: number
  resultado: string
  datos_correctos: number | null
  comentario: string | null
  incidencia_id: number | null
  revisado_por_id: number | null
  revisado_por_nombre: string | null
  revisado_at: string | null
  created_at: string | null
  updated_at: string | null
}

function mapItemRow(row: ItemRow): AuditoriaItem {
  return {
    id: String(row.id),
    auditoria_id: String(row.auditoria_id),
    equipo_id: String(row.equipo_id),
    equipo: mapEquipoResumen(row),
    resultado: (row.resultado as ResultadoAuditoriaItem) ?? "Pendiente",
    datos_correctos: row.datos_correctos == null ? null : Number(row.datos_correctos) === 1,
    comentario: row.comentario ?? null,
    incidencia_id: str(row.incidencia_id),
    revisado_por_id: str(row.revisado_por_id),
    revisado_por_nombre: row.revisado_por_nombre ?? null,
    revisado_at: row.revisado_at ?? null,
    created_at: row.created_at ?? "",
    updated_at: row.updated_at ?? "",
  }
}

async function queryItems(pool: Pool, where: string, params: unknown[]): Promise<AuditoriaItem[]> {
  const resumen = await equipoResumenSql(pool, "it")
  const [rows] = await pool.query<Rows<ItemRow>>(
    `SELECT it.id, it.auditoria_id, it.equipo_id, it.resultado, it.datos_correctos, it.comentario,
            it.incidencia_id, it.revisado_por_id, NULLIF(TRIM(ur.nombre), '') AS revisado_por_nombre,
            DATE_FORMAT(it.revisado_at, ${DATETIME_FMT}) AS revisado_at,
            DATE_FORMAT(it.created_at, ${DATETIME_FMT}) AS created_at,
            DATE_FORMAT(it.updated_at, ${DATETIME_FMT}) AS updated_at,
            ${resumen.select}
     FROM auditoria_items it
     LEFT JOIN usuarios ur ON ur.id = it.revisado_por_id
     ${resumen.joins}
     ${where}
     ORDER BY te.nombre, it.equipo_id`,
    params
  )
  return (Array.isArray(rows) ? rows : []).map(mapItemRow)
}

export async function getAuditoriaItemById(pool: Pool, itemId: string): Promise<AuditoriaItem | null> {
  const list = await guardTables(() => queryItems(pool, "WHERE it.id = ?", [itemId]))
  return list[0] ?? null
}

async function requireItem(pool: Pool, itemId: string, auditoriaId?: string): Promise<AuditoriaItem> {
  const item = await getAuditoriaItemById(pool, itemId)
  if (!item || (auditoriaId !== undefined && item.auditoria_id !== String(Number(auditoriaId)))) {
    throw new ClientError("Renglón de auditoría no encontrado", 404)
  }
  return item
}

// ---------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------

type AjusteRow = EquipoResumenRow & {
  id: number
  auditoria_id: number
  auditoria_item_id: number
  equipo_id: number
  sucursal_id: number
  campo: string
  valor_anterior: string | null
  valor_propuesto: string | null
  valor_anterior_texto: string | null
  valor_propuesto_texto: string | null
  estado: string
  propuesto_por_id: number | null
  propuesto_por_nombre: string | null
  revisado_por_id: number | null
  revisado_por_nombre: string | null
  revisado_at: string | null
  motivo_rechazo: string | null
  created_at: string | null
}

function mapAjusteRow(row: AjusteRow): AuditoriaAjuste {
  return {
    id: String(row.id),
    auditoria_id: String(row.auditoria_id),
    auditoria_item_id: String(row.auditoria_item_id),
    equipo_id: String(row.equipo_id),
    equipo: mapEquipoResumen(row),
    sucursal_id: String(row.sucursal_id),
    campo: row.campo as CampoAjustable,
    valor_anterior: row.valor_anterior ?? null,
    valor_propuesto: row.valor_propuesto ?? null,
    valor_anterior_texto: row.valor_anterior_texto ?? row.valor_anterior ?? null,
    valor_propuesto_texto: row.valor_propuesto_texto ?? row.valor_propuesto ?? null,
    estado: (row.estado as EstadoAjuste) ?? "Pendiente",
    propuesto_por_id: str(row.propuesto_por_id),
    propuesto_por_nombre: row.propuesto_por_nombre ?? null,
    revisado_por_id: str(row.revisado_por_id),
    revisado_por_nombre: row.revisado_por_nombre ?? null,
    revisado_at: row.revisado_at ?? null,
    motivo_rechazo: row.motivo_rechazo ?? null,
    created_at: row.created_at ?? "",
  }
}

async function queryAjustes(pool: Pool, where: string, params: unknown[]): Promise<AuditoriaAjuste[]> {
  const resumen = await equipoResumenSql(pool, "aj")
  const [rows] = await pool.query<Rows<AjusteRow>>(
    `SELECT aj.id, aj.auditoria_id, aj.auditoria_item_id, aj.equipo_id, a.sucursal_id, aj.campo,
            aj.valor_anterior, aj.valor_propuesto, aj.valor_anterior_texto, aj.valor_propuesto_texto,
            aj.estado, aj.propuesto_por_id, NULLIF(TRIM(up.nombre), '') AS propuesto_por_nombre,
            aj.revisado_por_id, NULLIF(TRIM(ur.nombre), '') AS revisado_por_nombre,
            DATE_FORMAT(aj.revisado_at, ${DATETIME_FMT}) AS revisado_at, aj.motivo_rechazo,
            DATE_FORMAT(aj.created_at, ${DATETIME_FMT}) AS created_at,
            ${resumen.select}
     FROM auditoria_ajustes aj
     JOIN auditorias a ON a.id = aj.auditoria_id
     LEFT JOIN usuarios up ON up.id = aj.propuesto_por_id
     LEFT JOIN usuarios ur ON ur.id = aj.revisado_por_id
     ${resumen.joins}
     ${where}
     ORDER BY aj.created_at DESC, aj.id DESC`,
    params
  )
  return (Array.isArray(rows) ? rows : []).map(mapAjusteRow)
}

export async function getAjusteById(pool: Pool, ajusteId: string): Promise<AuditoriaAjuste | null> {
  const list = await guardTables(() => queryAjustes(pool, "WHERE aj.id = ?", [ajusteId]))
  return list[0] ?? null
}

// ---------------------------------------------------------------------
// Equipos encontrados (no registrados)
// ---------------------------------------------------------------------

type EncontradoRow = {
  id: number
  auditoria_id: number
  sucursal_id: number
  tipo_equipo_id: number | null
  tipo_equipo: string | null
  marca: string | null
  modelo: string | null
  numero_serie: string | null
  descripcion: string | null
  payload_json: string | AuditoriaEncontradoPayload | null
  estado: string
  equipo_creado_id: number | null
  equipo_creado_sucursal_id: number | null
  registrado_por_id: number | null
  registrado_por_nombre: string | null
  created_at: string | null
  updated_at: string | null
}

/** equipo_creado_sucursal_id solo se usa para armar el id compuesto del equipo. */
type EncontradoInterno = AuditoriaEquipoEncontrado & { _equipo_creado_sucursal_id?: string | null }

const encontradosPayloadCache = new WeakMap<Pool, boolean>()

async function encontradosHasPayloadJson(pool: Pool): Promise<boolean> {
  const cached = encontradosPayloadCache.get(pool)
  if (cached != null) return cached
  try {
    const [r] = await pool.query<Rows<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'auditoria_equipos_encontrados' AND COLUMN_NAME = 'payload_json'`
    )
    const ok = Number(Array.isArray(r) && r[0] ? r[0].c : 0) > 0
    encontradosPayloadCache.set(pool, ok)
    return ok
  } catch {
    encontradosPayloadCache.set(pool, false)
    return false
  }
}

function parseEncontradoPayload(raw: EncontradoRow["payload_json"]): AuditoriaEncontradoPayload | null {
  if (raw == null) return null
  if (typeof raw === "object") return raw as AuditoriaEncontradoPayload
  try {
    return JSON.parse(String(raw)) as AuditoriaEncontradoPayload
  } catch {
    return null
  }
}

function mapEncontradoRow(row: EncontradoRow): EncontradoInterno {
  return {
    id: String(row.id),
    auditoria_id: String(row.auditoria_id),
    sucursal_id: String(row.sucursal_id),
    tipo_equipo_id: str(row.tipo_equipo_id),
    tipo_equipo: (row.tipo_equipo as TipoEquipo | null) ?? null,
    marca: row.marca ?? null,
    modelo: row.modelo ?? null,
    numero_serie: row.numero_serie ?? null,
    descripcion: row.descripcion ?? null,
    payload: parseEncontradoPayload(row.payload_json ?? null),
    estado: (row.estado as EstadoEquipoEncontrado) ?? "Pendiente",
    equipo_creado_id: str(row.equipo_creado_id),
    registrado_por_id: str(row.registrado_por_id),
    registrado_por_nombre: row.registrado_por_nombre ?? null,
    created_at: row.created_at ?? "",
    updated_at: row.updated_at ?? "",
    _equipo_creado_sucursal_id: str(row.equipo_creado_sucursal_id),
  }
}

async function queryEncontrados(pool: Pool, where: string, params: unknown[]): Promise<EncontradoInterno[]> {
  const hasPayload = await encontradosHasPayloadJson(pool)
  const [rows] = await pool.query<Rows<EncontradoRow>>(
    `SELECT enc.id, enc.auditoria_id, a.sucursal_id, enc.tipo_equipo_id, te.nombre AS tipo_equipo,
            enc.marca, enc.modelo, enc.numero_serie, enc.descripcion, enc.estado,
            ${hasPayload ? "enc.payload_json" : "NULL AS payload_json"},
            enc.equipo_creado_id, eqc.sucursal_id AS equipo_creado_sucursal_id,
            enc.registrado_por_id, NULLIF(TRIM(ur.nombre), '') AS registrado_por_nombre,
            DATE_FORMAT(enc.created_at, ${DATETIME_FMT}) AS created_at,
            DATE_FORMAT(enc.updated_at, ${DATETIME_FMT}) AS updated_at
     FROM auditoria_equipos_encontrados enc
     JOIN auditorias a ON a.id = enc.auditoria_id
     LEFT JOIN cat_tipos_equipo te ON te.id = enc.tipo_equipo_id
     LEFT JOIN equipos eqc ON eqc.id = enc.equipo_creado_id
     LEFT JOIN usuarios ur ON ur.id = enc.registrado_por_id
     ${where}
     ORDER BY enc.created_at DESC, enc.id DESC`,
    params
  )
  return (Array.isArray(rows) ? rows : []).map(mapEncontradoRow)
}

export async function getEquipoEncontradoById(pool: Pool, encId: string): Promise<AuditoriaEquipoEncontrado | null> {
  const list = await guardTables(() => queryEncontrados(pool, "WHERE enc.id = ?", [encId]))
  return list[0] ?? null
}

/** Busca un equipo encontrado por id compuesto o numérico en las bases permitidas. */
export async function findEncontradoInAllBases(
  id: string
): Promise<{ encontrado: AuditoriaEquipoEncontrado; pool: Pool; empresaId: EmpresaId } | null> {
  const { empresaId: onlyEmpresa, numericId } = parseId(id, "recurso")
  if (!/^\d+$/.test(numericId)) return null
  const idsToTry = await getEmpresaIdsToSearch(onlyEmpresa)
  for (const empresaId of idsToTry) {
    const pool = await getPool(empresaId)
    const encontrado = await getEquipoEncontradoById(pool, numericId)
    if (encontrado) return { encontrado, pool, empresaId }
  }
  return null
}

// ---------------------------------------------------------------------
// Detalle
// ---------------------------------------------------------------------

/** Auditoría con renglones, ajustes y equipos encontrados. null si no existe o faltan las tablas. */
export async function getAuditoriaDetalle(pool: Pool, auditoriaId: string): Promise<AuditoriaDetalle | null> {
  const auditoria = await getAuditoriaById(pool, auditoriaId)
  if (!auditoria) return null
  const [items, ajustes, equipos_encontrados] = await Promise.all([
    queryItems(pool, "WHERE it.auditoria_id = ?", [auditoriaId]),
    queryAjustes(pool, "WHERE aj.auditoria_id = ?", [auditoriaId]),
    queryEncontrados(pool, "WHERE enc.auditoria_id = ?", [auditoriaId]),
  ])
  return { ...auditoria, items, ajustes, equipos_encontrados }
}

export type UltimaAuditoriaEquipo = {
  auditoria_id: string
  estado_auditoria: EstadoAuditoria
  semaforo: SemaforoAuditoria | null
  fecha_inicio: string
  fecha_cierre: string | null
  resultado: ResultadoAuditoriaItem
  datos_correctos: boolean | null
  revisado_at: string | null
}

export type AuditoriaEnCursoEquipo = {
  auditoria_id: string
  item_id: string
  resultado: ResultadoAuditoriaItem
  datos_correctos: boolean | null
  comentario: string | null
  incidencia_id: string | null
  fecha_inicio: string
  sucursal_id: string
  revisados: number
  total_items: number
  /** Id numérico del siguiente equipo pendiente en la misma auditoría (si hay). */
  siguiente_equipo_id: string | null
  siguiente_equipo_sucursal_id: string | null
  ajustes_pendientes: Array<{
    id: string
    campo: CampoAjustable
    valor_propuesto: string
    valor_propuesto_texto: string | null
  }>
}

/** Renglón de auditoría en curso para este equipo (null si no hay inventario abierto). */
export async function getAuditoriaEnCursoByEquipoId(
  pool: Pool,
  equipoId: string
): Promise<AuditoriaEnCursoEquipo | null> {
  const rows = await orEmpty(async () => {
    const [r] = await pool.query<
      Rows<{
        item_id: number
        auditoria_id: number
        resultado: string
        datos_correctos: number | null
        comentario: string | null
        incidencia_id: number | null
        fecha_inicio: string
        sucursal_id: number
      }>
    >(
      `SELECT it.id AS item_id, a.id AS auditoria_id, it.resultado, it.datos_correctos, it.comentario,
              it.incidencia_id,
              DATE_FORMAT(a.fecha_inicio, ${DATE_FMT}) AS fecha_inicio, a.sucursal_id
       FROM auditoria_items it
       JOIN auditorias a ON a.id = it.auditoria_id
       WHERE it.equipo_id = ? AND a.estado = 'En curso'
       ORDER BY a.id DESC
       LIMIT 1`,
      [equipoId]
    )
    return Array.isArray(r) ? r : []
  })
  const row = rows[0]
  if (!row) return null

  const auditoriaId = String(row.auditoria_id)

  const [counts, nextRows, ajusteRows] = await Promise.all([
    orEmpty(async () => {
      const [r] = await pool.query<Rows<{ total_items: number; revisados: number }>>(
        `SELECT COUNT(*) AS total_items,
                SUM(CASE WHEN resultado <> 'Pendiente' THEN 1 ELSE 0 END) AS revisados
         FROM auditoria_items WHERE auditoria_id = ?`,
        [auditoriaId]
      )
      return Array.isArray(r) ? r : []
    }),
    orEmpty(async () => {
      const [r] = await pool.query<Rows<{ equipo_id: number; sucursal_id: number | null }>>(
        `SELECT it.equipo_id, e.sucursal_id
         FROM auditoria_items it
         JOIN equipos e ON e.id = it.equipo_id
         WHERE it.auditoria_id = ? AND it.resultado = 'Pendiente' AND it.equipo_id <> ?
         ORDER BY it.id ASC
         LIMIT 1`,
        [auditoriaId, equipoId]
      )
      return Array.isArray(r) ? r : []
    }),
    orEmpty(async () => {
      const [r] = await pool.query<
        Rows<{
          id: number
          campo: string
          valor_propuesto: string
          valor_propuesto_texto: string | null
        }>
      >(
        `SELECT id, campo, valor_propuesto, valor_propuesto_texto
         FROM auditoria_ajustes
         WHERE auditoria_item_id = ? AND estado = 'Pendiente'
         ORDER BY id ASC`,
        [row.item_id]
      )
      return Array.isArray(r) ? r : []
    }),
  ])

  const count = counts[0]
  const next = nextRows[0]

  return {
    auditoria_id: auditoriaId,
    item_id: String(row.item_id),
    resultado: row.resultado as ResultadoAuditoriaItem,
    datos_correctos: row.datos_correctos == null ? null : Number(row.datos_correctos) === 1,
    comentario: row.comentario ?? null,
    incidencia_id: row.incidencia_id != null ? String(row.incidencia_id) : null,
    fecha_inicio: row.fecha_inicio,
    sucursal_id: String(row.sucursal_id),
    revisados: Number(count?.revisados ?? 0),
    total_items: Number(count?.total_items ?? 0),
    siguiente_equipo_id: next ? String(next.equipo_id) : null,
    siguiente_equipo_sucursal_id: next?.sucursal_id != null ? String(next.sucursal_id) : null,
    ajustes_pendientes: ajusteRows.map((aj) => ({
      id: String(aj.id),
      campo: aj.campo as CampoAjustable,
      valor_propuesto: aj.valor_propuesto,
      valor_propuesto_texto: aj.valor_propuesto_texto ?? null,
    })),
  }
}

/** Último renglón de auditoría de un equipo (null si nunca se auditó o faltan las tablas). */
export async function getUltimaAuditoriaByEquipoId(pool: Pool, equipoId: string): Promise<UltimaAuditoriaEquipo | null> {
  const rows = await orEmpty(async () => {
    const [r] = await pool.query<
      Rows<{
        auditoria_id: number
        estado: string
        semaforo: string | null
        fecha_inicio: string
        fecha_cierre: string | null
        resultado: string
        datos_correctos: number | null
        revisado_at: string | null
      }>
    >(
      `SELECT a.id AS auditoria_id, a.estado, ${
        (await hasColumn(pool, "auditorias.semaforo")) ? "a.semaforo" : "NULL"
      } AS semaforo,
              DATE_FORMAT(a.fecha_inicio, ${DATE_FMT}) AS fecha_inicio,
              DATE_FORMAT(a.fecha_cierre, ${DATE_FMT}) AS fecha_cierre,
              it.resultado, it.datos_correctos,
              DATE_FORMAT(it.revisado_at, ${DATETIME_FMT}) AS revisado_at
       FROM auditoria_items it
       JOIN auditorias a ON a.id = it.auditoria_id
       WHERE it.equipo_id = ?
       ORDER BY a.fecha_inicio DESC, a.id DESC
       LIMIT 1`,
      [equipoId]
    )
    return Array.isArray(r) ? r : []
  })
  const row = rows[0]
  if (!row) return null
  return {
    auditoria_id: String(row.auditoria_id),
    estado_auditoria: row.estado as EstadoAuditoria,
    semaforo: parseSemaforo(row.semaforo, row.estado),
    fecha_inicio: row.fecha_inicio,
    fecha_cierre: row.fecha_cierre ?? null,
    resultado: row.resultado as ResultadoAuditoriaItem,
    datos_correctos: row.datos_correctos == null ? null : Number(row.datos_correctos) === 1,
    revisado_at: row.revisado_at ?? null,
  }
}

// ---------------------------------------------------------------------
// Ids compuestos y nombres de sucursal (multi-DB)
// ---------------------------------------------------------------------

function empId(empresaId: EmpresaId, id: string): string {
  return `${empresaId}-${id}`
}

function equipoCompId(empresaId: EmpresaId, equipoId: string, sucursalId: string | null | undefined): string {
  if (!sucursalId) return empId(empresaId, equipoId)
  return buildEquipoCompositeId(empresaId, { id: equipoId, color_center_id: sucursalId } as Equipo)
}

/** Nombres de sucursal por id numérico; incluye cerradas solo si hace falta. Nunca lanza. */
async function getSucursalNombres(empresaId: EmpresaId, ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (ids.length === 0) return map
  try {
    for (const c of await getSucursalesByEmpresa(empresaId)) map.set(c.id, c.nombre_sucursal)
    if (ids.some((id) => !map.has(id))) {
      for (const c of await getSucursalesByEmpresaConCerradas(empresaId)) map.set(c.id, c.nombre_sucursal)
    }
  } catch (err) {
    console.warn(`[auditorias] No se pudieron resolver nombres de sucursal (${empresaId})`, err)
  }
  return map
}

export function auditoriaWithEmpresa(
  empresaId: EmpresaId,
  a: Auditoria,
  nombres?: Map<string, string>
): AuditoriaWithEmpresa {
  return {
    ...a,
    id: empId(empresaId, a.id),
    empresa_id: empresaId,
    sucursal_nombre: a.sucursal_nombre ?? nombres?.get(a.sucursal_id) ?? null,
  }
}

export function auditoriaItemWithEmpresa(empresaId: EmpresaId, it: AuditoriaItem): AuditoriaItemWithEmpresa {
  return {
    ...it,
    id: empId(empresaId, it.id),
    empresa_id: empresaId,
    auditoria_id: empId(empresaId, it.auditoria_id),
    equipo_id: equipoCompId(empresaId, it.equipo_id, it.equipo?.sucursal_id),
    incidencia_id: it.incidencia_id ? empId(empresaId, it.incidencia_id) : null,
  }
}

export function auditoriaAjusteWithEmpresa(
  empresaId: EmpresaId,
  aj: AuditoriaAjuste,
  nombres?: Map<string, string>
): AuditoriaAjusteWithEmpresa {
  return {
    ...aj,
    id: empId(empresaId, aj.id),
    empresa_id: empresaId,
    auditoria_id: empId(empresaId, aj.auditoria_id),
    auditoria_item_id: empId(empresaId, aj.auditoria_item_id),
    equipo_id: equipoCompId(empresaId, aj.equipo_id, aj.equipo?.sucursal_id),
    sucursal_nombre: aj.sucursal_nombre ?? nombres?.get(aj.sucursal_id) ?? null,
  }
}

export function auditoriaEncontradoWithEmpresa(
  empresaId: EmpresaId,
  enc: AuditoriaEquipoEncontrado,
  nombres?: Map<string, string>
): AuditoriaEquipoEncontradoWithEmpresa {
  const { _equipo_creado_sucursal_id, ...rest } = enc as EncontradoInterno
  return {
    ...rest,
    id: empId(empresaId, enc.id),
    empresa_id: empresaId,
    auditoria_id: empId(empresaId, enc.auditoria_id),
    equipo_creado_id: enc.equipo_creado_id
      ? equipoCompId(empresaId, enc.equipo_creado_id, _equipo_creado_sucursal_id)
      : null,
    sucursal_nombre: enc.sucursal_nombre ?? nombres?.get(enc.sucursal_id) ?? null,
  }
}

/** Detalle con ids compuestos y nombre de sucursal resuelto desde la base comun. */
export async function auditoriaDetalleWithEmpresa(
  empresaId: EmpresaId,
  d: AuditoriaDetalle
): Promise<AuditoriaDetalleWithEmpresa> {
  const nombres = await getSucursalNombres(empresaId, [d.sucursal_id])
  const { items, ajustes, equipos_encontrados, ...auditoria } = d
  return {
    ...auditoriaWithEmpresa(empresaId, auditoria, nombres),
    items: items.map((it) => auditoriaItemWithEmpresa(empresaId, it)),
    ajustes: ajustes.map((aj) => auditoriaAjusteWithEmpresa(empresaId, aj, nombres)),
    equipos_encontrados: equipos_encontrados.map((enc) => auditoriaEncontradoWithEmpresa(empresaId, enc, nombres)),
  }
}

/** Una consulta por empresa en paralelo con timeout; [] por empresa sin tablas. */
async function collectAllBases<T>(
  label: string,
  ids: EmpresaId[],
  load: (pool: Pool, empresaId: EmpresaId) => Promise<T[]>
): Promise<{ data: T[]; shouldCache: boolean }> {
  const timeoutMs = getEmpresaQueryTimeoutMs()
  let hadTimeout = false
  const arrays = await Promise.all(
    ids.map((empresaId) =>
      timed(`${label}(${empresaId})`, () =>
        withTimeout(
          timeoutMs,
          `${label}(${empresaId})`,
          async () => load(await getPool(empresaId), empresaId),
          [] as T[],
          () => {
            hadTimeout = true
          }
        )
      )
    )
  )
  return { data: arrays.flat(), shouldCache: !hadTimeout }
}

/** Auditorías de todas las bases (id compuesto, nombre de sucursal). Cache 60 s si todas respondieron. */
export async function getAuditoriasAllBases(): Promise<AuditoriaWithEmpresa[]> {
  const ids = await getEmpresaIdsForDataLayer()
  return getCachedIf(cacheKeyForEmpresas(AUDITORIAS_CACHE_KEY, ids), () =>
    collectAllBases("getAuditoriasAllBases", ids, async (pool, empresaId) => {
      const list = await getAuditorias(pool)
      const nombres = await getSucursalNombres(empresaId, [...new Set(list.map((a) => a.sucursal_id))])
      return list.map((a) => auditoriaWithEmpresa(empresaId, a, nombres))
    })
  )
}

/** Busca una auditoría por id (compuesto `emp-X-n` o numérico en todas las bases permitidas). */
export async function findAuditoriaInAllBases(
  id: string
): Promise<{ auditoria: Auditoria; pool: Pool; empresaId: EmpresaId } | null> {
  const { empresaId: onlyEmpresa, numericId } = parseId(id, "recurso")
  if (!/^\d+$/.test(numericId)) return null
  const idsToTry = await getEmpresaIdsToSearch(onlyEmpresa)
  for (const empresaId of idsToTry) {
    const pool = await getPool(empresaId)
    const auditoria = await getAuditoriaById(pool, numericId)
    if (auditoria) return { auditoria, pool, empresaId }
  }
  return null
}

/** Bandeja de soporte: ajustes Pendiente de todas las bases (sin cache). */
export async function getAjustesPendientesAllBases(): Promise<AuditoriaAjusteWithEmpresa[]> {
  const ids = await getEmpresaIdsForDataLayer()
  const { data } = await collectAllBases("getAjustesPendientesAllBases", ids, async (pool, empresaId) => {
    const list = await orEmpty(() => queryAjustes(pool, "WHERE aj.estado = 'Pendiente'", []))
    const nombres = await getSucursalNombres(empresaId, [...new Set(list.map((aj) => aj.sucursal_id))])
    return list.map((aj) => auditoriaAjusteWithEmpresa(empresaId, aj, nombres))
  })
  return data
}

/** Bandeja de soporte: equipos encontrados no registrados en estado Pendiente (sin cache). */
export async function getEncontradosPendientesAllBases(): Promise<AuditoriaEquipoEncontradoWithEmpresa[]> {
  const ids = await getEmpresaIdsForDataLayer()
  const { data } = await collectAllBases("getEncontradosPendientesAllBases", ids, async (pool, empresaId) => {
    const list = await orEmpty(() => queryEncontrados(pool, "WHERE enc.estado = 'Pendiente'", []))
    const nombres = await getSucursalNombres(empresaId, [...new Set(list.map((enc) => enc.sucursal_id))])
    return list.map((enc) => auditoriaEncontradoWithEmpresa(empresaId, enc, nombres))
  })
  return data
}

/** Auditorías cerradas en amarillo o rojo. El semáforo vive en auditorias, sin tabla de avisos. */
export async function getAuditoriasSeguimientoAllBases(): Promise<AuditoriaWithEmpresa[]> {
  const ids = await getEmpresaIdsForDataLayer()
  const { data } = await collectAllBases("getAuditoriasSeguimientoAllBases", ids, async (pool, empresaId) => {
    if (!(await hasColumn(pool, "auditorias.semaforo"))) return []
    const list = await queryAuditorias(pool, "WHERE a.semaforo IN ('Diferencias', 'Seguimiento')")
    const nombres = await getSucursalNombres(empresaId, [...new Set(list.map((a) => a.sucursal_id))])
    return list.map((a) => auditoriaWithEmpresa(empresaId, a, nombres))
  })
  return data
}

export type PendienteSeguimiento = {
  auditoria_id: string
  equipo_id: string | null
  etiqueta: string
  motivo: string
}

function etiquetaDesdePartes(partes: Array<string | null | undefined>, serie: string | null | undefined): string {
  const nombre = partes.map((parte) => parte?.trim()).filter(Boolean).join(" · ")
  const serieLimpia = serie?.trim()
  if (nombre && serieLimpia) return `${nombre} · serie ${serieLimpia}`
  return nombre || (serieLimpia ? `Serie ${serieLimpia}` : "Equipo sin datos")
}

function motivoDeItem(item: AuditoriaItem): string | null {
  if (item.resultado === "No encontrado") return "No encontrado"
  if (item.resultado === "Pendiente") return "Sin revisar"
  if (item.incidencia_id) return "Con incidencia"
  if (item.datos_correctos === false) return "Datos distintos"
  return null
}

/** Equipos que explican un cierre en amarillo o rojo, por empresa. */
export async function getPendientesSeguimientoAllBases(): Promise<PendienteSeguimiento[]> {
  const ids = await getEmpresaIdsForDataLayer()
  const { data } = await collectAllBases("getPendientesSeguimientoAllBases", ids, async (pool, empresaId) => {
    if (!(await hasColumn(pool, "auditorias.semaforo"))) return []
    const [items, encontrados] = await Promise.all([
      queryItems(
        pool,
        `JOIN auditorias a ON a.id = it.auditoria_id
         WHERE a.semaforo IN ('Diferencias', 'Seguimiento')
           AND (it.resultado <> 'Encontrado' OR it.datos_correctos = 0 OR it.incidencia_id IS NOT NULL)`
      ),
      queryEncontrados(
        pool,
        "WHERE a.semaforo IN ('Diferencias', 'Seguimiento') AND enc.estado = 'Pendiente'"
      ),
    ])
    const filas: PendienteSeguimiento[] = []
    for (const item of items) {
      const motivo = motivoDeItem(item)
      if (!motivo) continue
      filas.push({
        auditoria_id: empId(empresaId, item.auditoria_id),
        equipo_id: equipoCompId(empresaId, item.equipo_id, item.equipo?.sucursal_id),
        etiqueta: etiquetaDesdePartes(
          [item.equipo?.tipo_equipo, item.equipo?.marca, item.equipo?.modelo],
          item.equipo?.numero_serie
        ),
        motivo,
      })
    }
    for (const enc of encontrados) {
      filas.push({
        auditoria_id: empId(empresaId, enc.auditoria_id),
        equipo_id: null,
        etiqueta: etiquetaDesdePartes([enc.tipo_equipo, enc.marca, enc.modelo], enc.numero_serie),
        motivo: "Sin registrar",
      })
    }
    return filas
  })
  return data
}

// ---------------------------------------------------------------------
// Escrituras
// ---------------------------------------------------------------------

/** Crea la auditoría y precarga un renglón Pendiente por cada equipo actual de la sucursal. */
export async function crearAuditoria(
  pool: Pool,
  data: { sucursal_id: string; auditor_id: number | null; notas: string | null }
): Promise<Auditoria> {
  return guardTables(async () => {
    const [open] = await pool.query<Rows<{ id: number }>>(
      "SELECT id FROM auditorias WHERE sucursal_id = ? AND estado = 'En curso' LIMIT 1",
      [data.sucursal_id]
    )
    if (Array.isArray(open) && open[0]) {
      throw new ClientError("Ya hay una auditoría en curso para esta sucursal", 409)
    }
    const auditoriaId = await withTransaction(pool, async (conn) => {
      const [result] = await conn.query(
        "INSERT INTO auditorias (sucursal_id, auditor_id, fecha_inicio, estado, notas) VALUES (?, ?, CURDATE(), 'En curso', ?)",
        [data.sucursal_id, data.auditor_id, data.notas]
      )
      const id = insertIdOf(result)
      await conn.query(
        "INSERT INTO auditoria_items (auditoria_id, equipo_id) SELECT ?, e.id FROM equipos e WHERE e.sucursal_id = ?",
        [id, data.sucursal_id]
      )
      return id
    })
    invalidateAuditorias()
    return requireAuditoria(pool, String(auditoriaId))
  })
}

/**
 * Marca un renglón. Solo se actualizan los campos presentes.
 * - resultado Pendiente limpia datos_correctos y revisor; No encontrado limpia datos_correctos.
 * - datos_correctos solo aplica a equipos Encontrado (false se permite sin proponer ajustes).
 */
export async function marcarItem(
  pool: Pool,
  itemId: string,
  data: {
    resultado?: ResultadoAuditoriaItem
    datos_correctos?: boolean | null
    comentario?: string | null
    usuarioId: number | null
    /** Si se pasa, el renglón debe pertenecer a esta auditoría. */
    auditoriaId?: string
  }
): Promise<AuditoriaItem> {
  const item = await requireItem(pool, itemId, data.auditoriaId)
  await requireAuditoriaEnCurso(pool, item.auditoria_id)

  const resultado = data.resultado ?? item.resultado
  if (data.datos_correctos != null && resultado !== "Encontrado") {
    throw new ClientError("datos_correctos solo aplica a equipos con resultado Encontrado", 400, "datos_correctos")
  }

  const updates: string[] = []
  const values: unknown[] = []
  if (data.resultado !== undefined) {
    updates.push("resultado = ?")
    values.push(data.resultado)
  }
  if (resultado !== "Encontrado") {
    if (data.resultado !== undefined) updates.push("datos_correctos = NULL")
  } else if (data.datos_correctos !== undefined) {
    updates.push("datos_correctos = ?")
    values.push(data.datos_correctos == null ? null : data.datos_correctos ? 1 : 0)
  }
  if (data.comentario !== undefined) {
    updates.push("comentario = ?")
    values.push(data.comentario)
  }
  if (data.resultado !== undefined || data.datos_correctos !== undefined) {
    if (resultado === "Pendiente") {
      updates.push("revisado_por_id = NULL", "revisado_at = NULL")
    } else {
      updates.push("revisado_por_id = ?", "revisado_at = NOW()")
      values.push(data.usuarioId)
    }
  }
  if (updates.length === 0) return item

  values.push(item.id)
  await pool.query(`UPDATE auditoria_items SET ${updates.join(", ")} WHERE id = ?`, values)
  invalidateAuditorias()
  return requireItem(pool, item.id)
}

/** Vincula (o desvincula con null) una incidencia a un renglón; también llena incidencias.auditoria_id si existe la columna. */
export async function linkIncidenciaToItem(
  pool: Pool,
  itemId: string,
  incidenciaId: string | null,
  auditoriaId?: string
): Promise<AuditoriaItem> {
  const item = await requireItem(pool, itemId, auditoriaId)
  if (incidenciaId != null) {
    const [rows] = await pool.query<Rows<{ id: number }>>("SELECT id FROM incidencias WHERE id = ?", [incidenciaId])
    if (!(Array.isArray(rows) && rows[0])) throw new ClientError("Incidencia no encontrada", 404, "incidencia_id")
  }
  await pool.query("UPDATE auditoria_items SET incidencia_id = ? WHERE id = ?", [incidenciaId, item.id])
  if (incidenciaId != null) {
    try {
      await pool.query("UPDATE incidencias SET auditoria_id = ? WHERE id = ?", [item.auditoria_id, incidenciaId])
    } catch (err) {
      if (errCode(err) !== "ER_BAD_FIELD_ERROR") throw err
    }
    invalidateCachedList("incidenciasAllBases")
  }
  invalidateAuditorias()
  return requireItem(pool, item.id)
}

type ValoresAjuste = {
  anterior: string | null
  propuesto: string | null
  anteriorTexto: string | null
  propuestoTexto: string | null
}

function textOrNull(value: string | null | undefined): string | null {
  const t = value?.trim() ?? ""
  return t === "" ? null : t
}

const MESES_FABRICACION = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
]

function textoMesFabricacion(value: string | null): string | null {
  if (value == null) return null
  const month = Number(value)
  return month >= 1 && month <= 12 ? MESES_FABRICACION[month - 1] : value
}

async function resolverValoresAjuste(
  pool: Pool,
  equipoId: string,
  campo: CampoAjustable,
  valorPropuesto: string | null
): Promise<ValoresAjuste> {
  const equipo = await getEquipoById(pool, equipoId)
  if (!equipo) throw new ClientError("Equipo no encontrado", 404)
  const propuesto = textOrNull(valorPropuesto)

  switch (campo) {
    case "numero_serie":
    case "notas": {
      const anterior = textOrNull(equipo[campo])
      if (campo === "numero_serie" && propuesto && propuesto.length > 100) {
        throw new ClientError("numero_serie admite hasta 100 caracteres", 400, "valor_propuesto")
      }
      if (propuesto && propuesto.length > 500) {
        throw new ClientError("El valor propuesto admite hasta 500 caracteres", 400, "valor_propuesto")
      }
      return { anterior, propuesto, anteriorTexto: anterior, propuestoTexto: propuesto }
    }
    case "estado": {
      if (!propuesto || !ESTADOS_EQUIPO.includes(propuesto as Equipo["estado"])) {
        throw new ClientError("Estado de equipo inválido", 400, "valor_propuesto")
      }
      return { anterior: equipo.estado, propuesto, anteriorTexto: equipo.estado, propuestoTexto: propuesto }
    }
    case "uso": {
      if (equipo.tipo_equipo !== "Equipo de Computo") {
        throw new ClientError("El uso solo aplica a equipos de cómputo", 400, "campo")
      }
      if (!propuesto || !USOS_COMPUTADORA.includes(propuesto as UsoComputadora)) {
        throw new ClientError("Uso inválido (Color Center o Punto de Venta)", 400, "valor_propuesto")
      }
      const anterior = equipo.uso_computadora ?? "Color Center"
      return { anterior, propuesto, anteriorTexto: anterior, propuestoTexto: propuesto }
    }
    case "procesador":
    case "graficos":
    case "windows_version":
    case "tipo_almacenamiento":
    case "ram_gb":
    case "almacenamiento_gb":
    case "so_64bits": {
      if (equipo.tipo_equipo !== "Equipo de Computo") {
        throw new ClientError("Ese campo solo aplica a equipos de cómputo", 400, "campo")
      }
      const pc = await getComputadoraByEquipoId(pool, equipoId)
      if (campo === "tipo_almacenamiento") {
        if (propuesto && propuesto !== "SSD" && propuesto !== "HDD") {
          throw new ClientError("tipo_almacenamiento debe ser SSD o HDD", 400, "valor_propuesto")
        }
        const anterior = pc?.tipo_almacenamiento ?? null
        return { anterior, propuesto, anteriorTexto: anterior, propuestoTexto: propuesto }
      }
      if (campo === "ram_gb" || campo === "almacenamiento_gb") {
        if (propuesto != null && !/^\d+$/.test(propuesto)) {
          throw new ClientError(`${campo} debe ser un número entero`, 400, "valor_propuesto")
        }
        const anterior = pc?.[campo] != null ? String(pc[campo]) : null
        return { anterior, propuesto, anteriorTexto: anterior, propuestoTexto: propuesto }
      }
      if (campo === "so_64bits") {
        if (propuesto != null && propuesto !== "0" && propuesto !== "1" && propuesto !== "true" && propuesto !== "false") {
          throw new ClientError("so_64bits inválido", 400, "valor_propuesto")
        }
        const propuestoNorm =
          propuesto == null ? null : propuesto === "1" || propuesto === "true" ? "1" : "0"
        const anterior = pc?.so_64bits == null ? null : pc.so_64bits ? "1" : "0"
        const label = (v: string | null) => (v == null ? null : v === "1" ? "Sí" : "No")
        return {
          anterior,
          propuesto: propuestoNorm,
          anteriorTexto: label(anterior),
          propuestoTexto: label(propuestoNorm),
        }
      }
      const anterior = textOrNull(pc?.[campo] ?? null)
      if (propuesto && propuesto.length > 500) {
        throw new ClientError("El valor propuesto admite hasta 500 caracteres", 400, "valor_propuesto")
      }
      return { anterior, propuesto, anteriorTexto: anterior, propuestoTexto: propuesto }
    }
    case "anio_fabricacion": {
      if (propuesto != null && !/^\d{4}$/.test(propuesto)) {
        throw new ClientError("El año de fabricación debe ser un año entre 1950 y 2100", 400, "valor_propuesto")
      }
      const year = propuesto == null ? null : Number(propuesto)
      if (year != null && (year < 1950 || year > 2100)) {
        throw new ClientError("El año de fabricación debe ser un año entre 1950 y 2100", 400, "valor_propuesto")
      }
      const anterior = equipo.anio_fabricacion != null ? String(equipo.anio_fabricacion) : null
      const propuestoNorm = year == null ? null : String(year)
      return { anterior, propuesto: propuestoNorm, anteriorTexto: anterior, propuestoTexto: propuestoNorm }
    }
    case "mes_fabricacion": {
      if (propuesto != null && !/^\d{1,2}$/.test(propuesto)) {
        throw new ClientError("El mes de fabricación debe ser un mes del 1 al 12", 400, "valor_propuesto")
      }
      const month = propuesto == null ? null : Number(propuesto)
      if (month != null && (month < 1 || month > 12)) {
        throw new ClientError("El mes de fabricación debe ser un mes del 1 al 12", 400, "valor_propuesto")
      }
      const anterior = equipo.mes_fabricacion != null ? String(equipo.mes_fabricacion) : null
      const propuestoNorm = month == null ? null : String(month)
      return {
        anterior,
        propuesto: propuestoNorm,
        anteriorTexto: textoMesFabricacion(anterior),
        propuestoTexto: textoMesFabricacion(propuestoNorm),
      }
    }
    case "marca_id":
    case "modelo_id": {
      if (!propuesto || !/^\d+$/.test(propuesto) || Number(propuesto) < 1) {
        throw new ClientError(`${campo} inválido`, 400, "valor_propuesto")
      }
      const [idRows] = await pool.query<Rows<{ marca_id: number | null; modelo_id: number | null }>>(
        "SELECT marca_id, modelo_id FROM equipos WHERE id = ?",
        [equipoId]
      )
      const actual = Array.isArray(idRows) ? idRows[0] : undefined
      if (campo === "marca_id") {
        const [r] = await pool.query<Rows<{ nombre: string }>>("SELECT nombre FROM marcas_equipo WHERE id = ?", [propuesto])
        const nombre = Array.isArray(r) && r[0] ? r[0].nombre : null
        if (nombre == null) throw new ClientError("Marca no encontrada", 400, "valor_propuesto")
        return {
          anterior: str(actual?.marca_id),
          propuesto: String(Number(propuesto)),
          anteriorTexto: equipo.marca,
          propuestoTexto: nombre,
        }
      }
      const [r] = await pool.query<Rows<{ nombre: string; marca_id: number; marca_nombre: string | null }>>(
        `SELECT mo.nombre, mo.marca_id, m.nombre AS marca_nombre
         FROM modelos_equipo mo LEFT JOIN marcas_equipo m ON m.id = mo.marca_id WHERE mo.id = ?`,
        [propuesto]
      )
      const modelo = Array.isArray(r) ? r[0] : undefined
      if (!modelo) throw new ClientError("Modelo no encontrado", 400, "valor_propuesto")
      const cambiaMarca = actual?.marca_id != null && Number(actual.marca_id) !== Number(modelo.marca_id)
      return {
        anterior: str(actual?.modelo_id),
        propuesto: String(Number(propuesto)),
        anteriorTexto: equipo.modelo,
        propuestoTexto: cambiaMarca && modelo.marca_nombre ? `${modelo.nombre} (marca: ${modelo.marca_nombre})` : modelo.nombre,
      }
    }
  }
}

/**
 * Propone corregir un dato del equipo de un renglón. Captura valor_anterior del equipo actual.
 * Si ya hay un ajuste Pendiente para el mismo renglón y campo, se reemplaza su valor propuesto.
 * Marca el renglón con datos_correctos = 0.
 */
export async function proponerAjuste(
  pool: Pool,
  auditoriaId: string,
  data: { auditoria_item_id: string; campo: string; valor_propuesto: string | null; usuarioId: number | null }
): Promise<AuditoriaAjuste> {
  if (!CAMPOS_AJUSTABLES.includes(data.campo as CampoAjustable)) {
    throw new ClientError("Campo no ajustable", 400, "campo")
  }
  const campo = data.campo as CampoAjustable
  const auditoria = await requireAuditoriaEnCurso(pool, auditoriaId)
  const item = await requireItem(pool, data.auditoria_item_id, auditoria.id)
  const valores = await resolverValoresAjuste(pool, item.equipo_id, campo, data.valor_propuesto)
  if ((valores.anterior ?? "") === (valores.propuesto ?? "")) {
    throw new ClientError("El valor propuesto es igual al actual", 400, "valor_propuesto")
  }

  const [existing] = await pool.query<Rows<{ id: number }>>(
    "SELECT id FROM auditoria_ajustes WHERE auditoria_item_id = ? AND campo = ? AND estado = 'Pendiente' LIMIT 1",
    [item.id, campo]
  )
  const existingId = Array.isArray(existing) && existing[0] ? existing[0].id : null
  let ajusteId: number
  if (existingId != null) {
    await pool.query(
      `UPDATE auditoria_ajustes
       SET valor_anterior = ?, valor_propuesto = ?, valor_anterior_texto = ?, valor_propuesto_texto = ?, propuesto_por_id = ?
       WHERE id = ?`,
      [valores.anterior, valores.propuesto, valores.anteriorTexto, valores.propuestoTexto, data.usuarioId, existingId]
    )
    ajusteId = existingId
  } else {
    const [result] = await pool.query(
      `INSERT INTO auditoria_ajustes
         (auditoria_id, auditoria_item_id, equipo_id, campo, valor_anterior, valor_propuesto,
          valor_anterior_texto, valor_propuesto_texto, estado, propuesto_por_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pendiente', ?)`,
      [
        auditoria.id,
        item.id,
        item.equipo_id,
        campo,
        valores.anterior,
        valores.propuesto,
        valores.anteriorTexto,
        valores.propuestoTexto,
        data.usuarioId,
      ]
    )
    ajusteId = insertIdOf(result)
  }
  await pool.query("UPDATE auditoria_items SET datos_correctos = 0 WHERE id = ?", [item.id])
  invalidateAuditorias()
  const ajuste = await getAjusteById(pool, String(ajusteId))
  if (!ajuste) throw new Error("No se pudo leer el ajuste")
  return ajuste
}

async function aplicarAjuste(pool: Pool, ajuste: AuditoriaAjuste, usuarioId: number | null): Promise<void> {
  const equipoId = ajuste.equipo_id
  const valor = ajuste.valor_propuesto
  switch (ajuste.campo) {
    case "numero_serie":
      await actualizarEquipo(pool, equipoId, { numero_serie: valor })
      return
    case "notas":
      await actualizarEquipo(pool, equipoId, { notas: valor })
      return
    case "estado":
      await actualizarEquipo(pool, equipoId, { estado: valor as Equipo["estado"] })
      return
    case "uso":
      await actualizarComputadora(pool, equipoId, { uso: valor as UsoComputadora })
      invalidateCachedList("equiposAllBases")
      return
    case "procesador":
      await actualizarComputadora(pool, equipoId, { procesador: valor })
      invalidateCachedList("equiposAllBases")
      return
    case "graficos":
      await actualizarComputadora(pool, equipoId, { graficos: valor })
      invalidateCachedList("equiposAllBases")
      return
    case "windows_version":
      await actualizarComputadora(pool, equipoId, { windows_version: valor })
      invalidateCachedList("equiposAllBases")
      return
    case "tipo_almacenamiento":
      await actualizarComputadora(pool, equipoId, {
        tipo_almacenamiento: (valor as "SSD" | "HDD" | null) ?? null,
      })
      invalidateCachedList("equiposAllBases")
      return
    case "ram_gb":
      await actualizarComputadora(pool, equipoId, {
        ram_gb: valor == null || valor === "" ? null : Number(valor),
      })
      invalidateCachedList("equiposAllBases")
      return
    case "almacenamiento_gb":
      await actualizarComputadora(pool, equipoId, {
        almacenamiento_gb: valor == null || valor === "" ? null : Number(valor),
      })
      invalidateCachedList("equiposAllBases")
      return
    case "so_64bits":
      await actualizarComputadora(pool, equipoId, {
        so_64bits: valor === "1" || valor === "true",
      })
      invalidateCachedList("equiposAllBases")
      return
    case "marca_id": {
      const marcaId = Number(valor)
      // actualizarEquipo deja modelo_id en NULL si no se manda; se conserva si el modelo actual pertenece a la nueva marca.
      const [r] = await pool.query<Rows<{ id: number }>>(
        "SELECT mo.id FROM equipos e JOIN modelos_equipo mo ON mo.id = e.modelo_id WHERE e.id = ? AND mo.marca_id = ?",
        [equipoId, marcaId]
      )
      const modeloId = Array.isArray(r) && r[0] ? r[0].id : undefined
      await actualizarEquipo(pool, equipoId, modeloId ? { marca_id: marcaId, modelo_id: modeloId } : { marca_id: marcaId })
      return
    }
    case "modelo_id": {
      const modeloId = Number(valor)
      const [r] = await pool.query<Rows<{ modelo_marca_id: number; equipo_marca_id: number | null }>>(
        `SELECT mo.marca_id AS modelo_marca_id, e.marca_id AS equipo_marca_id
         FROM modelos_equipo mo JOIN equipos e ON e.id = ? WHERE mo.id = ?`,
        [equipoId, modeloId]
      )
      const row = Array.isArray(r) ? r[0] : undefined
      if (!row) throw new ClientError("Modelo no encontrado")
      const cambiaMarca = row.equipo_marca_id == null || Number(row.equipo_marca_id) !== Number(row.modelo_marca_id)
      await actualizarEquipo(
        pool,
        equipoId,
        cambiaMarca ? { marca_id: Number(row.modelo_marca_id), modelo_id: modeloId } : { modelo_id: modeloId }
      )
      return
    }
    case "anio_fabricacion":
      await actualizarEquipo(pool, equipoId, {
        anio_fabricacion: valor == null || valor === "" ? null : Number(valor),
        modificado_por_id: usuarioId,
      })
      return
    case "mes_fabricacion":
      await actualizarEquipo(pool, equipoId, {
        mes_fabricacion: valor == null || valor === "" ? null : Number(valor),
        modificado_por_id: usuarioId,
      })
      return
    default:
      throw new ClientError(`Campo no aplicable: ${ajuste.campo}`)
  }
}

/** Soporte aprueba (aplica el cambio al equipo) o rechaza un ajuste Pendiente. Permitido aunque la auditoría esté cerrada. */
export async function resolverAjuste(
  pool: Pool,
  ajusteId: string,
  data: { aprobar: boolean; motivo_rechazo?: string | null; usuarioId: number | null }
): Promise<AuditoriaAjuste> {
  const ajuste = await getAjusteById(pool, ajusteId)
  if (!ajuste) throw new ClientError("Ajuste no encontrado", 404)
  if (ajuste.estado !== "Pendiente") throw new ClientError(`El ajuste ya fue ${ajuste.estado.toLowerCase()}`, 409)

  if (data.aprobar) await aplicarAjuste(pool, ajuste, data.usuarioId)

  const [result] = await pool.query(
    `UPDATE auditoria_ajustes
     SET estado = ?, revisado_por_id = ?, revisado_at = NOW(), motivo_rechazo = ?
     WHERE id = ? AND estado = 'Pendiente'`,
    [data.aprobar ? "Aprobado" : "Rechazado", data.usuarioId, data.aprobar ? null : data.motivo_rechazo ?? null, ajuste.id]
  )
  if ((result as { affectedRows?: number }).affectedRows === 0) {
    throw new ClientError("El ajuste ya fue resuelto por otro usuario", 409)
  }
  invalidateAuditorias()
  const updated = await getAjusteById(pool, ajuste.id)
  return updated ?? ajuste
}

/** Registra un equipo físicamente presente que no está en el sistema. */
export async function registrarEquipoEncontrado(
  pool: Pool,
  auditoriaId: string,
  data: {
    tipo_equipo_id: number | null
    marca: string | null
    modelo: string | null
    numero_serie: string | null
    descripcion: string | null
    payload?: AuditoriaEncontradoPayload | null
    usuarioId: number | null
  }
): Promise<AuditoriaEquipoEncontrado> {
  const auditoria = await requireAuditoriaEnCurso(pool, auditoriaId)
  const payload = data.payload ?? null
  if (
    !data.tipo_equipo_id &&
    !data.marca &&
    !data.modelo &&
    !data.numero_serie &&
    !data.descripcion &&
    !payload
  ) {
    throw new ClientError("Indique al menos tipo, marca, modelo, número de serie o descripción")
  }
  if (data.tipo_equipo_id) {
    const [r] = await pool.query<Rows<{ id: number }>>("SELECT id FROM cat_tipos_equipo WHERE id = ?", [data.tipo_equipo_id])
    if (!(Array.isArray(r) && r[0])) throw new ClientError("Tipo de equipo no encontrado", 400, "tipo_equipo_id")
  }
  const hasPayload = await encontradosHasPayloadJson(pool)
  const payloadJson = payload ? JSON.stringify(payload) : null
  if (hasPayload) {
    const [result] = await pool.query(
      `INSERT INTO auditoria_equipos_encontrados
         (auditoria_id, tipo_equipo_id, marca, modelo, numero_serie, descripcion, payload_json, estado, registrado_por_id)
       VALUES (?, ?, ?, ?, ?, ?, CAST(? AS JSON), 'Pendiente', ?)`,
      [
        auditoria.id,
        data.tipo_equipo_id,
        data.marca,
        data.modelo,
        data.numero_serie,
        data.descripcion,
        payloadJson,
        data.usuarioId,
      ]
    )
    invalidateAuditorias()
    const enc = await getEquipoEncontradoById(pool, String(insertIdOf(result)))
    if (!enc) throw new Error("No se pudo leer el equipo encontrado")
    return enc
  }
  const [result] = await pool.query(
    `INSERT INTO auditoria_equipos_encontrados
       (auditoria_id, tipo_equipo_id, marca, modelo, numero_serie, descripcion, estado, registrado_por_id)
     VALUES (?, ?, ?, ?, ?, ?, 'Pendiente', ?)`,
    [
      auditoria.id,
      data.tipo_equipo_id,
      data.marca,
      data.modelo,
      data.numero_serie,
      data.descripcion,
      data.usuarioId,
    ]
  )
  invalidateAuditorias()
  const enc = await getEquipoEncontradoById(pool, String(insertIdOf(result)))
  if (!enc) throw new Error("No se pudo leer el equipo encontrado")
  return enc
}

/** Soporte marca un equipo encontrado como Dado de alta (opcionalmente con el equipo creado) o Descartado. */
export async function actualizarEquipoEncontrado(
  pool: Pool,
  encId: string,
  data: { estado?: EstadoEquipoEncontrado; equipo_creado_id?: string | null }
): Promise<AuditoriaEquipoEncontrado> {
  const enc = await getEquipoEncontradoById(pool, encId)
  if (!enc) throw new ClientError("Equipo encontrado no existe", 404)

  const updates: string[] = []
  const values: unknown[] = []
  if (data.equipo_creado_id !== undefined) {
    if (data.equipo_creado_id != null) {
      const equipo = await getEquipoById(pool, data.equipo_creado_id)
      if (!equipo) throw new ClientError("Equipo no encontrado", 400, "equipo_creado_id")
    }
    updates.push("equipo_creado_id = ?")
    values.push(data.equipo_creado_id)
  }
  if (data.estado !== undefined) {
    updates.push("estado = ?")
    values.push(data.estado)
  }
  if (updates.length === 0) return enc

  values.push(enc.id)
  await pool.query(`UPDATE auditoria_equipos_encontrados SET ${updates.join(", ")} WHERE id = ?`, values)
  invalidateAuditorias()
  return (await getEquipoEncontradoById(pool, enc.id)) ?? enc
}

/** Cierra la auditoría (fecha_cierre = hoy), guarda el semáforo y avisa si no quedó verde. */
export async function cerrarAuditoria(
  pool: Pool,
  auditoriaId: string,
  data: { notas?: string | null } = {},
  empresaId: string
): Promise<Auditoria> {
  const auditoria = await requireAuditoriaEnCurso(pool, auditoriaId)
  const [itemRows, encRows] = await Promise.all([
    pool.query<Rows<{ resultado: string; datos_correctos: number | null; incidencia_id: number | null }>>(
      "SELECT resultado, datos_correctos, incidencia_id FROM auditoria_items WHERE auditoria_id = ?",
      [auditoria.id]
    ),
    pool.query<Rows<{ c: number }>>(
      "SELECT COUNT(*) AS c FROM auditoria_equipos_encontrados WHERE auditoria_id = ? AND estado = 'Pendiente'",
      [auditoria.id]
    ),
  ])
  const items = (Array.isArray(itemRows[0]) ? itemRows[0] : []).map((row) => ({
    resultado: row.resultado as ResultadoAuditoriaItem,
    datos_correctos: row.datos_correctos == null ? null : Number(row.datos_correctos) === 1,
    incidencia_id: row.incidencia_id != null ? String(row.incidencia_id) : null,
  }))
  const encontradosPendientes = Number((Array.isArray(encRows[0]) ? encRows[0][0] : undefined)?.c ?? 0)
  const semaforo = calcularSemaforoCierre({ items, encontradosPendientes })
  const sinRevisar = items.filter((item) => item.resultado === "Pendiente").length
  const noEncontrados = items.filter((item) => item.resultado === "No encontrado").length
  const conIncidencia = items.filter((item) => item.incidencia_id).length
  const conDiferencia = items.filter((item) => item.datos_correctos === false).length
  const partes = [
    sinRevisar > 0 ? `${sinRevisar} sin revisar` : null,
    noEncontrados > 0 ? `${noEncontrados} no encontrados` : null,
    conIncidencia > 0 ? `${conIncidencia} con incidencia` : null,
    encontradosPendientes > 0 ? `${encontradosPendientes} sin registrar` : null,
    conDiferencia > 0 ? `${conDiferencia} con datos distintos` : null,
  ].filter(Boolean)
  const resumen = partes.length > 0 ? partes.join(", ") : "Inventario completo, sin incidencias."

  const guardaSemaforo = await hasColumn(pool, "auditorias.semaforo")
  if (data.notas !== undefined && guardaSemaforo) {
    await pool.query(
      "UPDATE auditorias SET estado = 'Cerrada', fecha_cierre = CURDATE(), semaforo = ?, notas = ? WHERE id = ?",
      [semaforo, data.notas, auditoria.id]
    )
  } else if (data.notas !== undefined) {
    await pool.query("UPDATE auditorias SET estado = 'Cerrada', fecha_cierre = CURDATE(), notas = ? WHERE id = ?", [
      data.notas,
      auditoria.id,
    ])
  } else if (guardaSemaforo) {
    await pool.query(
      "UPDATE auditorias SET estado = 'Cerrada', fecha_cierre = CURDATE(), semaforo = ? WHERE id = ?",
      [semaforo, auditoria.id]
    )
  } else {
    await pool.query("UPDATE auditorias SET estado = 'Cerrada', fecha_cierre = CURDATE() WHERE id = ?", [auditoria.id])
  }
  invalidateAuditorias()

  try {
    const nombres = await getSucursalNombres(empresaId as EmpresaId, [auditoria.sucursal_id])
    await notificarCierreAuditoria({
      pool,
      empresaId,
      auditoriaId: auditoria.id,
      sucursalNombre: nombres.get(auditoria.sucursal_id) ?? null,
      semaforo,
      resumen,
    })
  } catch (err) {
    console.error("[auditorias] No se pudo notificar el cierre", err)
  }

  return requireAuditoria(pool, auditoria.id)
}

/** Actualiza solo las notas de una auditoría en curso. */
export async function actualizarNotasAuditoria(pool: Pool, auditoriaId: string, notas: string | null): Promise<Auditoria> {
  const auditoria = await requireAuditoriaEnCurso(pool, auditoriaId)
  await pool.query("UPDATE auditorias SET notas = ? WHERE id = ?", [notas, auditoria.id])
  invalidateAuditorias()
  return requireAuditoria(pool, auditoria.id)
}
