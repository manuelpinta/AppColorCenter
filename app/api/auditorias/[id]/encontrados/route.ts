import { NextRequest, NextResponse } from "next/server"
import { auditoriaEncontradoWithEmpresa, registrarEquipoEncontrado } from "@/lib/data"
import { userCanAudit } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaEncontradoCreateSchema, readBody } from "@/lib/api-schemas"
import { getSessionUsuarioId, loadAuditoriaForRequest } from "@/lib/auditoria-api"

/** Registra un equipo físicamente presente que no está en el sistema. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await userCanAudit())) {
    return NextResponse.json({ error: "No tienes permisos para auditar" }, { status: 403 })
  }
  const { id } = await params
  const found = await loadAuditoriaForRequest(id)
  if (!found.ok) return found.response

  const parsed = await readBody(request, auditoriaEncontradoCreateSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  try {
    const encontrado = await registrarEquipoEncontrado(found.pool, found.auditoria.id, {
      tipo_equipo_id: body.tipo_equipo_id,
      marca: body.marca,
      modelo: body.modelo,
      numero_serie: body.numero_serie,
      descripcion: body.descripcion,
      payload: (body.payload as import("@/lib/types").AuditoriaEncontradoPayload | null | undefined) ?? null,
      usuarioId: await getSessionUsuarioId(found.pool),
    })
    return NextResponse.json({ encontrado: auditoriaEncontradoWithEmpresa(found.empresaId, encontrado) })
  } catch (err) {
    return apiError(err, "Error al registrar equipo encontrado", 400)
  }
}
