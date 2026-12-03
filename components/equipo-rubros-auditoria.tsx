import type { ReactNode } from "react"
import type { UltimoServicioResumen } from "@/lib/types"

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
]

export type EquipoRubrosAuditoriaData = {
  anio_fabricacion: number | null
  mes_fabricacion: number | null
  updated_at: string | null
  modificado_por_nombre: string | null
  ultimo_servicio: UltimoServicioResumen | null
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })
}

function fabricacion(anio: number | null, mes: number | null): string {
  if (anio == null) return "—"
  if (mes != null && mes >= 1 && mes <= 12) return `${MESES[mes - 1]} ${anio}`
  return String(anio)
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="text-sm font-medium text-foreground break-words">{children}</div>
    </div>
  )
}

/** Rubros que el auditor revisa en la ficha y en cada renglón de la auditoría. */
export function EquipoRubrosAuditoria({ data }: { data: EquipoRubrosAuditoriaData }) {
  const servicio = data.ultimo_servicio
  const quienModifico = data.modificado_por_nombre?.trim()
  const ultimaModificacion = data.updated_at
    ? quienModifico
      ? `${quienModifico} · ${formatDate(data.updated_at)}`
      : formatDate(data.updated_at)
    : "—"

  return (
    <div className="space-y-3">
      <Row label="Última modificación">{ultimaModificacion}</Row>
      <Row label="Fabricación">{fabricacion(data.anio_fabricacion, data.mes_fabricacion)}</Row>
      <Row label="Último servicio">
        {servicio ? (
          <>
            <p>
              {formatDate(servicio.fecha_mantenimiento)} · {servicio.tipo} · {servicio.realizado_por}
            </p>
            {servicio.tecnico_responsable ? (
              <p className="font-normal text-muted-foreground break-all">{servicio.tecnico_responsable}</p>
            ) : null}
          </>
        ) : (
          "Sin servicio registrado"
        )}
      </Row>
    </div>
  )
}
