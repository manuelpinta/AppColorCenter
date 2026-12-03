import type { ResultadoAuditoriaItem, SemaforoAuditoria, SemaforoCierre } from "@/lib/types"

/** Lo que se lee en pantalla. En base sigue Completa, Diferencias y Seguimiento. */
export const SEMAFORO_ETIQUETA: Record<SemaforoAuditoria, string> = {
  Pendiente: "En curso",
  Completa: "Verde",
  Diferencias: "Amarillo",
  Seguimiento: "Rojo",
}

export type ItemParaSemaforo = {
  resultado: ResultadoAuditoriaItem
  datos_correctos: boolean | null
  incidencia_id: string | null
}

/**
 * Resultado al cerrar la auditoría.
 * Verde Completa: todo encontrado, datos correctos, sin incidencia y sin equipo físico sin registrar.
 * Amarillo Diferencias: hay datos distintos y nada de lo rojo.
 * Rojo Seguimiento: falta un equipo, queda alguno sin revisar, hay incidencia,
 * hay un equipo físico que no está en el sistema, o todos los equipos traen diferencias de datos.
 */
export function calcularSemaforoCierre(input: {
  items: ItemParaSemaforo[]
  encontradosPendientes: number
}): SemaforoCierre {
  const { items, encontradosPendientes } = input
  const hayNoEncontrado = items.some((item) => item.resultado === "No encontrado")
  const haySinRevisar = items.some((item) => item.resultado === "Pendiente")
  const hayIncidencia = items.some((item) => item.incidencia_id != null && item.incidencia_id !== "")
  const haySinRegistrar = encontradosPendientes > 0
  const todosConDiferencia = items.length > 0 && items.every((item) => item.datos_correctos === false)
  const algunaDiferencia = items.some((item) => item.datos_correctos === false)

  if (hayNoEncontrado || haySinRevisar || hayIncidencia || haySinRegistrar || todosConDiferencia) {
    return "Seguimiento"
  }
  if (algunaDiferencia) return "Diferencias"
  return "Completa"
}
