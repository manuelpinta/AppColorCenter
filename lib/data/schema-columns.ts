import type { Pool, RowDataPacket } from "mysql2/promise"

/** Columnas que dependen de una migración y pueden faltar en alguna base. */
const OPTIONAL_COLUMNS = [
  "equipos.numero_contrato",
  "equipos.anio_fabricacion",
  "equipos.mes_fabricacion",
  "equipos.modificado_por_id",
  "equipo_computadora.uso",
  "incidencias.auditoria_id",
  "mantenimientos.realizado_por",
  "mantenimiento_fotos.es_hoja_servicio",
  "auditorias.semaforo",
  "usuarios.auth0_sub",
] as const

export type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number]

/** Si falta alguna columna se vuelve a revisar, para no tener que reiniciar la app tras una migración. */
const RECHECK_MISSING_MS = 5 * 60_000

type Entry = { columns: Promise<Set<string>>; expires: number }
const cache = new WeakMap<Pool, Entry>()

async function loadColumns(pool: Pool): Promise<Set<string>> {
  const pairs = OPTIONAL_COLUMNS.map((c) => c.split("."))
  const [rows] = await pool.query<(RowDataPacket & { t: string; c: string })[]>(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND (${pairs.map(() => "(TABLE_NAME = ? AND COLUMN_NAME = ?)").join(" OR ")})`,
    pairs.flat()
  )
  return new Set(rows.map((r) => `${r.t}.${r.c}`.toLowerCase()))
}

/**
 * Indica si la base tiene la columna. Una sola consulta por base para todas las columnas opcionales.
 * Si la consulta falla, el error se propaga y no se guarda: tratarlo como "no existe" haría que los
 * formularios dejaran de guardar ese dato sin avisar.
 */
export async function hasColumn(pool: Pool, column: OptionalColumn): Promise<boolean> {
  let entry = cache.get(pool)
  if (!entry || entry.expires <= Date.now()) {
    // Un reintento: si la conexión del pool se había caído, la segunda consulta abre otra.
    const created: Entry = { columns: loadColumns(pool).catch(() => loadColumns(pool)), expires: Infinity }
    entry = created
    cache.set(pool, created)
    created.columns.then(
      (found) => {
        if (found.size < OPTIONAL_COLUMNS.length) created.expires = Date.now() + RECHECK_MISSING_MS
      },
      () => {
        if (cache.get(pool) === created) cache.delete(pool)
      }
    )
  }
  return (await entry.columns).has(column)
}
