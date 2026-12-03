export interface Empresa {
  id: string
  nombre: string
  codigo: string
  pais: string
  regiones: string[]
  total_sucursales: number
  created_at: string
}

export interface ColorCenter {
  id: string
  empresa_id: string
  codigo_interno: string
  nombre_sucursal: string
  region: string | null
  ubicacion: string | null
  responsable: string | null
  fecha_instalacion: string | null
  estado: "Operativo" | "Mantenimiento" | "Inactivo"
  notas: string | null
  created_at: string
  updated_at: string
  /** Sucursal cerrada en la base comun (FechaTerm) que aún tiene equipos o incidencias registrados. Solo lectura. */
  cerrada?: boolean
  fecha_cierre?: string | null
}

/** Nombre en cat_tipos_equipo. "Equipo de Computo" sigue siendo el tipo con ficha de PC. */
export type TipoEquipo =
  | "Tintometrico"
  | "Mezcladora"
  | "Regulador"
  | "Equipo de Computo"
  | (string & {})

export type TipoPropiedadEquipo = "Propio" | "Arrendado"

export type UsoComputadora = "Color Center" | "Punto de Venta"

export interface Equipo {
  id: string
  color_center_id: string
  tipo_equipo: TipoEquipo
  marca: string | null
  modelo: string | null
  numero_serie: string | null
  fecha_compra: string | null
  tipo_propiedad: TipoPropiedadEquipo
  arrendador: string | null
  /** Fecha de vencimiento del contrato de arrendamiento (solo cuando tipo_propiedad = Arrendado). */
  fecha_vencimiento_arrendamiento: string | null
  /** Número de contrato de arrendamiento (solo cuando tipo_propiedad = Arrendado). */
  numero_contrato: string | null
  estado: "Operativo" | "Mantenimiento" | "Inactivo" | "Fuera de Servicio"
  ultima_calibracion: string | null
  proxima_revision: string | null
  codigo_qr: string | null
  /** @deprecated Usar fotos del equipo (galería con fecha) en su lugar. */
  foto_url: string | null
  documentos_url: string | null
  notas: string | null
  /** Uso de la computadora (solo tipo Equipo de Computo); null en otros tipos. */
  uso_computadora?: UsoComputadora | null
  /** Año de fabricación. null si la columna aún no existe o no se capturó. */
  anio_fabricacion?: number | null
  /** Mes de fabricación (1-12). Puede ir vacío. */
  mes_fabricacion?: number | null
  /** Usuario local que guardó el equipo por última vez. null en registros anteriores a este dato. */
  modificado_por_id?: string | null
  modificado_por_nombre?: string | null
  created_at: string
  updated_at: string
}

/** Especificaciones de equipo tipo Equipo de Computo (solo para ese tipo). */
export interface EquipoComputadora {
  equipo_id: string
  uso: UsoComputadora
  procesador: string | null
  ram_gb: number | null
  almacenamiento_gb: number | null
  tipo_almacenamiento: "SSD" | "HDD" | null
  graficos: string | null
  windows_version: string | null
  so_64bits: boolean
  created_at: string
  updated_at: string
}

/** Foto del equipo para ver estado; varias por equipo, cada una con fecha. */
export interface FotoEquipo {
  id: string
  equipo_id: string
  url: string
  /** Fecha en que se tomó la foto (para ver estado en el tiempo). */
  fecha_foto: string
  descripcion: string | null
  created_at: string
}

/** Foto de mantenimiento; varias por mantenimiento, cada una con fecha. */
export interface FotoMantenimiento {
  id: string
  mantenimiento_id: string
  url: string
  fecha_foto: string
  descripcion: string | null
  /** Foto marcada como hoja de servicio / soporte técnico. */
  es_hoja_servicio: boolean
  created_at: string
}

/** Último mantenimiento del equipo, para la ficha y la auditoría. */
export interface UltimoServicioResumen {
  mantenimiento_id: string
  fecha_mantenimiento: string
  tipo: "Preventivo" | "Correctivo"
  realizado_por: "Interno" | "Externo"
  tecnico_responsable: string | null
  hoja_servicio_url: string | null
}

export interface Mantenimiento {
  id: string
  equipo_id: string
  /** Si el mantenimiento surgió de un reporte de incidencia. */
  incidencia_id: string | null
  tipo: "Preventivo" | "Correctivo"
  /** Si lo realizó nuestro soporte (Interno) o se llevó con externo (Externo). */
  realizado_por: "Interno" | "Externo"
  /** Nombre del técnico cuando realizado_por = Interno y hay tecnico_id. */
  tecnico_responsable: string | null
  fecha_mantenimiento: string
  descripcion: string
  piezas_cambiadas: string | null
  tiempo_fuera_servicio: number | null
  costo: number | null
  estado: "Pendiente" | "En Proceso" | "Completado"
  notas: string | null
  created_at: string
  updated_at: string
}

/** Severidad de una incidencia (opcional). */
export type SeveridadIncidencia = "Baja" | "Media" | "Alta" | "Crítica"

/** Estado del flujo de una incidencia. */
export type EstadoIncidencia = "Reportada" | "En atención" | "Resuelta" | "Cerrada"

/** Reporte de un problema (falla, avería, riesgo). Puede derivar en uno o más mantenimientos. */
export interface Incidencia {
  id: string
  /** Equipo afectado (opcional si se reporta a nivel sucursal). */
  equipo_id: string | null
  /** Sucursal donde se reporta (si no hay equipo específico, o para contexto). */
  sucursal_id: string
  /** Usuario que registró la incidencia (asignado automáticamente al crear). */
  quien_reporta: string | null
  fecha_reporte: string
  descripcion: string
  severidad: SeveridadIncidencia | null
  estado: EstadoIncidencia
  notas: string | null
  /** Auditoría de origen (null/undefined si se reportó manualmente o la columna aún no existe). */
  auditoria_id?: string | null
  created_at: string
}

/** Registro de un movimiento de equipo de una sucursal a otra (para historial). */
export interface MovimientoEquipo {
  id: string
  equipo_id: string
  sucursal_origen_id: string
  sucursal_destino_id: string
  fecha_movimiento: string
  motivo: string | null
  registrado_por: string | null
  created_at: string
}

export interface ColorCenterWithEquipos extends ColorCenter {
  equipos: Equipo[]
}

export interface EquipoWithMantenimientos extends Equipo {
  mantenimientos: Mantenimiento[]
}

export interface EmpresaWithSucursales extends Empresa {
  sucursales: ColorCenter[]
}

/** Equipo con empresa_id e id compuesto para listados multi-DB (uso en cliente sin cargar lib/db). */
export type EquipoWithEmpresa = Equipo & { id: string; empresa_id: string }

/** Mantenimiento con empresa_id e id compuesto para listados multi-DB. */
export type MantenimientoWithEmpresa = Mantenimiento & { id: string; empresa_id: string }

/** Incidencia con empresa_id e id compuesto para listados multi-DB. */
export type IncidenciaWithEmpresa = Incidencia & { id: string; empresa_id: string }

// =====================================================================
// Auditoría de inventario
// =====================================================================

export type EstadoAuditoria = "En curso" | "Cerrada"

/** Semáforo de la auditoría. Pendiente = sigue en curso. Los otros tres se calculan al cerrar. */
export type SemaforoAuditoria = "Pendiente" | "Completa" | "Diferencias" | "Seguimiento"

export type SemaforoCierre = Exclude<SemaforoAuditoria, "Pendiente">

export type ResultadoAuditoriaItem = "Pendiente" | "Encontrado" | "No encontrado"

export type EstadoAjuste = "Pendiente" | "Aprobado" | "Rechazado"

export type EstadoEquipoEncontrado = "Pendiente" | "Dado de alta" | "Descartado"

/** Campos del equipo que el auditor puede proponer corregir (soporte aprueba antes de aplicar). */
export const CAMPOS_AJUSTABLES = [
  "numero_serie",
  "marca_id",
  "modelo_id",
  "estado",
  "notas",
  "uso",
  "procesador",
  "ram_gb",
  "almacenamiento_gb",
  "tipo_almacenamiento",
  "graficos",
  "windows_version",
  "so_64bits",
  "anio_fabricacion",
  "mes_fabricacion",
] as const

export type CampoAjustable = (typeof CAMPOS_AJUSTABLES)[number]

/** Etiquetas legibles para bandeja y formularios de auditoría. */
export const CAMPO_AJUSTABLE_LABELS: Record<CampoAjustable, string> = {
  numero_serie: "Número de serie",
  marca_id: "Marca",
  modelo_id: "Modelo",
  estado: "Estado del equipo",
  notas: "Notas",
  uso: "Uso (computadora)",
  procesador: "Procesador",
  ram_gb: "RAM (GB)",
  almacenamiento_gb: "Almacenamiento (GB)",
  tipo_almacenamiento: "Tipo de almacenamiento",
  graficos: "Gráficos",
  windows_version: "Versión de Windows",
  so_64bits: "SO 64 bits",
  anio_fabricacion: "Año de fabricación",
  mes_fabricacion: "Mes de fabricación",
}

/** Datos del equipo para mostrar en renglones de auditoría y ajustes. */
export interface AuditoriaEquipoResumen {
  /** Sucursal actual del equipo (puede diferir de la auditada si se movió). */
  sucursal_id: string | null
  tipo_equipo: TipoEquipo | null
  marca: string | null
  modelo: string | null
  numero_serie: string | null
  estado: Equipo["estado"] | null
  uso_computadora: UsoComputadora | null
}

export interface Auditoria {
  id: string
  sucursal_id: string
  sucursal_nombre?: string | null
  auditor_id: string | null
  auditor_nombre: string | null
  /** AAAA-MM-DD */
  fecha_inicio: string
  /** AAAA-MM-DD */
  fecha_cierre: string | null
  estado: EstadoAuditoria
  /** null si la columna aún no existe. En curso se muestra como Pendiente aunque el valor guardado sea null. */
  semaforo: SemaforoAuditoria | null
  notas: string | null
  created_at: string
  updated_at: string
  total_items: number
  /** Renglones con resultado distinto de Pendiente. */
  revisados: number
  encontrados: number
  no_encontrados: number
  ajustes_pendientes: number
  /** Equipos encontrados no registrados en estado Pendiente. */
  encontrados_pendientes: number
}

export interface AuditoriaItem {
  id: string
  auditoria_id: string
  equipo_id: string
  equipo: AuditoriaEquipoResumen | null
  resultado: ResultadoAuditoriaItem
  datos_correctos: boolean | null
  comentario: string | null
  incidencia_id: string | null
  revisado_por_id: string | null
  revisado_por_nombre: string | null
  revisado_at: string | null
  created_at: string
  updated_at: string
}

export interface AuditoriaAjuste {
  id: string
  auditoria_id: string
  auditoria_item_id: string
  equipo_id: string
  equipo: AuditoriaEquipoResumen | null
  /** Sucursal auditada. */
  sucursal_id: string
  sucursal_nombre?: string | null
  campo: CampoAjustable
  /** Valor crudo (id para marca_id/modelo_id). */
  valor_anterior: string | null
  valor_propuesto: string | null
  /** Texto legible (nombre de marca/modelo; igual al crudo en los demás campos). */
  valor_anterior_texto: string | null
  valor_propuesto_texto: string | null
  estado: EstadoAjuste
  propuesto_por_id: string | null
  propuesto_por_nombre: string | null
  revisado_por_id: string | null
  revisado_por_nombre: string | null
  revisado_at: string | null
  motivo_rechazo: string | null
  created_at: string
}

/** Borrador rico de un equipo no registrado (sugerencia para soporte). */
export type AuditoriaEncontradoPayload = {
  tipo_equipo_id?: string | null
  tipo_equipo?: string | null
  marca_id?: string | null
  marca?: string | null
  modelo_id?: string | null
  modelo?: string | null
  numero_serie?: string | null
  estado?: Equipo["estado"] | null
  notas?: string | null
  descripcion?: string | null
  computadora?: {
    uso?: UsoComputadora | null
    procesador?: string | null
    ram_gb?: number | null
    almacenamiento_gb?: number | null
    tipo_almacenamiento?: "SSD" | "HDD" | null
    graficos?: string | null
    windows_version?: string | null
    so_64bits?: boolean | null
  } | null
}

export interface AuditoriaEquipoEncontrado {
  id: string
  auditoria_id: string
  /** Sucursal auditada. */
  sucursal_id: string
  sucursal_nombre?: string | null
  tipo_equipo_id: string | null
  tipo_equipo: TipoEquipo | null
  marca: string | null
  modelo: string | null
  numero_serie: string | null
  descripcion: string | null
  /** Borrador completo opcional (JSON) para que soporte cree el equipo prefilling. */
  payload: AuditoriaEncontradoPayload | null
  estado: EstadoEquipoEncontrado
  equipo_creado_id: string | null
  registrado_por_id: string | null
  registrado_por_nombre: string | null
  created_at: string
  updated_at: string
}

/** `equipos_encontrados` (no registrados) no se llama `encontrados` para no chocar con el conteo de Auditoria. */
export type AuditoriaDetalle = Auditoria & {
  items: AuditoriaItem[]
  ajustes: AuditoriaAjuste[]
  equipos_encontrados: AuditoriaEquipoEncontrado[]
}

/**
 * Variantes multi-DB: `id`, `auditoria_id`, `auditoria_item_id` e `incidencia_id` como `emp-X-n`;
 * `equipo_id` y `equipo_creado_id` como id compuesto de equipo (`CODIGO-sucursal-id`, igual que EquipoWithEmpresa.id).
 */
export type AuditoriaWithEmpresa = Auditoria & { id: string; empresa_id: string }
export type AuditoriaItemWithEmpresa = AuditoriaItem & { id: string; empresa_id: string }
export type AuditoriaAjusteWithEmpresa = AuditoriaAjuste & { id: string; empresa_id: string }
export type AuditoriaEquipoEncontradoWithEmpresa = AuditoriaEquipoEncontrado & { id: string; empresa_id: string }
export type AuditoriaDetalleWithEmpresa = AuditoriaWithEmpresa & {
  items: AuditoriaItemWithEmpresa[]
  ajustes: AuditoriaAjusteWithEmpresa[]
  equipos_encontrados: AuditoriaEquipoEncontradoWithEmpresa[]
}

/** Equipo que dejó la auditoría en amarillo o rojo. No es una tabla. */
export interface AvisoEquipoPendiente {
  equipo_id: string | null
  etiqueta: string
  motivo: string
}

/** Vista de seguimiento: una auditoría cerrada en amarillo o rojo. No es una tabla. */
export interface AvisoAuditoria {
  id: string
  auditoria_id: string
  sucursal_nombre: string | null
  semaforo: SemaforoCierre
  titulo: string
  detalle: string | null
  created_at: string
  equipos: AvisoEquipoPendiente[]
}

export type AvisoAuditoriaWithEmpresa = AvisoAuditoria & { id: string; empresa_id: string; auditoria_id: string }
