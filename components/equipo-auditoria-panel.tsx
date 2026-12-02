"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { AuditoriaEnCursoEquipo } from "@/lib/data"
import type { CampoAjustable, Equipo, ResultadoAuditoriaItem } from "@/lib/types"
import { CAMPOS_AJUSTABLES } from "@/lib/types"
import { buildEquipoCompositeId } from "@/lib/data/ids"
import type { EmpresaId } from "@/lib/empresas-config"
import {
  ClipboardCheck,
  Check,
  Pencil,
  Loader2,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
} from "lucide-react"
import { cn } from "@/lib/utils"

const CAMPO_LABELS: Record<CampoAjustable, string> = {
  numero_serie: "Número de serie",
  marca_id: "Marca",
  modelo_id: "Modelo",
  estado: "Estado del equipo",
  notas: "Notas",
  uso: "Uso (computadora)",
}

interface EquipoAuditoriaPanelProps {
  empresaId: string
  equipo: Equipo
  enCurso: AuditoriaEnCursoEquipo
  canAudit: boolean
}

export function EquipoAuditoriaPanel({
  empresaId,
  equipo,
  enCurso,
  canAudit,
}: EquipoAuditoriaPanelProps) {
  const router = useRouter()
  const auditoriaHref = `/auditorias/${empresaId}-${enCurso.auditoria_id}`
  const [resultado, setResultado] = useState<ResultadoAuditoriaItem>(enCurso.resultado)
  const [datosCorrectos, setDatosCorrectos] = useState<boolean | null>(enCurso.datos_correctos)
  const [comentario, setComentario] = useState(enCurso.comentario ?? "")
  const [ajustes, setAjustes] = useState(enCurso.ajustes_pendientes)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ajusteOpen, setAjusteOpen] = useState(false)
  const [ajusteCampo, setAjusteCampo] = useState<CampoAjustable>("numero_serie")
  const [ajusteValorActual, setAjusteValorActual] = useState("—")

  useEffect(() => {
    setResultado(enCurso.resultado)
    setDatosCorrectos(enCurso.datos_correctos)
    setComentario(enCurso.comentario ?? "")
    setAjustes(enCurso.ajustes_pendientes)
  }, [enCurso])

  const progreso =
    enCurso.total_items > 0 ? Math.round((enCurso.revisados / enCurso.total_items) * 100) : 0

  const siguienteHref =
    enCurso.siguiente_equipo_id != null
      ? `/equipos/${buildEquipoCompositeId(empresaId as EmpresaId, {
          id: enCurso.siguiente_equipo_id,
          color_center_id: enCurso.siguiente_equipo_sucursal_id ?? equipo.color_center_id,
        } as Equipo)}`
      : null

  const campos: { campo: CampoAjustable; label: string; valor: string; show?: boolean }[] = [
    { campo: "numero_serie", label: "Número de serie", valor: equipo.numero_serie ?? "" },
    { campo: "marca_id", label: "Marca", valor: equipo.marca ?? "" },
    { campo: "modelo_id", label: "Modelo", valor: equipo.modelo ?? "" },
    { campo: "estado", label: "Estado", valor: equipo.estado ?? "" },
    {
      campo: "uso",
      label: "Uso",
      valor: equipo.uso_computadora ?? "",
      show: equipo.tipo_equipo === "Equipo de Computo",
    },
  ]

  const patch = async (body: Record<string, unknown>) => {
    setError(null)
    setBusy(true)
    try {
      const res = await fetch(
        `/api/auditorias/${empresaId}-${enCurso.auditoria_id}/items/${enCurso.item_id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "No se pudo guardar")
        setBusy(false)
        return false
      }
      if (body.resultado !== undefined) setResultado(body.resultado as ResultadoAuditoriaItem)
      if (body.datos_correctos !== undefined) setDatosCorrectos(body.datos_correctos as boolean)
      router.refresh()
      setBusy(false)
      return true
    } catch {
      setError("Error de conexión.")
      setBusy(false)
      return false
    }
  }

  const openCorregir = (campo: CampoAjustable, valor: string) => {
    setAjusteCampo(campo)
    setAjusteValorActual(valor || "—")
    setAjusteOpen(true)
  }

  return (
    <Card
      className={cn(
        "border-0 shadow-sm overflow-hidden",
        "ring-2 ring-amber-400/70 bg-gradient-to-b from-amber-50/80 to-background"
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-amber-700" />
              Auditoría en curso
            </CardTitle>
            <CardDescription className="mt-1">
              Contrasta este equipo en sitio. Las correcciones las aprueba soporte.
            </CardDescription>
          </div>
          <Badge className="bg-amber-100 text-amber-900 border-amber-200">En curso</Badge>
        </div>
        <div className="pt-2 space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>
              {enCurso.revisados}/{enCurso.total_items} revisados en la sucursal
            </span>
            <Link href={auditoriaHref} className="text-primary hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3 w-3" />
              Lista de auditoría
            </Link>
          </div>
          <Progress value={progreso} className="h-1.5" />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!canAudit ? (
          <p className="text-sm text-muted-foreground">
            Hay una auditoría abierta, pero tu usuario no puede marcar equipos. Ve la lista o pide el rol
            Auditoria.
          </p>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium">¿Está este equipo aquí?</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  className={cn("min-h-12", resultado === "Encontrado" && "ring-2 ring-primary ring-offset-2")}
                  variant={resultado === "Encontrado" ? "default" : "outline"}
                  disabled={busy}
                  onClick={() => void patch({ resultado: "Encontrado" })}
                >
                  Sí, está aquí
                </Button>
                <Button
                  type="button"
                  className={cn(
                    "min-h-12",
                    resultado === "No encontrado" && "ring-2 ring-destructive ring-offset-2"
                  )}
                  variant={resultado === "No encontrado" ? "destructive" : "outline"}
                  disabled={busy}
                  onClick={() => void patch({ resultado: "No encontrado" })}
                >
                  No está
                </Button>
              </div>
            </div>

            {resultado === "Encontrado" && (
              <div className="rounded-lg border bg-background divide-y">
                <p className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Datos a contrastar
                </p>
                {campos
                  .filter((f) => f.show !== false)
                  .map((f) => {
                    const pend = ajustes.find((a) => a.campo === f.campo)
                    return (
                      <div key={f.campo} className="flex items-center gap-2 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-muted-foreground">{f.label}</p>
                          <p className="font-medium break-words">{f.valor || "—"}</p>
                          {pend && (
                            <p className="text-xs text-amber-700 mt-0.5">
                              Propuesto: {pend.valor_propuesto_texto ?? pend.valor_propuesto}
                            </p>
                          )}
                        </div>
                        {!pend && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="min-h-10 shrink-0"
                            disabled={busy}
                            onClick={() => openCorregir(f.campo, f.valor)}
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1" />
                            Corregir
                          </Button>
                        )}
                      </div>
                    )
                  })}
              </div>
            )}

            {resultado === "Encontrado" && (
              <div className="space-y-2">
                {ajustes.length === 0 ? (
                  <Button
                    type="button"
                    className="min-h-11 w-full"
                    variant={datosCorrectos === true ? "default" : "secondary"}
                    disabled={busy || datosCorrectos === true}
                    onClick={() => void patch({ datos_correctos: true })}
                  >
                    <Check className="h-4 w-4 mr-1" />
                    {datosCorrectos === true ? "Datos marcados como correctos" : "Todo correcto"}
                  </Button>
                ) : (
                  <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-sm text-amber-900">
                    {ajustes.length} corrección(es) enviada(s) a soporte. El equipo queda con diferencias hasta
                    que las aprueben.
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="equipo-audit-nota">Nota (opcional)</Label>
              <Textarea
                id="equipo-audit-nota"
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                rows={2}
                placeholder="Observaciones en sitio…"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10"
                disabled={busy}
                onClick={() => void patch({ comentario: comentario.trim() || null })}
              >
                Guardar nota
              </Button>
            </div>

            {(resultado === "Encontrado" || resultado === "No encontrado") && (
              <div className="pt-1 flex flex-col gap-2">
                {siguienteHref ? (
                  <Button asChild className="min-h-11 w-full">
                    <Link href={siguienteHref}>
                      Siguiente pendiente
                      <ArrowRight className="h-4 w-4 ml-1" />
                    </Link>
                  </Button>
                ) : (
                  <Button asChild variant="secondary" className="min-h-11 w-full">
                    <Link href={auditoriaHref}>
                      No hay más pendientes — volver a la lista
                    </Link>
                  </Button>
                )}
              </div>
            )}

            {error && (
              <p className="text-sm text-destructive flex items-center gap-1" role="alert">
                <AlertTriangle className="h-4 w-4" />
                {error}
              </p>
            )}
          </>
        )}
      </CardContent>

      <CorregirCampoDialog
        open={ajusteOpen}
        onOpenChange={setAjusteOpen}
        empresaId={empresaId}
        auditoriaId={enCurso.auditoria_id}
        itemId={enCurso.item_id}
        tipoEquipo={equipo.tipo_equipo}
        initialCampo={ajusteCampo}
        valorActualTexto={ajusteValorActual}
        onSuccess={(campo, propuesto, texto) => {
          setAjusteOpen(false)
          setDatosCorrectos(false)
          setAjustes((prev) => [
            ...prev.filter((a) => a.campo !== campo),
            {
              id: `local-${campo}`,
              campo,
              valor_propuesto: propuesto,
              valor_propuesto_texto: texto,
            },
          ])
          router.refresh()
        }}
      />
    </Card>
  )
}

interface CorregirCampoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  empresaId: string
  auditoriaId: string
  itemId: string
  tipoEquipo: string | null
  initialCampo: CampoAjustable
  valorActualTexto: string
  onSuccess: (campo: CampoAjustable, propuesto: string, texto: string | null) => void
}

function CorregirCampoDialog({
  open,
  onOpenChange,
  empresaId,
  auditoriaId,
  itemId,
  tipoEquipo,
  initialCampo,
  valorActualTexto,
  onSuccess,
}: CorregirCampoDialogProps) {
  const [campo, setCampo] = useState<CampoAjustable>(initialCampo)
  const [valor, setValor] = useState("")
  const [marcaId, setMarcaId] = useState("")
  const [modeloId, setModeloId] = useState("")
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([])
  const [modelos, setModelos] = useState<{ id: string; nombre: string }[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setCampo(initialCampo)
    setValor(
      initialCampo === "numero_serie" || initialCampo === "notas"
        ? valorActualTexto === "—"
          ? ""
          : valorActualTexto
        : ""
    )
    setMarcaId("")
    setModeloId("")
    setError(null)
  }, [open, initialCampo, valorActualTexto])

  useEffect(() => {
    if (!open) return
    if (campo !== "marca_id" && campo !== "modelo_id") return
    fetch(`/api/catalogos/marcas?empresa_id=${encodeURIComponent(empresaId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setMarcas(Array.isArray(data) ? data : []))
      .catch(() => setMarcas([]))
  }, [open, campo, empresaId])

  useEffect(() => {
    if (!open || campo !== "modelo_id" || !marcaId) {
      setModelos([])
      return
    }
    fetch(
      `/api/catalogos/modelos?empresa_id=${encodeURIComponent(empresaId)}&marca_id=${encodeURIComponent(marcaId)}`
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setModelos(Array.isArray(data) ? data : []))
      .catch(() => setModelos([]))
  }, [open, campo, empresaId, marcaId])

  const camposDisponibles = CAMPOS_AJUSTABLES.filter((c) => {
    if (c === "uso") return tipoEquipo === "Equipo de Computo"
    return true
  })

  const submit = async () => {
    setError(null)
    let valor_propuesto = valor.trim()
    let texto: string | null = valor_propuesto || null
    if (campo === "marca_id") {
      if (!marcaId) {
        setError("Elige la marca correcta.")
        return
      }
      valor_propuesto = marcaId
      texto = marcas.find((m) => m.id === marcaId)?.nombre ?? marcaId
    } else if (campo === "modelo_id") {
      if (!modeloId) {
        setError("Elige el modelo correcto.")
        return
      }
      valor_propuesto = modeloId
      texto = modelos.find((m) => m.id === modeloId)?.nombre ?? modeloId
    } else if (campo === "estado" || campo === "uso") {
      if (!valor_propuesto) {
        setError("Elige el valor correcto.")
        return
      }
      texto = valor_propuesto
    } else if (!valor_propuesto) {
      setError("Escribe el valor correcto.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/auditorias/${empresaId}-${auditoriaId}/ajustes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auditoria_item_id: itemId,
          campo,
          valor_propuesto,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "No se pudo enviar")
        setSubmitting(false)
        return
      }
      onSuccess(campo, valor_propuesto, texto)
    } catch {
      setError("Error de conexión.")
    }
    setSubmitting(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Corregir dato</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="rounded-md bg-muted/40 px-3 py-2 text-sm">
            <p className="text-xs text-muted-foreground">Valor actual en sistema</p>
            <p className="font-medium">{valorActualTexto || "—"}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Escribes el valor correcto. Soporte lo aprueba y recién entonces se actualiza el equipo.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Campo</Label>
            <Select value={campo} onValueChange={(v) => setCampo(v as CampoAjustable)}>
              <SelectTrigger className="min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {camposDisponibles.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CAMPO_LABELS[c]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {campo === "estado" && (
            <Select value={valor} onValueChange={setValor}>
              <SelectTrigger className="min-h-11">
                <SelectValue placeholder="Estado correcto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Operativo">Operativo</SelectItem>
                <SelectItem value="Mantenimiento">Mantenimiento</SelectItem>
                <SelectItem value="Inactivo">Inactivo</SelectItem>
                <SelectItem value="Fuera de Servicio">Fuera de Servicio</SelectItem>
              </SelectContent>
            </Select>
          )}

          {campo === "uso" && (
            <Select value={valor} onValueChange={setValor}>
              <SelectTrigger className="min-h-11">
                <SelectValue placeholder="Uso correcto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Color Center">Color Center</SelectItem>
                <SelectItem value="Punto de Venta">Punto de Venta</SelectItem>
              </SelectContent>
            </Select>
          )}

          {(campo === "numero_serie" || campo === "notas") &&
            (campo === "notas" ? (
              <Textarea value={valor} onChange={(e) => setValor(e.target.value)} rows={3} />
            ) : (
              <Input value={valor} onChange={(e) => setValor(e.target.value)} className="min-h-11" />
            ))}

          {campo === "marca_id" && (
            <Select value={marcaId} onValueChange={setMarcaId}>
              <SelectTrigger className="min-h-11">
                <SelectValue placeholder="Marca correcta" />
              </SelectTrigger>
              <SelectContent>
                {marcas.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {campo === "modelo_id" && (
            <>
              <Select
                value={marcaId}
                onValueChange={(v) => {
                  setMarcaId(v)
                  setModeloId("")
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Marca" />
                </SelectTrigger>
                <SelectContent>
                  {marcas.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={modeloId} onValueChange={setModeloId}>
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Modelo correcto" />
                </SelectTrigger>
                <SelectContent>
                  {modelos.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={submitting} className="min-h-11">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar corrección"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
