import type { Pool, RowDataPacket } from "mysql2/promise"
import type { EquipoRubrosAuditoriaData } from "@/components/equipo-rubros-auditoria"
import type { UltimoServicioResumen } from "@/lib/types"
import { hasColumn } from "./schema-columns"

type EquipoRubroRow = RowDataPacket & {
  id: number
  anio_fabricacion: number | null
  mes_fabricacion: number | null
  updated_at: string | null
  modificado_por_nombre: string | null
}

type ServicioRow = RowDataPacket & {
  equipo_id: number
  id: number
  fecha_mantenimiento: string
  tipo_nombre: string | null
  realizado_por: string | null
  tecnico_nombre: string | null
}

function numericIds(equipoIds: string[]): number[] {
  return [...new Set(equipoIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
}

/** Rubros de auditoría para varios equipos, en dos consultas (equipo y último servicio). */
export async function getRubrosPorEquipoIds(
  pool: Pool,
  equipoIds: string[]
): Promise<Record<string, EquipoRubrosAuditoriaData>> {
  const ids = numericIds(equipoIds)
  if (ids.length === 0) return {}

  const [anio, mes, modificadoPor, realizadoPor] = await Promise.all([
    hasColumn(pool, "equipos.anio_fabricacion"),
    hasColumn(pool, "equipos.mes_fabricacion"),
    hasColumn(pool, "equipos.modificado_por_id"),
    hasColumn(pool, "mantenimientos.realizado_por"),
  ])
  const placeholders = ids.map(() => "?").join(", ")
  const [equipoRows] = await pool.query<EquipoRubroRow[]>(
    `SELECT e.id,
            ${anio ? "e.anio_fabricacion" : "NULL"} AS anio_fabricacion,
            ${mes ? "e.mes_fabricacion" : "NULL"} AS mes_fabricacion,
            DATE_FORMAT(e.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at,
            ${
              modificadoPor
                ? "COALESCE(NULLIF(TRIM(um.nombre), ''), NULLIF(TRIM(um.email), ''))"
                : "NULL"
            } AS modificado_por_nombre
     FROM equipos e
     ${modificadoPor ? "LEFT JOIN usuarios um ON um.id = e.modificado_por_id" : ""}
     WHERE e.id IN (${placeholders})`,
    ids
  )

  const [servicioRows] = await pool.query<ServicioRow[]>(
    `SELECT m.equipo_id, m.id,
            DATE_FORMAT(m.fecha_mantenimiento, '%Y-%m-%d') AS fecha_mantenimiento,
            tm.nombre AS tipo_nombre,
            ${realizadoPor ? "m.realizado_por" : "'Interno'"} AS realizado_por,
            NULLIF(TRIM(u.nombre), '') AS tecnico_nombre
     FROM mantenimientos m
     INNER JOIN (
       SELECT equipo_id,
              SUBSTRING_INDEX(GROUP_CONCAT(id ORDER BY fecha_mantenimiento DESC, id DESC), ',', 1) AS id
       FROM mantenimientos
       WHERE equipo_id IN (${placeholders})
       GROUP BY equipo_id
     ) ult ON ult.id = m.id
     LEFT JOIN usuarios u ON u.id = m.tecnico_id
     LEFT JOIN cat_tipos_mantenimiento tm ON tm.id = m.tipo_id`,
    ids
  )

  const servicios = Array.isArray(servicioRows) ? servicioRows : []
  const servicioPorEquipo = new Map<number, UltimoServicioResumen>()
  for (const row of servicios) {
    servicioPorEquipo.set(row.equipo_id, {
      mantenimiento_id: String(row.id),
      fecha_mantenimiento: row.fecha_mantenimiento ?? "",
      tipo: row.tipo_nombre === "Preventivo" ? "Preventivo" : "Correctivo",
      realizado_por: row.realizado_por === "Externo" ? "Externo" : "Interno",
      tecnico_responsable: row.tecnico_nombre ?? null,
      hoja_servicio_url: null,
    })
  }

  const out: Record<string, EquipoRubrosAuditoriaData> = {}
  for (const row of Array.isArray(equipoRows) ? equipoRows : []) {
    out[String(row.id)] = {
      anio_fabricacion: row.anio_fabricacion != null ? Number(row.anio_fabricacion) : null,
      mes_fabricacion: row.mes_fabricacion != null ? Number(row.mes_fabricacion) : null,
      updated_at: row.updated_at ?? null,
      modificado_por_nombre: row.modificado_por_nombre ?? null,
      ultimo_servicio: servicioPorEquipo.get(row.id) ?? null,
    }
  }
  return out
}
