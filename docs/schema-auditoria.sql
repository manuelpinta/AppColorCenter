-- Migracion: modulo de Auditoria de inventario
-- Ejecutar por empresa (cada BD Color Center). Idempotente: se puede correr varias veces.
--
-- auditorias                      Una visita de auditoria a una sucursal (una sola 'En curso' por sucursal).
-- auditoria_items                 Un renglon por equipo registrado en la sucursal al iniciar la auditoria.
-- auditoria_ajustes               Correcciones de datos propuestas por el auditor; soporte las aprueba o rechaza.
-- auditoria_equipos_encontrados   Equipos fisicamente presentes que no estan en el sistema.
-- incidencias.auditoria_id        Incidencias levantadas durante una auditoria.

CREATE TABLE IF NOT EXISTS auditorias (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sucursal_id INT NOT NULL,
  auditor_id INT DEFAULT NULL COMMENT 'FK a usuarios',
  fecha_inicio DATE NOT NULL,
  fecha_cierre DATE DEFAULT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'En curso' COMMENT 'En curso | Cerrada',
  notas TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_auditorias_sucursal (sucursal_id),
  KEY idx_auditorias_estado (estado),
  CONSTRAINT fk_auditorias_auditor FOREIGN KEY (auditor_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS auditoria_items (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  auditoria_id INT NOT NULL,
  equipo_id INT NOT NULL,
  resultado VARCHAR(20) NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente | Encontrado | No encontrado',
  datos_correctos TINYINT(1) DEFAULT NULL,
  comentario TEXT DEFAULT NULL,
  incidencia_id INT DEFAULT NULL,
  revisado_por_id INT DEFAULT NULL COMMENT 'FK a usuarios',
  revisado_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_aud_items_auditoria_equipo (auditoria_id, equipo_id),
  KEY idx_aud_items_equipo (equipo_id),
  KEY idx_aud_items_resultado (resultado),
  CONSTRAINT fk_aud_items_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_items_equipo FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_items_incidencia FOREIGN KEY (incidencia_id) REFERENCES incidencias(id) ON DELETE SET NULL,
  CONSTRAINT fk_aud_items_revisado FOREIGN KEY (revisado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS auditoria_ajustes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  auditoria_id INT NOT NULL,
  auditoria_item_id INT NOT NULL,
  equipo_id INT NOT NULL,
  campo VARCHAR(50) NOT NULL COMMENT 'numero_serie | marca_id | modelo_id | estado | notas | uso | campos de cómputo | anio_fabricacion | mes_fabricacion',
  valor_anterior VARCHAR(500) DEFAULT NULL COMMENT 'Valor crudo (id para marca_id/modelo_id)',
  valor_propuesto VARCHAR(500) DEFAULT NULL COMMENT 'Valor crudo (id para marca_id/modelo_id)',
  valor_anterior_texto VARCHAR(500) DEFAULT NULL COMMENT 'Texto legible (nombre de marca/modelo)',
  valor_propuesto_texto VARCHAR(500) DEFAULT NULL COMMENT 'Texto legible (nombre de marca/modelo)',
  estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente | Aprobado | Rechazado',
  propuesto_por_id INT DEFAULT NULL COMMENT 'FK a usuarios',
  revisado_por_id INT DEFAULT NULL COMMENT 'FK a usuarios',
  revisado_at DATETIME DEFAULT NULL,
  motivo_rechazo TEXT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_aud_ajustes_estado (estado),
  KEY idx_aud_ajustes_auditoria (auditoria_id),
  KEY idx_aud_ajustes_equipo (equipo_id),
  CONSTRAINT fk_aud_ajustes_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_ajustes_item FOREIGN KEY (auditoria_item_id) REFERENCES auditoria_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_ajustes_equipo FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_ajustes_propuesto FOREIGN KEY (propuesto_por_id) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_aud_ajustes_revisado FOREIGN KEY (revisado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS auditoria_equipos_encontrados (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  auditoria_id INT NOT NULL,
  tipo_equipo_id INT DEFAULT NULL,
  marca VARCHAR(255) DEFAULT NULL,
  modelo VARCHAR(255) DEFAULT NULL,
  numero_serie VARCHAR(100) DEFAULT NULL,
  descripcion TEXT DEFAULT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente | Dado de alta | Descartado',
  equipo_creado_id INT DEFAULT NULL,
  registrado_por_id INT DEFAULT NULL COMMENT 'FK a usuarios',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_aud_enc_auditoria (auditoria_id),
  KEY idx_aud_enc_estado (estado),
  CONSTRAINT fk_aud_enc_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id) ON DELETE CASCADE,
  CONSTRAINT fk_aud_enc_tipo FOREIGN KEY (tipo_equipo_id) REFERENCES cat_tipos_equipo(id) ON DELETE SET NULL,
  CONSTRAINT fk_aud_enc_equipo FOREIGN KEY (equipo_creado_id) REFERENCES equipos(id) ON DELETE SET NULL,
  CONSTRAINT fk_aud_enc_registrado FOREIGN KEY (registrado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

SET @db := DATABASE();

-- Borrador rico de equipos no registrados (formulario completo / PC opcional)
SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = @db AND table_name = 'auditoria_equipos_encontrados' AND column_name = 'payload_json'
    ),
    'SELECT 1',
    'ALTER TABLE auditoria_equipos_encontrados ADD COLUMN payload_json JSON DEFAULT NULL COMMENT ''Borrador completo propuesto por el auditor'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = @db AND table_name = 'incidencias' AND column_name = 'auditoria_id'
    ),
    'SELECT 1',
    'ALTER TABLE incidencias ADD COLUMN auditoria_id INT DEFAULT NULL COMMENT ''Auditoria en la que se levanto la incidencia'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.statistics
      WHERE table_schema = @db AND table_name = 'incidencias' AND index_name = 'idx_incidencias_auditoria'
    ),
    'SELECT 1',
    'CREATE INDEX idx_incidencias_auditoria ON incidencias(auditoria_id)'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.table_constraints
      WHERE constraint_schema = @db AND table_name = 'incidencias' AND constraint_name = 'fk_incidencias_auditoria'
    ),
    'SELECT 1',
    'ALTER TABLE incidencias ADD CONSTRAINT fk_incidencias_auditoria FOREIGN KEY (auditoria_id) REFERENCES auditorias(id) ON DELETE SET NULL'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
