import { notFound } from "next/navigation"
import {
  findAuditoriaInAllBases,
  getAuditoriaDetalle,
  auditoriaDetalleWithEmpresa,
  getSucursalesByEmpresaConCerradas,
  getEquiposBySucursal,
  buildEquipoCompositeId,
} from "@/lib/data"
import { requireViewAuditorias, userCanAudit, userCanViewAuditorias, userCanWrite } from "@/lib/auth-roles"
import { AuditoriaChecklist } from "@/components/auditoria-checklist"
import { getRubrosPorEquipoIds } from "@/lib/data/auditoria-rubros"
import type { EquipoWithEmpresa } from "@/lib/types"

export default async function AuditoriaDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const [canViewAuditorias, canWrite] = await Promise.all([userCanViewAuditorias(), userCanWrite()])
  if (!canViewAuditorias && !canWrite) await requireViewAuditorias("/auditorias")
  const { id } = await params
  const found = await findAuditoriaInAllBases(id)
  if (!found) notFound()

  const detalle = await getAuditoriaDetalle(found.pool, found.auditoria.id)
  if (!detalle) notFound()

  const [auditoria, canAudit, sucursales, equiposLocal] = await Promise.all([
    auditoriaDetalleWithEmpresa(found.empresaId, detalle),
    userCanAudit(),
    getSucursalesByEmpresaConCerradas(found.empresaId),
    getEquiposBySucursal(found.pool, found.auditoria.sucursal_id),
  ])

  const rubrosByEquipoId = await getRubrosPorEquipoIds(
    found.pool,
    detalle.items.map((item) => item.equipo_id)
  )

  const colorCenters = sucursales.filter((s) => s.id === found.auditoria.sucursal_id)
  const equipos: EquipoWithEmpresa[] = equiposLocal.map((eq) => ({
    ...eq,
    id: buildEquipoCompositeId(found.empresaId, eq),
    empresa_id: found.empresaId,
  }))

  return (
    <div className="pb-20 lg:pb-0">
      <div className="px-4 py-4 lg:px-8 lg:py-6">
        <AuditoriaChecklist
          auditoria={auditoria}
          canAudit={canAudit}
          canWrite={canWrite}
          colorCenters={colorCenters}
          equipos={equipos}
          rubrosByEquipoId={rubrosByEquipoId}
          volverHref={canViewAuditorias ? "/auditorias" : "/auditorias/ajustes"}
          volverLabel={canViewAuditorias ? "Volver a auditorías" : "Volver a ajustes"}
        />
      </div>
    </div>
  )
}
