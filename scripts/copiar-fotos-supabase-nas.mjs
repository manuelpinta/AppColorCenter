/**
 * Copia las fotos de equipo de Supabase al Synology con la misma ruta del bucket:
 *   {SYNO_WEBDAV_ROOT}/equipo-fotos/{PINTA|GALLCO|...}/SUC{n}/{equipoId}/{archivo}
 * Toma la lista de equipo_fotos.url en MySQL (la anon key no puede listar el bucket).
 * No modifica MySQL. Si el archivo ya existe en el NAS con el mismo tamaño, lo salta.
 *
 * Uso: node --env-file=.env scripts/copiar-fotos-supabase-nas.mjs PINTACOMEX GALLCO [--dry-run]
 */
import https from "node:https"
import mysql from "mysql2/promise"
import { createClient } from "webdav"

const BUCKET = "equipo-fotos"
const CONCURRENCIA = 4
const REINTENTOS = 3

const args = process.argv.slice(2)
const dryRun = args.includes("--dry-run")
const empresas = args.filter((a) => !a.startsWith("--"))
if (empresas.length === 0) {
  console.error("Indica las empresas: PINTACOMEX GALLCO")
  process.exit(1)
}

const root = (process.env.SYNO_WEBDAV_ROOT || "/Sistema de Tickets/Color Center").replace(/\/$/, "")
const nas = createClient(
  process.env.SYNO_WEBDAV_URL.replace(/\/$/, "") + root.split("/").map(encodeURIComponent).join("/"),
  {
    username: process.env.SYNO_WEBDAV_USER,
    password: process.env.SYNO_WEBDAV_PASS,
    httpsAgent: new https.Agent({ rejectUnauthorized: process.env.SYNO_WEBDAV_VERIFY === "true", keepAlive: true }),
  }
)

function rutaEnBucket(url) {
  const marca = `/storage/v1/object/public/${BUCKET}/`
  const { pathname } = new URL(url)
  const i = pathname.indexOf(marca)
  if (i === -1) return null
  const ruta = decodeURIComponent(pathname.slice(i + marca.length))
  if (ruta.split("/").some((s) => s === "" || s === "." || s === "..")) return null
  return ruta
}

const carpetas = new Map()
async function crearCarpeta(carpeta) {
  const padre = carpeta.slice(0, carpeta.lastIndexOf("/"))
  if (padre) await asegurarCarpeta(padre)
  if (await nas.exists(carpeta)) return
  try {
    await nas.createDirectory(carpeta)
  } catch (e) {
    if (e.status !== 405) throw e
  }
}
/** Una sola creación por carpeta aunque varios trabajadores la pidan a la vez. */
function asegurarCarpeta(carpeta) {
  if (!carpetas.has(carpeta)) {
    const p = crearCarpeta(carpeta)
    carpetas.set(carpeta, p)
    p.catch(() => carpetas.delete(carpeta))
  }
  return carpetas.get(carpeta)
}

async function tamañoEnNas(ruta) {
  try {
    const st = await nas.stat(ruta)
    return st.size
  } catch (e) {
    if (e.status === 404) return null
    throw e
  }
}

async function copiar(url, ruta) {
  const destino = `/${BUCKET}/${ruta}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Supabase ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())

  const existente = await tamañoEnNas(destino)
  if (existente === buf.length) return "existente"
  if (dryRun) return "copiaría"

  await asegurarCarpeta(destino.slice(0, destino.lastIndexOf("/")))
  await nas.putFileContents(destino, buf, {
    overwrite: true,
    contentLength: buf.length,
    headers: { "Content-Type": res.headers.get("content-type") ?? "application/octet-stream" },
  })
  const subido = await tamañoEnNas(destino)
  if (subido !== buf.length) throw new Error(`tamaño en NAS ${subido} != ${buf.length}`)
  return "copiada"
}

async function conReintentos(fn) {
  let ultimo
  for (let i = 1; i <= REINTENTOS; i++) {
    try {
      return await fn()
    } catch (e) {
      ultimo = e
      await new Promise((r) => setTimeout(r, 1000 * i))
    }
  }
  throw ultimo
}

const fallos = []
for (const key of empresas) {
  const dbUrl = process.env[`COLORCENTER_DB_URL_${key}`]
  if (!dbUrl) {
    console.error(`Falta COLORCENTER_DB_URL_${key}`)
    process.exit(1)
  }
  const conn = await mysql.createConnection(dbUrl.replace(/^mysql\+pymysql:\/\//, "mysql://"))
  const [rows] = await conn.query("SELECT id, url FROM equipo_fotos WHERE url LIKE '%supabase.co%' ORDER BY id")
  await conn.end()

  const tareas = []
  for (const r of rows) {
    const ruta = rutaEnBucket(r.url)
    if (ruta) tareas.push({ id: r.id, url: r.url, ruta })
    else fallos.push({ empresa: key, id: r.id, url: r.url, error: "URL fuera del bucket" })
  }

  const conteo = { copiada: 0, existente: 0, copiaría: 0, error: 0 }
  let siguiente = 0
  async function trabajador() {
    while (siguiente < tareas.length) {
      const t = tareas[siguiente++]
      try {
        conteo[await conReintentos(() => copiar(t.url, t.ruta))]++
      } catch (e) {
        conteo.error++
        fallos.push({ empresa: key, id: t.id, url: t.url, error: e.message })
      }
      const hechos = conteo.copiada + conteo.existente + conteo.copiaría + conteo.error
      if (hechos % 50 === 0 || hechos === tareas.length) {
        console.log(`${key}: ${hechos}/${tareas.length}`, JSON.stringify(conteo))
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCIA }, trabajador))
  console.log(`${key} terminado:`, JSON.stringify(conteo))
}

if (fallos.length) {
  console.log(`\n${fallos.length} fallos:`)
  for (const f of fallos) console.log(`  ${f.empresa} #${f.id} ${f.error} ${f.url}`)
  process.exitCode = 1
}
