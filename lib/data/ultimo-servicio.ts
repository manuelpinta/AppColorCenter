import type { Pool } from "mysql2/promise"
import type { UltimoServicioResumen } from "@/lib/types"
import { hasColumn } from "./schema-columns"

type UltimoServicioRow = {
  id: number
  fecha_mantenimiento: string
  realizado_por: string | null
  tecnico_id: number | null
  tecnico_nombre: string | null
  tipo_nombre: string | null
}

function formatFecha(value: string): string {
  return value != null ? (typeof value === "string" ? value : String(value)) : ""
}

export async function getUltimoServicioByEquipoId(pool: Pool, equipoId: string): Promise<UltimoServicioResumen | null> {
  const realizadoPorColumn = await hasColumn(pool, "mantenimientos.realizado_por")
  const esHojaColumn = await hasColumn(pool, "mantenimiento_fotos.es_hoja_servicio")
  const realizadoPorSql = realizadoPorColumn ? "m.realizado_por" : "'Interno'"

  const [rows] = await pool.query<UltimoServicioRow[]>(
    `SELECT m.id, m.fecha_mantenimiento,
            ${realizadoPorSql} AS realizado_por,
            m.tecnico_id,
            NULLIF(TRIM(u.nombre), '') AS tecnico_nombre,
            tm.nombre AS tipo_nombre
     FROM mantenimientos m
     LEFT JOIN usuarios u ON u.id = m.tecnico_id
     LEFT JOIN cat_tipos_mantenimiento tm ON tm.id = m.tipo_id
     WHERE m.equipo_id = ?
     ORDER BY m.fecha_mantenimiento DESC, m.id DESC
     LIMIT 1`,
    [Number(equipoId)]
  )
  const row = Array.isArray(rows) ? rows[0] : undefined
  if (!row) return null

  let hoja_servicio_url: string | null = null
  if (esHojaColumn) {
    const [fotoRows] = await pool.query<{ url: string }[]>(
      "SELECT url FROM mantenimiento_fotos WHERE mantenimiento_id = ? AND es_hoja_servicio = 1 LIMIT 1",
      [row.id]
    )
    const foto = Array.isArray(fotoRows) ? fotoRows[0] : undefined
    hoja_servicio_url = foto?.url ?? null
  }

  const realizado_por: UltimoServicioResumen["realizado_por"] =
    row.realizado_por === "Externo" ? "Externo" : "Interno"
  const tipo: UltimoServicioResumen["tipo"] = row.tipo_nombre === "Preventivo" ? "Preventivo" : "Correctivo"
  const tecnico_responsable =
    row.tecnico_nombre ?? (row.tecnico_id != null ? String(row.tecnico_id) : null)

  return {
    mantenimiento_id: String(row.id),
    fecha_mantenimiento: formatFecha(row.fecha_mantenimiento),
    tipo,
    realizado_por,
    tecnico_responsable,
    hoja_servicio_url,
  }
}