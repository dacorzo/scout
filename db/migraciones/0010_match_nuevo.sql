-- Scout — migración 0010: el match nuevo (versión 10, 15-dic-2026)
--
-- Fórmula (fuente de verdad: backend/app/services/match.py; versión de la fórmula «2026-12-15»):
--   match = ∏ BM_i · √(habilidades · preferencias)
--   habilidades  = 0.8·M + 0.2·G   (M = indispensables, G = deseables; crédito = min(nivel / nivel pedido, 1))
--   preferencias = Σ SP_j·α_j / Σ α_j,  α_j = 1 − (lugar_j − 1)/n
--   Redondeo: floor(100·match + 0.5). Alta ≥ 70, media 50–69, baja ≤ 49.
--
-- Sólo agrega y reemplaza la vista del match:
-- 1. Niveles: NO se renombran. `nivel_habilidad` ya tiene los tres desde la versión 6:
--    basico = Básico (1), conoce = Intermedio (2), domina = Avanzado (3).
-- 2. `vacante_habilidad.nivel_requerido` (Básico si no se dice).
-- 3. `vacante.promedio_minimo`, `solo_carreras_preferidas` y `solo_universidades_preferidas`: requisitos mínimos.
-- 4. `preferencia_estudiante` y `estudiante_prioridad`: el orden de importancia de las preferencias de cada estudiante.
-- 5. `postulacion.match_formula`: con qué fórmula se calculó `match_al_postular`.
-- 6. `match_estudiante_vacante`: la fórmula nueva. Las columnas de antes siguen igual (mismo nombre y tipo, mismo
--    orden) y las nuevas van al final, así que `resumen_vacante` no se toca.
-- La tabla nueva, con la seguridad por filas encendida y sin permisos, como todas.

BEGIN;

ALTER TABLE vacante_habilidad
    ADD COLUMN IF NOT EXISTS nivel_requerido nivel_habilidad NOT NULL DEFAULT 'basico';   -- versión 10

ALTER TABLE vacante
    ADD COLUMN IF NOT EXISTS promedio_minimo NUMERIC(4,2) CHECK (promedio_minimo BETWEEN 0 AND 10),   -- versión 10
    ADD COLUMN IF NOT EXISTS solo_carreras_preferidas BOOLEAN NOT NULL DEFAULT FALSE,                -- versión 10
    ADD COLUMN IF NOT EXISTS solo_universidades_preferidas BOOLEAN NOT NULL DEFAULT FALSE;           -- versión 10

ALTER TABLE postulacion
    ADD COLUMN IF NOT EXISTS match_formula VARCHAR(10);   -- versión 10: fecha de la fórmula de match_al_postular

CREATE TYPE preferencia_estudiante AS ENUM
    ('area_interes', 'tipo_puesto', 'modalidad', 'ciudad', 'sueldo', 'disponibilidad');

-- El orden de importancia de las preferencias de cada estudiante (1 = la más importante).
CREATE TABLE IF NOT EXISTS estudiante_prioridad (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    preferencia    preferencia_estudiante,
    posicion       SMALLINT NOT NULL CHECK (posicion BETWEEN 1 AND 6),
    PRIMARY KEY (estudiante_id, preferencia),
    UNIQUE (estudiante_id, posicion) DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE estudiante_prioridad ENABLE ROW LEVEL SECURITY;

-- % de match (versión 10, fórmula «2026-12-15»; la misma que backend/app/services/match.py, que es la
-- fuente de verdad: una prueba revisa que den lo mismo).
--   habilidades: crédito de cada una = min(nivel del estudiante / nivel pedido, 1), 0 si no la tiene
--     (Básico 1, Intermedio 2, Avanzado 3). Se cuenta en sextos para que todo sea entero: crédito·6.
--     Con las dos listas: 0.8·M + 0.2·G = (4·cm·ng + cg·nm) / (30·nm·ng). Sólo una: esa. Ninguna: no hay.
--     TODO(decisión 1): con «las deseables no tapan a las indispensables» sería M·(0.8 + 0.2·G)
--     = cm·(24·ng + cg) / (180·nm·ng). Cambiarlo aquí y en COMBINAR_HABILIDADES de match.py.
--   preferencias: sólo las que el estudiante tiene (activas). Peso w = n − lugar + 1 (= α·n; la n se cancela).
--     El lugar sale de estudiante_prioridad, compactado entre las activas (1, 3, 4 = 1, 2, 3); las que no ordenó
--     van después de las ordenadas, empatadas; si no ordenó ninguna, todas pesan igual.
--     TODO(decisión 2): sueldo no visible cuenta como no cumplido. TODO(decisión 3): sueldo y ciudad son
--     preferencias, no requisitos. Vacante remota: la ciudad cuenta como cumplida.
--   requisitos (BM): semestre mínimo, promedio mínimo, carrera (sólo con solo_carreras_preferidas y alguna carrera
--     en la lista) y universidad (igual). Si falta uno: 0 y elegible = false (faltantes dice cuáles).
--   match: √(habilidades · preferencias); si falta un término, el otro; si faltan los dos, NULL (sin match).
--     Redondeo exacto, floor(100·x + 0.5): con raíz, k = (⌊√⌊40000·q⌋⌋ + 1) / 2 (q = h·p, fracción de enteros).
-- La vista califica cualquier vacante: lo que ve el estudiante ya filtra las cerradas y vencidas.
CREATE OR REPLACE VIEW match_estudiante_vacante WITH (security_invoker = true) AS
SELECT e.usuario_id AS estudiante_id, v.id AS vacante_id,
       h.necesarias_tiene, h.necesarias, h.suman_tiene, h.suman,
       x.porcentaje_match,
       CASE WHEN x.porcentaje_match >= 70 THEN 'alta' WHEN x.porcentaje_match >= 50 THEN 'media'
            WHEN x.porcentaje_match IS NOT NULL THEN 'baja' END AS compatibilidad,
       cardinality(g.faltantes) = 0 AS elegible,
       g.faltantes,
       round(s.num::numeric / s.den, 3)::float8 AS puntaje_habilidades,
       round(pr.num::numeric / pr.den, 3)::float8 AS puntaje_preferencias,
       '2026-12-15'::varchar(10) AS formula
  FROM estudiante e
 CROSS JOIN vacante v
 CROSS JOIN LATERAL (
       SELECT count(*) FILTER (WHERE vh.peso = 'necesaria')                                AS necesarias,
              count(eh.habilidad_id) FILTER (WHERE vh.peso = 'necesaria')                  AS necesarias_tiene,
              count(*) FILTER (WHERE vh.peso = 'suma_puntos')                              AS suman,
              count(eh.habilidad_id) FILTER (WHERE vh.peso = 'suma_puntos')                AS suman_tiene,
              COALESCE(sum(c.sextos) FILTER (WHERE vh.peso = 'necesaria'), 0)              AS cm,
              COALESCE(sum(c.sextos) FILTER (WHERE vh.peso = 'suma_puntos'), 0)            AS cg
         FROM vacante_habilidad vh
         LEFT JOIN estudiante_habilidad eh ON eh.estudiante_id = e.usuario_id AND eh.habilidad_id = vh.habilidad_id
        CROSS JOIN LATERAL (
              SELECT LEAST(   -- ojo: LEAST ignora los NULL, por eso el COALESCE va adentro (sin la habilidad = 0)
                         COALESCE(CASE eh.nivel WHEN 'basico' THEN 1 WHEN 'conoce' THEN 2 WHEN 'domina' THEN 3 END, 0)
                       * (6 / CASE vh.nivel_requerido WHEN 'basico' THEN 1 WHEN 'conoce' THEN 2 WHEN 'domina' THEN 3 END),
                       6) AS sextos) c
        WHERE vh.vacante_id = v.id) h
 CROSS JOIN LATERAL (
       SELECT CASE WHEN h.necesarias > 0 AND h.suman > 0 THEN 4 * h.cm * h.suman + h.cg * h.necesarias
                   WHEN h.necesarias > 0 THEN h.cm
                   WHEN h.suman > 0 THEN h.cg END AS num,
              CASE WHEN h.necesarias > 0 AND h.suman > 0 THEN 30 * h.necesarias * h.suman
                   WHEN h.necesarias > 0 THEN 6 * h.necesarias
                   WHEN h.suman > 0 THEN 6 * h.suman END AS den) s
 CROSS JOIN LATERAL (
       SELECT sum(w * ok::int) AS num, sum(w) AS den
         FROM (SELECT a.ok, count(*) OVER () + 1
                          - CASE WHEN p.posicion IS NULL THEN count(p.posicion) OVER () + 1
                                 ELSE row_number() OVER (ORDER BY p.posicion) END AS w
                 FROM (VALUES
                       ('area_interes'::preferencia_estudiante,
                        EXISTS (SELECT 1 FROM estudiante_area_interes ea WHERE ea.estudiante_id = e.usuario_id),
                        EXISTS (SELECT 1 FROM estudiante_area_interes ea
                                 WHERE ea.estudiante_id = e.usuario_id AND ea.area_interes_id = v.area_interes_id)),
                       ('tipo_puesto',
                        EXISTS (SELECT 1 FROM estudiante_tipo_puesto et WHERE et.estudiante_id = e.usuario_id),
                        EXISTS (SELECT 1 FROM estudiante_tipo_puesto et
                                 WHERE et.estudiante_id = e.usuario_id AND et.tipo = v.tipo)),
                       ('modalidad',
                        EXISTS (SELECT 1 FROM estudiante_modalidad em WHERE em.estudiante_id = e.usuario_id),
                        EXISTS (SELECT 1 FROM estudiante_modalidad em
                                 WHERE em.estudiante_id = e.usuario_id AND em.modalidad = v.modalidad)),
                       ('ciudad',
                        EXISTS (SELECT 1 FROM estudiante_ciudad_deseada ec WHERE ec.estudiante_id = e.usuario_id),
                        v.modalidad IS NOT DISTINCT FROM 'remoto'
                        OR EXISTS (SELECT 1 FROM estudiante_ciudad_deseada ec
                                    WHERE ec.estudiante_id = e.usuario_id AND ec.ciudad_id = v.ciudad_id)),
                       ('sueldo',
                        e.sueldo_minimo_deseado IS NOT NULL,
                        COALESCE(v.sueldo_visible
                                 AND COALESCE(v.sueldo_maximo, v.sueldo_minimo) >= e.sueldo_minimo_deseado, false)),
                       ('disponibilidad',
                        e.disponible_desde IS NOT NULL OR e.horas_por_semana IS NOT NULL,
                        (e.disponible_desde IS NULL OR v.fecha_inicio IS NULL OR e.disponible_desde <= v.fecha_inicio)
                        AND (e.horas_por_semana IS NULL OR v.horas_por_semana IS NULL
                             OR e.horas_por_semana >= v.horas_por_semana))
                      ) AS a (preferencia, activa, ok)
                 LEFT JOIN estudiante_prioridad p
                        ON p.estudiante_id = e.usuario_id AND p.preferencia = a.preferencia
                WHERE a.activa) pesos) pr
 CROSS JOIN LATERAL (
       SELECT array_remove(ARRAY[
                  CASE WHEN v.semestre_minimo IS NOT NULL AND NOT COALESCE(e.semestre >= v.semestre_minimo, false)
                       THEN 'semestre' END,
                  CASE WHEN v.promedio_minimo IS NOT NULL AND NOT COALESCE(e.promedio >= v.promedio_minimo, false)
                       THEN 'promedio' END,
                  CASE WHEN v.solo_carreras_preferidas
                        AND EXISTS (SELECT 1 FROM vacante_carrera vc WHERE vc.vacante_id = v.id)
                        AND NOT EXISTS (SELECT 1 FROM vacante_carrera vc
                                         WHERE vc.vacante_id = v.id AND vc.carrera_id = e.carrera_id)
                       THEN 'carrera' END,
                  CASE WHEN v.solo_universidades_preferidas
                        AND EXISTS (SELECT 1 FROM vacante_universidad vu WHERE vu.vacante_id = v.id)
                        AND NOT EXISTS (SELECT 1 FROM vacante_universidad vu
                                         WHERE vu.vacante_id = v.id AND vu.universidad_id = e.universidad_id)
                       THEN 'universidad' END
              ]::varchar(20)[], NULL) AS faltantes) g
 CROSS JOIN LATERAL (
       SELECT CASE WHEN cardinality(g.faltantes) > 0 THEN 0
                   WHEN s.den IS NULL AND pr.den IS NULL THEN NULL
                   WHEN pr.den IS NULL THEN floor(100 * s.num::numeric / s.den + 0.5)::int
                   WHEN s.den IS NULL THEN floor(100 * pr.num::numeric / pr.den + 0.5)::int
                   ELSE ((floor(sqrt(floor(40000 * (s.num * pr.num)::numeric / (s.den * pr.den))))::bigint + 1) / 2)::int
              END AS porcentaje_match) x;

COMMIT;
