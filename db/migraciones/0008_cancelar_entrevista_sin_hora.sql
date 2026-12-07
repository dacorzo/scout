-- Scout — migración 0008: cancelar una entrevista que nunca tuvo hora (versión 8, 6-dic-2026)
--
-- Al cerrar una vacante con gente en proceso, o al cerrarse sola una postulación a los 30 días, se cancelan
-- sus entrevistas pendientes. Una entrevista «por agendar» no tiene hora, y la regla `entrevista_check1`
-- pedía hora en cualquier estado que no fuera «por agendar»: el cierre fallaba con «Falta la hora de la
-- entrevista». Ahora «cancelada» tampoco pide hora. Sólo afloja una regla.

BEGIN;
ALTER TABLE entrevista DROP CONSTRAINT IF EXISTS entrevista_check1;
ALTER TABLE entrevista ADD CONSTRAINT entrevista_check1
    CHECK (estado IN ('por_agendar', 'cancelada') OR inicia_en IS NOT NULL);
COMMIT;
