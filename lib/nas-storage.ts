import { createHmac, timingSafeEqual } from "node:crypto"
import https from "node:https"
import { createClient, type WebDAVClient } from "webdav"

const CARPETAS_RAIZ = new Set(["Equipos", "Mantenimientos", "equipo-fotos"])
const MARCA_BUCKET = "/storage/v1/object/public/equipo-fotos/"
const CARPETA_POR_EMPRESA: Record<string, string> = {
  "emp-1": "Pintacomex",
  PINTA: "Pintacomex",
  "emp-2": "Gallco",
  GALLCO: "Gallco",
  "emp-3": "Belice",
  BELICE: "Belice",
  "emp-4": "Salvador",
  SALVADOR: "Salvador",
  "emp-5": "Honduras",
  HONDURAS: "Honduras",
}
const ENLACE_PREFIJO = "/api/archivos/nas/"
const TZ = "America/Mexico_City"
const TIPOS: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
}

export class NasError extends Error {
  codigo?: number
  constructor(mensaje: string, codigo?: number) {
    super(mensaje)
    this.name = "NasError"
    this.codigo = codigo
  }
}

export class NasNoConfigurado extends NasError {
  constructor(mensaje = "Almacenamiento de archivos no disponible.") {
    super(mensaje)
    this.name = "NasNoConfigurado"
  }
}

export class NasNoEncontrado extends NasError {
  constructor(ruta: string) {
    super(ruta, 404)
    this.name = "NasNoEncontrado"
  }
}

export class NasRutaInvalida extends Error {
  constructor(mensaje = "Ruta de archivo no válida.") {
    super(mensaje)
    this.name = "NasRutaInvalida"
  }
}

export class NasEnlaceInvalido extends Error {
  constructor(mensaje = "Enlace inválido o vencido.") {
    super(mensaje)
    this.name = "NasEnlaceInvalido"
  }
}

type ConfigNas = {
  url: string
  user: string
  pass: string
  root: string
  verify: boolean
}

function configNas(): ConfigNas {
  const url = process.env.SYNO_WEBDAV_URL?.trim() ?? ""
  const user = process.env.SYNO_WEBDAV_USER?.trim() ?? ""
  const pass = process.env.SYNO_WEBDAV_PASS ?? ""
  if (!url || !user || !pass) {
    throw new NasNoConfigurado()
  }
  return {
    url: url.replace(/\/$/, ""),
    user,
    pass,
    root: (process.env.SYNO_WEBDAV_ROOT?.trim() || "/Sistema de Tickets/Color Center").replace(/\/$/, ""),
    verify: process.env.SYNO_WEBDAV_VERIFY === "true",
  }
}

function llave(): Buffer {
  const secreto = process.env.SYNO_ENLACE_SECRET?.trim() ?? ""
  if (!secreto) throw new NasNoConfigurado()
  return Buffer.from(secreto, "utf8")
}

export function validarSegmento(segmento: string): string {
  if (!segmento || segmento === "." || segmento === "..") {
    throw new NasRutaInvalida()
  }
  if (segmento.includes("/") || segmento.includes("\\") || [...segmento].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) {
    throw new NasRutaInvalida()
  }
  return segmento
}

export function limpiarRuta(ruta: string): string {
  const segmentos = ruta.split("/").filter((s) => s.length > 0).map(validarSegmento)
  if (segmentos.length === 0 || !CARPETAS_RAIZ.has(segmentos[0])) {
    throw new NasRutaInvalida()
  }
  return segmentos.join("/")
}

export function carpetaEmpresa(codigo: string): string {
  const carpeta = CARPETA_POR_EMPRESA[(codigo || "").trim()] ?? CARPETA_POR_EMPRESA[(codigo || "").trim().toUpperCase()]
  if (!carpeta) throw new NasRutaInvalida()
  return carpeta
}

export function carpetaMes(fecha = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(fecha)
  const anio = partes.find((p) => p.type === "year")?.value
  const mes = partes.find((p) => p.type === "month")?.value
  if (!anio || !mes) throw new NasRutaInvalida()
  return `${anio}-${mes}`
}

export function tipoContenido(nombre: string): string {
  const punto = nombre.lastIndexOf(".")
  const ext = punto >= 0 ? nombre.slice(punto).toLowerCase() : ""
  return TIPOS[ext] ?? "application/octet-stream"
}

function b64url(datos: Buffer | string): string {
  return Buffer.from(datos).toString("base64url")
}

function unb64url(texto: string): Buffer {
  return Buffer.from(texto, "base64url")
}

function firmar(cuerpo: string): string {
  return b64url(createHmac("sha256", llave()).update(cuerpo, "utf8").digest())
}

export function enlaceLectura(ruta: string, minutos = 60): string {
  if (minutos <= 0) throw new NasRutaInvalida()
  const carga = JSON.stringify({ r: limpiarRuta(ruta), e: Math.floor(Date.now() / 1000) + minutos * 60 })
  const cuerpo = b64url(carga)
  return `${ENLACE_PREFIJO}${cuerpo}.${firmar(cuerpo)}`
}

export function leerEnlace(token: string): string {
  const punto = token.lastIndexOf(".")
  if (punto <= 0) throw new NasEnlaceInvalido()
  const cuerpo = token.slice(0, punto)
  const firma = token.slice(punto + 1)
  const esperada = firmar(cuerpo)
  const a = Buffer.from(firma)
  const b = Buffer.from(esperada)
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new NasEnlaceInvalido()
  let carga: { r?: unknown; e?: unknown }
  try {
    carga = JSON.parse(unb64url(cuerpo).toString("utf8")) as { r?: unknown; e?: unknown }
  } catch {
    throw new NasEnlaceInvalido()
  }
  if (typeof carga.r !== "string" || typeof carga.e !== "number" || carga.e < Date.now() / 1000) {
    throw new NasEnlaceInvalido()
  }
  return limpiarRuta(carga.r)
}

/** Ruta en el NAS de una URL pública del bucket equipo-fotos. Null si no es de ese bucket. */
export function rutaNasDeUrl(valor: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(valor)
  } catch {
    return null
  }
  const i = parsed.pathname.indexOf(MARCA_BUCKET)
  if (i === -1) return null
  let resto: string
  try {
    resto = decodeURIComponent(parsed.pathname.slice(i + MARCA_BUCKET.length))
  } catch {
    return null
  }
  if (!resto || resto.split("/").some((s) => s === "" || s === "." || s === "..")) return null
  return `equipo-fotos/${resto}`
}

export function urlLectura(valor: string | null | undefined, minutos = 60): string | null {
  if (!valor) return null
  const bajo = valor.toLowerCase()
  if (bajo.startsWith("http://") || bajo.startsWith("https://")) {
    const ruta = rutaNasDeUrl(valor)
    if (!ruta) return valor
    return enlaceLectura(ruta, minutos)
  }
  return enlaceLectura(valor, minutos)
}

export function rutaFotoEquipo(
  empresaId: string,
  sucursalId: string | number,
  equipoId: string | number,
  archivo: string
): string {
  return limpiarRuta(
    `Equipos/${carpetaEmpresa(empresaId)}/${carpetaMes()}/SUC${validarSegmento(String(sucursalId))}/${validarSegmento(String(equipoId))}/${validarSegmento(archivo)}`
  )
}

export function rutaFotoMantenimiento(
  empresaId: string,
  equipoId: string | number,
  mantenimientoId: string | number,
  archivo: string
): string {
  return limpiarRuta(
    `Mantenimientos/${carpetaEmpresa(empresaId)}/${carpetaMes()}/${validarSegmento(String(equipoId))}/${validarSegmento(String(mantenimientoId))}/${validarSegmento(archivo)}`
  )
}

let cliente: WebDAVClient | null = null

function codigoEstado(err: unknown): number | undefined {
  if (typeof err === "object" && err && "status" in err && typeof (err as { status: unknown }).status === "number") {
    return (err as { status: number }).status
  }
  return undefined
}

function getCliente(): WebDAVClient {
  if (cliente) return cliente
  const s = configNas()
  const raiz = s.root
    .split("/")
    .filter(Boolean)
    .map((parte) => encodeURIComponent(parte))
    .join("/")
  cliente = createClient(`${s.url}/${raiz}`, {
    username: s.user,
    password: s.pass,
    httpsAgent: s.verify ? undefined : new https.Agent({ rejectUnauthorized: false }),
  })
  return cliente
}

async function asegurarCarpetas(ruta: string): Promise<void> {
  const segmentos = ruta.split("/")
  const padre = segmentos.slice(0, -1).join("/")
  if (!padre) return
  try {
    await getCliente().createDirectory(padre, { recursive: true })
  } catch (err) {
    const codigo = codigoEstado(err)
    if (codigo === 405 || codigo === 409) return
    console.warn("NAS no pudo crear la carpeta", padre, codigo ?? "sin-codigo")
    throw new NasError("No se pudo crear la carpeta en el NAS.", codigo)
  }
}

export async function guardar(ruta: string, contenido: Buffer, contentType?: string): Promise<string> {
  const limpia = limpiarRuta(ruta)
  if (!limpia.includes("/")) throw new NasRutaInvalida()
  await asegurarCarpetas(limpia)
  const tipo = (contentType || tipoContenido(limpia)).replace(/[\r\n]/g, "")
  try {
    await getCliente().putFileContents(limpia, contenido, {
      overwrite: true,
      contentLength: contenido.length,
      headers: { "Content-Type": tipo },
    })
  } catch (err) {
    const codigo = codigoEstado(err)
    console.warn("NAS no guardó", limpia, codigo ?? "sin-codigo")
    if (codigo === 404) throw new NasNoEncontrado(limpia)
    throw new NasError("El NAS no respondió.", codigo)
  }
  return limpia
}

export async function leer(ruta: string): Promise<Buffer> {
  const limpia = limpiarRuta(ruta)
  try {
    const datos = await getCliente().getFileContents(limpia, { format: "binary" })
    if (Buffer.isBuffer(datos)) return datos
    if (datos instanceof Uint8Array) return Buffer.from(datos)
    if (typeof datos === "string") return Buffer.from(datos)
    throw new NasError("El NAS no respondió.")
  } catch (err) {
    const codigo = codigoEstado(err)
    if (codigo === 404) throw new NasNoEncontrado(limpia)
    console.warn("NAS no leyó", limpia, codigo ?? "sin-codigo")
    throw new NasError("El NAS no respondió.", codigo)
  }
}

export async function eliminar(ruta: string): Promise<void> {
  const limpia = limpiarRuta(ruta)
  try {
    await getCliente().deleteFile(limpia)
  } catch (err) {
    const codigo = codigoEstado(err)
    if (codigo === 404) return
    console.warn("NAS no borró", limpia, codigo ?? "sin-codigo")
    throw new NasError("El NAS no respondió.", codigo)
  }
}

export function esUrlExterna(valor: string): boolean {
  const bajo = valor.toLowerCase()
  return bajo.startsWith("http://") || bajo.startsWith("https://")
}
