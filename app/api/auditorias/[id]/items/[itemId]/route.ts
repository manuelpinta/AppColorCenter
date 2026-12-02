import { NextRequest, NextResponse } from "next/server"
import { auditoriaItemWithEmpresa, getAuditoriaItemById, linkIncidenciaToItem, marcarItem } from "@/lib/data"
import type { AuditoriaItem } from "@/lib/types"
import { userCanAudit } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaItemPatchSchema, readBody, readUrlId } from "@/lib/api-schemas"
import { getSessionUsuarioId, loadAuditoriaForRequest } from "@/lib/auditoria-api"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  if (!(await userCanAudit())) {
    return NextResponse.json({ error: "No tienes permisos para auditar" }, { status: 403 })
  }
  const { id, itemId } = await params
  const found = await loadAuditoriaForRequest(id)
  if (!found.ok) return found.response

  const itemUrlId = readUrlId(itemId, "recurso")
  if (!itemUrlId.ok) return itemUrlId.response
  if (itemUrlId.parsed.empresaId && itemUrlId.parsed.empresaId !== found.empresaId) {
    return NextResponse.json({ error: "El renglón no pertenece a esta auditoría" }, { status: 400 })
  }

  const parsed = await readBody(request, auditoriaItemPatchSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data
  if (body.incidencia_id?.empresaId && body.incidencia_id.empresaId !== found.empresaId) {
    return NextResponse.json(
      { error: "La incidencia debe ser de la misma empresa", field: "incidencia_id" },
      { status: 400 }
    )
  }

  try {
    const marca = body.resultado !== undefined || body.datos_correctos !== undefined || body.comentario !== undefined
    let item: AuditoriaItem | null = null
    if (marca) {
      item = await marcarItem(found.pool, itemUrlId.numericId, {
        resultado: body.resultado,
        datos_correctos: body.datos_correctos,
        comentario: body.comentario,
        usuarioId: await getSessionUsuarioId(found.pool),
        auditoriaId: found.auditoria.id,
      })
    }
    if (body.incidencia_id !== undefined) {
      item = await linkIncidenciaToItem(
        found.pool,
        itemUrlId.numericId,
        body.incidencia_id?.numericId ?? null,
        found.auditoria.id
      )
    }
    // marcarItem y linkIncidenciaToItem ya devuelven el renglón actualizado.
    item ??= await getAuditoriaItemById(found.pool, itemUrlId.numericId)
    if (!item) return NextResponse.json({ error: "Renglón de auditoría no encontrado" }, { status: 404 })
    return NextResponse.json({ item: auditoriaItemWithEmpresa(found.empresaId, item) })
  } catch (err) {
    return apiError(err, "Error al actualizar renglón de auditoría", 400)
  }
}
