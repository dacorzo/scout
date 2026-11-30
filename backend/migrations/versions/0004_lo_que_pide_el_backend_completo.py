"""Lo que pide el backend completo (versión 5, 30-nov-2026).

upgrade(): copia de db/migraciones/0004_lo_que_pide_el_backend_completo.sql,
sin BEGIN; ni COMMIT; (Alembic abre su propia transacción). Va COPIADO aquí,
no leído del archivo, para que no cambie si el archivo cambia. Sólo agrega.

downgrade(): deja la base como la versión 4 (0003), sin los dos triggers de borrado. Se pierde quién propuso
cada valor; el historial ya guardado se queda con su `cambiado_por`.

Revision ID: 0004_lo_que_pide_el_backend_completo
Revises: 0003_lo_que_trae_el_esquema_de_david
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0004_lo_que_pide_el_backend_completo"
down_revision: Union[str, Sequence[str], None] = "0003_lo_que_trae_el_esquema_de_david"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


CAMBIO = r'''
ALTER TABLE valor ADD COLUMN propuesta_por UUID REFERENCES usuario(id) ON DELETE SET NULL;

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
                CASE WHEN NEW.estado = 'rechazado' THEN NEW.mensaje_rechazo ELSE left(v_mensaje, 500) END,
                v_quien);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Borrar una empresa o una cuenta: lo que cuelga de una postulación y de una
-- empresa se borra ANTES que ellas. Sin esto, PostgreSQL a veces corre primero
-- el «ON DELETE SET NULL» de quién lo hizo (revisado_por, cambiado_por…) sobre
-- una fila cuya postulación o empresa ya se borró, y el borrado entero falla.
-- Sólo adelanta lo que el «ON DELETE CASCADE» ya iba a borrar.
CREATE FUNCTION borrar_lo_de_la_postulacion() RETURNS trigger AS $$
BEGIN
    DELETE FROM postulacion_historial WHERE postulacion_id = OLD.id;
    DELETE FROM postulacion_documento WHERE postulacion_id = OLD.id;
    DELETE FROM respuesta_pregunta    WHERE postulacion_id = OLD.id;
    DELETE FROM nota_candidato        WHERE postulacion_id = OLD.id;
    DELETE FROM entrevista            WHERE postulacion_id = OLD.id;
    DELETE FROM oferta                WHERE postulacion_id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER antes_de_borrar_postulacion
    BEFORE DELETE ON postulacion
    FOR EACH ROW EXECUTE FUNCTION borrar_lo_de_la_postulacion();

CREATE FUNCTION borrar_lo_de_la_empresa() RETURNS trigger AS $$
BEGIN
    DELETE FROM vacante            WHERE empresa_id = OLD.id;
    DELETE FROM candidato_guardado WHERE empresa_id = OLD.id;
    DELETE FROM vista_perfil       WHERE empresa_id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER antes_de_borrar_empresa
    BEFORE DELETE ON empresa
    FOR EACH ROW EXECUTE FUNCTION borrar_lo_de_la_empresa();

-- Índices para las consultas del backend (antes y después en el informe de la etapa 8)
CREATE INDEX notificacion_usuario_idx         ON notificacion (usuario_id, creada_en DESC, id DESC);
CREATE INDEX vacante_vista_estudiante_idx     ON vacante_vista (estudiante_id, vacante_id, vista_en);
CREATE INDEX empresa_vista_estudiante_idx     ON empresa_vista (estudiante_id, empresa_id, vista_en);
CREATE INDEX estudiante_habilidad_habilidad_idx ON estudiante_habilidad (habilidad_id);
'''

DESHACER = r'''
DROP TRIGGER antes_de_borrar_postulacion ON postulacion;
DROP TRIGGER antes_de_borrar_empresa ON empresa;
DROP FUNCTION borrar_lo_de_la_postulacion();
DROP FUNCTION borrar_lo_de_la_empresa();
DROP INDEX IF EXISTS notificacion_usuario_idx;
DROP INDEX IF EXISTS vacante_vista_estudiante_idx;
DROP INDEX IF EXISTS empresa_vista_estudiante_idx;
DROP INDEX IF EXISTS estudiante_habilidad_habilidad_idx;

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

ALTER TABLE valor DROP COLUMN propuesta_por;
'''


def _ejecutar(sql: str) -> None:
    # Como en las anteriores: el texto va tal cual con el cursor de psycopg2.
    cursor = op.get_bind().connection.cursor()
    try:
        cursor.execute(sql)
    finally:
        cursor.close()


def upgrade() -> None:
    _ejecutar(CAMBIO)


def downgrade() -> None:
    _ejecutar(DESHACER)
