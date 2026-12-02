import { NextRequest, NextResponse } from "next/server"
import { userCanWrite } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { isEmpresaAllowedForRequest } from "@/lib/db"
import { actualizarIncidencia, findIncidenciaInAllBases } from "@/lib/data"
import { invalidateCachedList } from "@/lib/data/cache"
import { incidenciaUpdateSchema, readBody, readUrlId } from "@/lib/api-schemas"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "No tienes permisos para actualizar incidencias" }, { status: 403 })
  }

  const { id } = await params
  const urlId = readUrlId(id, "recurso")
  if (!urlId.ok) return urlId.response

  const found = await findIncidenciaInAllBases(id)
  if (!found) {
    return NextResponse.json({ error: "Incidencia no encontrada" }, { status: 404 })
  }
  if (!(await isEmpresaAllowedForRequest(found.empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }

  const parsed = await readBody(request, incidenciaUpdateSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  try {
    const incidencia = await actualizarIncidencia(found.pool, found.incidencia.id, {
      ...(body.estado !== undefined ? { estado: body.estado } : {}),
      ...(body.severidad !== undefined ? { severidad: body.severidad } : {}),
      ...(body.notas !== undefined ? { notas: body.notas } : {}),
      ...(body.descripcion !== undefined ? { descripcion: body.descripcion } : {}),
    })
    invalidateCachedList("incidenciasAllBases")
    return NextResponse.json({
      incidencia: { ...incidencia, id: `${found.empresaId}-${incidencia.id}`, empresa_id: found.empresaId },
    })
  } catch (err) {
    return apiError(err, "Error al actualizar incidencia", 400)
  }
}
