-- Scout — migración 0005: tres niveles de habilidad (versión 6, 5-dic-2026)
--
-- La app del estudiante tiene tres niveles (Básico, Intermedio, Avanzado) y la base sólo
-- dos. Se agrega 'basico' después de 'conoce':  basico = Básico · conoce = Intermedio · domina = Avanzado.
-- Sólo agrega: las habilidades que ya están guardadas no cambian. El match no usa el nivel.

BEGIN;
ALTER TYPE nivel_habilidad ADD VALUE IF NOT EXISTS 'basico' AFTER 'conoce';
COMMIT;
