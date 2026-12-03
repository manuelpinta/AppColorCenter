import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { SEMAFORO_ETIQUETA } from "@/lib/auditoria-semaforo"
import type { AvisoAuditoriaWithEmpresa } from "@/lib/types"

function formatFecha(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
}

export function AuditoriaSeguimientoInbox({ avisos }: { avisos: AvisoAuditoriaWithEmpresa[] }) {
  return (
    <Card className="border-0 shadow-sm mb-6">
      <CardHeader>
        <CardTitle className="text-lg">Por atender</CardTitle>
        <CardDescription>
          Cada fila nombra el equipo. El reporte completo trae toda la sucursal. Los cambios de datos, si el auditor los propuso, quedan abajo en Ajustes pendientes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {avisos.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay auditorías en rojo o amarillo.</p>
        ) : (
          <ul className="space-y-3">
            {avisos.map((aviso) => (
              <li key={aviso.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    className={
                      aviso.semaforo === "Seguimiento"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }
                  >
                    {SEMAFORO_ETIQUETA[aviso.semaforo]}
                  </Badge>
                  <p className="font-medium">{aviso.titulo}</p>
                </div>
                {aviso.detalle && <p className="text-sm text-muted-foreground mt-2">{aviso.detalle}</p>}
                {aviso.equipos.length > 0 && (
                  <ul className="mt-3 divide-y rounded-md border">
                    {aviso.equipos.map((equipo, index) => (
                      <li key={`${equipo.equipo_id ?? "nuevo"}-${index}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0">
                          <span className="font-medium">{equipo.etiqueta}</span>
                          <span className="text-muted-foreground"> · {equipo.motivo}</span>
                        </span>
                        {equipo.equipo_id && (
                          <Link href={`/equipos/${equipo.equipo_id}?auditoria=${encodeURIComponent(aviso.auditoria_id)}`} className="text-primary hover:underline shrink-0">
                            Ver equipo
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>{formatFecha(aviso.created_at)}</span>
                  <Link href={`/auditorias/${aviso.auditoria_id}`} className="text-sm font-medium text-primary hover:underline">
                    Ver reporte completo
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
