import type { Pool } from "mysql2/promise"
import type { EquipoComputadora, UsoComputadora } from "@/lib/types"

type ComputadoraRow = {
  equipo_id: number
  uso?: string | null
  procesador: string | null
  ram_gb: number | null
  almacenamiento_gb: number | null
  tipo_almacenamiento: string | null
  graficos: string | null
  windows_version: string | null
  so_64bits: number
  created_at: unknown
  updated_at: unknown
}

const DEFAULT_USO: UsoComputadora = "Color Center"

const schemaCapabilitiesCache = new WeakMap<Pool, { usoColumn: boolean }>()

export async function getComputadoraSchemaCapabilities(pool: Pool): Promise<{ usoColumn: boolean }> {
  const cached = schemaCapabilitiesCache.get(pool)
  if (cached) return cached

  try {
    const [rows] = await pool.query<{ cnt: number }[]>(
      "SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'equipo_computadora' AND COLUMN_NAME = 'uso'"
    )
    const arr = Array.isArray(rows) ? rows : []
    const caps = { usoColumn: Number(arr[0]?.cnt ?? 0) > 0 }
    schemaCapabilitiesCache.set(pool, caps)
    return caps
  } catch {
    const fallback = { usoColumn: false }
    schemaCapabilitiesCache.set(pool, fallback)
    return fallback
  }
}

function parseUso(value: string | null | undefined): UsoComputadora {
  if (value === "Punto de Venta") return "Punto de Venta"
  return DEFAULT_USO
}

function mapComputadoraRow(row: ComputadoraRow, usoColumn: boolean): EquipoComputadora {
  return {
    equipo_id: String(row.equipo_id),
    uso: usoColumn ? parseUso(row.uso) : DEFAULT_USO,
    procesador: row.procesador ?? null,
    ram_gb: row.ram_gb ?? null,
    almacenamiento_gb: row.almacenamiento_gb ?? null,
    tipo_almacenamiento: (row.tipo_almacenamiento as EquipoComputadora["tipo_almacenamiento"]) ?? null,
    graficos: row.graficos ?? null,
    windows_version: row.windows_version ?? null,
    so_64bits: Boolean(row.so_64bits),
    created_at: row.created_at != null ? String(row.created_at) : "",
    updated_at: row.updated_at != null ? String(row.updated_at) : "",
  }
}

async function buildComputadoraSelectSql(pool: Pool): Promise<string> {
  const caps = await getComputadoraSchemaCapabilities(pool)
  const usoSql = caps.usoColumn ? "uso" : `'${DEFAULT_USO}' AS uso`
  return `SELECT equipo_id, ${usoSql}, procesador, ram_gb, almacenamiento_gb, tipo_almacenamiento, graficos, windows_version, so_64bits, created_at, updated_at FROM equipo_computadora`
}

export async function getComputadoraByEquipoId(
  pool: Pool,
  equipoId: string
): Promise<EquipoComputadora | null> {
  const caps = await getComputadoraSchemaCapabilities(pool)
  const selectSql = await buildComputadoraSelectSql(pool)
  const [rows] = await pool.query<ComputadoraRow[]>(`${selectSql} WHERE equipo_id = ?`, [equipoId])
  const arr = Array.isArray(rows) ? rows : []
  const row = arr[0]
  return row ? mapComputadoraRow(row, caps.usoColumn) : null
}

export async function actualizarComputadora(
  pool: Pool,
  equipoId: string,
  data: Partial<Omit<EquipoComputadora, "equipo_id" | "created_at">>
): Promise<EquipoComputadora> {
  const caps = await getComputadoraSchemaCapabilities(pool)
  const existing = await getComputadoraByEquipoId(pool, equipoId)
  const updates: string[] = []
  const values: unknown[] = []

  if (caps.usoColumn && data.uso !== undefined) {
    updates.push("uso = ?")
    values.push(parseUso(data.uso))
  }
  if (data.procesador !== undefined) {
    updates.push("procesador = ?")
    values.push(data.procesador ?? null)
  }
  if (data.ram_gb !== undefined) {
    updates.push("ram_gb = ?")
    values.push(data.ram_gb ?? null)
  }
  if (data.almacenamiento_gb !== undefined) {
    updates.push("almacenamiento_gb = ?")
    values.push(data.almacenamiento_gb ?? null)
  }
  if (data.tipo_almacenamiento !== undefined) {
    updates.push("tipo_almacenamiento = ?")
    values.push(data.tipo_almacenamiento ?? null)
  }
  if (data.graficos !== undefined) {
    updates.push("graficos = ?")
    values.push(data.graficos ?? null)
  }
  if (data.windows_version !== undefined) {
    updates.push("windows_version = ?")
    values.push(data.windows_version ?? null)
  }
  if (data.so_64bits !== undefined) {
    updates.push("so_64bits = ?")
    values.push(data.so_64bits ? 1 : 0)
  }

  if (existing) {
    if (updates.length === 0) return existing
    values.push(equipoId)
    await pool.query(`UPDATE equipo_computadora SET ${updates.join(", ")} WHERE equipo_id = ?`, values)
  } else {
    const insertCols = ["equipo_id"]
    const insertVals: unknown[] = [equipoId]
    for (let i = 0; i < updates.length; i++) {
      const col = updates[i].split(" ")[0]
      insertCols.push(col)
      insertVals.push(values[i])
    }
    if (caps.usoColumn && !insertCols.includes("uso")) {
      insertCols.push("uso")
      insertVals.push(data.uso !== undefined ? parseUso(data.uso) : DEFAULT_USO)
    }
    const placeholders = insertCols.map(() => "?").join(", ")
    await pool.query(
      `INSERT INTO equipo_computadora (${insertCols.join(", ")}) VALUES (${placeholders})`,
      insertVals
    )
  }
  const updated = await getComputadoraByEquipoId(pool, equipoId)
  if (!updated) throw new Error("No se pudo leer computadora actualizada")
  return updated
}