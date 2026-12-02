import { NextResponse } from "next/server"
import type { Pool } from "mysql2/promise"
import { auth0 } from "@/lib/auth0"
import { getPool, isEmpresaAllowedForRequest, type EmpresaId } from "@/lib/db"
import { findAuditoriaInAllBases, getOrCreateUsuarioFromAuth0 } from "@/lib/data"
import type { Auditoria } from "@/lib/types"
import { readUrlId } from "@/lib/api-schemas"

type Fail = { ok: false; response: NextResponse }

/** usuarios.id local del usuario de la sesión (lo crea si no existe); null sin sesión. */
export async function getSessionUsuarioId(pool: Pool): Promise<number | null> {
  const session = await auth0.getSession()
  if (!session?.user) return null
  return getOrCreateUsuarioFromAuth0(pool, {
    sub: session.user.sub ?? null,
    name: session.user.name ?? null,
    email: session.user.email ?? null,
  })
}

/** Auditoría de la URL (`emp-X-n` o numérico), comprobando acceso a la empresa. */
export async function loadAuditoriaForRequest(
  rawId: string
): Promise<{ ok: true; auditoria: Auditoria; pool: Pool; empresaId: EmpresaId } | Fail> {
  const urlId = readUrlId(rawId, "recurso")
  if (!urlId.ok) return urlId
  const found = await findAuditoriaInAllBases(rawId)
  if (!found) {
    return { ok: false, response: NextResponse.json({ error: "Auditoría no encontrada" }, { status: 404 }) }
  }
  if (!(await isEmpresaAllowedForRequest(found.empresaId))) {
    return { ok: false, response: NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 }) }
  }
  return { ok: true, ...found }
}

/** Id compuesto obligatorio (`emp-X-n`) para recursos sin búsqueda en todas las bases (ajustes, encontrados). */
export async function resolveCompositeIdForRequest(
  rawId: string
): Promise<{ ok: true; empresaId: EmpresaId; numericId: string; pool: Pool } | Fail> {
  const urlId = readUrlId(rawId, "recurso")
  if (!urlId.ok) return urlId
  const empresaId = urlId.parsed.empresaId
  if (!empresaId) {
    return { ok: false, response: NextResponse.json({ error: "Use id compuesto (emp-X-n)" }, { status: 400 }) }
  }
  if (!(await isEmpresaAllowedForRequest(empresaId))) {
    return { ok: false, response: NextResponse.json({ error: "No tienes acceso a esta empresa" }, { status: 403 }) }
  }
  return { ok: true, empresaId, numericId: urlId.numericId, pool: await getPool(empresaId) }
}

export function forbidden(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 })
}
