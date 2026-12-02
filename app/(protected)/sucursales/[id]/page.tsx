import { notFound } from "next/navigation"
import {
  getSucursalByCompositeId,
  getEquiposBySucursal,
  getIncidenciasBySucursalId,
  getEmpresaById,
  getAuditoriasBySucursalId,
} from "@/lib/data"
import { ColorCenterDetail } from "@/components/color-center-detail"
import type { EquipoWithEmpresa } from "@/lib/data"
import { userCanEditNormatividadFields, userCanViewAuditorias, userCanWrite } from "@/lib/auth-roles"

export default async function ColorCenterDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [canWrite, showLeasingInfo, showAuditoria] = await Promise.all([
    userCanWrite(),
    userCanEditNormatividadFields(),
    userCanViewAuditorias(),
  ])
  const found = await getSucursalByCompositeId(id)
  if (!found) notFound()
  const { colorCenter, pool, empresaId } = found

  const [equiposRaw, incidencias, empresa, auditoriasSucursal] = await Promise.all([
    getEquiposBySucursal(pool, colorCenter.id),
    getIncidenciasBySucursalId(pool, colorCenter.id),
    getEmpresaById(empresaId),
    showAuditoria ? getAuditoriasBySucursalId(pool, colorCenter.id) : Promise.resolve([]),
  ])
  const ultimaAuditoriaSucursal = auditoriasSucursal[0]
    ? {
        compositeId: `${empresaId}-${auditoriasSucursal[0].id}`,
        estado: auditoriasSucursal[0].estado,
        fecha_inicio: auditoriasSucursal[0].fecha_inicio,
        fecha_cierre: auditoriasSucursal[0].fecha_cierre,
        revisados: auditoriasSucursal[0].revisados,
        total_items: auditoriasSucursal[0].total_items,
        auditor_nombre: auditoriasSucursal[0].auditor_nombre,
      }
    : null
  const equipos: EquipoWithEmpresa[] = equiposRaw.map((e) => ({
    ...e,
    id: `${empresaId}-${e.id}`,
    empresa_id: empresaId,
  }))
  const compositeSucursalId = `${empresaId}-${colorCenter.id}`

  return (
    <div className="pb-20 lg:pb-0">
      <ColorCenterDetail
        colorCenter={colorCenter}
        equipos={equipos}
        empresa={empresa ?? undefined}
        incidencias={incidencias}
        sucursalIdForLinks={compositeSucursalId}
        canWrite={canWrite}
        showLeasingInfo={showLeasingInfo}
        showAuditoria={showAuditoria}
        ultimaAuditoria={ultimaAuditoriaSucursal}
      />
    </div>
  )
}
