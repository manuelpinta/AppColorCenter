import type { Pool } from "mysql2/promise"
import type { MovimientoEquipo } from "@/lib/types"
import { ClientError } from "@/lib/client-error"
import { getEquipoById } from "./equipos"
import { getOrCreateUsuarioByNombre } from "./usuarios"
import { invalidateCachedList } from "./cache"
import { withTransaction } from "./transaction"

type MovimientoRow = {
  id: number
  equipo_id: number
  sucursal_origen_id: number
  sucursal_destino_id: number
  fecha_movimiento: string
  motivo: string | null
  registrado_por_id: number | null
  registrado_por: string | null
  created_at: unknown
}

/** El nombre de quien registró sale en la misma consulta (nombre y, si está vacío, email). */
const MOVIMIENTO_SELECT = `
  SELECT mv.id, mv.equipo_id, mv.sucursal_origen_id, mv.sucursal_destino_id, mv.fecha_movimiento, mv.motivo,
         mv.registrado_por_id, COALESCE(NULLIF(TRIM(u.nombre), ''), NULLIF(TRIM(u.email), '')) AS registrado_por,
         mv.created_at
  FROM movimientos_equipo mv
  LEFT JOIN usuarios u ON u.id = mv.registrado_por_id
`

function mapMovimientoRow(row: MovimientoRow): MovimientoEquipo {
  return {
    id: String(row.id),
    equipo_id: String(row.equipo_id),
    sucursal_origen_id: String(row.sucursal_origen_id),
    sucursal_destino_id: String(row.sucursal_destino_id),
    fecha_movimiento: row.fecha_movimiento != null ? (typeof row.fecha_movimiento === "string" ? row.fecha_movimiento : String(row.fecha_movimiento)) : "",
    motivo: row.motivo ?? null,
    registrado_por: row.registrado_por ?? null,
    created_at: row.created_at != null ? String(row.created_at) : "",
  }
}

export async function getMovimientosByEquipoId(
  pool: Pool,
  equipoId: string
): Promise<MovimientoEquipo[]> {
  const [rows] = await pool.query<MovimientoRow[]>(
    `${MOVIMIENTO_SELECT} WHERE mv.equipo_id = ? ORDER BY mv.fecha_movimiento DESC, mv.id DESC`,
    [equipoId]
  )
  const arr = Array.isArray(rows) ? rows : []
  return arr.map(mapMovimientoRow)
}

/**
 * Registra un movimiento de equipo a otra sucursal: inserta en movimientos_equipo y actualiza equipo.sucursal_id.
 */
export async function registrarMovimientoEquipo(
  pool: Pool,
  equipoId: string,
  sucursalDestinoId: string,
  motivo: string | null = null,
  registradoPor: string | null = null
): Promise<MovimientoEquipo> {
  const equipo = await getEquipoById(pool, equipoId)
  if (!equipo) throw new ClientError("Equipo no encontrado")
  if (sucursalDestinoId === equipo.color_center_id) throw new ClientError("El equipo ya está en esa sucursal")

  const sucursalOrigenId = equipo.color_center_id
  const fecha = new Date().toISOString().slice(0, 10)
  let registradoPorId: number | null = null
  if (registradoPor?.trim()) {
    registradoPorId = await getOrCreateUsuarioByNombre(pool, registradoPor.trim())
  }

  // Los dos cambios juntos: si uno falla, el historial y la sucursal del equipo no quedan distintos.
  const movimientoId = await withTransaction(pool, async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO movimientos_equipo (equipo_id, sucursal_origen_id, sucursal_destino_id, fecha_movimiento, motivo, registrado_por_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [equipoId, sucursalOrigenId, sucursalDestinoId, fecha, motivo ?? null, registradoPorId]
    )
    await conn.query("UPDATE equipos SET sucursal_id = ? WHERE id = ?", [sucursalDestinoId, equipoId])
    return (result as { insertId: number }).insertId
  })
  invalidateCachedList("equiposAllBases")

  const [rows] = await pool.query<MovimientoRow[]>(
    `${MOVIMIENTO_SELECT} WHERE mv.id = ?`,
    [movimientoId]
  )
  const arr = Array.isArray(rows) ? rows : []
  const row = arr[0]
  if (!row) throw new Error("No se pudo leer el movimiento registrado")
  return mapMovimientoRow(row)
}
