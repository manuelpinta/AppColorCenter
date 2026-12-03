import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ClipboardCheck, ExternalLink } from "lucide-react"
import type { UltimaAuditoriaEquipo } from "@/lib/data"
import { AuditoriaEstadoBadge, AuditoriaResultadoBadge, SemaforoAuditoriaBadge } from "@/components/auditoria-badges"

interface EquipoUltimaAuditoriaCardProps {
  empresaId: string
  ultima: UltimaAuditoriaEquipo | null
}

export function EquipoUltimaAuditoriaCard({ empresaId, ultima }: EquipoUltimaAuditoriaCardProps) {
  if (!ultima) {
    return (
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            Auditoría
          </CardTitle>
          <CardDescription>
            Cuando haya un inventario abierto en esta sucursal, el check aparece aquí en la ficha.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Este equipo aún no ha sido revisado en ninguna auditoría.
          </p>
          <Link href="/auditorias">
            <Button variant="outline" size="sm" className="min-h-[40px] touch-manipulation">
              Ir a Auditorías
              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const auditoriaHref = `/auditorias/${empresaId}-${ultima.auditoria_id}`
  const fecha = ultima.revisado_at ?? ultima.fecha_cierre ?? ultima.fecha_inicio

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5" />
          Última auditoría
        </CardTitle>
        <CardDescription>Resultado del último inventario que incluyó este equipo</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Fecha:{" "}
          <span className="text-foreground font-medium">
            {new Date(fecha).toLocaleDateString("es-ES", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AuditoriaResultadoBadge resultado={ultima.resultado} datos_correctos={ultima.datos_correctos} />
          <AuditoriaEstadoBadge estado={ultima.estado_auditoria} />
          <SemaforoAuditoriaBadge semaforo={ultima.semaforo} estado={ultima.estado_auditoria} />
        </div>
        <Link href={auditoriaHref}>
          <Button variant="outline" size="sm" className="min-h-[40px] touch-manipulation">
            Ver auditoría
            <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}
