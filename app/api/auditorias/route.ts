import { NextRequest, NextResponse } from "next/server"
import { getPool, isEmpresaAllowedForRequest } from "@/lib/db"
import {
  auditoriaDetalleWithEmpresa,
  crearAuditoria,
  getAuditoriaDetalle,
  getAuditoriasAllBases,
} from "@/lib/data"
import { parseId } from "@/lib/data/ids"
import { userCanAudit, userCanViewAuditorias } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"
import { auditoriaCreateSchema, readBody } from "@/lib/api-schemas"
import { getSessionUsuarioId } from "@/lib/auditoria-api"

/** Lista auditorías de las empresas permitidas. Filtros opcionales: ?sucursal_id= (compuesto o numérico + empresa_id), ?estado=. */
export async function GET(request: NextRequest) {
  if (!(await userCanViewAuditorias())) {
    return NextResponse.json({ error: "No tienes permisos para ver auditorías" }, { status: 403 })
  }
  try {
    let auditorias = await getAuditoriasAllBases()
    const { searchParams } = request.nextUrl
    const sucursalParam = searchParams.get("sucursal_id")?.trim()
    if (sucursalParam) {
      const sucursal = parseId(sucursalParam, "sucursal")
      const empresaId = sucursal.empresaId ?? searchParams.get("empresa_id")?.trim()
      auditorias = auditorias.filter(
        (a) => a.sucursal_id === sucursal.numericId && (!empresaId || a.empresa_id === empresaId)
      )
    }
    const estado = searchParams.get("estado")?.trim()
    if (estado) auditorias = auditorias.filter((a) => a.estado === estado)
    return NextResponse.json({ auditorias })
  } catch (err) {
    return apiError(err, "Error al listar auditorías")
  }
}

export async function POST(request: NextRequest) {
  if (!(await userCanAudit())) {
    return NextResponse.json({ error: "No tienes permisos para crear auditorías" }, { status: 403 })
  }

  const parsed = await readBody(request, auditoriaCreateSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  const empresaId = body.empresa_id ?? body.sucursal_id.empresaId
  if (!empresaId) {
    return NextResponse.json(
      { error: "empresa_id es requerido o use sucursal_id compuesto (emp-1-5 o CODIGO-SUC)" },
      { status: 400 }
    )
  }
  if (!(await isEmpresaAllowedForRequest(empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }

  try {
    const pool = await getPool(empresaId)
    const auditorId = await getSessionUsuarioId(pool)
    const auditoria = await crearAuditoria(pool, {
      sucursal_id: body.sucursal_id.numericId,
      auditor_id: auditorId,
      notas: body.notas ?? null,
    })
    const detalle = await getAuditoriaDetalle(pool, auditoria.id)
    if (!detalle) throw new Error("No se pudo leer la auditoría creada")
    return NextResponse.json({ auditoria: await auditoriaDetalleWithEmpresa(empresaId, detalle) })
  } catch (err) {
    return apiError(err, "Error al crear auditoría", 400)
  }
}
