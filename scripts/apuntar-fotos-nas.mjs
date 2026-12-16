import mysql from "mysql2/promise"
import { leer, urlLectura } from "../lib/nas-storage.ts"

const MARCA = "/storage/v1/object/public/equipo-fotos/"

function ruta(url) {
  const i = new URL(url).pathname.indexOf(MARCA)
  if (i === -1) return null
  const resto = decodeURIComponent(new URL(url).pathname.slice(i + MARCA.length))
  if (!resto || resto.split("/").some((s) => s === "" || s === "." || s === "..")) return null
  const completa = `equipo-fotos/${resto}`
  if (completa.length > 500) return null
  return completa
}

for (const key of ["PINTACOMEX", "GALLCO", "BELICE", "SALVADOR", "HONDURAS"]) {
  const conn = await mysql.createConnection(
    process.env[`COLORCENTER_DB_URL_${key}`].replace(/^mysql\+pymysql:\/\//, "mysql://")
  )
  for (const tabla of ["equipo_fotos", "mantenimiento_fotos"]) {
    const [rows] = await conn.query(`SELECT id, url FROM ${tabla} WHERE url LIKE ?`, ["%supabase.co%"])
    let cambiadas = 0
    for (const r of rows) {
      const nueva = ruta(r.url)
      if (!nueva) {
        console.log("SIN RUTA", key, tabla, r.id)
        continue
      }
      const [res] = await conn.query(`UPDATE ${tabla} SET url = ? WHERE id = ? AND url = ?`, [nueva, r.id, r.url])
      cambiadas += res.affectedRows
    }
    const [[q]] = await conn.query(`SELECT COUNT(*) n FROM ${tabla} WHERE url LIKE ?`, ["%supabase.co%"])
    console.log(`${key}.${tabla} actualizadas ${cambiadas} supabase restantes ${q.n}`)
  }
  const [[ej]] = await conn.query("SELECT url FROM equipo_fotos WHERE url LIKE 'equipo-fotos/%' LIMIT 1")
  const enlace = urlLectura(ej.url)
  const buf = await leer(ej.url)
  console.log(key, "muestra", ej.url, "bytes", buf.length, "enlace nas", enlace.startsWith("/api/archivos/nas/"))
  await conn.end()
}
