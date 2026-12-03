import { SEMAFORO_ETIQUETA } from "@/lib/auditoria-semaforo"
import { getAuditoriasSeguimientoAllBases, getPendientesSeguimientoAllBases } from "@/lib/data/auditorias"
import type { AuditoriaWithEmpresa, AvisoAuditoriaWithEmpresa, AvisoEquipoPendiente } from "@/lib/types"

const ORDEN_MOTIVO = ["No encontrado", "Sin revisar", "Con incidencia", "Datos distintos", "Sin registrar"]

function detalle(auditoria: AuditoriaWithEmpresa): string | null {
  const sinRevisar = auditoria.total_items - auditoria.revisados
  const partes = [
    sinRevisar > 0 ? `${sinRevisar} sin revisar` : null,
    auditoria.no_encontrados > 0 ? `${auditoria.no_encontrados} no encontrados` : null,
    auditoria.encontrados_pendientes > 0 ? `${auditoria.encontrados_pendientes} sin registrar` : null,
    auditoria.ajustes_pendientes > 0 ? `${auditoria.ajustes_pendientes} con datos por corregir` : null,
  ].filter((parte): parte is string => parte != null)
  return partes.length > 0 ? partes.join(", ") : null
}

function equiposDelAviso(
  auditoriaId: string,
  pendientes: Awaited<ReturnType<typeof getPendientesSeguimientoAllBases>>
): AvisoEquipoPendiente[] {
  return pendientes
    .filter((pendiente) => pendiente.auditoria_id === auditoriaId)
    .map((pendiente) => ({
      equipo_id: pendiente.equipo_id,
      etiqueta: pendiente.etiqueta,
      motivo: pendiente.motivo,
    }))
    .sort((a, b) => ORDEN_MOTIVO.indexOf(a.motivo) - ORDEN_MOTIVO.indexOf(b.motivo) || a.etiqueta.localeCompare(b.etiqueta, "es"))
}

/** Cierres que no quedaron verdes. Sale de auditorias.semaforo. */
export async function getAvisosAbiertosAllBases(): Promise<AvisoAuditoriaWithEmpresa[]> {
  const [auditorias, pendientes] = await Promise.all([
    getAuditoriasSeguimientoAllBases(),
    getPendientesSeguimientoAllBases(),
  ])
  return auditorias.flatMap((auditoria) => {
    if (auditoria.semaforo !== "Diferencias" && auditoria.semaforo !== "Seguimiento") return []
    return [
      {
        id: auditoria.id,
        empresa_id: auditoria.empresa_id,
        auditoria_id: auditoria.id,
        sucursal_nombre: auditoria.sucursal_nombre ?? null,
        semaforo: auditoria.semaforo,
        titulo: `${SEMAFORO_ETIQUETA[auditoria.semaforo]}: ${auditoria.sucursal_nombre ?? "sucursal"}`,
        detalle: detalle(auditoria),
        created_at: auditoria.fecha_cierre ?? auditoria.updated_at,
        equipos: equiposDelAviso(auditoria.id, pendientes),
      },
    ]
  })
}
