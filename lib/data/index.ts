// Empresas y configuración
export {
  APP_EMPRESAS,
  PINTACOMEX_EMPRESA_ID,
  getEmpresas,
  getEmpresaById,
} from "./empresas"

// Catálogos
export {
  getCatalogoNombres,
  getTiposEquipo,
  getMarcasEquipo,
  getMarcasEquipoByTipo,
  getModelosByMarca,
  getArrendadores,
  crearMarca,
  crearModelo,
  crearArrendador,
} from "./catalogos"

// IDs compuestos (sin lib/db — seguro para cliente)
export {
  buildSucursalCompositeId,
  buildSucursalCompositeIdFromIds,
  parseId,
  parseSucursalId,
  buildEquipoCompositeId,
  parseEquipoId,
  resolveDefaultEquipoIdForForm,
  findEquipoForMantenimientoRow,
} from "./ids"

// Sucursales
export {
  getSucursalesByEmpresa,
  getSucursalesByEmpresaConCerradas,
  getSucursalesByEmpresaAndZona,
  getRegionesDisponibles,
  getRegionesDisponiblesAllBases,
  getRegionesFromColorCenters,
  getColorCentersAllBases,
  getColorCentersConCerradasAllBases,
  getSucursalByCompositeId,
} from "./sucursales"

export { getEquiposAndColorCentersForMantenimientoCrear } from "./mantenimiento-form-data"

// Equipos
export {
  getEquipos,
  getEquiposBySucursal,
  getEquiposByEmpresa,
  getEquipoById,
  actualizarEquipo,
  crearEquipo,
  findEquipoInAllBases,
  getEquiposAllBases,
} from "./equipos"
export type { EquipoWithEmpresa } from "@/lib/types"

// Fotos de equipo
export {
  getFotosByEquipoId,
  getFotoEquipoUrl,
  crearFotoEquipo,
  eliminarFotoEquipo,
} from "./fotos"

// Fotos de mantenimiento
export {
  getFotosByMantenimientoId,
  getFotoMantenimientoUrl,
  crearFotoMantenimiento,
  eliminarFotoMantenimiento,
} from "./mantenimiento-fotos"

// Computadora (especificaciones)
export { getComputadoraByEquipoId, actualizarComputadora } from "./computadora"

// Incidencias
export {
  getIncidencias,
  getIncidenciasByEquipoId,
  getIncidenciasBySucursalId,
  getIncidenciaById,
  crearIncidencia,
  actualizarIncidencia,
  getIncidenciasByAuditoriaId,
  getIncidenciasAllBases,
  findIncidenciaInAllBases,
} from "./incidencias"
export type { IncidenciaWithEmpresa } from "@/lib/types"

// Mantenimientos
export {
  getMantenimientos,
  getMantenimientosByIncidenciaId,
  getMantenimientosByEquipoId,
  getMantenimientoById,
  crearMantenimiento,
  actualizarMantenimiento,
  getMantenimientosAllBases,
  findMantenimientoInAllBases,
} from "./mantenimientos"
export type { MantenimientoWithEmpresa } from "@/lib/types"

// Movimientos de equipo
export {
  getMovimientosByEquipoId,
  registrarMovimientoEquipo,
} from "./movimientos"

// Usuarios (helpers para reportado_por / técnico)
export {
  getOrCreateUsuarioByNombre,
  getNombreUsuarioById,
  getOrCreateUsuarioFromAuth0,
} from "./usuarios"

// Auditorías de inventario
export {
  getAuditorias,
  getAuditoriaById,
  getAuditoriasBySucursalId,
  getAuditoriaDetalle,
  getAuditoriaItemById,
  getAjusteById,
  getEquipoEncontradoById,
  getUltimaAuditoriaByEquipoId,
  getAuditoriaEnCursoByEquipoId,
  findEncontradoInAllBases,
  getAuditoriasAllBases,
  findAuditoriaInAllBases,
  getAjustesPendientesAllBases,
  getEncontradosPendientesAllBases,
  crearAuditoria,
  marcarItem,
  linkIncidenciaToItem,
  proponerAjuste,
  resolverAjuste,
  registrarEquipoEncontrado,
  actualizarEquipoEncontrado,
  cerrarAuditoria,
  actualizarNotasAuditoria,
  auditoriaWithEmpresa,
  auditoriaItemWithEmpresa,
  auditoriaAjusteWithEmpresa,
  auditoriaEncontradoWithEmpresa,
  auditoriaDetalleWithEmpresa,
} from "./auditorias"
export type { UltimaAuditoriaEquipo, AuditoriaEnCursoEquipo } from "./auditorias"
export type {
  AuditoriaWithEmpresa,
  AuditoriaItemWithEmpresa,
  AuditoriaAjusteWithEmpresa,
  AuditoriaEquipoEncontradoWithEmpresa,
  AuditoriaDetalleWithEmpresa,
} from "@/lib/types"
