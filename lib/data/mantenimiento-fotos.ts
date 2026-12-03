import type { Pool } from "mysql2/promise"
import type { FotoMantenimiento } from "@/lib/types"
import { ClientError } from "@/lib/client-error"
import { hasColumn } from "./schema-columns"

type FotoRow = {
  id: number
  mantenimiento_id: number
  url: string
  fecha_foto: string
  descripcion: string | null
  es_hoja_servicio?: number | null
  created_at: unknown
}

function mapFotoRow(row: FotoRow, includeEsHoja: boolean): FotoMantenimiento {
  return {
    id: String(row.id),
    mantenimiento_id: String(row.mantenimiento_id),
    url: row.url,
    fecha_foto: row.fecha_foto != null ? (typeof row.fecha_foto === "string" ? row.fecha_foto : String(row.fecha_foto)) : "",
    descripcion: row.descripcion ?? null,
    es_hoja_servicio: includeEsHoja ? Boolean(row.es_hoja_servicio) : false,
    created_at: row.created_at != null ? String(row.created_at) : "",
  }
}

async function buildFotoSelectSql(pool: Pool): Promise<{ sql: string; includeEsHoja: boolean }> {
  const includeEsHoja = await hasColumn(pool, "mantenimiento_fotos.es_hoja_servicio")
  const esHojaCol = includeEsHoja ? "es_hoja_servicio" : "0 AS es_hoja_servicio"
  return {
    includeEsHoja,
    sql: `SELECT id, mantenimiento_id, url, fecha_foto, descripcion, ${esHojaCol}, created_at FROM mantenimiento_fotos`,
  }
}

async function getFotoRowById(pool: Pool, fotoId: string): Promise<FotoMantenimiento | null> {
  const { sql, includeEsHoja } = await buildFotoSelectSql(pool)
  const [rows] = await pool.query<FotoRow[]>(`${sql} WHERE id = ?`, [Number(fotoId)])
  const row = Array.isArray(rows) ? rows[0] : undefined
  return row ? mapFotoRow(row, includeEsHoja) : null
}

export async function getFotosByMantenimientoId(pool: Pool, mantenimientoId: string): Promise<FotoMantenimiento[]> {
  const { sql, includeEsHoja } = await buildFotoSelectSql(pool)
  const [rows] = await pool.query<FotoRow[]>(
    `${sql} WHERE mantenimiento_id = ? ORDER BY fecha_foto DESC, id DESC`,
    [mantenimientoId]
  )
  const arr = Array.isArray(rows) ? rows : []
  return arr.map((row) => mapFotoRow(row, includeEsHoja))
}

export async function crearFotoMantenimiento(
  pool: Pool,
  data: {
    mantenimiento_id: string
    url: string
    fecha_foto: string
    descripcion: string | null
    es_hoja_servicio?: boolean
  }
): Promise<FotoMantenimiento> {
  const includeEsHoja = await hasColumn(pool, "mantenimiento_fotos.es_hoja_servicio")
  const markAsHoja = Boolean(data.es_hoja_servicio) && includeEsHoja
  const mantenimientoIdNum = Number(data.mantenimiento_id)

  if (markAsHoja) {
    await pool.query("UPDATE mantenimiento_fotos SET es_hoja_servicio = 0 WHERE mantenimiento_id = ?", [mantenimientoIdNum])
  }

  let insertId: number
  if (includeEsHoja) {
    const [result] = await pool.query<{ insertId: number }>(
      "INSERT INTO mantenimiento_fotos (mantenimiento_id, url, fecha_foto, descripcion, es_hoja_servicio) VALUES (?, ?, ?, ?, ?)",
      [mantenimientoIdNum, data.url, data.fecha_foto, data.descripcion ?? null, markAsHoja ? 1 : 0]
    )
    insertId = (result as unknown as { insertId: number }).insertId
  } else {
    const [result] = await pool.query<{ insertId: number }>(
      "INSERT INTO mantenimiento_fotos (mantenimiento_id, url, fecha_foto, descripcion) VALUES (?, ?, ?, ?)",
      [mantenimientoIdNum, data.url, data.fecha_foto, data.descripcion ?? null]
    )
    insertId = (result as unknown as { insertId: number }).insertId
  }

  const foto = await getFotoRowById(pool, String(insertId))
  if (!foto) throw new Error("No se pudo leer la foto creada")
  return foto
}

export async function marcarHojaServicio(
  pool: Pool,
  mantenimientoId: string,
  fotoId: string
): Promise<FotoMantenimiento> {
  const [exists] = await pool.query<{ id: number }[]>(
    "SELECT id FROM mantenimiento_fotos WHERE id = ? AND mantenimiento_id = ?",
    [Number(fotoId), Number(mantenimientoId)]
  )
  if (!(Array.isArray(exists) && exists[0])) {
    throw new ClientError("Foto no encontrada", 404)
  }

  const includeEsHoja = await hasColumn(pool, "mantenimiento_fotos.es_hoja_servicio")
  if (includeEsHoja) {
    await pool.query("UPDATE mantenimiento_fotos SET es_hoja_servicio = 0 WHERE mantenimiento_id = ?", [
      Number(mantenimientoId),
    ])
    await pool.query("UPDATE mantenimiento_fotos SET es_hoja_servicio = 1 WHERE id = ? AND mantenimiento_id = ?", [
      Number(fotoId),
      Number(mantenimientoId),
    ])
  }

  const foto = await getFotoRowById(pool, fotoId)
  if (!foto) throw new ClientError("Foto no encontrada", 404)
  return foto
}

export async function getFotoMantenimientoUrl(
  pool: Pool,
  fotoId: string,
  mantenimientoId: string
): Promise<string | null> {
  const [rows] = await pool.query<{ url: string }[]>(
    "SELECT url FROM mantenimiento_fotos WHERE id = ? AND mantenimiento_id = ?",
    [Number(fotoId), Number(mantenimientoId)]
  )
  const row = Array.isArray(rows) ? rows[0] : undefined
  return row?.url ?? null
}

/** Borra la foto solo si pertenece a ese mantenimiento. */
export async function eliminarFotoMantenimiento(
  pool: Pool,
  fotoId: string,
  mantenimientoId: string
): Promise<boolean> {
  const [result] = await pool.query(
    "DELETE FROM mantenimiento_fotos WHERE id = ? AND mantenimiento_id = ?",
    [Number(fotoId), Number(mantenimientoId)]
  )
  return ((result as { affectedRows?: number }).affectedRows ?? 0) > 0
}