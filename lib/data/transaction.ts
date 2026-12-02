import type { Pool, PoolConnection } from "mysql2/promise"

/** Dentro de fn usar solo `conn`: con una conexión por pool, consultar por `pool` quedaría esperando para siempre. */
export async function withTransaction<T>(pool: Pool, fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    await conn.rollback().catch(() => {})
    throw err
  } finally {
    conn.release()
  }
}
