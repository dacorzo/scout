"""El match nuevo (versión 10, 15-dic-2026).

upgrade(): copia de db/migraciones/0010_match_nuevo.sql, sin BEGIN; ni COMMIT;. Agrega el nivel pedido de cada
habilidad de la vacante, los requisitos mínimos de la vacante (promedio, sólo carreras / universidades preferidas),
el orden de importancia de las preferencias del estudiante (`estudiante_prioridad`), `postulacion.match_formula`, y
reemplaza `match_estudiante_vacante` con la fórmula nueva (las columnas de antes no cambian; las nuevas van al
final). Los niveles NO se renombran: basico = Básico, conoce = Intermedio, domina = Avanzado (desde la versión 6).

downgrade(): regresa la vista de la versión 9 (y `resumen_vacante`, que depende de ella) y quita lo agregado
(se pierden los niveles pedidos, los requisitos mínimos y el orden de las preferencias).

Revision ID: 0010_match_nuevo
Revises: 0009_unir_catalogos_con_ia
Create Date: 2026-12-15
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0010_match_nuevo"
down_revision: Union[str, Sequence[str], None] = "0009_unir_catalogos_con_ia"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(r"""ALTER TABLE vacante_habilidad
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
              END AS porcentaje_match) x;""")


def downgrade() -> None:
    op.execute(r"""DROP VIEW resumen_vacante;
DROP VIEW match_estudiante_vacante;
CREATE VIEW match_estudiante_vacante WITH (security_invoker = true) AS
WITH hab AS (
    SELECT e.usuario_id AS estudiante_id, v.id AS vacante_id,
           count(vh.habilidad_id) FILTER (WHERE vh.peso = 'necesaria')                        AS necesarias,
           count(eh.habilidad_id) FILTER (WHERE vh.peso = 'necesaria')                        AS necesarias_tiene,
           count(vh.habilidad_id) FILTER (WHERE vh.peso = 'suma_puntos')                      AS suman,
           count(eh.habilidad_id) FILTER (WHERE vh.peso = 'suma_puntos')                      AS suman_tiene
      FROM estudiante e
      CROSS JOIN vacante v
      LEFT JOIN vacante_habilidad vh  ON vh.vacante_id = v.id
      LEFT JOIN estudiante_habilidad eh
             ON eh.estudiante_id = e.usuario_id AND eh.habilidad_id = vh.habilidad_id
     GROUP BY e.usuario_id, v.id
), puntos AS (
    SELECT h.*,
           60 * CASE WHEN h.necesarias = 0 THEN 1 ELSE h.necesarias_tiene::numeric / h.necesarias END
         + 15 * CASE WHEN h.suman = 0      THEN 1 ELSE h.suman_tiene::numeric / h.suman END
         + 10 * CASE WHEN NOT EXISTS (SELECT 1 FROM vacante_carrera vc WHERE vc.vacante_id = h.vacante_id)
                       OR EXISTS (SELECT 1 FROM vacante_carrera vc JOIN estudiante e2 ON e2.carrera_id = vc.carrera_id
                                   WHERE vc.vacante_id = h.vacante_id AND e2.usuario_id = h.estudiante_id)
                     THEN 1 ELSE 0 END
         + 10 * CASE WHEN v.modalidad IS NULL
                       OR NOT EXISTS (SELECT 1 FROM estudiante_modalidad em WHERE em.estudiante_id = h.estudiante_id)
                       OR EXISTS (SELECT 1 FROM estudiante_modalidad em
                                   WHERE em.estudiante_id = h.estudiante_id AND em.modalidad = v.modalidad)
                     THEN 1 ELSE 0 END
         +  5 * CASE WHEN v.semestre_minimo IS NULL OR e.semestre >= v.semestre_minimo THEN 1 ELSE 0 END
           AS puntos
      FROM hab h
      JOIN vacante v    ON v.id = h.vacante_id
      JOIN estudiante e ON e.usuario_id = h.estudiante_id
)
SELECT estudiante_id, vacante_id,
       necesarias_tiene, necesarias, suman_tiene, suman,
       round(puntos)::int AS porcentaje_match,
       CASE WHEN puntos >= 70 THEN 'alta' WHEN puntos > 50 THEN 'media' ELSE 'baja' END AS compatibilidad
  FROM puntos;

-- Tarjetas de Mis vacantes y Detalle de vacante
CREATE VIEW resumen_vacante WITH (security_invoker = true) AS
SELECT v.id AS vacante_id, v.empresa_id,
       count(p.id) FILTER (WHERE p.interes_en IS NOT NULL)                                  AS interesados,
       count(p.id) FILTER (WHERE p.aplico_en IS NOT NULL)                                   AS aplicaron,
       count(p.id) FILTER (WHERE p.estado = 'interesado' AND p.revisada_en IS NULL)         AS por_revisar,
       count(p.id)                                                                          AS postulaciones,
       count(p.id) FILTER (WHERE p.es_super_like)                                           AS super_likes,
       (SELECT count(*) FROM vacante_vista vv WHERE vv.vacante_id = v.id)                   AS visualizaciones,
       (SELECT count(*) FROM vacante_vista vv WHERE vv.vacante_id = v.id
           AND vv.vista_en > now() - INTERVAL '7 days')                                     AS visualizaciones_semana,
       round(100.0 * count(p.id) FILTER (WHERE p.interes_en IS NOT NULL)
             / NULLIF((SELECT count(DISTINCT vv.estudiante_id) FROM vacante_vista vv WHERE vv.vacante_id = v.id), 0))
                                                                                            AS tasa_interes,
       CASE WHEN v.fecha_limite IS NOT NULL THEN GREATEST(v.fecha_limite - CURRENT_DATE, 0) END AS dias_restantes,
       round(avg(m.porcentaje_match) FILTER (WHERE p.id IS NOT NULL))                       AS match_promedio
  FROM vacante v
  LEFT JOIN postulacion p ON p.vacante_id = v.id
  LEFT JOIN match_estudiante_vacante m ON m.vacante_id = v.id AND m.estudiante_id = p.estudiante_id
 GROUP BY v.id;
DROP TABLE IF EXISTS estudiante_prioridad;
DROP TYPE IF EXISTS preferencia_estudiante;
ALTER TABLE postulacion DROP COLUMN IF EXISTS match_formula;
ALTER TABLE vacante DROP COLUMN IF EXISTS solo_universidades_preferidas,
                    DROP COLUMN IF EXISTS solo_carreras_preferidas,
                    DROP COLUMN IF EXISTS promedio_minimo;
ALTER TABLE vacante_habilidad DROP COLUMN IF EXISTS nivel_requerido;""")
