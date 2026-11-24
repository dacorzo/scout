-- =====================================================================
-- Scout — esquema de la base de datos (PostgreSQL 16)
-- Sacado de las pantallas «Scout MVP_Students» (23-nov-2026).
-- Lado del estudiante completo; lado del reclutador sólo lo mínimo
-- para que lo del estudiante tenga sentido (empresa, reclutador,
-- vacante, invitación, entrevista).
--
-- Lo que se CALCULA y no se guarda (vistas al final del archivo):
--   · % de match estudiante–vacante
--   · % de perfil completo
--   · tasa de respuesta, tiempo típico de respuesta, vacantes abiertas
--     y estudiantes contratados de cada empresa
--   · vistas al perfil de la semana y prioridades disponibles
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- Tipos fijos (listas cerradas que salen tal cual en las pantallas)
-- ---------------------------------------------------------------------
CREATE TYPE rol_usuario        AS ENUM ('estudiante', 'reclutador', 'administrador');
CREATE TYPE proveedor_acceso   AS ENUM ('correo', 'google', 'apple');
CREATE TYPE tipo_puesto        AS ENUM ('practicas_profesionales', 'medio_tiempo', 'tiempo_completo', 'proyecto');
CREATE TYPE modalidad_trabajo  AS ENUM ('hibrido', 'remoto', 'presencial');
CREATE TYPE tipo_habilidad     AS ENUM ('tecnica', 'blanda');
CREATE TYPE tipo_documento     AS ENUM ('cv', 'carta_recomendacion');
CREATE TYPE peso_habilidad     AS ENUM ('necesaria', 'suma_puntos');
CREATE TYPE estado_vacante     AS ENUM ('borrador', 'abierta', 'cerrada');
CREATE TYPE estado_postulacion AS ENUM ('enviada', 'en_revision', 'entrevista', 'oferta', 'contratado', 'rechazada', 'retirada');
CREATE TYPE origen_postulacion AS ENUM ('estudiante', 'invitacion');
CREATE TYPE estado_invitacion  AS ENUM ('pendiente', 'aceptada', 'rechazada', 'vencida');
CREATE TYPE estado_entrevista  AS ENUM ('agendada', 'realizada', 'cancelada');
CREATE TYPE modalidad_entrevista AS ENUM ('videollamada', 'presencial', 'telefono');
CREATE TYPE tipo_notificacion  AS ENUM ('entrevista_agendada', 'invitacion', 'cambio_de_estado', 'vistas_al_perfil', 'sistema');

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
CREATE TABLE ciudad (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL,
    estado  VARCHAR(100) NOT NULL,            -- estado de la república
    UNIQUE (nombre, estado)
);

CREATE TABLE universidad (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(200) NOT NULL UNIQUE,
    siglas  VARCHAR(20)
);

CREATE TABLE carrera (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(150) NOT NULL UNIQUE      -- Economía, Actuaría, Finanzas...
);

CREATE TABLE area_interes (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL UNIQUE      -- Finanzas, Tecnología, Marketing...
);

CREATE TABLE habilidad (
    id             SERIAL PRIMARY KEY,
    nombre         VARCHAR(100) NOT NULL,
    tipo           tipo_habilidad NOT NULL,
    aprobada       BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE = propuesta por un estudiante («Propón una nueva»), pendiente de revisar
    propuesta_por  INTEGER,                          -- se liga a usuario más abajo
    UNIQUE (nombre, tipo)
);

-- ---------------------------------------------------------------------
-- Cuentas
-- ---------------------------------------------------------------------
CREATE TABLE usuario (
    id                   SERIAL PRIMARY KEY,
    correo               VARCHAR(255) NOT NULL UNIQUE,
    contrasena_hash      VARCHAR(255),                 -- vacío si entra con Google o Apple
    proveedor            proveedor_acceso NOT NULL DEFAULT 'correo',
    rol                  rol_usuario NOT NULL,
    es_mayor_de_edad     BOOLEAN NOT NULL,             -- casilla «Tengo 18 años o más»
    acepto_terminos_en   TIMESTAMPTZ NOT NULL,         -- casilla de aviso de privacidad y términos
    correo_verificado_en TIMESTAMPTZ,
    creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (es_mayor_de_edad),
    CHECK (proveedor <> 'correo' OR contrasena_hash IS NOT NULL)
);

ALTER TABLE habilidad
    ADD CONSTRAINT habilidad_propuesta_por_fk FOREIGN KEY (propuesta_por) REFERENCES usuario(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- Estudiante (registro pasos 1 a 4 + perfil + editar perfil)
-- ---------------------------------------------------------------------
CREATE TABLE estudiante (
    usuario_id               INTEGER PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    nombre_completo          VARCHAR(150) NOT NULL,
    foto_url                 TEXT,
    portada_url              TEXT,
    ciudad_id                INTEGER REFERENCES ciudad(id),
    universidad_id           INTEGER REFERENCES universidad(id),
    carrera_id               INTEGER REFERENCES carrera(id),
    semestre                 SMALLINT CHECK (semestre BETWEEN 1 AND 14),
    fecha_graduacion         DATE,                       -- se guarda el día 1 del mes elegido
    bio                      VARCHAR(100),               -- frase corta del perfil (83/100)
    sobre_mi                 VARCHAR(600),               -- texto largo (0/600)
    portafolio_url           TEXT,                       -- portafolio o LinkedIn
    horas_por_semana         SMALLINT CHECK (horas_por_semana BETWEEN 1 AND 48),
    disponible_desde         DATE,
    registro_terminado_en    TIMESTAMPTZ                 -- vacío mientras no termine los 4 pasos
);

-- Paso 2: «¿Qué estás buscando?»
CREATE TABLE estudiante_area_interes (
    estudiante_id    INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    area_interes_id  INTEGER REFERENCES area_interes(id),
    PRIMARY KEY (estudiante_id, area_interes_id)
    -- máximo 3 por estudiante: lo revisa el disparador de abajo
);

CREATE TABLE estudiante_tipo_puesto (
    estudiante_id  INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    tipo           tipo_puesto,
    PRIMARY KEY (estudiante_id, tipo)
);

CREATE TABLE estudiante_modalidad (
    estudiante_id  INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    modalidad      modalidad_trabajo,
    PRIMARY KEY (estudiante_id, modalidad)
);

CREATE TABLE estudiante_ciudad_deseada (
    estudiante_id  INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    ciudad_id      INTEGER REFERENCES ciudad(id),
    PRIMARY KEY (estudiante_id, ciudad_id)
);

-- Paso 3: habilidades (mínimo 3 técnicas y 3 blandas: lo revisa la aplicación al terminar el paso)
CREATE TABLE estudiante_habilidad (
    estudiante_id  INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    habilidad_id   INTEGER REFERENCES habilidad(id),
    PRIMARY KEY (estudiante_id, habilidad_id)
);

-- Paso 4: documentos
CREATE TABLE documento (
    id                 SERIAL PRIMARY KEY,
    estudiante_id      INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    tipo               tipo_documento NOT NULL,
    nombre_archivo     VARCHAR(255) NOT NULL,
    url                TEXT NOT NULL,
    tamano_bytes       INTEGER NOT NULL CHECK (tamano_bytes <= 5 * 1024 * 1024),   -- PDF, máx. 5 MB
    es_predeterminado  BOOLEAN NOT NULL DEFAULT FALSE,
    subido_en          TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Sólo un CV predeterminado por estudiante
CREATE UNIQUE INDEX documento_un_cv_predeterminado
    ON documento (estudiante_id) WHERE tipo = 'cv' AND es_predeterminado;

CREATE TABLE actividad_extracurricular (
    id             SERIAL PRIMARY KEY,
    estudiante_id  INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    titulo         VARCHAR(150) NOT NULL,      -- «Presidente del club de finanzas»
    organizacion   VARCHAR(150),
    descripcion    TEXT
);

-- Perfil: línea de tiempo de experiencia
CREATE TABLE experiencia (
    id             SERIAL PRIMARY KEY,
    estudiante_id  INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    organizacion   VARCHAR(150) NOT NULL,
    puesto         VARCHAR(150) NOT NULL,
    fecha_inicio   DATE NOT NULL,
    fecha_fin      DATE,                       -- vacío = «hoy»
    descripcion    TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);

-- ---------------------------------------------------------------------
-- Empresa y reclutador
-- ---------------------------------------------------------------------
CREATE TABLE empresa (
    id                 SERIAL PRIMARY KEY,
    nombre             VARCHAR(150) NOT NULL UNIQUE,
    logo_url           TEXT,
    sector             VARCHAR(100),                 -- Tecnología, Servicios financieros...
    tamano             VARCHAR(30),                  -- «20–50 personas»
    ciudad_id          INTEGER REFERENCES ciudad(id),
    verificada         BOOLEAN NOT NULL DEFAULT FALSE,
    como_es_trabajar   TEXT,                         -- «Cómo es trabajar aquí»
    valores            VARCHAR(255),                 -- «Rigor. Transparencia. Aprender haciendo.»
    sitio_web          VARCHAR(255),
    creada_en          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- «Carreras que buscan»
CREATE TABLE empresa_carrera (
    empresa_id  INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    carrera_id  INTEGER REFERENCES carrera(id),
    PRIMARY KEY (empresa_id, carrera_id)
);

CREATE TABLE reclutador (
    usuario_id       INTEGER PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    empresa_id       INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    nombre_completo  VARCHAR(150) NOT NULL,
    puesto           VARCHAR(100)
);

-- ---------------------------------------------------------------------
-- Vacante (tarjeta de Descubrir + Ficha de vacante)
-- ---------------------------------------------------------------------
CREATE TABLE vacante (
    id                SERIAL PRIMARY KEY,
    empresa_id        INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    creada_por        INTEGER REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    titulo            VARCHAR(150) NOT NULL,
    descripcion       TEXT NOT NULL,
    area_interes_id   INTEGER REFERENCES area_interes(id),
    tipo              tipo_puesto NOT NULL,
    modalidad         modalidad_trabajo NOT NULL,
    ciudad_id         INTEGER REFERENCES ciudad(id),            -- vacío si es remoto
    horas_por_semana  SMALLINT CHECK (horas_por_semana BETWEEN 1 AND 48),
    pago_mensual      NUMERIC(10,2) CHECK (pago_mensual >= 0),
    moneda            CHAR(3) NOT NULL DEFAULT 'MXN',
    duracion_meses    SMALLINT CHECK (duracion_meses > 0),
    fecha_inicio      DATE,
    semestre_minimo   SMALLINT CHECK (semestre_minimo BETWEEN 1 AND 14),
    fecha_limite      DATE,                                      -- «Quedan 3 días», «Tienes hasta el 30 nov»
    estado            estado_vacante NOT NULL DEFAULT 'borrador',
    creada_en         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (modalidad = 'remoto' OR ciudad_id IS NOT NULL)
);

CREATE TABLE vacante_responsabilidad (
    id          SERIAL PRIMARY KEY,
    vacante_id  INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    texto       VARCHAR(300) NOT NULL,
    UNIQUE (vacante_id, orden)
);

-- «Necesitas» y «Suman puntos»
CREATE TABLE vacante_habilidad (
    vacante_id    INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    habilidad_id  INTEGER REFERENCES habilidad(id),
    peso          peso_habilidad NOT NULL,
    PRIMARY KEY (vacante_id, habilidad_id)
);

-- «Para quién»
CREATE TABLE vacante_carrera (
    vacante_id  INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    carrera_id  INTEGER REFERENCES carrera(id),
    PRIMARY KEY (vacante_id, carrera_id)
);

-- Preguntas propias de la empresa («¿Puedes mudarte...?»)
CREATE TABLE vacante_pregunta (
    id           SERIAL PRIMARY KEY,
    vacante_id   INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden        SMALLINT NOT NULL,
    texto        VARCHAR(300) NOT NULL,
    obligatoria  BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (vacante_id, orden)
);

-- ---------------------------------------------------------------------
-- Lo que hace el estudiante con una vacante
-- ---------------------------------------------------------------------

-- Descubrir: la X. Sirve para no volver a mostrarla; «Deshacer» borra la fila.
CREATE TABLE vacante_descartada (
    estudiante_id   INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id      INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    descartada_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (estudiante_id, vacante_id)
);

-- Descubrir: la estrella / Ficha: «Guardar». Pantalla Guardadas.
-- La prioridad vive aquí porque en Guardadas hay prioridades «Sin postular».
CREATE TABLE vacante_guardada (
    estudiante_id            INTEGER REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id               INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    guardada_en              TIMESTAMPTZ NOT NULL DEFAULT now(),
    es_prioridad             BOOLEAN NOT NULL DEFAULT FALSE,
    marcada_prioridad_en     TIMESTAMPTZ,      -- para contar las 5 prioridades por semana
    PRIMARY KEY (estudiante_id, vacante_id),
    CHECK (es_prioridad = (marcada_prioridad_en IS NOT NULL))
);

-- Invitación de una empresa a postularse (Notificaciones, Confirmar aplicación)
CREATE TABLE invitacion (
    id              SERIAL PRIMARY KEY,
    vacante_id      INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    estudiante_id   INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    reclutador_id   INTEGER REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    fecha_limite    DATE,
    estado          estado_invitacion NOT NULL DEFAULT 'pendiente',
    creada_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
    respondida_en   TIMESTAMPTZ,
    UNIQUE (vacante_id, estudiante_id)
);

-- Postulación: «Me interesa» (desde la vacante) o «Enviar aplicación» (desde una invitación)
CREATE TABLE postulacion (
    id               SERIAL PRIMARY KEY,
    estudiante_id    INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id       INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    documento_id     INTEGER REFERENCES documento(id) ON DELETE SET NULL,   -- el CV que eligió
    invitacion_id    INTEGER REFERENCES invitacion(id) ON DELETE SET NULL,
    origen           origen_postulacion NOT NULL DEFAULT 'estudiante',
    motivo           VARCHAR(500),     -- «¿Por qué te interesa esta vacante?» (0/500, escrito, no pegado)
    nota_empresa     VARCHAR(300),     -- «Nota para la empresa» (0/300)
    estado           estado_postulacion NOT NULL DEFAULT 'enviada',
    creada_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizada_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (estudiante_id, vacante_id),
    CHECK ((origen = 'invitacion') = (invitacion_id IS NOT NULL))
);

-- Cada cambio de estado (barra de progreso Postulada → En revisión → Entrevista → Oferta)
CREATE TABLE postulacion_historial (
    id              SERIAL PRIMARY KEY,
    postulacion_id  INTEGER NOT NULL REFERENCES postulacion(id) ON DELETE CASCADE,
    estado          estado_postulacion NOT NULL,
    cambiado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
    cambiado_por    INTEGER REFERENCES usuario(id) ON DELETE SET NULL
);

CREATE TABLE respuesta_pregunta (
    postulacion_id  INTEGER REFERENCES postulacion(id) ON DELETE CASCADE,
    pregunta_id     INTEGER REFERENCES vacante_pregunta(id) ON DELETE CASCADE,
    respuesta       TEXT NOT NULL,
    PRIMARY KEY (postulacion_id, pregunta_id)
);

CREATE TABLE entrevista (
    id              SERIAL PRIMARY KEY,
    postulacion_id  INTEGER NOT NULL REFERENCES postulacion(id) ON DELETE CASCADE,
    inicia_en       TIMESTAMPTZ NOT NULL,
    duracion_min    SMALLINT NOT NULL DEFAULT 30 CHECK (duracion_min > 0),
    modalidad       modalidad_entrevista NOT NULL DEFAULT 'videollamada',
    enlace          TEXT,
    estado          estado_entrevista NOT NULL DEFAULT 'agendada',
    creada_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- «Vistas al perfil», «12 empresas vieron tu perfil»
CREATE TABLE vista_perfil (
    id             SERIAL PRIMARY KEY,
    estudiante_id  INTEGER NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    empresa_id     INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    vista_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notificacion (
    id               SERIAL PRIMARY KEY,
    usuario_id       INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    tipo             tipo_notificacion NOT NULL,
    titulo           VARCHAR(200) NOT NULL,
    cuerpo           VARCHAR(500),
    postulacion_id   INTEGER REFERENCES postulacion(id) ON DELETE CASCADE,
    invitacion_id    INTEGER REFERENCES invitacion(id) ON DELETE CASCADE,
    entrevista_id    INTEGER REFERENCES entrevista(id) ON DELETE CASCADE,
    leida_en         TIMESTAMPTZ,        -- vacío = no leída
    creada_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Índices para las búsquedas de las pantallas
-- ---------------------------------------------------------------------
CREATE INDEX vacante_estado_idx          ON vacante (estado, fecha_limite);
CREATE INDEX vacante_empresa_idx         ON vacante (empresa_id);
CREATE INDEX postulacion_estudiante_idx  ON postulacion (estudiante_id, estado);
CREATE INDEX postulacion_vacante_idx     ON postulacion (vacante_id, estado);
CREATE INDEX historial_postulacion_idx   ON postulacion_historial (postulacion_id, cambiado_en);
CREATE INDEX notificacion_no_leida_idx   ON notificacion (usuario_id, creada_en DESC) WHERE leida_en IS NULL;
CREATE INDEX vista_perfil_semana_idx     ON vista_perfil (estudiante_id, vista_en);
CREATE INDEX invitacion_estudiante_idx   ON invitacion (estudiante_id, estado);

-- ---------------------------------------------------------------------
-- Reglas que no caben en un CHECK
-- ---------------------------------------------------------------------

-- Máximo 3 áreas de interés por estudiante
CREATE FUNCTION revisar_maximo_areas() RETURNS trigger AS $$
BEGIN
    IF (SELECT count(*) FROM estudiante_area_interes WHERE estudiante_id = NEW.estudiante_id) >= 3 THEN
        RAISE EXCEPTION 'Un estudiante puede elegir hasta 3 áreas de interés';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER maximo_areas
    BEFORE INSERT ON estudiante_area_interes
    FOR EACH ROW EXECUTE FUNCTION revisar_maximo_areas();

-- Máximo 5 prioridades por semana (los últimos 7 días)
CREATE FUNCTION revisar_prioridades_semana() RETURNS trigger AS $$
BEGIN
    IF NEW.es_prioridad AND (TG_OP = 'INSERT' OR NOT OLD.es_prioridad) THEN
        IF (SELECT count(*) FROM vacante_guardada
             WHERE estudiante_id = NEW.estudiante_id
               AND marcada_prioridad_en > now() - INTERVAL '7 days') >= 5 THEN
            RAISE EXCEPTION 'Ya usaste tus 5 prioridades de esta semana';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prioridades_semana
    BEFORE INSERT OR UPDATE OF es_prioridad ON vacante_guardada
    FOR EACH ROW EXECUTE FUNCTION revisar_prioridades_semana();

-- El CV de la postulación tiene que ser del mismo estudiante y ser CV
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

-- Cada cambio de estado de una postulación queda en el historial
CREATE FUNCTION anotar_historial_postulacion() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.estado <> OLD.estado THEN
        INSERT INTO postulacion_historial (postulacion_id, estado) VALUES (NEW.id, NEW.estado);
        NEW.actualizada_en := now();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER historial_postulacion_update
    BEFORE UPDATE OF estado ON postulacion
    FOR EACH ROW EXECUTE FUNCTION anotar_historial_postulacion();

CREATE FUNCTION anotar_primer_estado() RETURNS trigger AS $$
BEGIN
    INSERT INTO postulacion_historial (postulacion_id, estado) VALUES (NEW.id, NEW.estado);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER historial_postulacion_insert
    AFTER INSERT ON postulacion
    FOR EACH ROW EXECUTE FUNCTION anotar_primer_estado();

-- ---------------------------------------------------------------------
-- Vistas: los números que las pantallas muestran y no se guardan
-- ---------------------------------------------------------------------

-- % de match = 70 % habilidades necesarias + 20 % habilidades que suman + 10 % carrera
-- (fórmula provisional; se ajusta con David)
CREATE VIEW match_estudiante_vacante AS
WITH hab AS (
    SELECT e.usuario_id AS estudiante_id, vh.vacante_id,
           count(*) FILTER (WHERE vh.peso = 'necesaria')                                 AS necesarias,
           count(eh.habilidad_id) FILTER (WHERE vh.peso = 'necesaria')                   AS necesarias_tiene,
           count(*) FILTER (WHERE vh.peso = 'suma_puntos')                               AS suman,
           count(eh.habilidad_id) FILTER (WHERE vh.peso = 'suma_puntos')                 AS suman_tiene
      FROM estudiante e
      CROSS JOIN vacante_habilidad vh
      LEFT JOIN estudiante_habilidad eh
             ON eh.estudiante_id = e.usuario_id AND eh.habilidad_id = vh.habilidad_id
     GROUP BY e.usuario_id, vh.vacante_id
)
SELECT h.estudiante_id, h.vacante_id,
       h.necesarias_tiene, h.necesarias, h.suman_tiene, h.suman,
       round(
           70 * CASE WHEN h.necesarias = 0 THEN 1 ELSE h.necesarias_tiene::numeric / h.necesarias END
         + 20 * CASE WHEN h.suman = 0      THEN 1 ELSE h.suman_tiene::numeric / h.suman END
         + 10 * CASE WHEN NOT EXISTS (SELECT 1 FROM vacante_carrera vc WHERE vc.vacante_id = h.vacante_id)
                       OR EXISTS (SELECT 1 FROM vacante_carrera vc JOIN estudiante e ON e.carrera_id = vc.carrera_id
                                   WHERE vc.vacante_id = h.vacante_id AND e.usuario_id = h.estudiante_id)
                     THEN 1 ELSE 0 END
       ) AS porcentaje_match
  FROM hab h;

-- % de perfil completo: 10 apartados, 10 % cada uno
CREATE VIEW perfil_completo AS
SELECT e.usuario_id AS estudiante_id,
       10 * (
           (e.foto_url IS NOT NULL)::int
         + (e.portada_url IS NOT NULL)::int
         + (e.bio IS NOT NULL)::int
         + (e.sobre_mi IS NOT NULL)::int
         + (e.universidad_id IS NOT NULL AND e.carrera_id IS NOT NULL AND e.semestre IS NOT NULL)::int
         + (e.portafolio_url IS NOT NULL)::int
         + EXISTS (SELECT 1 FROM documento d WHERE d.estudiante_id = e.usuario_id AND d.tipo = 'cv')::int
         + EXISTS (SELECT 1 FROM experiencia x WHERE x.estudiante_id = e.usuario_id)::int
         + EXISTS (SELECT 1 FROM estudiante_area_interes a WHERE a.estudiante_id = e.usuario_id)::int
         + ((SELECT count(*) FROM estudiante_habilidad h WHERE h.estudiante_id = e.usuario_id) >= 6)::int
       ) AS porcentaje
  FROM estudiante e;

-- Números de la pantalla «Perfil de empresa»
CREATE VIEW estadisticas_empresa AS
SELECT em.id AS empresa_id,
       round(100.0 * count(p.id) FILTER (WHERE p.estado <> 'enviada') / NULLIF(count(p.id), 0)) AS tasa_respuesta,
       (SELECT round(avg(EXTRACT(EPOCH FROM (h.cambiado_en - p2.creada_en)) / 86400))
          FROM postulacion p2
          JOIN vacante v2 ON v2.id = p2.vacante_id
          JOIN LATERAL (SELECT min(cambiado_en) AS cambiado_en FROM postulacion_historial
                         WHERE postulacion_id = p2.id AND estado <> 'enviada') h ON h.cambiado_en IS NOT NULL
         WHERE v2.empresa_id = em.id)                                                AS dias_tipicos_respuesta,
       (SELECT count(*) FROM vacante v3 WHERE v3.empresa_id = em.id AND v3.estado = 'abierta') AS vacantes_abiertas,
       count(p.id) FILTER (WHERE p.estado = 'contratado')                            AS estudiantes_contratados
  FROM empresa em
  LEFT JOIN vacante v     ON v.empresa_id = em.id
  LEFT JOIN postulacion p ON p.vacante_id = v.id
 GROUP BY em.id;

-- Tarjetas de Inicio y Perfil del estudiante
CREATE VIEW resumen_estudiante AS
SELECT e.usuario_id AS estudiante_id,
       (SELECT count(*) FROM vista_perfil vp WHERE vp.estudiante_id = e.usuario_id
           AND vp.vista_en > now() - INTERVAL '7 days')                              AS vistas_semana,
       (SELECT count(DISTINCT vp.empresa_id) FROM vista_perfil vp WHERE vp.estudiante_id = e.usuario_id
           AND vp.vista_en > now() - INTERVAL '7 days')                              AS empresas_semana,
       (SELECT count(*) FROM postulacion p WHERE p.estudiante_id = e.usuario_id
           AND p.estado NOT IN ('rechazada', 'retirada', 'contratado'))              AS postulaciones_activas,
       (SELECT count(*) FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
         WHERE p.estudiante_id = e.usuario_id AND en.estado = 'agendada')            AS entrevistas,
       (SELECT count(*) FROM vacante_guardada g WHERE g.estudiante_id = e.usuario_id) AS vacantes_guardadas,
       5 - (SELECT count(*) FROM vacante_guardada g WHERE g.estudiante_id = e.usuario_id
              AND g.marcada_prioridad_en > now() - INTERVAL '7 days')                AS prioridades_disponibles
  FROM estudiante e;

COMMIT;
