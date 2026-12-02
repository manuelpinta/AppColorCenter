-- Migración: columna uso en equipo_computadora (Color Center | Punto de Venta)
-- Ejecutar por empresa (cada BD Color Center)

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = @db AND table_name = 'equipo_computadora' AND column_name = 'uso'
    ),
    'SELECT 1',
    'ALTER TABLE equipo_computadora ADD COLUMN uso VARCHAR(20) NOT NULL DEFAULT ''Color Center'' COMMENT ''Color Center o Punto de Venta'''
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;