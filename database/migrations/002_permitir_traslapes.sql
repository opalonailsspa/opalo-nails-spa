-- ==============================================================================
-- Migración 002: Soporte para traslape de citas configurable desde la UI
-- y columnas adicionales de configuración del Spa (Ópalo Nails Spa)
-- ==============================================================================

-- 1. Eliminar la restricción física de no solapamiento para que el panel Admin
-- pueda activar o desactivar "Permitir traslapar citas" dinámicamente desde la UI.
ALTER TABLE reservas DROP CONSTRAINT IF EXISTS no_solapamiento_citas;

-- 2. Columnas opcionales de configuración de pagos en complejos
ALTER TABLE complejos
    ADD COLUMN IF NOT EXISTS llave_pago VARCHAR(100) DEFAULT '',
    ADD COLUMN IF NOT EXISTS bancolombia_numero VARCHAR(60) DEFAULT '';

-- 3. Asegurar que permitir_traslapes exista en reglas_turnos (default: true)
UPDATE complejos
SET reglas_turnos = COALESCE(reglas_turnos, '{}'::jsonb) || '{"permitir_traslapes": true}'::jsonb
WHERE slug = 'opalo-nails'
  AND (reglas_turnos IS NULL OR NOT (reglas_turnos ? 'permitir_traslapes'));
