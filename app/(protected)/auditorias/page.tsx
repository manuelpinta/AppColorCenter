import { AuditoriasContent } from "@/components/auditorias-content"
import { getAuditoriasAllBases, getColorCentersConCerradasAllBases } from "@/lib/data"
import { getUserRoles, requireViewAuditorias, userCanAudit, userCanWrite } from "@/lib/auth-roles"

export default async function AuditoriasPage() {
  await requireViewAuditorias("/auditorias")
  const [auditorias, colorCenters, canAudit, canWrite, roles] = await Promise.all([
    getAuditoriasAllBases(),
    getColorCentersConCerradasAllBases(),
    userCanAudit(),
    userCanWrite(),
    getUserRoles(),
  ])

  return (
    <div className="pb-20 lg:pb-0">
      <div className="px-4 py-6 lg:px-8 lg:py-8">
        <div className="mb-6 lg:mb-8">
          <h1 className="text-2xl lg:text-3xl font-bold text-foreground">Auditorías</h1>
          <p className="text-sm lg:text-base text-muted-foreground mt-1">
            Inventario físico de equipos por sucursal. Revise cada equipo, proponga ajustes o levante incidencias.
          </p>
        </div>

        <AuditoriasContent
          auditorias={auditorias}
          colorCenters={colorCenters}
          canAudit={canAudit}
          canWrite={canWrite}
          roles={roles}
        />
      </div>
    </div>
  )
}