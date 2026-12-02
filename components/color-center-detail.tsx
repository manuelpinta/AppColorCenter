import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Building2,
  MapPin,
  Calendar,
  FileText,
  Plus,
  AlertCircle,
  AlertTriangle,
  Wrench,
  ChevronLeft,
  ClipboardCheck,
  ExternalLink,
} from "lucide-react"
import { AuditoriaEstadoBadge } from "@/components/auditoria-badges"
import type { EstadoAuditoria } from "@/lib/types"
import Link from "next/link"
import { EquiposList } from "@/components/equipos-list"
import { SucursalCerradaBadge } from "@/components/sucursal-cerrada-badge"
import type { ColorCenter, Empresa, Incidencia } from "@/lib/types"
import type { EquipoWithEmpresa } from "@/lib/types"

interface ColorCenterDetailProps {
  colorCenter: ColorCenter
  equipos: EquipoWithEmpresa[]
  empresa?: Empresa
  incidencias: Incidencia[]
  /** Id a usar en enlaces (crear equipo, incidencia, etc.): compuesto o numérico. */
  sucursalIdForLinks: string
  canWrite: boolean
  showLeasingInfo?: boolean
  /** Tarjeta y enlaces del módulo de auditoría. Solo el rol Auditoria. */
  showAuditoria?: boolean
  ultimaAuditoria?: {
    compositeId: string
    estado: EstadoAuditoria
    fecha_inicio: string
    fecha_cierre: string | null
    revisados: number
    total_items: number
    auditor_nombre: string | null
  } | null
}

export function ColorCenterDetail({
  colorCenter,
  equipos,
  empresa,
  incidencias,
  sucursalIdForLinks,
  canWrite,
  showLeasingInfo = false,
  showAuditoria = false,
  ultimaAuditoria = null,
}: ColorCenterDetailProps) {

  const getEstadoBadgeColor = (estado: string) => {
    switch (estado) {
      case "Operativo":
        return "bg-green-500/10 text-green-700 border-green-500/20"
      case "Mantenimiento":
        return "bg-orange-500/10 text-orange-700 border-orange-500/20"
      case "Inactivo":
        return "bg-gray-500/10 text-gray-700 border-gray-500/20"
      default:
        return "bg-gray-500/10 text-gray-700 border-gray-500/20"
    }
  }

  const canAddRecords = canWrite && !colorCenter.cerrada
  const equiposOperativos = equipos.filter((e) => e.estado === "Operativo").length
  const equiposEnMantenimiento = equipos.filter(
    (e) => e.estado === "Mantenimiento" || e.estado === "Fuera de Servicio"
  ).length

  return (
    <div className="container mx-auto px-4 py-8 pb-24 lg:pb-8 lg:px-8">
      <div className="mb-6">
        <Link href="/">
          <Button variant="ghost" size="sm" className="mb-4 min-h-[44px] touch-manipulation">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Volver al Dashboard
          </Button>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            {empresa && (
              <p className="text-sm font-medium text-primary mb-1">
                {empresa.nombre} - {empresa.pais}
              </p>
            )}
            <h1 className="text-3xl font-bold text-foreground">{colorCenter.nombre_sucursal}</h1>
            <p className="text-muted-foreground mt-1">{colorCenter.codigo_interno}</p>
          </div>
          {colorCenter.cerrada ? (
            <SucursalCerradaBadge colorCenter={colorCenter} showFecha className="text-base px-4 py-1" />
          ) : (
            <Badge
              className={`${getEstadoBadgeColor(colorCenter.estado)} text-base px-4 py-1`}
            >
              {colorCenter.estado}
            </Badge>
          )}
        </div>
        {colorCenter.cerrada && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Esta sucursal está cerrada. Se muestra solo para consultar su historial; usa “Mover a otra sucursal” en
            cada equipo para reasignarlo.
          </p>
        )}
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Información General
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {colorCenter.region && (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <MapPin className="h-4 w-4" />
                  <span className="font-medium">Región</span>
                </div>
                <p className="text-foreground pl-6">{colorCenter.region}</p>
              </div>
            )}

            {colorCenter.ubicacion && (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <MapPin className="h-4 w-4" />
                  <span className="font-medium">Ubicación</span>
                </div>
                <p className="text-foreground pl-6">{colorCenter.ubicacion}</p>
              </div>
            )}

            {colorCenter.fecha_instalacion && (
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <Calendar className="h-4 w-4" />
                  <span className="font-medium">Fecha de Instalación</span>
                </div>
                <p className="text-foreground pl-6">
                  {new Date(colorCenter.fecha_instalacion).toLocaleDateString("es-ES", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Wrench className="h-4 w-4" />
                <span className="font-medium">Total de Equipos</span>
              </div>
              <p className="text-foreground pl-6">{equipos.length}</p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Wrench className="h-4 w-4" />
                <span className="font-medium">Estado de Equipos</span>
              </div>
              <p className="text-foreground pl-6">
                {equiposOperativos} operativos, {equiposEnMantenimiento} en mantenimiento
              </p>
            </div>
          </div>

          {colorCenter.notas && (
            <div className="mt-6 pt-6 border-t border-border">
              <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
                <FileText className="h-4 w-4" />
                <span className="font-medium">Notas</span>
              </div>
              <p className="text-foreground pl-6">{colorCenter.notas}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {showAuditoria && (
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            {ultimaAuditoria ? "Última auditoría" : "Auditoría"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ultimaAuditoria ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <AuditoriaEstadoBadge estado={ultimaAuditoria.estado} />
                <span className="text-sm text-muted-foreground">
                  Inicio:{" "}
                  <span className="text-foreground font-medium">
                    {new Date(ultimaAuditoria.fecha_inicio).toLocaleDateString("es-ES", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                  {ultimaAuditoria.fecha_cierre && (
                    <>
                      {" "}
                      · Cierre:{" "}
                      <span className="text-foreground font-medium">
                        {new Date(ultimaAuditoria.fecha_cierre).toLocaleDateString("es-ES", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </>
                  )}
                </span>
              </div>
              <p className="text-sm">
                Avance:{" "}
                <span className="font-medium">
                  {ultimaAuditoria.revisados} / {ultimaAuditoria.total_items}
                </span>{" "}
                equipos revisados
                {ultimaAuditoria.auditor_nombre && (
                  <span className="text-muted-foreground"> · Auditor: {ultimaAuditoria.auditor_nombre}</span>
                )}
              </p>
              <Link href={`/auditorias/${ultimaAuditoria.compositeId}`}>
                <Button variant="outline" size="sm" className="min-h-[40px] touch-manipulation">
                  Ver auditoría
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Esta sucursal aún no tiene auditorías de inventario. El checklist se crea en el módulo Auditorías.
              </p>
              <Link href="/auditorias">
                <Button variant="outline" size="sm" className="min-h-[40px] touch-manipulation">
                  Ir a Auditorías
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </Link>
            </>
          )}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5" />
              Equipos ({equipos.length})
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              {canAddRecords && (
                <>
                  <Link href={`/mantenimientos/crear?color_center_id=${sucursalIdForLinks}`}>
                    <Button size="sm" variant="outline" className="min-h-[44px] touch-manipulation">
                      <Wrench className="h-4 w-4 mr-2" />
                      Nuevo Mantenimiento
                    </Button>
                  </Link>
                  <Link href={`/equipos/crear?color_center_id=${sucursalIdForLinks}`}>
                    <Button size="sm" className="min-h-[44px] touch-manipulation">
                      <Plus className="h-4 w-4 mr-2" />
                      Agregar Equipo
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <EquiposList
            equipos={equipos}
            colorCenterId={sucursalIdForLinks}
            canWrite={canAddRecords}
            showLeasingInfo={showLeasingInfo}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Incidencias ({incidencias.length})
            </CardTitle>
            {canAddRecords && (
              <Link href={`/incidencias/crear?sucursal_id=${sucursalIdForLinks}`}>
                <Button size="sm" variant="outline" className="min-h-[44px] touch-manipulation">
                  <AlertTriangle className="h-4 w-4 mr-2" />
                  Reportar incidencia
                </Button>
              </Link>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {incidencias.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">
              No hay incidencias reportadas en esta sucursal.
            </p>
          ) : (
            <ul className="space-y-3">
              {incidencias.map((inc) => (
                <li
                  key={inc.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 py-3 border-b border-border/50 last:border-0"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium line-clamp-2">{inc.descripcion}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {inc.quien_reporta ?? "—"} ·{" "}
                      {new Date(inc.fecha_reporte).toLocaleDateString("es-ES")}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 w-fit">
                    {inc.estado}
                  </Badge>
                  <Link href={`/incidencias/${inc.id}`}>
                    <Button variant="ghost" size="sm">
                      Ver
                    </Button>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
