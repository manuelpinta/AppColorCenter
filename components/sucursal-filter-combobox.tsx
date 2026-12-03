"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Building2, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ColorCenter } from "@/lib/types"
import { buildSucursalCompositeId } from "@/lib/data/ids"

interface SucursalFilterComboboxProps {
  value: string
  onValueChange: (value: string) => void
  colorCenters: ColorCenter[]
  placeholder?: string
  /** Si false, no ofrece "Todas las sucursales" (útil en formularios de alta). Default true. */
  allowAll?: boolean
  disabled?: boolean
  triggerClassName?: string
}

export function SucursalFilterCombobox({
  value,
  onValueChange,
  colorCenters,
  placeholder = "Sucursal",
  allowAll = true,
  disabled = false,
  triggerClassName,
}: SucursalFilterComboboxProps) {
  const [open, setOpen] = useState(false)

  const selected =
    !value || value === "all"
      ? null
      : colorCenters.find((c) =>
          (c.empresa_id && c.id ? buildSucursalCompositeId(c.empresa_id as any, c) : c.id) === value
        )

  const emptyLabel = allowAll && (!value || value === "all") ? "Todas las sucursales" : placeholder

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "h-10 justify-between font-normal min-w-[200px]",
            !selected && "text-muted-foreground",
            triggerClassName
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {selected ? `${selected.nombre_sucursal} (${selected.codigo_interno})` : emptyLabel}
            </span>
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar sucursal por nombre o código..." />
          <CommandList>
            <CommandEmpty>No hay sucursales que coincidan.</CommandEmpty>
            <CommandGroup>
              {allowAll && (
                <CommandItem
                  value="todas las sucursales"
                  onSelect={() => {
                    onValueChange("all")
                    setOpen(false)
                  }}
                >
                  Todas las sucursales
                </CommandItem>
              )}
              {colorCenters.map((cc) => {
                const compositeId =
                  cc.empresa_id && cc.id ? buildSucursalCompositeId(cc.empresa_id as any, cc) : cc.id
                return (
                  <CommandItem
                    key={compositeId}
                    value={`${cc.nombre_sucursal} ${cc.codigo_interno}`}
                    onSelect={() => {
                      onValueChange(compositeId)
                      setOpen(false)
                    }}
                  >
                    {cc.nombre_sucursal} ({cc.codigo_interno})
                    {cc.cerrada && <span className="ml-auto text-xs text-muted-foreground">Cerrada</span>}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
