import { Badge } from "@/components/ui/badge"
import { SEMAFORO_ETIQUETA } from "@/lib/auditoria-semaforo"
import type { EstadoAuditoria, ResultadoAuditoriaItem, SemaforoAuditoria } from "@/lib/types"
import { CheckCircle2, CircleDashed, SearchX, XCircle } from "lucide-react"

export function AuditoriaEstadoBadge({ estado }: { estado: EstadoAuditoria }) {
  if (estado === "Cerrada") {
    return (
      <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200">
        Cerrada
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
      En curso
    </Badge>
  )
}

export function SemaforoAuditoriaBadge({
  semaforo,
  estado,
}: {
  semaforo: SemaforoAuditoria | null
  estado?: EstadoAuditoria
}) {
  const value = semaforo ?? (estado === "En curso" ? "Pendiente" : null)
  if (!value || value === "Pendiente") return null
  const className =
    value === "Completa"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : value === "Seguimiento"
        ? "bg-rose-50 text-rose-700 border-rose-200"
        : "bg-amber-50 text-amber-800 border-amber-200"
  return <Badge className={className}>{SEMAFORO_ETIQUETA[value]}</Badge>
}

export function AuditoriaResultadoBadge({
  resultado,
  datos_correctos,
}: {
  resultado: ResultadoAuditoriaItem
  datos_correctos?: boolean | null
}) {
  switch (resultado) {
    case "Encontrado":
      if (datos_correctos === false) {
        return (
          <Badge className="bg-amber-50 text-amber-800 border-amber-200">
            <XCircle className="h-3 w-3 mr-1" />
            Encontrado · datos a corregir
          </Badge>
        )
      }
      if (datos_correctos === true) {
        return (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Encontrado · datos correctos
          </Badge>
        )
      }
      return (
        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Encontrado
        </Badge>
      )
    case "No encontrado":
      return (
        <Badge className="bg-rose-50 text-rose-700 border-rose-200">
          <SearchX className="h-3 w-3 mr-1" />
          No encontrado
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="bg-muted/50 text-muted-foreground">
          <CircleDashed className="h-3 w-3 mr-1" />
          Pendiente
        </Badge>
      )
  }
}