"""Lo que trae el esquema de David (versión 4, 25-nov-2026).

upgrade(): copia de db/migraciones/0003_lo_que_trae_el_esquema_de_david.sql.
  · PARTE_1 (valores nuevos de tipos fijos) va fuera de la transacción, en un
    autocommit_block: PostgreSQL no deja usar un valor nuevo de un tipo fijo
    en la misma transacción que lo agrega.
  · PARTE_2 va sin BEGIN; ni COMMIT; (Alembic abre su propia transacción).
  Va COPIADO aquí, no leído del archivo, para que no cambie si el archivo cambia.

downgrade(): deja la base como la versión 3 (0002). Los valores agregados a
tipo_documento, estado_vacante, estado_entrevista y tipo_notificacion se
quedan: PostgreSQL no deja quitarlos sin rehacer el tipo, y no estorban.
Se pierden ofertas, documentos extra enviados, fotos y beneficios de empresa,
notas en respuesta y demás datos de la versión 4. Falla si hay entrevistas
sin hora (en la versión 3 la hora es obligatoria).

Revision ID: 0003_lo_que_trae_el_esquema_de_david
Revises: 0002_pasos_publicar_vacante_y_registro
Create Date: 2026-11-25
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0003_lo_que_trae_el_esquema_de_david"
down_revision: Union[str, Sequence[str], None] = "0002_pasos_publicar_vacante_y_registro"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


PARTE_1 = r'''
-- PARTE 1 · valores nuevos de tipos fijos -----------------------------
ALTER TYPE tipo_documento    ADD VALUE IF NOT EXISTS 'carta_motivacion';
ALTER TYPE tipo_documento    ADD VALUE IF NOT EXISTS 'kardex';
ALTER TYPE tipo_documento    ADD VALUE IF NOT EXISTS 'portafolio';
ALTER TYPE tipo_documento    ADD VALUE IF NOT EXISTS 'comprobante_inscripcion';
ALTER TYPE estado_vacante    ADD VALUE IF NOT EXISTS 'pausada' AFTER 'activa';
ALTER TYPE estado_entrevista ADD VALUE IF NOT EXISTS 'por_agendar' BEFORE 'agendada';
ALTER TYPE tipo_notificacion ADD VALUE IF NOT EXISTS 'oferta' AFTER 'vistas_al_perfil';
ALTER TYPE tipo_notificacion ADD VALUE IF NOT EXISTS 'rechazo' AFTER 'oferta';
'''

PARTE_2 = r'''
-- PARTE 2 · todo lo demás, en una transacción -------------------------

CREATE TYPE estado_revision_documento AS ENUM ('pendiente', 'aprobado', 'requiere_cambios');
CREATE TYPE estado_oferta             AS ENUM ('pendiente', 'aceptada', 'rechazada', 'vencida');

-- Estudiante: sueldo mínimo que busca
ALTER TABLE estudiante ADD COLUMN sueldo_minimo_deseado NUMERIC(10,2) CHECK (sueldo_minimo_deseado >= 0);

-- Empresa: colonia, cupo de invitaciones directas, fotos y beneficios
ALTER TABLE empresa
    ADD COLUMN colonia VARCHAR(100),
    ADD COLUMN cupo_invitaciones_mes SMALLINT NOT NULL DEFAULT 10 CHECK (cupo_invitaciones_mes >= 0);

CREATE TABLE empresa_foto (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    empresa_id  INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    ruta        TEXT NOT NULL,
    pie         VARCHAR(200),
    UNIQUE (empresa_id, orden)
);

CREATE TABLE empresa_beneficio (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    empresa_id  INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    texto       VARCHAR(300) NOT NULL,
    UNIQUE (empresa_id, orden)
);

-- Vacante: documentos que pide (además del CV, que siempre va)
CREATE TABLE vacante_documento_requerido (
    vacante_id  INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    tipo        tipo_documento,
    PRIMARY KEY (vacante_id, tipo)
);

-- Postulación: los documentos viajan en su propia tabla, con copia congelada
-- y revisión del reclutador. Sustituye a postulacion.documento_id.
CREATE TABLE postulacion_documento (
    postulacion_id   INTEGER REFERENCES postulacion(id) ON DELETE CASCADE,
    tipo             tipo_documento,
    documento_id     INTEGER REFERENCES documento(id) ON DELETE SET NULL,   -- el original; el estudiante puede borrarlo
    ruta             TEXT NOT NULL,                                          -- copia congelada al aplicar
    nombre_archivo   VARCHAR(255) NOT NULL,
    estado_revision  estado_revision_documento NOT NULL DEFAULT 'pendiente',
    revisado_por     UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    revisado_en      TIMESTAMPTZ,
    PRIMARY KEY (postulacion_id, tipo),
    CHECK ((estado_revision = 'pendiente') = (revisado_en IS NULL))
);

INSERT INTO postulacion_documento (postulacion_id, tipo, documento_id, ruta, nombre_archivo)
SELECT p.id, 'cv', d.id, d.ruta, d.nombre_archivo
  FROM postulacion p JOIN documento d ON d.id = p.documento_id;

-- La vista leía todas las columnas de postulacion (p.*); se rehace sin depender de ellas
DROP VIEW respuesta_empresa;
DROP TRIGGER cv_postulacion ON postulacion;
DROP FUNCTION revisar_cv_postulacion();
ALTER TABLE postulacion DROP CONSTRAINT postulacion_check3;
ALTER TABLE postulacion DROP COLUMN documento_id;
ALTER TABLE postulacion ADD CONSTRAINT postulacion_check3
    CHECK (estado NOT IN ('aplico', 'entrevista', 'oferta', 'contratado') OR aplico_en IS NOT NULL);
ALTER TABLE postulacion
    ADD COLUMN mensaje_rechazo VARCHAR(500),
    ADD COLUMN match_al_postular SMALLINT CHECK (match_al_postular BETWEEN 0 AND 100);

-- Historial: de qué estado venía y mensaje opcional
ALTER TABLE postulacion_historial
    ADD COLUMN estado_anterior estado_postulacion,
    ADD COLUMN mensaje VARCHAR(500);

-- Notas: respuestas y compartidas con el equipo
ALTER TABLE nota_candidato
    ADD COLUMN respuesta_a INTEGER REFERENCES nota_candidato(id) ON DELETE CASCADE,
    ADD COLUMN compartida_con_equipo BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN actualizada_en TIMESTAMPTZ NOT NULL DEFAULT now();

-- Entrevista: primero la liga para agendar, luego la hora
ALTER TABLE entrevista ALTER COLUMN inicia_en DROP NOT NULL;
ALTER TABLE entrevista ALTER COLUMN estado SET DEFAULT 'por_agendar';
ALTER TABLE entrevista ADD COLUMN enlace_agenda TEXT;
ALTER TABLE entrevista ADD CONSTRAINT entrevista_check
    CHECK (estado <> 'por_agendar' OR enlace_agenda IS NOT NULL);
ALTER TABLE entrevista ADD CONSTRAINT entrevista_check1
    CHECK (estado = 'por_agendar' OR inicia_en IS NOT NULL);

-- Oferta: los términos los pone la empresa; el estudiante acepta o rechaza
CREATE TABLE oferta (
    id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    postulacion_id      INTEGER NOT NULL UNIQUE REFERENCES postulacion(id) ON DELETE CASCADE,
    creada_por          UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    sueldo_mensual      NUMERIC(10,2) NOT NULL CHECK (sueldo_mensual >= 0),
    frecuencia_pago     VARCHAR(20) NOT NULL DEFAULT 'quincenal',
    fecha_inicio        DATE NOT NULL,
    duracion_meses      SMALLINT NOT NULL CHECK (duracion_meses > 0),
    horas_por_semana    SMALLINT CHECK (horas_por_semana BETWEEN 1 AND 48),
    modalidad           modalidad_trabajo,
    mensaje             TEXT,
    responder_antes_de  DATE NOT NULL,
    estado              estado_oferta NOT NULL DEFAULT 'pendiente',
    respondida_en       TIMESTAMPTZ,
    creada_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((estado IN ('aceptada', 'rechazada')) = (respondida_en IS NOT NULL))
);

-- Reglas nuevas ---------------------------------------------------------

-- El documento enviado es del mismo estudiante y del mismo tipo
CREATE FUNCTION revisar_documento_postulacion() RETURNS trigger AS $$
BEGIN
    IF NEW.documento_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM documento d JOIN postulacion p ON p.estudiante_id = d.estudiante_id
         WHERE d.id = NEW.documento_id AND p.id = NEW.postulacion_id AND d.tipo = NEW.tipo) THEN
        RAISE EXCEPTION 'El documento no es de este estudiante o no es del tipo indicado';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER documento_postulacion_valido
    BEFORE INSERT OR UPDATE OF documento_id, tipo ON postulacion_documento
    FOR EACH ROW EXECUTE FUNCTION revisar_documento_postulacion();

-- Qué estado puede seguir a cuál, y qué tiene que existir para llegar
CREATE FUNCTION revisar_cambio_de_estado() RETURNS trigger AS $$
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
        ('interesado', 'invitado'), ('interesado', 'rechazado'), ('interesado', 'retirado'),
        ('invitado',   'aplico'),   ('invitado',   'declinado'), ('invitado',   'rechazado'),
        ('aplico',     'entrevista'), ('aplico',   'rechazado'), ('aplico',     'retirado'),
        ('entrevista', 'oferta'),   ('entrevista', 'rechazado'), ('entrevista', 'aplico'), ('entrevista', 'retirado'),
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

CREATE TRIGGER cambio_de_estado_valido
    BEFORE INSERT OR UPDATE OF estado ON postulacion
    FOR EACH ROW EXECUTE FUNCTION revisar_cambio_de_estado();

-- Cupo mensual de invitaciones directas por empresa
CREATE FUNCTION revisar_cupo_invitaciones() RETURNS trigger AS $$
DECLARE v_empresa INTEGER; v_cupo SMALLINT;
BEGIN
    SELECT v.empresa_id, e.cupo_invitaciones_mes INTO v_empresa, v_cupo
      FROM vacante v JOIN empresa e ON e.id = v.empresa_id WHERE v.id = NEW.vacante_id;
    IF (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
         WHERE v.empresa_id = v_empresa AND p.origen = 'empresa'
           AND p.invitado_en >= date_trunc('month', now())) >= v_cupo THEN
        RAISE EXCEPTION 'Ya usaron sus % invitaciones directas de este mes', v_cupo;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cupo_invitaciones
    BEFORE INSERT ON postulacion
    FOR EACH ROW WHEN (NEW.origen = 'empresa') EXECUTE FUNCTION revisar_cupo_invitaciones();

-- Una vacante nueva toma la cultura de su empresa si no trae la suya
CREATE FUNCTION copiar_cultura_de_empresa() RETURNS trigger AS $$
BEGIN
    IF NEW.cultura IS NULL THEN
        SELECT como_es_trabajar INTO NEW.cultura FROM empresa WHERE id = NEW.empresa_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER vacante_cultura
    BEFORE INSERT ON vacante
    FOR EACH ROW EXECUTE FUNCTION copiar_cultura_de_empresa();

CREATE TRIGGER nota_actualizada_en
    BEFORE UPDATE ON nota_candidato
    FOR EACH ROW EXECUTE FUNCTION tocar_actualizada_en();

-- El historial ahora guarda de dónde venía y el mensaje de rechazo
CREATE OR REPLACE FUNCTION anotar_historial_postulacion() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO postulacion_historial (postulacion_id, estado) VALUES (NEW.id, NEW.estado);
    ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
        INSERT INTO postulacion_historial (postulacion_id, estado_anterior, estado, mensaje)
        VALUES (NEW.id, OLD.estado, NEW.estado,
                CASE WHEN NEW.estado = 'rechazado' THEN NEW.mensaje_rechazo END);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE VIEW respuesta_empresa WITH (security_invoker = true) AS
WITH ultimas AS (
    SELECT p.id, p.creada_en, v.empresa_id,
           row_number() OVER (PARTITION BY v.empresa_id ORDER BY p.creada_en DESC) AS n
      FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
     WHERE p.origen = 'estudiante'
), primera_respuesta AS (
    SELECT u.empresa_id, u.id, u.creada_en,
           (SELECT min(ph.cambiado_en) FROM postulacion_historial ph
             WHERE ph.postulacion_id = u.id AND ph.estado <> 'interesado') AS respondida_en
      FROM ultimas u WHERE u.n <= 30
)
SELECT em.id AS empresa_id,
       round(100.0 * count(r.respondida_en) / NULLIF(count(r.id), 0))                        AS tasa_respuesta,
       round(avg(EXTRACT(EPOCH FROM (r.respondida_en - r.creada_en)) / 86400))               AS dias_tipicos_respuesta
  FROM empresa em
  LEFT JOIN primera_respuesta r ON r.empresa_id = em.id
 GROUP BY em.id;

CREATE INDEX postulacion_documento_revision_idx ON postulacion_documento (postulacion_id, estado_revision);
CREATE INDEX oferta_estado_idx ON oferta (estado, responder_antes_de);

-- Seguridad por filas en las tablas nuevas
ALTER TABLE empresa_foto                ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_beneficio           ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacante_documento_requerido ENABLE ROW LEVEL SECURITY;
ALTER TABLE postulacion_documento       ENABLE ROW LEVEL SECURITY;
ALTER TABLE oferta                      ENABLE ROW LEVEL SECURITY;
'''

DESHACER = r'''
-- Reglas nuevas de la versión 4
DROP TRIGGER cambio_de_estado_valido ON postulacion;
DROP TRIGGER cupo_invitaciones ON postulacion;
DROP TRIGGER vacante_cultura ON vacante;
DROP TRIGGER nota_actualizada_en ON nota_candidato;
DROP FUNCTION revisar_cambio_de_estado();
DROP FUNCTION revisar_cupo_invitaciones();
DROP FUNCTION copiar_cultura_de_empresa();

-- La vista se rehace al final, como en la versión 3
DROP VIEW respuesta_empresa;

-- Postulación: vuelve documento_id con el CV que se envió
ALTER TABLE postulacion DROP CONSTRAINT postulacion_check3;
ALTER TABLE postulacion ADD COLUMN documento_id INTEGER REFERENCES documento(id);
UPDATE postulacion p SET documento_id = pd.documento_id
  FROM postulacion_documento pd
 WHERE pd.postulacion_id = p.id AND pd.tipo = 'cv';
ALTER TABLE postulacion ADD CONSTRAINT postulacion_check3
    CHECK (estado NOT IN ('aplico', 'entrevista', 'oferta', 'contratado')
           OR (documento_id IS NOT NULL AND aplico_en IS NOT NULL));
ALTER TABLE postulacion DROP COLUMN mensaje_rechazo, DROP COLUMN match_al_postular;

CREATE FUNCTION revisar_cv_postulacion() RETURNS trigger AS $$
BEGIN
    IF NEW.documento_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM documento
         WHERE id = NEW.documento_id AND estudiante_id = NEW.estudiante_id AND tipo = 'cv') THEN
        RAISE EXCEPTION 'El CV elegido no es de este estudiante';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cv_postulacion
    BEFORE INSERT OR UPDATE OF documento_id ON postulacion
    FOR EACH ROW EXECUTE FUNCTION revisar_cv_postulacion();

-- Documentos enviados y documentos que pide la vacante
DROP TABLE postulacion_documento;            -- se lleva su regla y su índice
DROP FUNCTION revisar_documento_postulacion();
DROP TABLE vacante_documento_requerido;

-- Ofertas
DROP TABLE oferta;

-- Historial como en la versión 3
ALTER TABLE postulacion_historial DROP COLUMN estado_anterior, DROP COLUMN mensaje;
CREATE OR REPLACE FUNCTION anotar_historial_postulacion() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.estado IS DISTINCT FROM OLD.estado THEN
        INSERT INTO postulacion_historial (postulacion_id, estado) VALUES (NEW.id, NEW.estado);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Notas
ALTER TABLE nota_candidato
    DROP COLUMN respuesta_a, DROP COLUMN compartida_con_equipo, DROP COLUMN actualizada_en;

-- Entrevista: la hora vuelve a ser obligatoria (falla si hay entrevistas sin hora)
ALTER TABLE entrevista DROP CONSTRAINT entrevista_check, DROP CONSTRAINT entrevista_check1;
ALTER TABLE entrevista DROP COLUMN enlace_agenda;
ALTER TABLE entrevista ALTER COLUMN estado SET DEFAULT 'agendada';
ALTER TABLE entrevista ALTER COLUMN inicia_en SET NOT NULL;

-- Empresa y estudiante
DROP TABLE empresa_foto;
DROP TABLE empresa_beneficio;
ALTER TABLE empresa DROP COLUMN colonia, DROP COLUMN cupo_invitaciones_mes;
ALTER TABLE estudiante DROP COLUMN sueldo_minimo_deseado;

-- Tipos nuevos (los valores agregados a tipos existentes se quedan)
DROP TYPE estado_oferta;
DROP TYPE estado_revision_documento;

-- Vista como en la versión 3. Allá decía «p.*»; PostgreSQL lo guarda como la
-- lista de columnas en su orden de entonces, así que se escriben en ese orden
-- para que la vista quede idéntica aunque documento_id ahora esté al final.
CREATE VIEW respuesta_empresa WITH (security_invoker = true) AS
WITH ultimas AS (
    SELECT p.id, p.estudiante_id, p.vacante_id, p.origen, p.estado, p.es_super_like,
           p.motivo, p.interes_en, p.revisada_en, p.invitado_por, p.invitado_en,
           p.invitacion_vence, p.documento_id, p.nota_empresa, p.aplico_en,
           p.motivo_rechazo, p.creada_en, p.actualizada_en, v.empresa_id,
           row_number() OVER (PARTITION BY v.empresa_id ORDER BY p.creada_en DESC) AS n
      FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
     WHERE p.origen = 'estudiante'
), primera_respuesta AS (
    SELECT u.empresa_id, u.id, u.creada_en,
           (SELECT min(ph.cambiado_en) FROM postulacion_historial ph
             WHERE ph.postulacion_id = u.id AND ph.estado <> 'interesado') AS respondida_en
      FROM ultimas u WHERE u.n <= 30
)
SELECT em.id AS empresa_id,
       round(100.0 * count(r.respondida_en) / NULLIF(count(r.id), 0))                        AS tasa_respuesta,
       round(avg(EXTRACT(EPOCH FROM (r.respondida_en - r.creada_en)) / 86400))               AS dias_tipicos_respuesta
  FROM empresa em
  LEFT JOIN primera_respuesta r ON r.empresa_id = em.id
 GROUP BY em.id;
'''


def _ejecutar(sql: str) -> None:
    # Igual que en 0001 y 0002: el texto va tal cual a PostgreSQL con el cursor
    # de psycopg2, para que nadie interprete los «%» del SQL.
    cursor = op.get_bind().connection.cursor()
    try:
        cursor.execute(sql)
    finally:
        cursor.close()


def upgrade() -> None:
    with op.get_context().autocommit_block():
        _ejecutar(PARTE_1)
    _ejecutar(PARTE_2)


def downgrade() -> None:
    _ejecutar(DESHACER)
