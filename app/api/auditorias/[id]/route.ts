import { NextRequest, NextResponse } from "next/server"
import {
  actualizarNotasAuditoria,
  auditoriaDetalleWithEmpresa,
  cerrarAuditoria,
  getAuditoriaDetalle,
} from "@/lib/data"
import { userCanAudit, userCanViewAuditorias } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaPatchSchema, readBody } from "@/lib/api-schemas"
import { loadAuditoriaForRequest } from "@/lib/auditoria-api"

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await userCanViewAuditorias())) {
    return NextResponse.json({ error: "No tienes permisos para ver auditorías" }, { status: 403 })
  }
  const { id } = await params
  const found = await loadAuditoriaForRequest(id)
  if (!found.ok) return found.response

  try {
    const detalle = await getAuditoriaDetalle(found.pool, found.auditoria.id)
    if (!detalle) return NextResponse.json({ error: "Auditoría no encontrada" }, { status: 404 })
    return NextResponse.json({ auditoria: await auditoriaDetalleWithEmpresa(found.empresaId, detalle) })
  } catch (err) {
    return apiError(err, "Error al leer auditoría")
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await userCanAudit())) {
    return NextResponse.json({ error: "No tienes permisos para modificar auditorías" }, { status: 403 })
  }
  const { id } = await params
  const found = await loadAuditoriaForRequest(id)
  if (!found.ok) return found.response

  const parsed = await readBody(request, auditoriaPatchSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  try {
    if (body.accion === "cerrar") {
      await cerrarAuditoria(
        found.pool,
        found.auditoria.id,
        body.notas !== undefined ? { notas: body.notas } : {},
        found.empresaId
      )
    } else {
      await actualizarNotasAuditoria(found.pool, found.auditoria.id, body.notas ?? null)
    }
    const detalle = await getAuditoriaDetalle(found.pool, found.auditoria.id)
    if (!detalle) throw new Error("No se pudo leer la auditoría")
    return NextResponse.json({ auditoria: await auditoriaDetalleWithEmpresa(found.empresaId, detalle) })
  } catch (err) {
    return apiError(err, "Error al actualizar auditoría", 400)
  }
}
