"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type {
  AuditoriaDetalleWithEmpresa,
  AuditoriaAjusteWithEmpresa,
  AuditoriaEncontradoPayload,
  AuditoriaEquipoEncontradoWithEmpresa,
  ColorCenter,
  ResultadoAuditoriaItem,
  UsoComputadora,
} from "@/lib/types"
import type { EquipoWithEmpresa } from "@/lib/types"
import { ArrowLeft, Loader2, Plus } from "lucide-react"
import { SemaforoAuditoriaBadge } from "@/components/auditoria-badges"
import { EquipoRubrosAuditoria, type EquipoRubrosAuditoriaData } from "@/components/equipo-rubros-auditoria"
import { parseEquipoId } from "@/lib/data/ids"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"

interface AuditoriaChecklistProps {
  auditoria: AuditoriaDetalleWithEmpresa
  canAudit: boolean
  canWrite: boolean
  colorCenters: ColorCenter[]
  equipos: EquipoWithEmpresa[]
  rubrosByEquipoId?: Record<string, EquipoRubrosAuditoriaData>
  volverHref?: string
  volverLabel?: string
}

const RUBROS_VACIOS: EquipoRubrosAuditoriaData = {
  anio_fabricacion: null,
  mes_fabricacion: null,
  updated_at: null,
  modificado_por_nombre: null,
  ultimo_servicio: null,
}

export function AuditoriaChecklist({
  auditoria,
  canAudit,
  rubrosByEquipoId = {},
  volverHref = "/auditorias",
  volverLabel = "Volver a auditorías",
}: AuditoriaChecklistProps) {
  const router = useRouter()
  const enCurso = auditoria.estado === "En curso"
  const editable = enCurso && canAudit

  const [itemFilter, setItemFilter] = useState<"pendientes" | "todos">(enCurso ? "pendientes" : "todos")
  const [closeOpen, setCloseOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [closeError, setCloseError] = useState<string | null>(null)

  const itemsVisibles = useMemo(() => {
    if (itemFilter === "todos") return auditoria.items
    return auditoria.items.filter((it) => it.resultado === "Pendiente")
  }, [auditoria.items, itemFilter])

  const ajustesByItem = useMemo(() => {
    const map = new Map<string, AuditoriaAjusteWithEmpresa[]>()
    for (const aj of auditoria.ajustes) {
      const list = map.get(aj.auditoria_item_id) ?? []
      list.push(aj)
      map.set(aj.auditoria_item_id, list)
    }
    return map
  }, [auditoria.ajustes])

  const refreshSoft = useCallback(() => {
    router.refresh()
  }, [router])

  const pendientesAlCerrar =
    auditoria.total_items - auditoria.revisados > 0 ||
    auditoria.ajustes_pendientes > 0 ||
    auditoria.encontrados_pendientes > 0

  const progreso =
    auditoria.total_items > 0
      ? Math.min(100, Math.round((auditoria.revisados / auditoria.total_items) * 100))
      : 0

  const handleClose = async () => {
    setCloseError(null)
    setClosing(true)
    try {
      const res = await fetch(`/api/auditorias/${auditoria.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "cerrar" }),
      })
      const data = await res.json()
      if (!res.ok) {
        setCloseError(data.error ?? "No se pudo cerrar la auditoría")
        setClosing(false)
        return
      }
      setCloseOpen(false)
      router.refresh()
    } catch {
      setCloseError("Error de conexión.")
    }
    setClosing(false)
  }

  return (
    <div className="max-w-3xl mx-auto lg:max-w-4xl">
      <Link
        href={volverHref}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
      >
        <ArrowLeft className="h-4 w-4" />
        {volverLabel}
      </Link>

      <div className="sticky top-0 z-30 -mx-4 px-4 lg:-mx-8 lg:px-8 py-3 mb-4 bg-background/95 backdrop-blur border-b border-border">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-bold truncate">
              {auditoria.sucursal_nombre ?? `Sucursal ${auditoria.sucursal_id}`}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-sm text-muted-foreground">
              {auditoria.estado === "En curso" ? (
                <Badge className="bg-amber-50 text-amber-800 border-amber-200">En curso</Badge>
              ) : (
                <Badge className="bg-slate-100 text-slate-700 border-slate-200">Cerrada</Badge>
              )}
              <SemaforoAuditoriaBadge semaforo={auditoria.semaforo} estado={auditoria.estado} />
              <span>
                {auditoria.revisados}/{auditoria.total_items} revisados
              </span>
              {auditoria.ajustes_pendientes > 0 && (
                <span>· {auditoria.ajustes_pendientes} ajustes pend.</span>
              )}
              {auditoria.encontrados_pendientes > 0 && (
                <span>· {auditoria.encontrados_pendientes} sin registrar</span>
              )}
              {auditoria.fecha_inicio && <span>· Inicio {auditoria.fecha_inicio}</span>}
              {auditoria.fecha_cierre && <span>· Cierre {auditoria.fecha_cierre}</span>}
            </div>
          </div>
          {editable && (
            <Button className="min-h-11 shrink-0" variant="secondary" onClick={() => setCloseOpen(true)}>
              Cerrar auditoría
            </Button>
          )}
        </div>
        <Progress value={progreso} className="mt-2 h-2" aria-label="Equipos revisados" />
        {auditoria.notas && (
          <p className="text-sm text-muted-foreground mt-2 border-l-2 border-muted pl-2">{auditoria.notas}</p>
        )}
      </div>

      <section className="space-y-4 mb-8" aria-label="Lista de equipos">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Equipos en esta sucursal</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Entra a cada equipo: el check vive en su ficha (fotos, serie e historial a la mano).
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={itemFilter === "pendientes" ? "default" : "outline"}
              className="min-h-11"
              onClick={() => setItemFilter("pendientes")}
            >
              Pendientes ({auditoria.total_items - auditoria.revisados})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={itemFilter === "todos" ? "default" : "outline"}
              className="min-h-11"
              onClick={() => setItemFilter("todos")}
            >
              Todos ({auditoria.total_items})
            </Button>
          </div>
        </div>
        {auditoria.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay equipos en esta sucursal.</p>
        ) : itemsVisibles.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No quedan pendientes. Cambia a «Todos» para abrirlos otra vez.
          </p>
        ) : (
          <ul className="space-y-2">
            {itemsVisibles.map((item) => {
              const eq = item.equipo
              const ajustesPend = (ajustesByItem.get(item.id) ?? []).filter((a) => a.estado === "Pendiente")
              const rubro = rubrosByEquipoId[parseEquipoId(item.equipo_id).numericId] ?? RUBROS_VACIOS
              return (
                <li key={item.id} className="rounded-lg border bg-card">
                  <div className="px-3 pt-3 sm:px-4">
                    <EquipoRubrosAuditoria data={rubro} />
                  </div>
                  <Link
                    href={`/equipos/${item.equipo_id}?auditoria=${encodeURIComponent(auditoria.id)}`}
                    className={cn(
                      "flex items-center gap-3 p-3 sm:p-4 transition-colors",
                      "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      item.resultado === "Pendiente" && editable && "bg-amber-50/40"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">
                        {eq?.tipo_equipo ?? "Equipo"}
                        {eq?.marca || eq?.modelo
                          ? ` · ${[eq?.marca, eq?.modelo].filter(Boolean).join(" ")}`
                          : ""}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        Serie: {eq?.numero_serie || "—"}
                        {eq?.estado ? ` · ${eq.estado}` : ""}
                        {ajustesPend.length > 0 ? ` · ${ajustesPend.length} corrección(es)` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {resultadoBadge(item.resultado)}
                      {editable && item.resultado === "Pendiente" && (
                        <span className="text-xs font-medium text-primary">Auditar →</span>
                      )}
                      {editable && item.resultado !== "Pendiente" && (
                        <span className="text-xs text-muted-foreground">Abrir ficha →</span>
                      )}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <EquiposEncontradosSection
        auditoriaId={auditoria.id}
        empresaId={auditoria.empresa_id}
        items={auditoria.equipos_encontrados}
        editable={editable}
        onMutated={refreshSoft}
      />

      <AlertDialog open={closeOpen} onOpenChange={setCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar esta auditoría?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendientesAlCerrar
                ? "Aún hay renglones sin revisar, ajustes pendientes de aprobación o equipos no registrados sin resolver. Puede cerrar de todos modos; los pendientes seguirán en las bandejas de soporte."
                : "Se marcará la auditoría como cerrada con la fecha de hoy."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {closeError && <p className="text-sm text-destructive px-6">{closeError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleClose()
              }}
              disabled={closing}
            >
              {closing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cerrar auditoría"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function resultadoBadge(resultado: ResultadoAuditoriaItem) {
  switch (resultado) {
    case "Encontrado":
      return <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">Encontrado</Badge>
    case "No encontrado":
      return <Badge className="bg-red-50 text-red-800 border-red-200">No encontrado</Badge>
    default:
      return <Badge variant="outline">Pendiente</Badge>
  }
}

interface EncontradosSectionProps {
  auditoriaId: string
  empresaId: string
  items: AuditoriaEquipoEncontradoWithEmpresa[]
  editable: boolean
  onMutated: () => void
}

function EquiposEncontradosSection({
  auditoriaId,
  empresaId,
  items,
  editable,
  onMutated,
}: EncontradosSectionProps) {
  const [showForm, setShowForm] = useState(false)
  const [tipoId, setTipoId] = useState("")
  const [marcaId, setMarcaId] = useState("")
  const [modeloId, setModeloId] = useState("")
  const [serie, setSerie] = useState("")
  const [estado, setEstado] = useState("Operativo")
  const [notas, setNotas] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [uso, setUso] = useState<UsoComputadora>("Color Center")
  const [procesador, setProcesador] = useState("")
  const [ram, setRam] = useState("")
  const [almacenamiento, setAlmacenamiento] = useState("")
  const [tipoAlmacenamiento, setTipoAlmacenamiento] = useState("")
  const [graficos, setGraficos] = useState("")
  const [windows, setWindows] = useState("")
  const [so64, setSo64] = useState(true)
  const [tipos, setTipos] = useState<{ id: string; nombre: string }[]>([])
  const [marcas, setMarcas] = useState<{ id: string; nombre: string }[]>([])
  const [modelos, setModelos] = useState<{ id: string; nombre: string; marca_id: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tipoNombre = tipos.find((t) => t.id === tipoId)?.nombre ?? null
  const esComputo = tipoNombre === "Equipo de Computo"
  const marcaNombre = marcas.find((m) => m.id === marcaId)?.nombre ?? null
  const modeloNombre = modelos.find((m) => m.id === modeloId)?.nombre ?? null

  useEffect(() => {
    if (!showForm) return
    fetch(`/api/catalogos/tipos-equipo?empresa_id=${encodeURIComponent(empresaId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setTipos(Array.isArray(data) ? data : []))
      .catch(() => setTipos([]))
  }, [showForm, empresaId])

  useEffect(() => {
    if (!showForm || !tipoId) {
      setMarcas([])
      return
    }
    const tipo = tipos.find((t) => t.id === tipoId)
    const q = new URLSearchParams({
      empresa_id: empresaId,
      tipo_equipo_id: tipoId,
    })
    if (tipo?.nombre) q.set("tipo_equipo", tipo.nombre)
    fetch(`/api/catalogos/marcas?${q}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setMarcas(Array.isArray(data) ? data : []))
      .catch(() => setMarcas([]))
  }, [showForm, empresaId, tipoId, tipos])

  useEffect(() => {
    if (!showForm || !marcaId) {
      setModelos([])
      return
    }
    fetch(
      `/api/catalogos/modelos?empresa_id=${encodeURIComponent(empresaId)}&marca_id=${encodeURIComponent(marcaId)}`
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setModelos(Array.isArray(data) ? data : []))
      .catch(() => setModelos([]))
  }, [showForm, empresaId, marcaId])

  const resetForm = () => {
    setTipoId("")
    setMarcaId("")
    setModeloId("")
    setSerie("")
    setEstado("Operativo")
    setNotas("")
    setDescripcion("")
    setUso("Color Center")
    setProcesador("")
    setRam("")
    setAlmacenamiento("")
    setTipoAlmacenamiento("")
    setGraficos("")
    setWindows("")
    setSo64(true)
    setError(null)
  }

  const submit = async () => {
    setError(null)
    setSaving(true)
    const payload: AuditoriaEncontradoPayload = {
      tipo_equipo_id: tipoId || null,
      tipo_equipo: tipoNombre,
      marca_id: marcaId || null,
      marca: marcaNombre,
      modelo_id: modeloId || null,
      modelo: modeloNombre,
      numero_serie: serie.trim() || null,
      estado: estado as AuditoriaEncontradoPayload["estado"],
      notas: notas.trim() || null,
      descripcion: descripcion.trim() || null,
      computadora: esComputo
        ? {
            uso,
            procesador: procesador.trim() || null,
            ram_gb: ram.trim() ? Number(ram) : null,
            almacenamiento_gb: almacenamiento.trim() ? Number(almacenamiento) : null,
            tipo_almacenamiento: (tipoAlmacenamiento as "SSD" | "HDD" | "") || null,
            graficos: graficos.trim() || null,
            windows_version: windows.trim() || null,
            so_64bits: so64,
          }
        : null,
    }
    try {
      const res = await fetch(`/api/auditorias/${auditoriaId}/encontrados`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo_equipo_id: tipoId ? Number(tipoId) : null,
          marca: marcaNombre,
          modelo: modeloNombre,
          numero_serie: serie.trim() || null,
          descripcion: descripcion.trim() || null,
          payload,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? "No se pudo registrar")
        setSaving(false)
        return
      }
      resetForm()
      setShowForm(false)
      onMutated()
    } catch {
      setError("Error de conexión.")
    }
    setSaving(false)
  }

  const estadoEncontradoBadge = (estadoEnc: string) => {
    if (estadoEnc === "Pendiente") return <Badge variant="outline">Pendiente</Badge>
    if (estadoEnc === "Dado de alta") return <Badge className="bg-emerald-50 text-emerald-800">Dado de alta</Badge>
    return <Badge variant="secondary">{estadoEnc}</Badge>
  }

  return (
    <section className="space-y-4 mb-8" aria-label="Equipos no registrados">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Equipos no registrados</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Borrador para soporte: llena lo que sepas (en compus el bloque es opcional).
          </p>
        </div>
        {editable && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              resetForm()
              setShowForm((v) => !v)
            }}
          >
            <Plus className="h-4 w-4 mr-1" />
            Agregar
          </Button>
        )}
      </div>

      {showForm && editable && (
        <Card>
          <CardContent className="pt-6 space-y-3">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select
                value={tipoId || "__none__"}
                onValueChange={(v) => {
                  setTipoId(v === "__none__" ? "" : v)
                  setMarcaId("")
                  setModeloId("")
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Tipo de equipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sin especificar</SelectItem>
                  {tipos.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Marca</Label>
                <Select
                  value={marcaId || undefined}
                  onValueChange={(v) => {
                    setMarcaId(v)
                    setModeloId("")
                  }}
                  disabled={!tipoId}
                >
                  <SelectTrigger className="min-h-11">
                    <SelectValue placeholder={tipoId ? "Marca" : "Elige tipo primero"} />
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
                    <SelectValue placeholder={marcaId ? "Modelo" : "Elige marca"} />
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
            </div>
            <Input
              placeholder="Número de serie"
              value={serie}
              onChange={(e) => setSerie(e.target.value)}
              className="min-h-11"
            />
            <div className="space-y-1.5">
              <Label>Estado propuesto</Label>
              <Select value={estado} onValueChange={setEstado}>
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
            <Textarea
              placeholder="Notas / descripción u otras señas"
              value={descripcion || notas}
              onChange={(e) => {
                setDescripcion(e.target.value)
                setNotas(e.target.value)
              }}
              rows={2}
            />

            {esComputo && (
              <div className="rounded-lg border p-3 space-y-3">
                <p className="text-sm font-medium">Computadora (opcional)</p>
                <p className="text-xs text-muted-foreground">
                  Si no conoces specs, déjalas vacías; soporte completa al dar de alta.
                </p>
                <Select value={uso} onValueChange={(v) => setUso(v as UsoComputadora)}>
                  <SelectTrigger className="min-h-11">
                    <SelectValue placeholder="Uso" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Color Center">Color Center</SelectItem>
                    <SelectItem value="Punto de Venta">Punto de Venta</SelectItem>
                  </SelectContent>
                </Select>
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
                  placeholder="Windows"
                  value={windows}
                  onChange={(e) => setWindows(e.target.value)}
                  className="min-h-11"
                />
                <label className="flex items-center gap-2 text-sm min-h-10">
                  <Checkbox checked={so64} onCheckedChange={(v) => setSo64(v === true)} />
                  SO 64 bits
                </label>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" className="min-h-11" disabled={saving} onClick={() => void submit()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar borrador a soporte"}
              </Button>
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No se han registrado equipos no listados en el sistema.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((enc) => (
            <li
              key={enc.id}
              className={cn(
                "rounded-lg border p-3 text-sm flex flex-wrap items-center justify-between gap-2",
                enc.estado === "Pendiente" && "border-amber-200 bg-amber-50/30"
              )}
            >
              <div>
                <p className="font-medium">
                  {[enc.tipo_equipo, enc.marca, enc.modelo].filter(Boolean).join(" · ") || "Equipo sin identificar"}
                </p>
                <p className="text-muted-foreground text-xs mt-0.5">
                  {[enc.numero_serie && `Serie: ${enc.numero_serie}`, enc.descripcion].filter(Boolean).join(" — ")}
                  {enc.payload ? " · borrador completo" : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {enc.payload && (
                  <Badge variant="outline" className="text-xs">
                    Borrador
                  </Badge>
                )}
                {estadoEncontradoBadge(enc.estado)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
