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
  AuditoriaEquipoEncontradoWithEmpresa,
  ColorCenter,
  ResultadoAuditoriaItem,
} from "@/lib/types"
import type { EquipoWithEmpresa } from "@/lib/types"
import { ArrowLeft, Loader2, Plus } from "lucide-react"
import { cn } from "@/lib/utils"

interface AuditoriaChecklistProps {
  auditoria: AuditoriaDetalleWithEmpresa
  canAudit: boolean
  canWrite: boolean
  colorCenters: ColorCenter[]
  equipos: EquipoWithEmpresa[]
}

export function AuditoriaChecklist({ auditoria, canAudit }: AuditoriaChecklistProps) {
  const router = useRouter()
  const enCurso = auditoria.estado === "En curso"
  const editable = enCurso && canAudit

  const [itemFilter, setItemFilter] = useState<"pendientes" | "todos">("pendientes")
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
        href="/auditorias"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a auditorías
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
              return (
                <li key={item.id}>
                  <Link
                    href={`/equipos/${item.equipo_id}`}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border bg-card p-3 sm:p-4 transition-colors",
                      "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      item.resultado === "Pendiente" && editable && "border-amber-200/80"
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
  const [marca, setMarca] = useState("")
  const [modelo, setModelo] = useState("")
  const [serie, setSerie] = useState("")
  const [descripcion, setDescripcion] = useState("")
  const [tipos, setTipos] = useState<{ id: string; nombre: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!showForm) return
    fetch(`/api/catalogos/tipos-equipo?empresa_id=${encodeURIComponent(empresaId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setTipos(Array.isArray(data) ? data : []))
      .catch(() => setTipos([]))
  }, [showForm, empresaId])

  const resetForm = () => {
    setTipoId("")
    setMarca("")
    setModelo("")
    setSerie("")
    setDescripcion("")
    setError(null)
  }

  const submit = async () => {
    setError(null)
    setSaving(true)
    try {
      const res = await fetch(`/api/auditorias/${auditoriaId}/encontrados`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo_equipo_id: tipoId ? Number(tipoId) : null,
          marca: marca.trim() || null,
          modelo: modelo.trim() || null,
          numero_serie: serie.trim() || null,
          descripcion: descripcion.trim() || null,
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

  const estadoEncontradoBadge = (estado: string) => {
    if (estado === "Pendiente") return <Badge variant="outline">Pendiente</Badge>
    if (estado === "Dado de alta") return <Badge className="bg-emerald-50 text-emerald-800">Dado de alta</Badge>
    return <Badge variant="secondary">{estado}</Badge>
  }

  return (
    <section className="space-y-4 mb-8" aria-label="Equipos no registrados">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Equipos no registrados</h2>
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
              <Label>Tipo (opcional)</Label>
              <Select value={tipoId || "__none__"} onValueChange={(v) => setTipoId(v === "__none__" ? "" : v)}>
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
              <Input placeholder="Marca" value={marca} onChange={(e) => setMarca(e.target.value)} className="min-h-11" />
              <Input placeholder="Modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} className="min-h-11" />
            </div>
            <Input
              placeholder="Número de serie"
              value={serie}
              onChange={(e) => setSerie(e.target.value)}
              className="min-h-11"
            />
            <Textarea
              placeholder="Descripción u otras señas"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={2}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" className="min-h-11" disabled={saving} onClick={() => void submit()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Registrar"}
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
                </p>
              </div>
              {estadoEncontradoBadge(enc.estado)}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
