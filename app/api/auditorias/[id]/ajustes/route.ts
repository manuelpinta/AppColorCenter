import { NextRequest, NextResponse } from "next/server"
import { auditoriaAjusteWithEmpresa, proponerAjuste } from "@/lib/data"
import { userCanAudit } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaAjusteCreateSchema, readBody } from "@/lib/api-schemas"
import { getSessionUsuarioId, loadAuditoriaForRequest } from "@/lib/auditoria-api"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await userCanAudit())) {
    return NextResponse.json({ error: "No tienes permisos para proponer ajustes" }, { status: 403 })
  }
  const { id } = await params
  const found = await loadAuditoriaForRequest(id)
  if (!found.ok) return found.response

  const parsed = await readBody(request, auditoriaAjusteCreateSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data
  if (body.auditoria_item_id.empresaId && body.auditoria_item_id.empresaId !== found.empresaId) {
    return NextResponse.json(
      { error: "El renglón no pertenece a esta auditoría", field: "auditoria_item_id" },
      { status: 400 }
    )
  }

  try {
    const ajuste = await proponerAjuste(found.pool, found.auditoria.id, {
      auditoria_item_id: body.auditoria_item_id.numericId,
      campo: body.campo,
      valor_propuesto: body.valor_propuesto,
      usuarioId: await getSessionUsuarioId(found.pool),
    })
    return NextResponse.json({ ajuste: auditoriaAjusteWithEmpresa(found.empresaId, ajuste) })
  } catch (err) {
    return apiError(err, "Error al proponer ajuste", 400)
  }
}
