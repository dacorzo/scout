"""Cerrar con aviso y candidatos en espera (versión 8, 5-dic-2026).

upgrade(): copia de db/migraciones/0007_cierres_y_espera.sql, sin BEGIN; ni COMMIT;. Los valores nuevos de los enum (`estado_postulacion`
'cerrado', `tipo_notificacion` 'candidatos_en_espera') van en su propia transacción; lo demás (columna `cierre`,
cambios de estado, historial, `espera_postulacion`, `resumen_empresa`, `respuesta_empresa`) en la de Alembic.

downgrade(): no se puede quitar un valor de un enum sin rehacer el tipo; esta migración no tiene vuelta.

Revision ID: 0007_cierres_y_espera
Revises: 0006_mensaje_de_entrevista
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0007_cierres_y_espera"
down_revision: Union[str, Sequence[str], None] = "0006_mensaje_de_entrevista"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None



def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE estado_postulacion ADD VALUE IF NOT EXISTS 'cerrado'")
        op.execute("ALTER TYPE tipo_notificacion ADD VALUE IF NOT EXISTS 'candidatos_en_espera'")
    op.execute(r'''
ALTER TABLE postulacion ADD COLUMN IF NOT EXISTS cierre VARCHAR(20);
ALTER TABLE postulacion ADD CONSTRAINT postulacion_cierre_valido
    CHECK (cierre IS NULL OR cierre IN ('vacante', 'sin_respuesta'));
ALTER TABLE postulacion ADD CONSTRAINT postulacion_cerrada_con_cierre
    CHECK (estado <> 'cerrado' OR cierre IS NOT NULL);

-- Qué estado puede seguir a cuál: se agrega «cerrado» desde las etapas abiertas sin oferta
CREATE OR REPLACE FUNCTION revisar_cambio_de_estado() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.estado NOT IN ('interesado', 'invitado') THEN
            RAISE EXCEPTION 'Una postulación empieza como «interesado» o «invitado»';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.estado IS NOT DISTINCT FROM OLD.estado THEN
        RETURN NEW;
    END IF;
    IF (OLD.estado::text, NEW.estado::text) NOT IN (
        ('interesado', 'invitado'), ('interesado', 'rechazado'), ('interesado', 'retirado'), ('interesado', 'cerrado'),
        ('invitado',   'aplico'),   ('invitado',   'declinado'), ('invitado',   'rechazado'), ('invitado',   'cerrado'),
        ('aplico',     'entrevista'), ('aplico',   'rechazado'), ('aplico',     'retirado'), ('aplico',     'cerrado'),
        ('entrevista', 'oferta'),   ('entrevista', 'rechazado'), ('entrevista', 'aplico'), ('entrevista', 'retirado'),
        ('entrevista', 'cerrado'),
        ('oferta',     'contratado'), ('oferta',   'declinado'), ('oferta',     'entrevista')) THEN
        RAISE EXCEPTION 'Cambio de estado no permitido: % → %', OLD.estado, NEW.estado;
    END IF;
    IF NEW.estado = 'aplico' AND OLD.estado = 'invitado' THEN
        IF NOT EXISTS (SELECT 1 FROM postulacion_documento WHERE postulacion_id = NEW.id AND tipo = 'cv') THEN
            RAISE EXCEPTION 'Falta el CV para aplicar';
        END IF;
        IF EXISTS (SELECT 1 FROM vacante_documento_requerido r
                    WHERE r.vacante_id = NEW.vacante_id
                      AND NOT EXISTS (SELECT 1 FROM postulacion_documento pd
                                       WHERE pd.postulacion_id = NEW.id AND pd.tipo = r.tipo)) THEN
            RAISE EXCEPTION 'Faltan documentos que pide la vacante';
        END IF;
        IF EXISTS (SELECT 1 FROM vacante_pregunta q
                    WHERE q.vacante_id = NEW.vacante_id AND q.obligatoria AND NOT q.privada
                      AND NOT EXISTS (SELECT 1 FROM respuesta_pregunta r
                                       WHERE r.postulacion_id = NEW.id AND r.pregunta_id = q.id)) THEN
            RAISE EXCEPTION 'Faltan respuestas obligatorias';
        END IF;
    END IF;
    IF NEW.estado = 'entrevista' AND NOT EXISTS (
        SELECT 1 FROM entrevista WHERE postulacion_id = NEW.id AND estado <> 'cancelada') THEN
        RAISE EXCEPTION 'Falta registrar la entrevista (al menos la liga para agendarla)';
    END IF;
    IF NEW.estado = 'oferta' AND NOT EXISTS (SELECT 1 FROM oferta WHERE postulacion_id = NEW.id) THEN
        RAISE EXCEPTION 'Falta registrar la oferta';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- El historial guarda también el mensaje del cierre (el que ve el estudiante)
CREATE OR REPLACE FUNCTION anotar_historial_postulacion() RETURNS trigger AS $$
DECLARE
    v_quien   UUID := NULLIF(current_setting('scout.usuario_id', true), '')::uuid;
    v_mensaje TEXT := NULLIF(current_setting('scout.mensaje_historial', true), '');
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO postulacion_historial (postulacion_id, estado, cambiado_por)
        VALUES (NEW.id, NEW.estado, v_quien);
    ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
        INSERT INTO postulacion_historial (postulacion_id, estado_anterior, estado, mensaje, cambiado_por)
        VALUES (NEW.id, OLD.estado, NEW.estado,
                CASE WHEN NEW.estado IN ('rechazado', 'cerrado') THEN NEW.mensaje_rechazo ELSE left(v_mensaje, 500) END,
                v_quien);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Desde cuándo espera cada candidato a que la empresa haga algo (y cuántos días, fecha de CDMX).
-- Sólo cuenta cuando la siguiente jugada es de la empresa: Mostró interés, Aplicó, o Entrevista ya hecha
-- (o el estudiante avisó que agendó y falta la hora). Invitado y Oferta esperan al estudiante.
CREATE OR REPLACE FUNCTION espera_de_postulaciones(p_ahora TIMESTAMPTZ)
RETURNS TABLE (postulacion_id INTEGER, vacante_id INTEGER, espera_desde TIMESTAMPTZ, dias_en_espera INTEGER) AS $$
    SELECT p.id, p.vacante_id, x.desde,
           ((p_ahora AT TIME ZONE 'America/Mexico_City')::date - (x.desde AT TIME ZONE 'America/Mexico_City')::date)
      FROM postulacion p
      JOIN vacante v ON v.id = p.vacante_id AND v.estado IN ('activa', 'pausada')
      CROSS JOIN LATERAL (
          SELECT max(ph.cambiado_en) AS entro FROM postulacion_historial ph
           WHERE ph.postulacion_id = p.id AND ph.estado = p.estado) h
      LEFT JOIN LATERAL (
          SELECT en.estado, en.inicia_en, en.duracion_min, en.estudiante_agendo_en FROM entrevista en
           WHERE en.postulacion_id = p.id AND en.estado <> 'cancelada'
           ORDER BY en.creada_en DESC, en.id DESC LIMIT 1) e ON p.estado = 'entrevista'
      CROSS JOIN LATERAL (
          SELECT CASE
              WHEN p.estado <> 'entrevista' OR e.estado IS NULL THEN COALESCE(h.entro, p.actualizada_en)
              WHEN e.estado = 'por_agendar' THEN e.estudiante_agendo_en          -- sin aviso: espera al estudiante
              WHEN e.estado = 'agendada' AND e.inicia_en > p_ahora THEN NULL      -- todavía no es la entrevista
              ELSE GREATEST(COALESCE(h.entro, p.actualizada_en), e.inicia_en + make_interval(mins => e.duracion_min))
          END AS desde) x
     WHERE p.estado IN ('interesado', 'aplico', 'entrevista') AND x.desde IS NOT NULL;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE VIEW espera_postulacion WITH (security_invoker = true) AS
SELECT * FROM espera_de_postulaciones(now());

-- «Esperan más de 7 días»: con la espera de arriba (antes: sólo los que mostraron interés sin revisar)
CREATE OR REPLACE VIEW resumen_empresa WITH (security_invoker = true) AS
SELECT em.id AS empresa_id,
       (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = em.id
           AND p.estado IN ('interesado', 'invitado', 'aplico', 'entrevista', 'oferta'))   AS candidatos_activos,
       (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = em.id AND p.creada_en > now() - INTERVAL '7 days')            AS candidatos_nuevos_semana,
       (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = em.id AND p.estado = 'interesado' AND p.revisada_en IS NULL)  AS sin_revisar,
       (SELECT count(*) FROM espera_postulacion ep JOIN vacante v ON v.id = ep.vacante_id
         WHERE v.empresa_id = em.id AND ep.dias_en_espera >= 7)                             AS esperan_mas_de_7_dias,
       (SELECT count(*) FROM vacante v WHERE v.empresa_id = em.id AND v.estado = 'activa')  AS vacantes_activas,
       (SELECT count(*) FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
          JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = em.id AND en.estado = 'agendada'
           AND en.inicia_en >= date_trunc('week', now())
           AND en.inicia_en <  date_trunc('week', now()) + INTERVAL '7 days')               AS entrevistas_semana,
       (SELECT count(*) FROM empresa_vista ev WHERE ev.empresa_id = em.id
           AND ev.vista_en > now() - INTERVAL '7 days')                                     AS visitas_perfil_semana,
       (SELECT count(*) FROM empresa_guardada eg WHERE eg.empresa_id = em.id)               AS estudiantes_que_la_guardaron,
       (SELECT count(*) FROM vacante_vista vv JOIN vacante v ON v.id = vv.vacante_id
         WHERE v.empresa_id = em.id AND vv.vista_en > now() - INTERVAL '7 days')            AS vistas_vacantes_semana,
       (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = em.id AND p.estado = 'contratado')                            AS estudiantes_contratados
  FROM empresa em;

-- Un cierre por falta de respuesta no es una respuesta
CREATE OR REPLACE VIEW respuesta_empresa WITH (security_invoker = true) AS
WITH ultimas AS (
    SELECT p.id, p.creada_en, p.cierre, v.empresa_id,
           row_number() OVER (PARTITION BY v.empresa_id ORDER BY p.creada_en DESC) AS n
      FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
     WHERE p.origen = 'estudiante'
), primera_respuesta AS (
    SELECT u.empresa_id, u.id, u.creada_en, u.cierre,
           (SELECT min(ph.cambiado_en) FROM postulacion_historial ph
             WHERE ph.postulacion_id = u.id AND ph.estado <> 'interesado'
               AND NOT (ph.estado = 'cerrado' AND u.cierre = 'sin_respuesta')) AS respondida_en
      FROM ultimas u WHERE u.n <= 30
)
SELECT em.id AS empresa_id,
       round(100.0 * count(r.respondida_en) / NULLIF(count(r.id), 0))                        AS tasa_respuesta,
       round(avg(EXTRACT(EPOCH FROM (r.respondida_en - r.creada_en)) / 86400))               AS dias_tipicos_respuesta
  FROM empresa em
  LEFT JOIN primera_respuesta r ON r.empresa_id = em.id
 GROUP BY em.id;
''')


def downgrade() -> None:
    raise NotImplementedError("0007 no tiene vuelta: los valores nuevos de los enum no se pueden quitar.")
