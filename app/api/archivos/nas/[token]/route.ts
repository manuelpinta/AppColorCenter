import { NextResponse } from "next/server"
import {
  leer,
  leerEnlace,
  NasEnlaceInvalido,
  NasError,
  NasNoEncontrado,
  NasRutaInvalida,
  tipoContenido,
} from "@/lib/nas-storage"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function nombreDescarga(ruta: string): string {
  const nombre = ruta.split("/").pop() || "archivo"
  const limpio = [...nombre].filter((c) => c.charCodeAt(0) >= 32 && c !== '"' && c !== "\\" && c !== "/").join("").slice(0, 150)
  return limpio || "archivo"
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  let ruta: string
  try {
    ruta = leerEnlace(token)
  } catch (err) {
    if (err instanceof NasEnlaceInvalido || err instanceof NasRutaInvalida) {
      console.info("Enlace NAS rechazado", token.slice(0, 8))
      return NextResponse.json({ error: "Enlace inválido o vencido." }, { status: 403 })
    }
    return NextResponse.json({ error: "Almacenamiento de archivos no disponible." }, { status: 503 })
  }

  try {
    const contenido = await leer(ruta)
    const nombre = nombreDescarga(ruta)
    return new NextResponse(new Uint8Array(contenido), {
      status: 200,
      headers: {
        "Content-Type": tipoContenido(ruta),
        "Content-Disposition": `inline; filename="${nombre}"`,
        "Cache-Control": "private, max-age=300",
      },
    })
  } catch (err) {
    if (err instanceof NasNoEncontrado) {
      return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 })
    }
    if (err instanceof NasError) {
      console.warn("NAS no disponible al leer", ruta)
      return NextResponse.json({ error: "Almacenamiento de archivos no disponible." }, { status: 503 })
    }
    console.warn("NAS no disponible al leer", ruta)
    return NextResponse.json({ error: "Almacenamiento de archivos no disponible." }, { status: 503 })
  }
}
