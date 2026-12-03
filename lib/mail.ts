/**
 * Correo de alertas de auditoría.
 * SMTP_HOST, SMTP_PORT (por defecto 587), SMTP_USER, SMTP_PASS, SMTP_FROM.
 * ALERTA_AUDITORIA_EMAILS: destinatarios separados por coma.
 * Si esa lista está vacía, se usan los usuarios locales con rol soporte, soporte-central o auditoria.
 */
import nodemailer from "nodemailer"

export async function sendAuditoriaAlert(input: { to: string[]; subject: string; text: string }): Promise<void> {
  const host = process.env.SMTP_HOST?.trim()
  const from = process.env.SMTP_FROM?.trim()
  if (!host || !from) {
    console.info("[mail] Falta SMTP_HOST o SMTP_FROM; no se envió el correo")
    return
  }
  if (input.to.length === 0) {
    console.info("[mail] Sin destinatarios; defina ALERTA_AUDITORIA_EMAILS")
    return
  }

  const port = Number(process.env.SMTP_PORT) || 587
  const user = process.env.SMTP_USER?.trim()
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user ? { user, pass: process.env.SMTP_PASS ?? "" } : undefined,
  })

  await transporter.sendMail({
    from,
    bcc: input.to,
    subject: input.subject,
    text: input.text,
  })
}
