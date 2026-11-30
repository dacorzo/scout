-- =====================================================================
-- Cambio 0004 (30-nov-2026): de la versión 4 a la versión 5 del esquema.
-- Lo que pide el encargo «Terminar todo el backend». SÓLO AGREGA: no borra
-- ni renombra nada.
--   · valor.propuesta_por: quién propuso un valor con «Otro» (como habilidad).
--   · anotar_historial_postulacion: guarda quién hizo el cambio
--     (cambiado_por = current_setting('scout.usuario_id')) y, si el backend
--     lo pone, un mensaje (current_setting('scout.mensaje_historial'), p. ej.
--     «La oferta venció.»). El backend hace set_config(..., true) en cada
--     transacción con usuario; sin eso, queda vacío como antes.
--   · Borrar una empresa o una cuenta ya no falla: lo que cuelga de una
--     postulación y de una empresa se borra antes que ellas (ver abajo; en la
--     versión 4 borrar una empresa con documentos revisados fallaba).
--   · Índices para las consultas del backend (medidos en la etapa 8).
-- Aplicado sobre la versión 4, deja la base igual que db/schema.sql
-- (versión 5) cargado desde cero.
-- =====================================================================
BEGIN;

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

COMMIT;
