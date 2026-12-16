import { NextRequest, NextResponse } from "next/server"
import { userCanWrite } from "@/lib/auth-roles"
import { isEmpresaAllowedForRequest } from "@/lib/db"
import { eliminarFotoMantenimiento, findMantenimientoInAllBases, getFotoMantenimientoUrl } from "@/lib/data"
import { marcarHojaServicio } from "@/lib/data/mantenimiento-fotos"
import { apiError } from "@/lib/api-error"
import { eliminar, esUrlExterna, NasError, rutaNasDeUrl } from "@/lib/nas-storage"
import { removeStoredFoto } from "@/lib/supabase"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; fotoId: string }> }
) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "No tienes permisos para subir fotos" }, { status: 403 })
  }

  const { id, fotoId } = await params
  const found = await findMantenimientoInAllBases(id)
  if (!found) {
    return NextResponse.json({ error: "Mantenimiento no encontrado" }, { status: 404 })
  }
  if (!(await isEmpresaAllowedForRequest(found.empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }

  let body: { es_hoja_servicio?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 })
  }
  if (body.es_hoja_servicio !== true) {
    return NextResponse.json({ error: "es_hoja_servicio: true es requerido" }, { status: 400 })
  }

  try {
    const foto = await marcarHojaServicio(found.pool, found.mantenimiento.id, fotoId)
    return NextResponse.json({ foto })
  } catch (err) {
    return apiError(err, "Error al actualizar la foto", 500)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; fotoId: string }> }
) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "No tienes permisos para eliminar fotos" }, { status: 403 })
  }

  const { id, fotoId } = await params
  const found = await findMantenimientoInAllBases(id)
  if (!found) {
    return NextResponse.json({ error: "Mantenimiento no encontrado" }, { status: 404 })
  }
  if (!(await isEmpresaAllowedForRequest(found.empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }

  try {
    const url = await getFotoMantenimientoUrl(found.pool, fotoId, found.mantenimiento.id)
    if (!url) {
      return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 })
    }
    const rutaNas = rutaNasDeUrl(url)
    try {
      if (rutaNas) await eliminar(rutaNas)
      else if (esUrlExterna(url)) await removeStoredFoto(url)
      else await eliminar(url)
    } catch (err) {
      if (err instanceof NasError) {
        return NextResponse.json({ error: "Almacenamiento de archivos no disponible." }, { status: 503 })
      }
      throw err
    }
    const deleted = await eliminarFotoMantenimiento(found.pool, fotoId, found.mantenimiento.id)
    if (!deleted) {
      return NextResponse.json({ error: "Foto no encontrada" }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err, "Error al eliminar la foto", 500)
  }
}
