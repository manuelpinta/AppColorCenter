import { NextRequest, NextResponse } from "next/server"
import { userCanWrite } from "@/lib/auth-roles"
import { isEmpresaAllowedForRequest } from "@/lib/db"
import {
  crearFotoMantenimiento,
  findMantenimientoInAllBases,
} from "@/lib/data"
import { eliminar, guardar, NasError, NasRutaInvalida, rutaFotoMantenimiento, urlLectura } from "@/lib/nas-storage"
import { apiError } from "@/lib/api-error"

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await userCanWrite())) {
    return NextResponse.json({ error: "No tienes permisos para subir fotos" }, { status: 403 })
  }
  const { id } = await params
  const found = await findMantenimientoInAllBases(id)
  if (!found) {
    return NextResponse.json({ error: "Mantenimiento no encontrado" }, { status: 404 })
  }
  if (!(await isEmpresaAllowedForRequest(found.empresaId))) {
    return NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 })
  }

  const contentType = request.headers.get("content-type") ?? ""
  let url: string
  let fecha_foto: string
  let descripcion: string | null = null
  let es_hoja_servicio = false
  let subidaAlNas = false

  const parseEsHojaServicio = (value: FormDataEntryValue | string | boolean | undefined | null): boolean => {
    if (value === true || value === "true" || value === "1") return true
    return false
  }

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
    es_hoja_servicio = parseEsHojaServicio(formData.get("es_hoja_servicio"))

    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : ".jpg"
    const archivo = `${Date.now()}-${sanitizeFileName(file.name) || "foto"}${ext}`
    try {
      const ruta = rutaFotoMantenimiento(found.empresaId, found.mantenimiento.equipo_id, found.mantenimiento.id, archivo)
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
    let body: { url: string; fecha_foto: string; descripcion?: string | null; es_hoja_servicio?: boolean }
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 })
    }
    if (!body.url?.trim()) {
      return NextResponse.json({ error: "url es requerido" }, { status: 400 })
    }
    if (!body.fecha_foto) {
      return NextResponse.json({ error: "fecha_foto es requerido" }, { status: 400 })
    }
    url = body.url.trim()
    fecha_foto = body.fecha_foto
    descripcion = body.descripcion?.trim() || null
    es_hoja_servicio = parseEsHojaServicio(body.es_hoja_servicio)
  }

  let foto
  try {
    foto = await crearFotoMantenimiento(found.pool, {
      mantenimiento_id: found.mantenimiento.id,
      url,
      fecha_foto,
      descripcion,
      es_hoja_servicio: es_hoja_servicio || undefined,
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
