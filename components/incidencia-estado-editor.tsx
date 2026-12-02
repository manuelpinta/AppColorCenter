"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Save, Settings2 } from "lucide-react"
import type { EstadoIncidencia, SeveridadIncidencia } from "@/lib/types"

interface IncidenciaEstadoEditorProps {
  /** Id compuesto (emp-X-n) usado en la URL de la API. */
  incidenciaId: string
  estado: EstadoIncidencia
  severidad: SeveridadIncidencia | null
  notas: string | null
}

export function IncidenciaEstadoEditor({ incidenciaId, estado, severidad, notas }: IncidenciaEstadoEditorProps) {
  const router = useRouter()
  const [estadoValue, setEstadoValue] = useState<EstadoIncidencia>(estado)
  const [severidadValue, setSeveridadValue] = useState<SeveridadIncidencia | "">(severidad ?? "")
  const [notasValue, setNotasValue] = useState(notas ?? "")
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const hasChanges =
    estadoValue !== estado ||
    (severidadValue || null) !== severidad ||
    notasValue.trim() !== (notas ?? "").trim()

  const handleSave = async () => {
    setError(null)
    setSaved(false)
    setIsSaving(true)
    try {
      const res = await fetch(`/api/incidencias/${encodeURIComponent(incidenciaId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estado: estadoValue,
          severidad: severidadValue || null,
          notas: notasValue.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? "Error al actualizar la incidencia")
        return
      }
      setSaved(true)
      router.refresh()
    } catch {
      setError("Error de conexión. Intenta de nuevo.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Settings2 className="h-5 w-5" />
          Gestionar incidencia
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg text-sm border border-destructive/20">
            {error}
          </div>
        )}
        {saved && !error && (
          <div className="bg-emerald-50 text-emerald-700 px-4 py-3 rounded-lg text-sm border border-emerald-200">
            Incidencia actualizada.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="editor-estado">Estado</Label>
            <Select
              value={estadoValue}
              onValueChange={(v) => {
                setEstadoValue(v as EstadoIncidencia)
                setSaved(false)
              }}
            >
              <SelectTrigger id="editor-estado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Reportada">Reportada</SelectItem>
                <SelectItem value="En atención">En atención</SelectItem>
                <SelectItem value="Resuelta">Resuelta</SelectItem>
                <SelectItem value="Cerrada">Cerrada</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="editor-severidad">Severidad</Label>
            <Select
              value={severidadValue || "none"}
              onValueChange={(v) => {
                setSeveridadValue(v === "none" ? "" : (v as SeveridadIncidencia))
                setSaved(false)
              }}
            >
              <SelectTrigger id="editor-severidad">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin clasificar</SelectItem>
                <SelectItem value="Baja">Baja</SelectItem>
                <SelectItem value="Media">Media</SelectItem>
                <SelectItem value="Alta">Alta</SelectItem>
                <SelectItem value="Crítica">Crítica</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="editor-notas">Notas</Label>
          <Textarea
            id="editor-notas"
            value={notasValue}
            onChange={(e) => {
              setNotasValue(e.target.value)
              setSaved(false)
            }}
            placeholder="Observaciones, seguimiento..."
            rows={3}
            className="resize-none"
          />
        </div>

        <Button type="button" onClick={handleSave} disabled={isSaving || !hasChanges}>
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Guardando...
            </>
          ) : (
            <>
              <Save className="h-4 w-4 mr-2" />
              Guardar cambios
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
