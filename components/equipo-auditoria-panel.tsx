"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { IncidenciaForm } from "@/components/incidencia-form"
import type { AuditoriaEnCursoEquipo } from "@/lib/data"
import type {
  CampoAjustable,
  ColorCenter,
  Equipo,
  EquipoComputadora,
  EquipoWithEmpresa,
  IncidenciaWithEmpresa,
  ResultadoAuditoriaItem,
  UltimoServicioResumen,
} from "@/lib/types"
import { CAMPO_AJUSTABLE_LABELS } from "@/lib/types"
import { EquipoRubrosAuditoria } from "@/components/equipo-rubros-auditoria"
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
  Camera,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface EquipoAuditoriaPanelProps {
  empresaId: string
  equipo: Equipo
  equipoCompositeId: string
  enCurso: AuditoriaEnCursoEquipo
  canAudit: boolean
  fotosCount: number
  computadora?: EquipoComputadora | null
  colorCenters: ColorCenter[]
  equipos: EquipoWithEmpresa[]
  ultimoServicio?: UltimoServicioResumen | null
}

export function EquipoAuditoriaPanel({
  empresaId,
  equipo,
  equipoCompositeId,
  enCurso,
  canAudit,
  fotosCount,
  computadora = null,
  colorCenters,
  equipos,
  ultimoServicio = null,
}: EquipoAuditoriaPanelProps) {
  const router = useRouter()
  const auditoriaIdCompuesto = `${empresaId}-${enCurso.auditoria_id}`
  const auditoriaHref = `/auditorias/${auditoriaIdCompuesto}`
  const [resultado, setResultado] = useState<ResultadoAuditoriaItem>(enCurso.resultado)
  const [datosCorrectos, setDatosCorrectos] = useState<boolean | null>(enCurso.datos_correctos)
  const [comentario, setComentario] = useState(enCurso.comentario ?? "")
  const [ajustes, setAjustes] = useState(enCurso.ajustes_pendientes)
  const [incidenciaId, setIncidenciaId] = useState(enCurso.incidencia_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proponerOpen, setProponerOpen] = useState(false)
  const [incidenciaOpen, setIncidenciaOpen] = useState(false)

  useEffect(() => {
    setResultado(enCurso.resultado)
    setDatosCorrectos(enCurso.datos_correctos)
    setComentario(enCurso.comentario ?? "")
    setAjustes(enCurso.ajustes_pendientes)
    setIncidenciaId(enCurso.incidencia_id)
  }, [enCurso])

  const progreso =
    enCurso.total_items > 0 ? Math.round((enCurso.revisados / enCurso.total_items) * 100) : 0

  const auditoriaQuery = `?auditoria=${encodeURIComponent(auditoriaIdCompuesto)}`
  const siguienteHref =
    enCurso.siguiente_equipo_id != null
      ? `/equipos/${buildEquipoCompositeId(empresaId as EmpresaId, {
          id: enCurso.siguiente_equipo_id,
          color_center_id: enCurso.siguiente_equipo_sucursal_id ?? equipo.color_center_id,
        } as Equipo)}${auditoriaQuery}`
      : null

  const sinFotos = fotosCount === 0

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
      if (body.incidencia_id !== undefined) {
        setIncidenciaId(body.incidencia_id == null ? null : String(body.incidencia_id))
      }
      router.refresh()
      setBusy(false)
      return true
    } catch {
      setError("Error de conexión.")
      setBusy(false)
      return false
    }
  }

  const linkIncidencia = async (inc: IncidenciaWithEmpresa) => {
    const ok = await patch({ incidencia_id: inc.id })
    if (ok) {
      setIncidenciaId(inc.id)
      setIncidenciaOpen(false)
    }
  }

  const incidenciaHref = incidenciaId
    ? `/incidencias/${incidenciaId.startsWith("emp-") ? incidenciaId : `${empresaId}-${incidenciaId}`}`
    : null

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
              Inventario en sitio. Las correcciones son sugerencias: soporte las aprueba antes de
              cambiar el maestro.
            </CardDescription>
          </div>
          <Badge className="bg-amber-100 text-amber-900 border-amber-200">En curso</Badge>
        </div>
        <div className="pt-2">
          <EquipoRubrosAuditoria
            data={{
              anio_fabricacion: equipo.anio_fabricacion ?? null,
              mes_fabricacion: equipo.mes_fabricacion ?? null,
              updated_at: equipo.updated_at,
              modificado_por_nombre: equipo.modificado_por_nombre ?? null,
              ultimo_servicio: ultimoServicio,
            }}
          />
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
            Hay una auditoría abierta, pero tu usuario no puede marcar equipos.
          </p>
        ) : (
          <>
            {sinFotos && (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm text-amber-950 flex gap-2">
                <Camera className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">Sin fotos en la ficha</p>
                  <p className="text-xs mt-0.5">
                    Aprovecha estar en sitio: súbelas en la sección Fotos (abajo a la derecha). No
                    bloquea el check.
                  </p>
                </div>
              </div>
            )}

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
              <div className="space-y-3">
                <div className="rounded-lg border bg-background p-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Datos en sistema
                  </p>
                  <dl className="grid grid-cols-1 gap-1 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Serie</dt>
                      <dd className="font-medium text-right">{equipo.numero_serie || "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Marca / modelo</dt>
                      <dd className="font-medium text-right">
                        {[equipo.marca, equipo.modelo].filter(Boolean).join(" · ") || "—"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Estado</dt>
                      <dd className="font-medium text-right">{equipo.estado || "—"}</dd>
                    </div>
                    {equipo.tipo_equipo === "Equipo de Computo" && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">Uso</dt>
                        <dd className="font-medium text-right">
                          {computadora?.uso ?? equipo.uso_computadora ?? "—"}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {ajustes.length > 0 && (
                    <ul className="text-xs text-amber-800 space-y-1 border-t pt-2">
                      {ajustes.map((a) => (
                        <li key={a.id}>
                          {CAMPO_AJUSTABLE_LABELS[a.campo] ?? a.campo}: propuesto{" "}
                          {a.valor_propuesto_texto ?? a.valor_propuesto}
                        </li>
                      ))}
                    </ul>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full"
                    disabled={busy}
                    onClick={() => setProponerOpen(true)}
                  >
                    <Pencil className="h-4 w-4 mr-1" />
                    Proponer cambios
                  </Button>
                  <p className="text-[11px] text-muted-foreground">
                    Abre un formulario completo (como soporte). Solo se envían los campos que
                    cambies; soporte debe aprobarlos.
                  </p>
                </div>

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
                    {ajustes.length} corrección(es) pendiente(s) de soporte. El maestro no cambia
                    hasta que las aprueben.
                  </div>
                )}
              </div>
            )}

            {resultado === "No encontrado" && (
              <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
                <p className="text-sm font-medium text-rose-900">Equipo faltante</p>
                <p className="text-xs text-rose-800/90">
                  Está en el sistema pero no lo viste. Conviene levantar una incidencia para
                  seguimiento.
                </p>
                {incidenciaHref ? (
                  <Link
                    href={incidenciaHref}
                    className="text-sm text-primary font-medium inline-flex min-h-10 items-center"
                  >
                    Ver incidencia vinculada →
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full"
                    disabled={busy}
                    onClick={() => setIncidenciaOpen(true)}
                  >
                    <AlertTriangle className="h-4 w-4 mr-1" />
                    Levantar incidencia
                  </Button>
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
                    <Link href={auditoriaHref}>No hay más pendientes — volver a la lista</Link>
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

      <ProponerCambiosDialog
        open={proponerOpen}
        onOpenChange={setProponerOpen}
        empresaId={empresaId}
        auditoriaId={enCurso.auditoria_id}
        itemId={enCurso.item_id}
        equipo={equipo}
        computadora={computadora}
        onSuccess={(nuevos) => {
          setProponerOpen(false)
          setDatosCorrectos(false)
          setAjustes((prev) => {
            const map = new Map(prev.map((a) => [a.campo, a]))
            for (const n of nuevos) map.set(n.campo, n)
            return Array.from(map.values())
          })
          router.refresh()
        }}
      />

      <Dialog open={incidenciaOpen} onOpenChange={setIncidenciaOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Incidencia por equipo faltante</DialogTitle>
          </DialogHeader>
          <IncidenciaForm
            colorCenters={colorCenters}
            equipos={equipos}
            defaultSucursalId={enCurso.sucursal_id}
            defaultEquipoId={equipoCompositeId}
            auditoriaId={`${empresaId}-${enCurso.auditoria_id}`}
            lockSucursalEquipo
            onCreated={(inc) => void linkIncidencia(inc)}
            onCancel={() => setIncidenciaOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </Card>
  )
}

interface ProponerCambiosDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  empresaId: string
  auditoriaId: string
  itemId: string
  equipo: Equipo
  computadora: EquipoComputadora | null
  onSuccess: (
    nuevos: Array<{
      id: string
      campo: CampoAjustable
      valor_propuesto: string
      valor_propuesto_texto: string | null
    }>
  ) => void
}

function ProponerCambiosDialog({
  open,
  onOpenChange,
  empresaId,
  auditoriaId,
  itemId,
  equipo,
  computadora,
  onSuccess,
}: ProponerCambiosDialogProps) {
  const isPc = equipo.tipo_equipo === "Equipo de Computo"
  const [numeroSerie, setNumeroSerie] = useState("")
  const [marcaId, setMarcaId] = useState("")
  const [modeloId, setModeloId] = useState("")
  const [estado, setEstado] = useState(equipo.estado)
  const [notas, setNotas] = useState(equipo.notas ?? "")
  const [uso, setUso] = useState(computadora?.uso ?? equipo.uso_computadora ?? "Color Center")
  const [procesador, setProcesador] = useState(computadora?.procesador ?? "")
  const [ram, setRam] = useState(computadora?.ram_gb != null ? String(computadora.ram_gb) : "")
  const [almacenamiento, setAlmacenamiento] = useState(
    computadora?.almacenamiento_gb != null ? String(computadora.almacenamiento_gb) : ""
  )
  const [tipoAlmacenamiento, setTipoAlmacenamiento] = useState(computadora?.tipo_almacenamiento ?? "")
  const [graficos, setGraficos] = useState(computadora?.graficos ?? "")
  const [windows, setWindows] = useState(computadora?.windows_version ?? "")
  const [so64, setSo64] = useState(computadora?.so_64bits ?? true)
  const [anioFabricacion, setAnioFabricacion] = useState(
    equipo.anio_fabricacion != null ? String(equipo.anio_fabricacion) : ""
  )
  const [mesFabricacion, setMesFabricacion] = useState(
    equipo.mes_fabricacion != null ? String(equipo.mes_fabricacion) : ""
  )
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([])
  const [modelos, setModelos] = useState<{ id: string; nombre: string; marca_id: string }[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setNumeroSerie(equipo.numero_serie ?? "")
    setEstado(equipo.estado)
    setNotas(equipo.notas ?? "")
    setUso(computadora?.uso ?? equipo.uso_computadora ?? "Color Center")
    setProcesador(computadora?.procesador ?? "")
    setRam(computadora?.ram_gb != null ? String(computadora.ram_gb) : "")
    setAlmacenamiento(computadora?.almacenamiento_gb != null ? String(computadora.almacenamiento_gb) : "")
    setTipoAlmacenamiento(computadora?.tipo_almacenamiento ?? "")
    setGraficos(computadora?.graficos ?? "")
    setWindows(computadora?.windows_version ?? "")
    setSo64(computadora?.so_64bits ?? true)
    setAnioFabricacion(equipo.anio_fabricacion != null ? String(equipo.anio_fabricacion) : "")
    setMesFabricacion(equipo.mes_fabricacion != null ? String(equipo.mes_fabricacion) : "")
    setMarcaId("")
    setModeloId("")
    setError(null)
    const q = new URLSearchParams({ empresa_id: empresaId })
    if (equipo.tipo_equipo) q.set("tipo_equipo", equipo.tipo_equipo)
    fetch(`/api/catalogos/marcas?${q}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : []
        setMarcas(list)
        const found = list.find((m: { nombre: string }) => m.nombre === equipo.marca)
        if (found) setMarcaId(found.id)
      })
      .catch(() => setMarcas([]))
  }, [open, empresaId, equipo, computadora])

  useEffect(() => {
    if (!open || !marcaId) {
      setModelos([])
      return
    }
    fetch(
      `/api/catalogos/modelos?empresa_id=${encodeURIComponent(empresaId)}&marca_id=${encodeURIComponent(marcaId)}`
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : []
        setModelos(list)
        const found = list.find((m: { nombre: string }) => m.nombre === equipo.modelo)
        if (found) setModeloId(found.id)
      })
      .catch(() => setModelos([]))
  }, [open, empresaId, marcaId, equipo.modelo])

  const marcaNombre = useMemo(
    () => marcas.find((m) => m.id === marcaId)?.nombre ?? null,
    [marcas, marcaId]
  )
  const modeloNombre = useMemo(
    () => modelos.find((m) => m.id === modeloId)?.nombre ?? null,
    [modelos, modeloId]
  )

  const submit = async () => {
    setError(null)
    const cambios: Array<{ campo: CampoAjustable; valor_propuesto: string | null }> = []

    const serieActual = (equipo.numero_serie ?? "").trim()
    if (numeroSerie.trim() !== serieActual) {
      cambios.push({ campo: "numero_serie", valor_propuesto: numeroSerie.trim() || null })
    }
    if (marcaId && marcaNombre && marcaNombre !== (equipo.marca ?? "")) {
      cambios.push({ campo: "marca_id", valor_propuesto: marcaId })
    }
    if (modeloId && modeloNombre && modeloNombre !== (equipo.modelo ?? "")) {
      cambios.push({ campo: "modelo_id", valor_propuesto: modeloId })
    }
    if (estado !== equipo.estado) {
      cambios.push({ campo: "estado", valor_propuesto: estado })
    }
    if ((notas.trim() || "") !== (equipo.notas ?? "").trim()) {
      cambios.push({ campo: "notas", valor_propuesto: notas.trim() || null })
    }
    const anioActual = equipo.anio_fabricacion != null ? String(equipo.anio_fabricacion) : ""
    if (anioFabricacion.trim() !== anioActual) {
      cambios.push({ campo: "anio_fabricacion", valor_propuesto: anioFabricacion.trim() || null })
    }
    const mesActual = equipo.mes_fabricacion != null ? String(equipo.mes_fabricacion) : ""
    if (mesFabricacion !== mesActual) {
      cambios.push({ campo: "mes_fabricacion", valor_propuesto: mesFabricacion || null })
    }

    if (isPc) {
      const usoActual = computadora?.uso ?? equipo.uso_computadora ?? "Color Center"
      if (uso !== usoActual) cambios.push({ campo: "uso", valor_propuesto: uso })
      if ((procesador.trim() || "") !== (computadora?.procesador ?? "").trim()) {
        cambios.push({ campo: "procesador", valor_propuesto: procesador.trim() || null })
      }
      const ramActual = computadora?.ram_gb != null ? String(computadora.ram_gb) : ""
      if (ram.trim() !== ramActual) {
        cambios.push({ campo: "ram_gb", valor_propuesto: ram.trim() || null })
      }
      const almActual =
        computadora?.almacenamiento_gb != null ? String(computadora.almacenamiento_gb) : ""
      if (almacenamiento.trim() !== almActual) {
        cambios.push({ campo: "almacenamiento_gb", valor_propuesto: almacenamiento.trim() || null })
      }
      if ((tipoAlmacenamiento || "") !== (computadora?.tipo_almacenamiento ?? "")) {
        cambios.push({
          campo: "tipo_almacenamiento",
          valor_propuesto: tipoAlmacenamiento || null,
        })
      }
      if ((graficos.trim() || "") !== (computadora?.graficos ?? "").trim()) {
        cambios.push({ campo: "graficos", valor_propuesto: graficos.trim() || null })
      }
      if ((windows.trim() || "") !== (computadora?.windows_version ?? "").trim()) {
        cambios.push({ campo: "windows_version", valor_propuesto: windows.trim() || null })
      }
      const soActual = computadora?.so_64bits ?? true
      if (so64 !== soActual) {
        cambios.push({ campo: "so_64bits", valor_propuesto: so64 ? "1" : "0" })
      }
    }

    if (cambios.length === 0) {
      setError("No hay cambios respecto a los datos actuales.")
      return
    }

    setSubmitting(true)
    const creados: Array<{
      id: string
      campo: CampoAjustable
      valor_propuesto: string
      valor_propuesto_texto: string | null
    }> = []
    try {
      for (const c of cambios) {
        const res = await fetch(`/api/auditorias/${empresaId}-${auditoriaId}/ajustes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            auditoria_item_id: itemId,
            campo: c.campo,
            valor_propuesto: c.valor_propuesto,
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setError(data.error ?? `No se pudo proponer ${CAMPO_AJUSTABLE_LABELS[c.campo]}`)
          setSubmitting(false)
          return
        }
        if (data.ajuste) {
          creados.push({
            id: String(data.ajuste.id),
            campo: data.ajuste.campo,
            valor_propuesto: String(data.ajuste.valor_propuesto ?? ""),
            valor_propuesto_texto: data.ajuste.valor_propuesto_texto ?? null,
          })
        }
      }
      onSuccess(creados)
    } catch {
      setError("Error de conexión.")
    }
    setSubmitting(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Proponer cambios</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-1">
          Completa como si editaras el equipo. Solo se envían diferencias. Soporte aprueba en la
          bandeja antes de aplicar.
        </p>
        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label>Número de serie</Label>
            <Input value={numeroSerie} onChange={(e) => setNumeroSerie(e.target.value)} className="min-h-11" />
          </div>
          <div className="space-y-1.5">
            <Label>Marca</Label>
            <Select
              value={marcaId || undefined}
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
          </div>
          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Select value={modeloId || undefined} onValueChange={setModeloId} disabled={!marcaId}>
              <SelectTrigger className="min-h-11">
                <SelectValue placeholder={marcaId ? "Modelo" : "Elige marca primero"} />
              </SelectTrigger>
              <SelectContent>
                {modelos.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Estado</Label>
            <Select value={estado} onValueChange={(v) => setEstado(v as Equipo["estado"])}>
              <SelectTrigger className="min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Operativo">Operativo</SelectItem>
                <SelectItem value="Mantenimiento">Mantenimiento</SelectItem>
                <SelectItem value="Inactivo">Inactivo</SelectItem>
                <SelectItem value="Fuera de Servicio">Fuera de Servicio</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Notas</Label>
            <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ajuste-anio-fabricacion">Año de fabricación</Label>
              <Input
                id="ajuste-anio-fabricacion"
                type="number"
                min={1950}
                max={2100}
                inputMode="numeric"
                value={anioFabricacion}
                onChange={(e) => setAnioFabricacion(e.target.value)}
                placeholder="Ej: 2019"
                className="min-h-11"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ajuste-mes-fabricacion">Mes de fabricación</Label>
              <Select
                value={mesFabricacion || "none"}
                onValueChange={(value) => setMesFabricacion(value === "none" ? "" : value)}
              >
                <SelectTrigger id="ajuste-mes-fabricacion" className="min-h-11">
                  <SelectValue placeholder="Opcional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin mes</SelectItem>
                  <SelectItem value="1">Enero</SelectItem>
                  <SelectItem value="2">Febrero</SelectItem>
                  <SelectItem value="3">Marzo</SelectItem>
                  <SelectItem value="4">Abril</SelectItem>
                  <SelectItem value="5">Mayo</SelectItem>
                  <SelectItem value="6">Junio</SelectItem>
                  <SelectItem value="7">Julio</SelectItem>
                  <SelectItem value="8">Agosto</SelectItem>
                  <SelectItem value="9">Septiembre</SelectItem>
                  <SelectItem value="10">Octubre</SelectItem>
                  <SelectItem value="11">Noviembre</SelectItem>
                  <SelectItem value="12">Diciembre</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isPc && (
            <div className="rounded-lg border p-3 space-y-3">
              <p className="text-sm font-medium">Computadora (opcional lo que no sepas)</p>
              <div className="space-y-1.5">
                <Label>Uso</Label>
                <Select value={uso} onValueChange={(v) => setUso(v as "Color Center" | "Punto de Venta")}>
                  <SelectTrigger className="min-h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Color Center">Color Center</SelectItem>
                    <SelectItem value="Punto de Venta">Punto de Venta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input
                placeholder="Procesador"
                value={procesador}
                onChange={(e) => setProcesador(e.target.value)}
                className="min-h-11"
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="RAM GB"
                  inputMode="numeric"
                  value={ram}
                  onChange={(e) => setRam(e.target.value)}
                  className="min-h-11"
                />
                <Input
                  placeholder="Disco GB"
                  inputMode="numeric"
                  value={almacenamiento}
                  onChange={(e) => setAlmacenamiento(e.target.value)}
                  className="min-h-11"
                />
              </div>
              <Select
                value={tipoAlmacenamiento || "__none__"}
                onValueChange={(v) => setTipoAlmacenamiento(v === "__none__" ? "" : v)}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Tipo almacenamiento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sin especificar</SelectItem>
                  <SelectItem value="SSD">SSD</SelectItem>
                  <SelectItem value="HDD">HDD</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="Gráficos"
                value={graficos}
                onChange={(e) => setGraficos(e.target.value)}
                className="min-h-11"
              />
              <Input
                placeholder="Versión de Windows"
                value={windows}
                onChange={(e) => setWindows(e.target.value)}
                className="min-h-11"
              />
              <label className="flex items-center gap-2 text-sm min-h-11">
                <Checkbox checked={so64} onCheckedChange={(v) => setSo64(v === true)} />
                Sistema operativo 64 bits
              </label>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={submitting} className="min-h-11">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar sugerencias"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
