/**
 * Cache en memoria para listados "all bases" (sucursales, equipos).
 * Evita repetir las N consultas por empresa al navegar entre Equipos / Sucursales / Dashboard.
 * La cache es del proceso (compartida entre usuarios): la llave debe incluir las empresas
 * permitidas del request para que un usuario nunca reciba datos de empresas ajenas.
 */
const TTL_MS = Number(process.env.ALL_BASES_CACHE_TTL_MS) || 60_000

type Loaded = { data: unknown; shouldCache: boolean }
type CacheState = {
  store: Map<string, { data: unknown; expires: number }>
  inFlight: Map<string, Promise<Loaded>>
}

/**
 * En globalThis: Next puede cargar este módulo por separado para páginas y rutas API; con una copia en cada lado,
 * invalidar desde la API no limpiaría lo que muestran las páginas.
 */
const globalForCache = globalThis as typeof globalThis & { __allBasesCache?: CacheState }
const { store, inFlight } = (globalForCache.__allBasesCache ??= { store: new Map(), inFlight: new Map() })

/** Llave de cache para un listado limitado a un conjunto de empresas. */
export function cacheKeyForEmpresas(baseKey: string, empresaIds: readonly string[]): string {
  return `${baseKey}:${[...empresaIds].sort().join(",")}`
}

export async function getCached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  return getCachedIf(key, async () => ({ data: await fn(), shouldCache: true }))
}

/** Como getCached, pero solo guarda en cache si fn devuelve shouldCache: true (p. ej. cuando no hubo timeout por empresa). */
export async function getCachedIf<T>(
  key: string,
  fn: () => Promise<{ data: T; shouldCache: boolean }>
): Promise<T> {
  const hit = store.get(key)
  if (hit && hit.expires > Date.now()) return hit.data as T

  // Peticiones simultáneas comparten la misma carga en lugar de repetir las consultas.
  const pending = inFlight.get(key)
  if (pending) return (await pending).data as T

  const load: Promise<Loaded> = fn()
  inFlight.set(key, load)
  try {
    const { data, shouldCache } = await load
    // Si se invalidó durante la carga, el dato puede ser anterior al cambio: no se guarda.
    if (shouldCache && inFlight.get(key) === load) store.set(key, { data, expires: Date.now() + TTL_MS })
    return data as T
  } finally {
    if (inFlight.get(key) === load) inFlight.delete(key)
  }
}

/** Invalida un listado (todas sus variantes por empresas), p. ej. tras crear/editar un registro. */
export function invalidateCachedList(baseKey: string) {
  for (const map of [store, inFlight]) {
    for (const key of map.keys()) {
      if (key === baseKey || key.startsWith(`${baseKey}:`)) map.delete(key)
    }
  }
}
