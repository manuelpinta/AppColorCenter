import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { requireWrite, userCanViewAuditorias } from "@/lib/auth-roles"
import { getAjustesPendientesAllBases, getEncontradosPendientesAllBases } from "@/lib/data"
import { getAvisosAbiertosAllBases } from "@/lib/data/auditoria-avisos"
import { AuditoriaAjustesInbox } from "@/components/auditoria-ajustes-inbox"
import { AuditoriaSeguimientoInbox } from "@/components/auditoria-seguimiento-inbox"

export default async function AuditoriaAjustesPage() {
  await requireWrite("/auditorias/ajustes")
  const canViewAuditorias = await userCanViewAuditorias()

  const [ajustes, encontrados, avisos] = await Promise.all([
    getAjustesPendientesAllBases(),
    getEncontradosPendientesAllBases(),
    getAvisosAbiertosAllBases(),
  ])

  return (
    <div className="pb-20 lg:pb-0">
      <div className="px-4 py-6 lg:px-8 lg:py-8">
        {canViewAuditorias && (
        <Link
          href="/auditorias"
          className="inline-flex items-center gap-2 min-h-[44px] text-sm text-muted-foreground hover:text-foreground touch-manipulation mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a auditorías
        </Link>
        )}

        <div className="mb-6 lg:mb-8">
          <h1 className="text-2xl lg:text-3xl font-bold text-foreground">Ajustes de auditoría</h1>
          <p className="text-sm lg:text-base text-muted-foreground mt-1">
            Bandeja de soporte: apruebe cambios propuestos y gestione equipos encontrados sin registro.
          </p>
        </div>

        <AuditoriaSeguimientoInbox avisos={avisos} />

        <AuditoriaAjustesInbox
          ajustes={ajustes}
          encontrados={encontrados}
          canOpenAuditoria={canViewAuditorias}
        />
      </div>
    </div>
  )
}