import { requireWrite, userCanEditNormatividadFields } from "@/lib/auth-roles"
import { EquipoForm } from "@/components/equipo-form"
import { findEncontradoInAllBases, getColorCentersAllBases } from "@/lib/data"
import { getEmpresasForCurrentUser } from "@/lib/data/empresas-auth"
import { buildSucursalCompositeIdFromIds } from "@/lib/data/ids"
import type { EmpresaId } from "@/lib/empresas-config"

export default async function NuevoEquipoPage({
  searchParams,
}: {
  searchParams: Promise<{ color_center_id?: string; encontrado_id?: string }>
}) {
  await requireWrite("/equipos")
  const params = await searchParams
  const [empresas, colorCenters, showLeasingFields, encontradoFound] = await Promise.all([
    getEmpresasForCurrentUser(),
    getColorCentersAllBases(),
    userCanEditNormatividadFields(),
    params.encontrado_id ? findEncontradoInAllBases(params.encontrado_id) : Promise.resolve(null),
  ])

  const prefill = encontradoFound?.encontrado.payload ?? null
  const defaultCc =
    params.color_center_id ||
    (encontradoFound
      ? buildSucursalCompositeIdFromIds(
          encontradoFound.empresaId as EmpresaId,
          encontradoFound.encontrado.sucursal_id
        )
      : undefined)

  const encontradoCompositeId = encontradoFound
    ? `${encontradoFound.empresaId}-${encontradoFound.encontrado.id}`
    : params.encontrado_id ?? null

  return (
    <div className="px-4 py-6 pb-24 lg:pb-8 lg:px-8 lg:py-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight">Registrar Nuevo Equipo</h1>
        <p className="text-sm lg:text-base text-muted-foreground mt-1.5">
          {encontradoFound
            ? "Prefill desde borrador de auditoría — completa o corrige antes de guardar."
            : "Completa la informacion del equipo"}
        </p>
      </div>

      <EquipoForm
        empresas={empresas}
        colorCenters={colorCenters}
        defaultColorCenterId={defaultCc}
        auditoriaPrefill={prefill}
        encontradoId={encontradoCompositeId}
        showLeasingFields={showLeasingFields}
      />
    </div>
  )
}
