-- Seguimiento de auditorías de activo fijo.
-- Ejecutar en cada base de empresa. Idempotente.

SET @db := DATABASE();

-- Año y mes de fabricación
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = @db AND table_name = 'equipos' AND column_name = 'anio_fabricacion'),
    'SELECT 1',
    'ALTER TABLE equipos ADD COLUMN anio_fabricacion SMALLINT DEFAULT NULL COMMENT ''Año de fabricación'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = @db AND table_name = 'equipos' AND column_name = 'mes_fabricacion'),
    'SELECT 1',
    'ALTER TABLE equipos ADD COLUMN mes_fabricacion TINYINT DEFAULT NULL COMMENT ''Mes de fabricación 1-12, opcional'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Quién guardó el equipo por última vez
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = @db AND table_name = 'equipos' AND column_name = 'modificado_por_id'),
    'SELECT 1',
    'ALTER TABLE equipos ADD COLUMN modificado_por_id INT DEFAULT NULL COMMENT ''FK a usuarios; último usuario que guardó el equipo'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = @db AND table_name = 'equipos' AND constraint_name = 'fk_equipos_modificado_por'),
    'SELECT 1',
    'ALTER TABLE equipos ADD CONSTRAINT fk_equipos_modificado_por FOREIGN KEY (modificado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Hoja de servicio entre las fotos del mantenimiento
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = @db AND table_name = 'mantenimiento_fotos' AND column_name = 'es_hoja_servicio'),
    'SELECT 1',
    'ALTER TABLE mantenimiento_fotos ADD COLUMN es_hoja_servicio TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = foto de la hoja de servicio / soporte técnico'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Semáforo al cerrar, igual que auditorias.estado: texto controlado, no catálogo.
-- En curso no se guarda (la app muestra Pendiente).
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = @db AND table_name = 'auditorias' AND column_name = 'semaforo'),
    'SELECT 1',
    'ALTER TABLE auditorias ADD COLUMN semaforo VARCHAR(20) DEFAULT NULL COMMENT ''Completa | Diferencias | Seguimiento'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.statistics WHERE table_schema = @db AND table_name = 'auditorias' AND index_name = 'idx_auditorias_semaforo'),
    'SELECT 1',
    'CREATE INDEX idx_auditorias_semaforo ON auditorias(semaforo)'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
