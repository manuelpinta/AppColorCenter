import { NextRequest, NextResponse } from "next/server"
import { actualizarEquipoEncontrado, auditoriaEncontradoWithEmpresa } from "@/lib/data"
import { userCanWrite } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaEncontradoPatchSchema, readBody } from "@/lib/api-schemas"
import { resolveCompositeIdForRequest } from "@/lib/auditoria-api"

/** Soporte marca un equipo encontrado como Dado de alta (con el equipo creado) o Descartado. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ encId: string }> }) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "Solo soporte puede actualizar equipos encontrados" }, { status: 403 })
  }
  const { encId } = await params
  const ref = await resolveCompositeIdForRequest(encId)
  if (!ref.ok) return ref.response

  const parsed = await readBody(request, auditoriaEncontradoPatchSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data
  if (body.equipo_creado_id?.empresaId && body.equipo_creado_id.empresaId !== ref.empresaId) {
    return NextResponse.json(
      { error: "El equipo debe ser de la misma empresa", field: "equipo_creado_id" },
      { status: 400 }
    )
  }

  try {
    const encontrado = await actualizarEquipoEncontrado(ref.pool, ref.numericId, {
      estado: body.estado,
      equipo_creado_id:
        body.equipo_creado_id === undefined ? undefined : (body.equipo_creado_id?.numericId ?? null),
    })
    return NextResponse.json({ encontrado: auditoriaEncontradoWithEmpresa(ref.empresaId, encontrado) })
  } catch (err) {
    return apiError(err, "Error al actualizar equipo encontrado", 400)
  }
}
