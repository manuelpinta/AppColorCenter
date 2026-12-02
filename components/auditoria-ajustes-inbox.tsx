"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import type { AuditoriaAjusteWithEmpresa, AuditoriaEquipoEncontradoWithEmpresa } from "@/lib/types"
import { CAMPO_AJUSTABLE_LABELS } from "@/lib/types"
import {
  ArrowRight,
  Check,
  ClipboardList,
  ExternalLink,
  Loader2,
  PackageSearch,
  Plus,
  Trash2,
  X,
  Link2,
} from "lucide-react"

function equipoEtiqueta(ajuste: AuditoriaAjusteWithEmpresa): string {
  const eq = ajuste.equipo
  if (!eq) return ajuste.equipo_id
  const partes = [eq.tipo_equipo, eq.marca, eq.modelo].filter(Boolean)
  return partes.length > 0 ? partes.join(" · ") : ajuste.equipo_id
}

interface AuditoriaAjustesInboxProps {
  ajustes: AuditoriaAjusteWithEmpresa[]
  encontrados: AuditoriaEquipoEncontradoWithEmpresa[]
  /** Enlace al detalle. Solo el rol Auditoria. */
  canOpenAuditoria?: boolean
}

export function AuditoriaAjustesInbox({
  ajustes,
  encontrados,
  canOpenAuditoria = false,
}: AuditoriaAjustesInboxProps) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = useState<AuditoriaAjusteWithEmpresa | null>(null)
  const [motivoRechazo, setMotivoRechazo] = useState("")
  const [vincularId, setVincularId] = useState<Record<string, string>>({})

  const patchAjuste = async (ajusteId: string, body: { aprobar: boolean; motivo_rechazo?: string }) => {
    setError(null)
    setBusyId(ajusteId)
    try {
      const res = await fetch(`/api/auditorias/ajustes/${encodeURIComponent(ajusteId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "No se pudo resolver el ajuste")
        return false
      }
      router.refresh()
      return true
    } catch {
      setError("Error de conexión. Intenta de nuevo.")
      return false
    } finally {
      setBusyId(null)
    }
  }

  const patchEncontrado = async (
    encId: string,
    body: { estado?: string; equipo_creado_id?: string | null }
  ) => {
    setError(null)
    setBusyId(encId)
    try {
      const res = await fetch(`/api/auditorias/encontrados/${encodeURIComponent(encId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "No se pudo actualizar el registro")
        return false
      }
      router.refresh()
      return true
    } catch {
      setError("Error de conexión. Intenta de nuevo.")
      return false
    } finally {
      setBusyId(null)
    }
  }

  const handleAprobar = (ajuste: AuditoriaAjusteWithEmpresa) => {
    void patchAjuste(ajuste.id, { aprobar: true })
  }

  const handleRejectSubmit = async () => {
    if (!rejectTarget) return
    const motivo = motivoRechazo.trim()
    if (!motivo) {
      setError("Indique el motivo del rechazo")
      return
    }
    const ok = await patchAjuste(rejectTarget.id, { aprobar: false, motivo_rechazo: motivo })
    if (ok) {
      setRejectTarget(null)
      setMotivoRechazo("")
    }
  }

  return (
    <div className="space-y-8">
      {error && (
        <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm border border-destructive/20">
          {error}
        </div>
      )}

      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-5 w-5" />
            Ajustes pendientes
          </CardTitle>
          <CardDescription>
            Estas filas son sugerencias del auditor; el maestro del equipo no cambia hasta que apruebes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ajustes.length === 0 ? (
            <div className="text-center py-12">
              <Check className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-60" />
              <p className="text-muted-foreground">No hay ajustes pendientes de revisión.</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {ajustes.map((ajuste) => {
                const isBusy = busyId === ajuste.id
                return (
                  <li
                    key={ajuste.id}
                    className="border border-border/60 rounded-lg p-4 space-y-3 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm text-muted-foreground">
                          {ajuste.sucursal_nombre ?? `Sucursal ${ajuste.sucursal_id}`}
                        </p>
                        <p className="font-medium">{equipoEtiqueta(ajuste)}</p>
                        <Link
                          href={`/equipos/${ajuste.equipo_id}`}
                          className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                        >
                          Ver equipo <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                      {canOpenAuditoria && (
                      <Link href={`/auditorias/${ajuste.auditoria_id}`}>
                        <Button variant="ghost" size="sm" className="shrink-0">
                          Auditoría
                          <ExternalLink className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      </Link>
                      )}
                    </div>

                    <div className="rounded-md bg-muted/40 px-3 py-2 text-sm">
                      <span className="text-muted-foreground">
                        {CAMPO_AJUSTABLE_LABELS[ajuste.campo] ?? ajuste.campo}:{" "}
                      </span>
                      <span className="line-through text-muted-foreground">
                        {ajuste.valor_anterior_texto ?? "—"}
                      </span>
                      <ArrowRight className="inline h-3.5 w-3.5 mx-1.5 text-muted-foreground" />
                      <span className="font-medium">{ajuste.valor_propuesto_texto ?? "—"}</span>
                    </div>

                    {ajuste.propuesto_por_nombre && (
                      <p className="text-xs text-muted-foreground">Propuesto por {ajuste.propuesto_por_nombre}</p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleAprobar(ajuste)}
                        className="min-h-[40px] touch-manipulation"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Check className="h-4 w-4 mr-1.5" />
                            Aprobar
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => {
                          setError(null)
                          setMotivoRechazo("")
                          setRejectTarget(ajuste)
                        }}
                        className="min-h-[40px] touch-manipulation"
                      >
                        <X className="h-4 w-4 mr-1.5" />
                        Rechazar
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="border-0 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <PackageSearch className="h-5 w-5" />
            Equipos encontrados pendientes
          </CardTitle>
          <CardDescription>
            Borradores del auditor. Crear equipo abre el formulario prefilling; al guardar se marca
            «Dado de alta».
          </CardDescription>
        </CardHeader>
        <CardContent>
          {encontrados.length === 0 ? (
            <div className="text-center py-12">
              <PackageSearch className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-60" />
              <p className="text-muted-foreground">No hay equipos encontrados pendientes de alta.</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {encontrados.map((enc) => {
                const isBusy = busyId === enc.id
                const sucursalLinkId = `${enc.empresa_id}-${enc.sucursal_id}`
                const vincular = vincularId[enc.id] ?? ""
                return (
                  <li
                    key={enc.id}
                    className="border border-border/60 rounded-lg p-4 space-y-3 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm text-muted-foreground">
                          {enc.sucursal_nombre ?? `Sucursal ${enc.sucursal_id}`}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {enc.tipo_equipo && <Badge variant="secondary">{enc.tipo_equipo}</Badge>}
                          <p className="font-medium">
                            {[enc.marca, enc.modelo].filter(Boolean).join(" ") || "Sin marca/modelo"}
                          </p>
                        </div>
                      </div>
                      {canOpenAuditoria && (
                      <Link href={`/auditorias/${enc.auditoria_id}`}>
                        <Button variant="ghost" size="sm" className="shrink-0">
                          Auditoría
                          <ExternalLink className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      </Link>
                      )}
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                      {enc.numero_serie && (
                        <div>
                          <dt className="text-muted-foreground">Número de serie</dt>
                          <dd className="font-medium">{enc.numero_serie}</dd>
                        </div>
                      )}
                      {enc.descripcion && (
                        <div className="sm:col-span-2">
                          <dt className="text-muted-foreground">Descripción</dt>
                          <dd>{enc.descripcion}</dd>
                        </div>
                      )}
                      {enc.payload?.estado && (
                        <div>
                          <dt className="text-muted-foreground">Estado propuesto</dt>
                          <dd>{enc.payload.estado}</dd>
                        </div>
                      )}
                      {enc.payload?.computadora && (
                        <div className="sm:col-span-2 text-xs text-muted-foreground space-y-0.5">
                          <p className="font-medium text-foreground">Borrador PC</p>
                          <p>
                            {[
                              enc.payload.computadora.uso && `Uso: ${enc.payload.computadora.uso}`,
                              enc.payload.computadora.procesador &&
                                `CPU: ${enc.payload.computadora.procesador}`,
                              enc.payload.computadora.ram_gb != null &&
                                `RAM: ${enc.payload.computadora.ram_gb} GB`,
                              enc.payload.computadora.almacenamiento_gb != null &&
                                `Disco: ${enc.payload.computadora.almacenamiento_gb} GB`,
                              enc.payload.computadora.tipo_almacenamiento,
                              enc.payload.computadora.windows_version,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Sin specs (auditor no las llenó)"}
                          </p>
                        </div>
                      )}
                      {enc.registrado_por_nombre && (
                        <div>
                          <dt className="text-muted-foreground">Registrado por</dt>
                          <dd>{enc.registrado_por_nombre}</dd>
                        </div>
                      )}
                    </dl>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/equipos/crear?color_center_id=${encodeURIComponent(sucursalLinkId)}&encontrado_id=${encodeURIComponent(enc.id)}`}
                      >
                        <Button size="sm" variant="default" className="min-h-[40px] touch-manipulation">
                          <Plus className="h-4 w-4 mr-1.5" />
                          Crear equipo
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void patchEncontrado(enc.id, { estado: "Descartado" })}
                        className="min-h-[40px] touch-manipulation"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Trash2 className="h-4 w-4 mr-1.5" />
                            Descartar
                          </>
                        )}
                      </Button>
                    </div>

                    <div className="pt-2 border-t border-border/50 space-y-2">
                      <Label htmlFor={`vincular-${enc.id}`} className="text-sm flex items-center gap-1.5">
                        <Link2 className="h-3.5 w-3.5" />
                        Vincular equipo existente (id compuesto)
                      </Label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          id={`vincular-${enc.id}`}
                          value={vincular}
                          onChange={(e) => setVincularId((prev) => ({ ...prev, [enc.id]: e.target.value }))}
                          placeholder="empresa-CC-123"
                          className="font-mono text-sm"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy || !vincular.trim()}
                          className="min-h-[40px] shrink-0 touch-manipulation"
                          onClick={() =>
                            void patchEncontrado(enc.id, {
                              estado: "Dado de alta",
                              equipo_creado_id: vincular.trim(),
                            })
                          }
                        >
                          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Marcar dado de alta"}
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={rejectTarget != null}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null)
            setMotivoRechazo("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar ajuste</DialogTitle>
            <DialogDescription>
              El valor propuesto no se aplicará al equipo. Indique el motivo para el auditor.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="motivo-rechazo">Motivo del rechazo</Label>
            <Textarea
              id="motivo-rechazo"
              value={motivoRechazo}
              onChange={(e) => setMotivoRechazo(e.target.value)}
              rows={4}
              className="resize-none"
              placeholder="Explique por qué no se aprueba el cambio…"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={busyId === rejectTarget?.id}
              onClick={() => void handleRejectSubmit()}
            >
              {busyId === rejectTarget?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Confirmar rechazo"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}