import { NextRequest, NextResponse } from "next/server"
import { findEquipoInAllBases, crearFotoEquipo, getAuditoriaEnCursoByEquipoId } from "@/lib/data"
import { eliminar, guardar, NasError, NasRutaInvalida, rutaFotoEquipo, urlLectura } from "@/lib/nas-storage"
import { isEmpresaAllowedForRequest } from "@/lib/db"
import { userCanWrite, userCanAudit } from "@/lib/auth-roles"
import { apiError } from "@/lib/api-error"

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: equipoIdParam } = await params
  const found = await findEquipoInAllBases(equipoIdParam)
  if (!found) {
    return NextResponse.json({ error: "Equipo no encontrado" }, { status: 404 })
  }
  const { equipo, pool, empresaId } = found
  if (!(await isEmpresaAllowedForRequest(empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }
  const canWrite = await userCanWrite()
  if (!canWrite) {
    const canAudit = await userCanAudit()
    const enCurso = canAudit ? await getAuditoriaEnCursoByEquipoId(pool, equipo.id) : null
    if (!enCurso) {
      return NextResponse.json({ error: "No tienes permisos para subir fotos" }, { status: 403 })
    }
  }

  const contentType = request.headers.get("content-type") ?? ""
  let url: string
  let fecha_foto: string
  let descripcion: string | null = null
  let subidaAlNas = false

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const fecha = formData.get("fecha_foto")
    const desc = formData.get("descripcion")
    if (!file || file.size === 0) {
      return NextResponse.json({ error: "Falta el archivo de imagen" }, { status: 400 })
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Solo se permiten imágenes (JPG, PNG, WebP, etc.)" }, { status: 400 })
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "La imagen no puede superar 10 MB" }, { status: 400 })
    }
    if (!fecha || typeof fecha !== "string") {
      return NextResponse.json({ error: "fecha_foto es requerido" }, { status: 400 })
    }
    fecha_foto = fecha
    descripcion = typeof desc === "string" && desc.trim() ? desc.trim() : null

    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : ".jpg"
    const archivo = `${Date.now()}-${sanitizeFileName(file.name) || "foto"}${ext}`
    let ruta: string
    try {
      ruta = rutaFotoEquipo(empresaId, equipo.color_center_id, equipo.id, archivo)
      url = await guardar(ruta, Buffer.from(await file.arrayBuffer()), file.type)
      subidaAlNas = true
    } catch (err) {
      if (err instanceof NasRutaInvalida) {
        return NextResponse.json({ error: "No se pudo guardar la imagen" }, { status: 400 })
      }
      if (err instanceof NasError) {
        return NextResponse.json({ error: "Almacenamiento de archivos no disponible." }, { status: 503 })
      }
      return apiError(err, "No se pudo subir la imagen", 503)
    }
  } else {
    let body: { url: string; fecha_foto: string; descripcion?: string | null };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
    }
    const { url: bodyUrl, fecha_foto: bodyFecha, descripcion: bodyDesc = null } = body;
    if (!bodyUrl || typeof bodyUrl !== "string" || !bodyUrl.trim()) {
      return NextResponse.json({ error: "url es requerido" }, { status: 400 });
    }
    if (!bodyFecha || typeof bodyFecha !== "string") {
      return NextResponse.json({ error: "fecha_foto es requerido" }, { status: 400 });
    }
    url = bodyUrl.trim();
    fecha_foto = bodyFecha;
    descripcion = bodyDesc?.trim() || null;
  }

  let foto
  try {
    foto = await crearFotoEquipo(pool, {
      equipo_id: equipo.id,
      url,
      fecha_foto,
      descripcion,
    })
  } catch (err) {
    if (subidaAlNas) await eliminar(url).catch(() => {})
    return apiError(err, "Error al guardar la foto", 400)
  }
  try {
    return NextResponse.json({ foto: { ...foto, url: urlLectura(foto.url) } })
  } catch (err) {
    return apiError(err, "Almacenamiento de archivos no disponible.", 503)
  }
}
