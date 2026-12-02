"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { SucursalFilterCombobox } from "@/components/sucursal-filter-combobox"
import { ClipboardCheck, Loader2, ChevronRight, Settings2 } from "lucide-react"
import type { AuditoriaWithEmpresa, ColorCenter, EstadoAuditoria } from "@/lib/types"
import { parseId, buildSucursalCompositeId } from "@/lib/data/ids"

interface AuditoriasContentProps {
  auditorias: AuditoriaWithEmpresa[]
  colorCenters: ColorCenter[]
  canAudit: boolean
  canWrite: boolean
  /** Roles de la sesión (para diagnosticar si falta `Auditoria`). */
  roles?: string[]
}

function estadoBadge(estado: EstadoAuditoria) {
  if (estado === "En curso") {
    return <Badge className="bg-amber-50 text-amber-800 border-amber-200">En curso</Badge>
  }
  return <Badge className="bg-slate-100 text-slate-700 border-slate-200">Cerrada</Badge>
}

function matchesSucursal(a: AuditoriaWithEmpresa, filterValue: string): boolean {
  if (filterValue === "all") return true
  const parsed = parseId(filterValue, "sucursal")
  return (
    a.sucursal_id === parsed.numericId && (!parsed.empresaId || a.empresa_id === parsed.empresaId)
  )
}

export function AuditoriasContent({
  auditorias,
  colorCenters,
  canAudit,
  canWrite,
  roles = [],
}: AuditoriasContentProps) {
  const router = useRouter()
  const [estadoFilter, setEstadoFilter] = useState<"all" | EstadoAuditoria>("all")
  const [regionFilter, setRegionFilter] = useState("all")
  const [sucursalFilter, setSucursalFilter] = useState("all")
  const [createOpen, setCreateOpen] = useState(false)
  const [createRegion, setCreateRegion] = useState("all")
  const [createSucursal, setCreateSucursal] = useState("")
  const [createNotas, setCreateNotas] = useState("")
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const regiones = useMemo(() => {
    const set = new Set<string>()
    for (const c of colorCenters) {
      if (c.cerrada) continue
      set.add(c.region?.trim() || "(Sin zona)")
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [colorCenters])

  const colorCentersForCreate = useMemo(() => {
    return colorCenters.filter((c) => {
      if (c.cerrada) return false
      if (createRegion === "all") return true
      const r = c.region?.trim() || "(Sin zona)"
      return r === createRegion
    })
  }, [colorCenters, createRegion])

  const colorCentersForFilter = useMemo(() => {
    if (regionFilter === "all") return colorCenters
    return colorCenters.filter((c) => (c.region?.trim() || "(Sin zona)") === regionFilter)
  }, [colorCenters, regionFilter])

  const sucursalNombreByKey = useMemo(() => {
    const map = new Map<string, { region: string }>()
    for (const c of colorCenters) {
      if (!c.empresa_id) continue
      const key = `${c.empresa_id}|${c.id}`
      map.set(key, { region: c.region?.trim() || "(Sin zona)" })
      const composite = buildSucursalCompositeId(
        c.empresa_id as Parameters<typeof buildSucursalCompositeId>[0],
        c
      )
      map.set(composite, { region: c.region?.trim() || "(Sin zona)" })
    }
    return map
  }, [colorCenters])

  const filtered = useMemo(() => {
    return auditorias.filter((a) => {
      if (estadoFilter !== "all" && a.estado !== estadoFilter) return false
      if (!matchesSucursal(a, sucursalFilter)) return false
      if (regionFilter !== "all") {
        const info =
          sucursalNombreByKey.get(`${a.empresa_id}|${a.sucursal_id}`) ||
          sucursalNombreByKey.get(a.sucursal_id)
        if (!info || info.region !== regionFilter) return false
      }
      return true
    })
  }, [auditorias, estadoFilter, sucursalFilter, regionFilter, sucursalNombreByKey])

  const openCreate = () => {
    setCreateRegion("all")
    setCreateSucursal("")
    setCreateNotas("")
    setCreateError(null)
    setCreateOpen(true)
  }

  const handleCreate = async () => {
    setCreateError(null)
    if (!createSucursal || createSucursal === "all") {
      setCreateError("Selecciona la zona y luego la sucursal a auditar.")
      return
    }
    const cc = colorCenters.find((c) => {
      if (!c.empresa_id || !c.id || c.cerrada) return false
      return buildSucursalCompositeId(c.empresa_id as Parameters<typeof buildSucursalCompositeId>[0], c) === createSucursal
    })
    if (!cc?.empresa_id) {
      setCreateError("No se pudo resolver la sucursal seleccionada.")
      return
    }
    setCreating(true)
    try {
      const res = await fetch("/api/auditorias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sucursal_id: createSucursal,
          empresa_id: cc.empresa_id,
          notas: createNotas.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCreateError(
          res.status === 409
            ? (data.error ?? "Ya hay una auditoría en curso para esta sucursal")
            : (data.error ?? "No se pudo crear la auditoría")
        )
        setCreating(false)
        return
      }
      if (!data.auditoria?.id) {
        setCreateError("La auditoría se creó, pero no se recibió su identificador.")
        setCreating(false)
        return
      }
      setCreateOpen(false)
      router.push(`/auditorias/${data.auditoria.id}`)
      router.refresh()
    } catch {
      setCreateError("Error de conexión. Intenta de nuevo.")
      setCreating(false)
    }
  }

  return (
    <>
      {!canAudit && (
        <Alert className="mb-4">
          <AlertTitle>No puedes crear auditorías con esta sesión</AlertTitle>
          <AlertDescription className="space-y-1">
            <p>
              El botón <strong>Nueva auditoría</strong> solo aparece con el rol Auth0{" "}
              <code className="text-xs">Auditoria</code>, o con{" "}
              <code className="text-xs">soporte</code> / <code className="text-xs">soporte-central</code>.
            </p>
            <p>
              Roles en tu sesión ahora:{" "}
              {roles.length > 0 ? (
                <span className="font-medium">{roles.join(", ")}</span>
              ) : (
                <span className="font-medium text-destructive">ninguno (el claim de roles está vacío)</span>
              )}
              . Si acabas de asignar el rol en Auth0, cierra sesión y vuelve a entrar.
            </p>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <CardTitle className="text-lg lg:text-xl">
              Auditorías ({filtered.length}
              {filtered.length !== auditorias.length ? ` de ${auditorias.length}` : ""})
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              {canWrite && (
                <Link href="/auditorias/ajustes">
                  <Button variant="outline" size="sm" className="min-h-11">
                    <Settings2 className="h-4 w-4 mr-2" />
                    Ajustes pendientes
                  </Button>
                </Link>
              )}
              {canAudit && (
                <Button size="sm" className="min-h-11" onClick={openCreate}>
                  <ClipboardCheck className="h-4 w-4 mr-2" />
                  Nueva auditoría
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-3">
            <Select
              value={estadoFilter}
              onValueChange={(v) => setEstadoFilter(v as "all" | EstadoAuditoria)}
            >
              <SelectTrigger
                aria-label="Estado"
                className="w-full sm:w-auto sm:min-w-[160px] h-10 min-h-[44px] sm:min-h-0"
              >
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Estado: Todas</SelectItem>
                <SelectItem value="En curso">En curso</SelectItem>
                <SelectItem value="Cerrada">Cerrada</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={regionFilter}
              onValueChange={(v) => {
                setRegionFilter(v)
                setSucursalFilter("all")
              }}
            >
              <SelectTrigger
                aria-label="Zona"
                className="w-full sm:w-auto sm:min-w-[180px] h-10 min-h-[44px] sm:min-h-0"
              >
                <SelectValue placeholder="Zona" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Zona: Todas</SelectItem>
                {regiones.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SucursalFilterCombobox
              value={sucursalFilter}
              onValueChange={setSucursalFilter}
              colorCenters={colorCentersForFilter}
              triggerClassName="w-full sm:w-auto min-h-[44px] sm:min-h-10"
            />
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <ClipboardCheck className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <p className="text-sm text-muted-foreground">
                {auditorias.length === 0
                  ? "Todavía no hay auditorías. Las tablas de BD no crean inventarios solos: hay que iniciar uno."
                  : "No hay auditorías que coincidan con los filtros."}
              </p>
              {canAudit && auditorias.length === 0 && (
                <Button className="min-h-11" onClick={openCreate}>
                  <ClipboardCheck className="h-4 w-4 mr-2" />
                  Nueva auditoría
                </Button>
              )}
            </div>
          ) : (
            <>
              <ul className="lg:hidden space-y-3">
                {filtered.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/auditorias/${a.id}`}
                      className="block rounded-lg border border-border bg-card p-4 active:bg-secondary/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{a.sucursal_nombre ?? `Sucursal ${a.sucursal_id}`}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">Inicio: {a.fecha_inicio}</p>
                          {a.auditor_nombre && (
                            <p className="text-xs text-muted-foreground">Auditor: {a.auditor_nombre}</p>
                          )}
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        {estadoBadge(a.estado)}
                        <span className="text-xs text-muted-foreground">
                          {a.revisados}/{a.total_items} revisados
                        </span>
                        {a.ajustes_pendientes > 0 && (
                          <Badge variant="outline" className="text-xs">
                            {a.ajustes_pendientes} ajuste{a.ajustes_pendientes !== 1 ? "s" : ""} pend.
                          </Badge>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-3 px-2 font-medium">Sucursal</th>
                      <th className="py-3 px-2 font-medium">Inicio</th>
                      <th className="py-3 px-2 font-medium">Estado</th>
                      <th className="py-3 px-2 font-medium">Auditor</th>
                      <th className="py-3 px-2 font-medium">Progreso</th>
                      <th className="py-3 px-2 font-medium">Ajustes pend.</th>
                      <th className="py-3 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((a) => (
                      <tr key={a.id} className="border-b hover:bg-muted/40">
                        <td className="py-3 px-2 font-medium">
                          {a.sucursal_nombre ?? `Sucursal ${a.sucursal_id}`}
                        </td>
                        <td className="py-3 px-2">{a.fecha_inicio}</td>
                        <td className="py-3 px-2">{estadoBadge(a.estado)}</td>
                        <td className="py-3 px-2 text-muted-foreground">{a.auditor_nombre ?? "—"}</td>
                        <td className="py-3 px-2">
                          {a.revisados}/{a.total_items}
                        </td>
                        <td className="py-3 px-2">{a.ajustes_pendientes > 0 ? a.ajustes_pendientes : "—"}</td>
                        <td className="py-3 px-2">
                          <Link href={`/auditorias/${a.id}`} className="text-primary hover:underline text-xs font-medium">
                            Ver
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva auditoría</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>1. Zona / región</Label>
              <Select
                value={createRegion}
                onValueChange={(v) => {
                  setCreateRegion(v)
                  setCreateSucursal("")
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="Elegir zona" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las zonas</SelectItem>
                  {regiones.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>2. Sucursal donde estás</Label>
              <SucursalFilterCombobox
                value={createSucursal}
                onValueChange={setCreateSucursal}
                colorCenters={colorCentersForCreate}
                placeholder="Seleccionar sucursal"
                allowAll={false}
                triggerClassName="w-full min-h-11"
              />
              <p className="text-xs text-muted-foreground">
                Al crear se abre el checklist con los datos del sistema para contrastarlos en sitio.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="auditoria-notas">Notas (opcional)</Label>
              <Textarea
                id="auditoria-notas"
                value={createNotas}
                onChange={(e) => setCreateNotas(e.target.value)}
                rows={3}
                placeholder="Observaciones iniciales…"
              />
            </div>
            {createError && (
              <p className="text-sm text-destructive" role="alert">
                {createError}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancelar
            </Button>
            <Button onClick={handleCreate} disabled={creating} className="min-h-11">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Crear y comenzar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}