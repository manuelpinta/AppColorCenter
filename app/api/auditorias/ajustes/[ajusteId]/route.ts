import { NextRequest, NextResponse } from "next/server"
import { auditoriaAjusteWithEmpresa, resolverAjuste } from "@/lib/data"
import { userCanWrite } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaAjusteResolverSchema, readBody } from "@/lib/api-schemas"
import { getSessionUsuarioId, resolveCompositeIdForRequest } from "@/lib/auditoria-api"

/** Soporte aprueba (aplica al equipo) o rechaza un ajuste propuesto. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ ajusteId: string }> }) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "Solo soporte puede aprobar o rechazar ajustes" }, { status: 403 })
  }
  const { ajusteId } = await params
  const ref = await resolveCompositeIdForRequest(ajusteId)
  if (!ref.ok) return ref.response

  const parsed = await readBody(request, auditoriaAjusteResolverSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  try {
    const ajuste = await resolverAjuste(ref.pool, ref.numericId, {
      aprobar: body.aprobar,
      motivo_rechazo: body.motivo_rechazo ?? null,
      usuarioId: await getSessionUsuarioId(ref.pool),
    })
    return NextResponse.json({ ajuste: auditoriaAjusteWithEmpresa(ref.empresaId, ajuste) })
  } catch (err) {
    return apiError(err, "Error al resolver ajuste", 400)
  }
}
