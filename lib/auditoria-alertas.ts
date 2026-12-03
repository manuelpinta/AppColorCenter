import type { Pool, RowDataPacket } from "mysql2/promise"
import type { SemaforoCierre } from "@/lib/types"
import { sendAuditoriaAlert } from "@/lib/mail"

export type AlertaCierreInput = {
  pool: Pool
  empresaId: string
  auditoriaId: string
  sucursalNombre: string | null
  semaforo: SemaforoCierre
  resumen: string
}

async function columnExists(pool: Pool, table: string, column: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 1 AS ok FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column]
  )
  return Array.isArray(rows) && rows.length > 0
}

async function destinatarios(pool: Pool): Promise<string[]> {
  const configured = process.env.ALERTA_AUDITORIA_EMAILS?.split(",")
    .map((email) => email.trim())
    .filter((email) => email.includes("@"))
  if (configured && configured.length > 0) return [...new Set(configured)]

  if (!(await columnExists(pool, "usuarios", "rol"))) {
    console.info("[auditoria-alertas] Sin ALERTA_AUDITORIA_EMAILS y la tabla usuarios no tiene rol")
    return []
  }

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT email FROM usuarios
     WHERE activo = 1 AND email IS NOT NULL AND TRIM(email) <> ''
       AND LOWER(TRIM(rol)) IN ('soporte', 'soporte-central', 'auditoria')`
  )
  const emails = [...new Set((Array.isArray(rows) ? rows : []).map((row) => String(row.email).trim()).filter(Boolean))]
  if (emails.length === 0) {
    console.info("[auditoria-alertas] No hay correos de soporte o auditoría; defina ALERTA_AUDITORIA_EMAILS")
  }
  return emails
}

/**
 * Correo opcional cuando el cierre no es Completa.
 * El seguimiento en la app sale de auditorias.semaforo; no hay tabla aparte.
 * Nunca lanza: sin SMTP el cierre sigue en pie.
 */
export async function notificarCierreAuditoria(input: AlertaCierreInput): Promise<void> {
  if (input.semaforo === "Completa") return
  try {
    const titulo = `Auditoría ${input.semaforo}: ${input.sucursalNombre ?? "sucursal"}`
    const to = await destinatarios(input.pool)
    await sendAuditoriaAlert({
      to,
      subject: titulo,
      text: [`Sucursal: ${input.sucursalNombre ?? "sin nombre"}`, `Semáforo: ${input.semaforo}`, input.resumen].join(
        "\n"
      ),
    })
  } catch (err) {
    console.error("[auditoria-alertas] No se pudo avisar el cierre", err)
  }
}
