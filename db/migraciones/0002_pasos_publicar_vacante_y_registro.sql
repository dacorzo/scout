-- =====================================================================
-- Cambio 0002 (24-nov-2026): de la versión 2 a la versión 3 del esquema.
-- Sale de los pasos completos de «Publicar vacante» (5 pasos) y
-- «Registro de empresa» (4 pasos) de la Scout Recruiter Web App.
-- Aplicado sobre la versión 2, deja la base igual que db/schema.sql
-- (versión 3) cargado desde cero.
-- =====================================================================
BEGIN;

CREATE TYPE tipo_pregunta        AS ENUM ('texto_libre', 'si_no', 'opcion_multiple');
CREATE TYPE estado_verificacion  AS ENUM ('en_revision', 'verificada', 'rechazada');
CREATE TYPE metodo_verificacion  AS ENUM ('dominio', 'manual');

-- Valores de la empresa: catálogo + hasta 3 por empresa
CREATE TABLE valor (
    id        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre    VARCHAR(60) NOT NULL UNIQUE,
    aprobado  BOOLEAN NOT NULL DEFAULT TRUE
);
DROP TABLE empresa_valor;   -- la versión 2 guardaba texto libre; todavía no hay datos reales
CREATE TABLE empresa_valor (
    empresa_id  INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    valor_id    INTEGER REFERENCES valor(id),
    PRIMARY KEY (empresa_id, valor_id)
);

-- Verificación de la empresa
ALTER TABLE empresa ALTER COLUMN como_es_trabajar TYPE VARCHAR(500);
ALTER TABLE empresa
    ADD COLUMN estado_verificacion estado_verificacion NOT NULL DEFAULT 'en_revision',
    ADD COLUMN metodo_verificacion metodo_verificacion;
UPDATE empresa SET estado_verificacion = 'verificada', metodo_verificacion = 'manual'
 WHERE verificada_en IS NOT NULL;
ALTER TABLE empresa ADD CONSTRAINT empresa_check
    CHECK ((estado_verificacion = 'verificada') = (verificada_en IS NOT NULL AND metodo_verificacion IS NOT NULL));

-- Publicar vacante, pasos 2 y 4
ALTER TABLE vacante ADD COLUMN candidato_ideal TEXT, ADD COLUMN cultura TEXT;

CREATE TABLE vacante_beneficio (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vacante_id  INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    texto       VARCHAR(300) NOT NULL,
    UNIQUE (vacante_id, orden)
);

CREATE TABLE vacante_universidad (
    vacante_id      INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    universidad_id  INTEGER REFERENCES universidad(id),
    PRIMARY KEY (vacante_id, universidad_id)
);

-- Publicar vacante, paso 3: orden de importancia
ALTER TABLE vacante_habilidad ADD COLUMN orden SMALLINT;
UPDATE vacante_habilidad vh SET orden = o.n
  FROM (SELECT vacante_id, habilidad_id,
               row_number() OVER (PARTITION BY vacante_id, peso ORDER BY habilidad_id) AS n
          FROM vacante_habilidad) o
 WHERE o.vacante_id = vh.vacante_id AND o.habilidad_id = vh.habilidad_id;
ALTER TABLE vacante_habilidad ALTER COLUMN orden SET NOT NULL;
ALTER TABLE vacante_habilidad ADD CONSTRAINT vacante_habilidad_vacante_id_peso_orden_key UNIQUE (vacante_id, peso, orden);

-- Publicar vacante, paso 5: tipos de pregunta, privada/compartida, opciones
ALTER TABLE vacante_pregunta
    ADD COLUMN tipo tipo_pregunta NOT NULL DEFAULT 'texto_libre',
    ADD COLUMN privada BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE vacante_pregunta_opcion (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pregunta_id  INTEGER NOT NULL REFERENCES vacante_pregunta(id) ON DELETE CASCADE,
    orden        SMALLINT NOT NULL,
    texto        VARCHAR(150) NOT NULL,
    UNIQUE (pregunta_id, orden)
);

ALTER TABLE respuesta_pregunta RENAME COLUMN respuesta TO texto;
ALTER TABLE respuesta_pregunta ALTER COLUMN texto DROP NOT NULL;
ALTER TABLE respuesta_pregunta
    ADD COLUMN si_no BOOLEAN,
    ADD COLUMN opcion_id INTEGER REFERENCES vacante_pregunta_opcion(id) ON DELETE CASCADE;
ALTER TABLE respuesta_pregunta ADD CONSTRAINT respuesta_pregunta_check
    CHECK (num_nonnulls(texto, si_no, opcion_id) = 1);

-- Reglas nuevas
CREATE FUNCTION revisar_maximo_valores() RETURNS trigger AS $$
BEGIN
    IF (SELECT count(*) FROM empresa_valor WHERE empresa_id = NEW.empresa_id) >= 3 THEN
        RAISE EXCEPTION 'Una empresa puede elegir hasta 3 valores';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER maximo_valores
    BEFORE INSERT ON empresa_valor
    FOR EACH ROW EXECUTE FUNCTION revisar_maximo_valores();

CREATE FUNCTION revisar_maximo_preguntas() RETURNS trigger AS $$
BEGIN
    IF (SELECT count(*) FROM vacante_pregunta WHERE vacante_id = NEW.vacante_id) >= 5 THEN
        RAISE EXCEPTION 'Una vacante puede tener hasta 5 preguntas';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER maximo_preguntas
    BEFORE INSERT ON vacante_pregunta
    FOR EACH ROW EXECUTE FUNCTION revisar_maximo_preguntas();

CREATE FUNCTION revisar_respuesta() RETURNS trigger AS $$
DECLARE p vacante_pregunta%ROWTYPE;
BEGIN
    SELECT * INTO p FROM vacante_pregunta WHERE id = NEW.pregunta_id;
    IF p.vacante_id <> (SELECT vacante_id FROM postulacion WHERE id = NEW.postulacion_id) THEN
        RAISE EXCEPTION 'La pregunta no es de la vacante de esta postulación';
    END IF;
    IF (p.tipo = 'texto_libre'     AND NEW.texto     IS NULL)
    OR (p.tipo = 'si_no'           AND NEW.si_no     IS NULL)
    OR (p.tipo = 'opcion_multiple' AND NEW.opcion_id IS NULL) THEN
        RAISE EXCEPTION 'La respuesta no corresponde al tipo de la pregunta';
    END IF;
    IF NEW.opcion_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM vacante_pregunta_opcion WHERE id = NEW.opcion_id AND pregunta_id = NEW.pregunta_id) THEN
        RAISE EXCEPTION 'La opción elegida no es de esta pregunta';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER respuesta_valida
    BEFORE INSERT OR UPDATE ON respuesta_pregunta
    FOR EACH ROW EXECUTE FUNCTION revisar_respuesta();

-- Seguridad por filas en las tablas nuevas
ALTER TABLE valor                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresa_valor           ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacante_beneficio       ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacante_universidad     ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacante_pregunta_opcion ENABLE ROW LEVEL SECURITY;

COMMIT;
