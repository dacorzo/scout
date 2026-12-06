-- Scout — migración 0006: mensaje de la empresa en la entrevista (versión 7, 5-dic-2026)
--
-- Al pasar a alguien a entrevista, la empresa puede escribirle un mensaje y cómo prepararse; el estudiante los
-- ve en su pantalla de Entrevista. Y cuándo avisó el estudiante que ya agendó (sin tener que decir la hora).
-- Sólo agrega (columnas opcionales).

BEGIN;
ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS mensaje VARCHAR(1000);
ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS preparacion VARCHAR(1000);
-- «Ya agendé» sin hora: el estudiante avisa que agendó en la liga de la empresa; la empresa pone la hora
ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS estudiante_agendo_en TIMESTAMPTZ;
COMMIT;
