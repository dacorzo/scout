-- =====================================================================
-- Scout — esquema de la base de datos (versión 11, 15-dic-2026)
-- PostgreSQL 17 en Supabase.
--
-- Sale de las pantallas «Scout MVP_Students» (estudiante, app móvil) y
-- «Scout Recruiter Web App» (reclutador, web, con los pasos completos de
-- Publicar vacante y Registro de empresa), de las decisiones del
-- 24-nov-2026 (ver docs/erd.md, «Decisiones tomadas») y de lo que trajo
-- el esquema de David del 25-nov-2026 (documentos por vacante y su
-- revisión, ofertas, liga para agendar, cupo de invitaciones, reglas de
-- qué estado sigue a cuál). La versión 5 (30-nov-2026, migración 0004)
-- agrega quién propuso un valor, quién hizo cada cambio de estado e índices.
-- Las versiones 6 a 8 (migraciones 0005 a 0008): tres niveles de habilidad, mensaje de
-- entrevista, cierres y espera. La versión 9 (7-dic-2026, migración 0009) agrega las
-- equivalencias de habilidades y carreras, las uniones hechas con IA y su costo. La versión 10
-- (15-dic-2026, migración 0010) trae el match nuevo: nivel pedido por habilidad, requisitos mínimos de
-- la vacante y el orden de importancia de las preferencias del estudiante. La versión 11 (migración 0011)
-- separa los requisitos imprescindibles (semestre, promedio) y deja ignorar el sueldo no divulgado.
--
-- Cómo encaja con Supabase:
--   · Las cuentas (correo y contraseña, Google, Microsoft) las
--     maneja Supabase Auth en su tabla auth.users. Aquí, `usuario` sólo
--     guarda lo que Supabase no: el papel y la aceptación de términos.
--   · Todo lo lee y escribe el backend, que se conecta directo a la base.
--     La interfaz automática de Supabase NO debe ver ninguna tabla: por
--     eso todas tienen la seguridad por filas encendida y sin permisos, y
--     las vistas se calculan con los permisos de quien consulta.
--   · CV, cartas, fotos y portadas viven en Supabase Storage; aquí sólo
--     se guarda la ruta del archivo dentro del almacenamiento.
--
-- Lo que se CALCULA y no se guarda (vistas al final):
--   % de match, % de perfil completo, números del Inicio del estudiante,
--   números del Panel y del Perfil de empresa, tiempos de respuesta.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- Tipos fijos
-- ---------------------------------------------------------------------
CREATE TYPE rol_usuario          AS ENUM ('estudiante', 'reclutador', 'administrador');
CREATE TYPE papel_reclutador     AS ENUM ('administrador', 'miembro');
CREATE TYPE tipo_puesto          AS ENUM ('practicas_profesionales', 'medio_tiempo', 'tiempo_completo', 'proyecto');
CREATE TYPE modalidad_trabajo    AS ENUM ('hibrido', 'remoto', 'presencial');
CREATE TYPE tipo_habilidad       AS ENUM ('tecnica', 'blanda');
CREATE TYPE nivel_habilidad      AS ENUM ('domina', 'conoce', 'basico');  -- versión 6: 'basico' (Básico · conoce = Intermedio · domina = Avanzado)
CREATE TYPE preferencia_estudiante AS ENUM ('area_interes', 'tipo_puesto', 'modalidad', 'ciudad', 'sueldo', 'disponibilidad');  -- versión 10
CREATE TYPE nivel_idioma         AS ENUM ('nativo', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE tipo_documento       AS ENUM ('cv', 'carta_recomendacion', 'carta_motivacion', 'kardex',
                                          'portafolio', 'comprobante_inscripcion');
CREATE TYPE peso_habilidad       AS ENUM ('necesaria', 'suma_puntos');
CREATE TYPE estado_vacante       AS ENUM ('borrador', 'activa', 'pausada', 'cerrada');
-- Un solo camino para estudiante y empresa (columnas del Panel del reclutador):
--   interesado  = «Mostró interés» (corazón o super like del estudiante)
--   invitado    = «Invitado a aplicar» (la empresa lo invita)
--   aplico      = «Aplicó» (el estudiante confirmó CV y respuestas)
--   entrevista, oferta
--   contratado  = el estudiante aceptó la oferta
--   rechazado   = la empresa lo descartó
--   declinado   = el estudiante rechazó la invitación o la oferta
--   retirado    = el estudiante se retiró
CREATE TYPE estado_postulacion   AS ENUM ('interesado', 'invitado', 'aplico', 'entrevista', 'oferta',
                                          'contratado', 'rechazado', 'declinado', 'retirado', 'cerrado');
CREATE TYPE origen_postulacion   AS ENUM ('estudiante', 'empresa');
-- por_agendar = la empresa ya mandó la liga para agendar; agendada = ya hay hora
CREATE TYPE estado_entrevista    AS ENUM ('por_agendar', 'agendada', 'realizada', 'cancelada');
CREATE TYPE tipo_pregunta        AS ENUM ('texto_libre', 'si_no', 'opcion_multiple');
-- Registro de empresa: si el dominio del correo coincide con el sitio web se verifica sola;
-- si no, queda «en revisión» y la revisamos a mano en 1–2 días hábiles.
CREATE TYPE estado_verificacion  AS ENUM ('en_revision', 'verificada', 'rechazada');
CREATE TYPE metodo_verificacion  AS ENUM ('dominio', 'manual');
CREATE TYPE estado_revision_documento AS ENUM ('pendiente', 'aprobado', 'requiere_cambios');
CREATE TYPE estado_oferta        AS ENUM ('pendiente', 'aceptada', 'rechazada', 'vencida');
CREATE TYPE modalidad_entrevista AS ENUM ('videollamada', 'presencial', 'telefono');
CREATE TYPE tipo_notificacion    AS ENUM (
    -- para el estudiante
    'invitacion', 'entrevista_agendada', 'cambio_de_estado', 'vistas_al_perfil', 'oferta', 'rechazo',
    -- para el reclutador
    'nuevo_interes', 'super_like', 'nueva_aplicacion', 'entrevista_hoy', 'oferta_aceptada',
    'cierra_pronto', 'nuevos_interesados', 'recordatorio_borrador',
    -- para todos
    'sistema',
    -- para el reclutador (versión 8; va al final, como lo deja la migración 0007)
    'candidatos_en_espera'
);

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
CREATE TABLE ciudad (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL,
    estado  VARCHAR(100) NOT NULL,
    UNIQUE (nombre, estado)
);

CREATE TABLE universidad (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(200) NOT NULL UNIQUE,
    siglas  VARCHAR(20)
);

CREATE TABLE carrera (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(150) NOT NULL UNIQUE,
    revisada_por_ia_en  TIMESTAMPTZ          -- versión 9: ya la vio la IA (unir lo escrito distinto)
);

CREATE TABLE area_interes (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE idioma (
    id      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  VARCHAR(60) NOT NULL UNIQUE
);

-- ---------------------------------------------------------------------
-- Cuentas (las contraseñas y los accesos con Google, Apple y Microsoft
-- viven en auth.users de Supabase)
-- ---------------------------------------------------------------------
CREATE TABLE usuario (
    id                   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    rol                  rol_usuario NOT NULL,
    es_mayor_de_edad     BOOLEAN NOT NULL,         -- «Tengo 18 años o más»
    acepto_terminos_en   TIMESTAMPTZ NOT NULL,     -- aviso de privacidad y términos
    creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (es_mayor_de_edad)
);

CREATE TABLE habilidad (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre         VARCHAR(100) NOT NULL,
    tipo           tipo_habilidad NOT NULL,
    aprobada       BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE = propuesta por un estudiante, pendiente de revisar
    propuesta_por  UUID REFERENCES usuario(id) ON DELETE SET NULL,
    revisada_por_ia_en  TIMESTAMPTZ,         -- versión 9: ya la vio la IA (unir lo escrito distinto)
    UNIQUE (nombre, tipo)
);

-- «Valores de tu empresa» (Registro de empresa, paso 3): Aprendizaje continuo,
-- Transparencia, Impacto social, Innovación, Diversidad, Colaboración,
-- Excelencia, Autonomía. «Otro» agrega uno nuevo, pendiente de revisar.
-- (Va después de `usuario` porque guarda quién lo propuso.)
CREATE TABLE valor (
    id        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre    VARCHAR(60) NOT NULL UNIQUE,
    aprobado       BOOLEAN NOT NULL DEFAULT TRUE,
    propuesta_por  UUID REFERENCES usuario(id) ON DELETE SET NULL   -- versión 5: quién lo propuso con «Otro»
);

-- ---------------------------------------------------------------------
-- Estudiante
-- ---------------------------------------------------------------------
CREATE TABLE estudiante (
    usuario_id             UUID PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    nombre_completo        VARCHAR(150) NOT NULL,
    foto_ruta              TEXT,
    portada_ruta           TEXT,
    ciudad_id              INTEGER REFERENCES ciudad(id),
    universidad_id         INTEGER REFERENCES universidad(id),
    carrera_id             INTEGER REFERENCES carrera(id),
    semestre               SMALLINT CHECK (semestre BETWEEN 1 AND 14),
    promedio               NUMERIC(4,2) CHECK (promedio BETWEEN 0 AND 10),
    fecha_graduacion       DATE,                     -- día 1 del mes elegido
    bio                    VARCHAR(100),
    sobre_mi               VARCHAR(600),
    linkedin_url           TEXT,
    github_url             TEXT,
    portafolio_url         TEXT,
    horas_por_semana       SMALLINT CHECK (horas_por_semana BETWEEN 1 AND 48),
    disponible_desde       DATE,
    sueldo_minimo_deseado  NUMERIC(10,2) CHECK (sueldo_minimo_deseado >= 0),
    ignora_sueldo_no_divulgado BOOLEAN NOT NULL DEFAULT FALSE,   -- versión 11: el sueldo oculto no le cuenta
    perfil_visible         BOOLEAN NOT NULL DEFAULT TRUE,   -- las empresas pueden encontrarlo e invitarlo
    registro_terminado_en  TIMESTAMPTZ
);

CREATE TABLE estudiante_area_interes (
    estudiante_id    UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    area_interes_id  INTEGER REFERENCES area_interes(id),
    PRIMARY KEY (estudiante_id, area_interes_id)
);

CREATE TABLE estudiante_tipo_puesto (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    tipo           tipo_puesto,
    PRIMARY KEY (estudiante_id, tipo)
);

CREATE TABLE estudiante_modalidad (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    modalidad      modalidad_trabajo,
    PRIMARY KEY (estudiante_id, modalidad)
);

CREATE TABLE estudiante_ciudad_deseada (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    ciudad_id      INTEGER REFERENCES ciudad(id),
    PRIMARY KEY (estudiante_id, ciudad_id)
);

-- «Domina» o «Conoce» (Perfil del candidato)
CREATE TABLE estudiante_habilidad (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    habilidad_id   INTEGER REFERENCES habilidad(id),
    nivel          nivel_habilidad NOT NULL DEFAULT 'conoce',
    PRIMARY KEY (estudiante_id, habilidad_id)
);

-- Versión 10: el orden de importancia de sus preferencias para el match (1 = la más importante)
CREATE TABLE estudiante_prioridad (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    preferencia    preferencia_estudiante,
    posicion       SMALLINT NOT NULL CHECK (posicion BETWEEN 1 AND 6),
    PRIMARY KEY (estudiante_id, preferencia),
    UNIQUE (estudiante_id, posicion) DEFERRABLE INITIALLY DEFERRED
);

-- «Español (nativo) · Inglés (C1, TOEFL 108)»
CREATE TABLE estudiante_idioma (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    idioma_id      INTEGER REFERENCES idioma(id),
    nivel          nivel_idioma NOT NULL,
    certificacion  VARCHAR(60),
    PRIMARY KEY (estudiante_id, idioma_id)
);

CREATE TABLE documento (
    id                 INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id      UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    tipo               tipo_documento NOT NULL,
    nombre_archivo     VARCHAR(255) NOT NULL,
    ruta               TEXT NOT NULL,                 -- ruta en Supabase Storage
    tamano_bytes       INTEGER NOT NULL CHECK (tamano_bytes <= 5 * 1024 * 1024),
    paginas            SMALLINT,
    es_predeterminado  BOOLEAN NOT NULL DEFAULT FALSE,
    subido_en          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX documento_un_cv_predeterminado
    ON documento (estudiante_id) WHERE tipo = 'cv' AND es_predeterminado;

CREATE TABLE experiencia (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    organizacion   VARCHAR(150) NOT NULL,
    puesto         VARCHAR(150) NOT NULL,
    fecha_inicio   DATE NOT NULL,
    fecha_fin      DATE,                              -- vacío = «hoy»
    descripcion    TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);

CREATE TABLE actividad_extracurricular (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    titulo         VARCHAR(150) NOT NULL,
    organizacion   VARCHAR(150),
    descripcion    TEXT,
    fecha_inicio   DATE,
    fecha_fin      DATE,
    CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio)
);

-- «Proyectos académicos» del Perfil del candidato
CREATE TABLE proyecto (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    titulo         VARCHAR(150) NOT NULL,
    categoria      VARCHAR(100),                     -- «Aprendizaje de máquina»
    anio           SMALLINT CHECK (anio BETWEEN 1990 AND 2100),
    descripcion    TEXT,
    herramientas   VARCHAR(255),                     -- «Python · scikit-learn · XGBoost»
    enlace         TEXT,
    imagen_ruta    TEXT
);

-- ---------------------------------------------------------------------
-- Empresa y reclutador
-- ---------------------------------------------------------------------
CREATE TABLE empresa (
    id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre              VARCHAR(150) NOT NULL UNIQUE,
    logo_ruta           TEXT,
    portada_ruta        TEXT,
    industria           VARCHAR(100),             -- «Tecnología · Analítica de datos»
    tamano              VARCHAR(30),              -- «20–50 personas»
    ciudad_id           INTEGER REFERENCES ciudad(id),
    colonia             VARCHAR(100),
    anio_fundacion      SMALLINT CHECK (anio_fundacion BETWEEN 1800 AND 2100),
    descripcion         TEXT,                     -- «Sobre la empresa»
    como_es_trabajar    VARCHAR(500),
    sitio_web           VARCHAR(255),
    linkedin_url        TEXT,
    instagram           VARCHAR(100),
    correo_contacto     VARCHAR(255),
    dominio_correo      VARCHAR(255) UNIQUE,      -- el del correo de quien la registró
    estado_verificacion estado_verificacion NOT NULL DEFAULT 'en_revision',
    metodo_verificacion metodo_verificacion,
    verificada_en       TIMESTAMPTZ,
    cupo_invitaciones_mes SMALLINT NOT NULL DEFAULT 10 CHECK (cupo_invitaciones_mes >= 0),  -- invitaciones directas
    creada_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((estado_verificacion = 'verificada')
           = (verificada_en IS NOT NULL AND metodo_verificacion IS NOT NULL))
);

-- Hasta 3 valores por empresa (se ven en «Cómo es trabajar aquí»)
CREATE TABLE empresa_valor (
    empresa_id  INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    valor_id    INTEGER REFERENCES valor(id),
    PRIMARY KEY (empresa_id, valor_id)
);

CREATE TABLE empresa_carrera (
    empresa_id  INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    carrera_id  INTEGER REFERENCES carrera(id),
    PRIMARY KEY (empresa_id, carrera_id)
);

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

CREATE TABLE reclutador (
    usuario_id       UUID PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    empresa_id       INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    nombre_completo  VARCHAR(150) NOT NULL,
    puesto           VARCHAR(100),               -- «Líder de Talento»
    papel            papel_reclutador NOT NULL DEFAULT 'miembro'
);

-- ---------------------------------------------------------------------
-- Vacante (Publicar vacante en 5 pasos + Ficha de vacante)
-- ---------------------------------------------------------------------
CREATE TABLE vacante (
    id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    empresa_id        INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    creada_por        UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    -- paso 1: lo básico
    titulo            VARCHAR(150) NOT NULL,
    departamento      VARCHAR(100),                       -- «Ingeniería de Datos»
    area_interes_id   INTEGER REFERENCES area_interes(id),  -- para cruzar con los intereses del estudiante
    modalidad         modalidad_trabajo,
    ciudad_id         INTEGER REFERENCES ciudad(id),
    colonia           VARCHAR(100),
    tipo              tipo_puesto,
    horas_por_semana  SMALLINT CHECK (horas_por_semana BETWEEN 1 AND 48),
    sueldo_minimo     NUMERIC(10,2) CHECK (sueldo_minimo >= 0),
    sueldo_maximo     NUMERIC(10,2),
    sueldo_visible    BOOLEAN NOT NULL DEFAULT TRUE,      -- «No especificar sueldo» = FALSE
    moneda            CHAR(3) NOT NULL DEFAULT 'MXN',
    fecha_limite      DATE,
    -- paso 2: el candidato (universidades y carreras preferidas, en sus tablas)
    candidato_ideal   TEXT,                               -- «Buscamos a alguien curioso…»
    semestre_minimo   SMALLINT CHECK (semestre_minimo BETWEEN 1 AND 14),
    semestre_minimo_imprescindible BOOLEAN NOT NULL DEFAULT FALSE,   -- versión 11: si no, sólo se muestra
    -- versión 10: requisitos mínimos del match (quien no los cumple tiene 0 %)
    promedio_minimo   NUMERIC(4,2) CHECK (promedio_minimo BETWEEN 0 AND 10),
    promedio_minimo_imprescindible BOOLEAN NOT NULL DEFAULT FALSE,   -- versión 11
    solo_carreras_preferidas      BOOLEAN NOT NULL DEFAULT FALSE,
    solo_universidades_preferidas BOOLEAN NOT NULL DEFAULT FALSE,
    -- paso 4: la vacante (responsabilidades y beneficios, en sus tablas)
    descripcion       TEXT,
    cultura           TEXT,                               -- «Así es la vida aquí»
    -- la Ficha de vacante las muestra, pero Publicar vacante todavía no las pide
    duracion_meses    SMALLINT CHECK (duracion_meses > 0),
    fecha_inicio      DATE,
    -- estado
    estado            estado_vacante NOT NULL DEFAULT 'borrador',
    creada_en         TIMESTAMPTZ NOT NULL DEFAULT now(),
    publicada_en      TIMESTAMPTZ,
    cerrada_en        TIMESTAMPTZ,
    CHECK (sueldo_maximo IS NULL OR sueldo_minimo IS NULL OR sueldo_maximo >= sueldo_minimo),
    -- un borrador puede estar incompleto; una vacante publicada no
    CHECK (estado = 'borrador' OR (
        descripcion IS NOT NULL AND modalidad IS NOT NULL AND tipo IS NOT NULL
        AND publicada_en IS NOT NULL
        AND (modalidad = 'remoto' OR ciudad_id IS NOT NULL)))
);

CREATE TABLE vacante_responsabilidad (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vacante_id  INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    texto       VARCHAR(300) NOT NULL,
    UNIQUE (vacante_id, orden)
);

CREATE TABLE vacante_beneficio (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vacante_id  INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden       SMALLINT NOT NULL,
    texto       VARCHAR(300) NOT NULL,
    UNIQUE (vacante_id, orden)
);

-- paso 3: skills «Indispensable» (necesaria) y «Deseable» (suma puntos), en orden de importancia
CREATE TABLE vacante_habilidad (
    vacante_id    INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    habilidad_id  INTEGER REFERENCES habilidad(id),
    peso          peso_habilidad NOT NULL,
    orden         SMALLINT NOT NULL,
    nivel_requerido nivel_habilidad NOT NULL DEFAULT 'basico',   -- versión 10
    PRIMARY KEY (vacante_id, habilidad_id),
    UNIQUE (vacante_id, peso, orden)
);

-- paso 2: «Carreras preferidas»
CREATE TABLE vacante_carrera (
    vacante_id  INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    carrera_id  INTEGER REFERENCES carrera(id),
    PRIMARY KEY (vacante_id, carrera_id)
);

-- paso 2: «Universidades preferidas» (vacío = cualquier universidad)
CREATE TABLE vacante_universidad (
    vacante_id      INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    universidad_id  INTEGER REFERENCES universidad(id),
    PRIMARY KEY (vacante_id, universidad_id)
);

-- paso 5: «Preguntas para candidatos», máximo 5 por vacante
CREATE TABLE vacante_pregunta (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vacante_id   INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    orden        SMALLINT NOT NULL,
    texto        VARCHAR(300) NOT NULL,
    tipo         tipo_pregunta NOT NULL DEFAULT 'texto_libre',
    privada      BOOLEAN NOT NULL DEFAULT FALSE,      -- interruptor «Privada / Compartida»
    obligatoria  BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (vacante_id, orden)
);

-- Opciones de una pregunta de opción múltiple
CREATE TABLE vacante_pregunta_opcion (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pregunta_id  INTEGER NOT NULL REFERENCES vacante_pregunta(id) ON DELETE CASCADE,
    orden        SMALLINT NOT NULL,
    texto        VARCHAR(150) NOT NULL,
    UNIQUE (pregunta_id, orden)
);

-- Documentos que pide la vacante, además del CV (que siempre va)
CREATE TABLE vacante_documento_requerido (
    vacante_id  INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    tipo        tipo_documento,
    PRIMARY KEY (vacante_id, tipo)
);

-- ---------------------------------------------------------------------
-- Lo que hace el estudiante con vacantes y empresas
-- ---------------------------------------------------------------------

-- Abrió la vacante («Visualizaciones», «Abrieron la vacante», tasa de interés)
CREATE TABLE vacante_vista (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vacante_id     INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vista_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- La X de Descubrir; «Deshacer» borra la fila
CREATE TABLE vacante_descartada (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id     INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    descartada_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (estudiante_id, vacante_id)
);

-- «Guardar» en la Ficha de vacante; pantalla Guardadas
CREATE TABLE vacante_guardada (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id     INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    guardada_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (estudiante_id, vacante_id)
);

-- «Visitas al perfil» de la empresa
CREATE TABLE empresa_vista (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    empresa_id     INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vista_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- «Estudiantes que guardaron tu empresa»
CREATE TABLE empresa_guardada (
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    empresa_id     INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    guardada_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (estudiante_id, empresa_id)
);

-- ---------------------------------------------------------------------
-- Postulación: un solo registro por estudiante y vacante, de principio a fin
-- (columnas del Panel: Mostró interés → Invitado a aplicar → Aplicó →
--  Entrevista → Oferta). Reemplaza a la «invitación» de la versión 1.
-- ---------------------------------------------------------------------
CREATE TABLE postulacion (
    id                   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id        UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    vacante_id           INTEGER NOT NULL REFERENCES vacante(id) ON DELETE CASCADE,
    origen               origen_postulacion NOT NULL,      -- quién dio el primer paso
    estado               estado_postulacion NOT NULL,
    -- interés del estudiante (corazón o super like)
    es_super_like        BOOLEAN NOT NULL DEFAULT FALSE,   -- la «prioridad»; máximo 5 por semana
    motivo               VARCHAR(500),                     -- «¿Por qué te interesa esta vacante?»
    interes_en           TIMESTAMPTZ,
    revisada_en          TIMESTAMPTZ,                      -- vacío = «sin revisar» para la empresa
    -- invitación de la empresa
    invitado_por         UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    invitado_en          TIMESTAMPTZ,
    invitacion_vence     DATE,                             -- «Tienes hasta el 30 nov»
    -- aplicación (Confirmar aplicación; los documentos van en postulacion_documento)
    nota_empresa         VARCHAR(300),
    aplico_en            TIMESTAMPTZ,
    match_al_postular    SMALLINT CHECK (match_al_postular BETWEEN 0 AND 100),  -- foto del % al aplicar
    match_formula        VARCHAR(10),                      -- versión 10: fecha de la fórmula de match_al_postular
    -- cierre
    motivo_rechazo       VARCHAR(300),                     -- el que elige el reclutador
    mensaje_rechazo      VARCHAR(500),                     -- el que ve el estudiante (también al cerrarse)
    cierre               VARCHAR(20),                      -- versión 8: por qué se cerró (estado «cerrado»)
    creada_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizada_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (estudiante_id, vacante_id),
    CHECK (origen = 'empresa' OR interes_en IS NOT NULL),
    CHECK (origen = 'estudiante' OR invitado_en IS NOT NULL),
    CHECK (NOT es_super_like OR interes_en IS NOT NULL),
    -- desde «aplicó» en adelante hay fecha de aplicación (el CV lo revisa una regla)
    CHECK (estado NOT IN ('aplico', 'entrevista', 'oferta', 'contratado') OR aplico_en IS NOT NULL),
    -- «cerrado»: la empresa cerró la vacante ('vacante') o no la movió en 30 días ('sin_respuesta')
    CONSTRAINT postulacion_cierre_valido CHECK (cierre IS NULL OR cierre IN ('vacante', 'sin_respuesta')),
    CONSTRAINT postulacion_cerrada_con_cierre CHECK (estado <> 'cerrado' OR cierre IS NOT NULL)
);

-- Documentos enviados con la postulación: copia congelada + revisión del reclutador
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

-- Cada cambio de estado (barras de progreso y tiempos de respuesta)
CREATE TABLE postulacion_historial (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    postulacion_id  INTEGER NOT NULL REFERENCES postulacion(id) ON DELETE CASCADE,
    estado_anterior estado_postulacion,
    estado          estado_postulacion NOT NULL,
    mensaje         VARCHAR(500),
    cambiado_en     TIMESTAMPTZ NOT NULL DEFAULT now(),
    cambiado_por    UUID REFERENCES usuario(id) ON DELETE SET NULL
);

-- Una sola de las tres respuestas, según el tipo de pregunta
CREATE TABLE respuesta_pregunta (
    postulacion_id  INTEGER REFERENCES postulacion(id) ON DELETE CASCADE,
    pregunta_id     INTEGER REFERENCES vacante_pregunta(id) ON DELETE CASCADE,
    texto           TEXT,                                                  -- texto libre
    si_no           BOOLEAN,                                               -- sí / no
    opcion_id       INTEGER REFERENCES vacante_pregunta_opcion(id) ON DELETE CASCADE,  -- opción múltiple
    PRIMARY KEY (postulacion_id, pregunta_id),
    CHECK (num_nonnulls(texto, si_no, opcion_id) = 1)
);

-- «Notas del reclutador» (nunca las ve el estudiante); con respuestas y compartidas con el equipo
CREATE TABLE nota_candidato (
    id                     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    postulacion_id         INTEGER NOT NULL REFERENCES postulacion(id) ON DELETE CASCADE,
    autor_id               UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    respuesta_a            INTEGER REFERENCES nota_candidato(id) ON DELETE CASCADE,
    texto                  TEXT NOT NULL,
    compartida_con_equipo  BOOLEAN NOT NULL DEFAULT FALSE,
    creada_en              TIMESTAMPTZ NOT NULL DEFAULT now(),
    actualizada_en         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Candidato «Guardado» por la empresa
CREATE TABLE candidato_guardado (
    empresa_id     INTEGER REFERENCES empresa(id) ON DELETE CASCADE,
    estudiante_id  UUID REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    guardado_por   UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    guardado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (empresa_id, estudiante_id)
);

-- Al pasar a Entrevista la empresa manda una liga para agendar; cuando el estudiante agenda, ya hay hora
CREATE TABLE entrevista (
    id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    postulacion_id  INTEGER NOT NULL REFERENCES postulacion(id) ON DELETE CASCADE,
    agendada_por    UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    enlace_agenda   TEXT,                                    -- liga tipo Calendly
    inicia_en       TIMESTAMPTZ,
    duracion_min    SMALLINT NOT NULL DEFAULT 30 CHECK (duracion_min > 0),
    modalidad       modalidad_entrevista NOT NULL DEFAULT 'videollamada',
    enlace          TEXT,                                    -- liga de la videollamada
    mensaje         VARCHAR(1000),                           -- versión 7: lo que la empresa le escribe al estudiante
    preparacion     VARCHAR(1000),                           -- versión 7: cómo prepararse (una idea por renglón)
    estudiante_agendo_en TIMESTAMPTZ,                        -- versión 7: avisó «Ya agendé» (la hora la pone la empresa)
    estado          estado_entrevista NOT NULL DEFAULT 'por_agendar',
    creada_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (estado <> 'por_agendar' OR enlace_agenda IS NOT NULL),
    CHECK (estado IN ('por_agendar', 'cancelada') OR inicia_en IS NOT NULL)   -- versión 8: cancelada sin hora (0008)
);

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

-- La empresa abrió el perfil del estudiante («Vistas al perfil», «12 empresas vieron tu perfil»)
CREATE TABLE vista_perfil (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estudiante_id  UUID NOT NULL REFERENCES estudiante(usuario_id) ON DELETE CASCADE,
    empresa_id     INTEGER NOT NULL REFERENCES empresa(id) ON DELETE CASCADE,
    reclutador_id  UUID REFERENCES reclutador(usuario_id) ON DELETE SET NULL,
    vista_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notificacion (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id      UUID NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    tipo            tipo_notificacion NOT NULL,
    titulo          VARCHAR(200) NOT NULL,
    cuerpo          VARCHAR(500),
    vacante_id      INTEGER REFERENCES vacante(id) ON DELETE CASCADE,
    postulacion_id  INTEGER REFERENCES postulacion(id) ON DELETE CASCADE,
    entrevista_id   INTEGER REFERENCES entrevista(id) ON DELETE CASCADE,
    leida_en        TIMESTAMPTZ,
    creada_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------
CREATE INDEX vacante_empresa_estado_idx   ON vacante (empresa_id, estado);
CREATE INDEX vacante_activa_idx           ON vacante (fecha_limite) WHERE estado = 'activa';
CREATE INDEX vacante_vista_idx            ON vacante_vista (vacante_id, vista_en);
CREATE INDEX empresa_vista_idx            ON empresa_vista (empresa_id, vista_en);
CREATE INDEX postulacion_estudiante_idx   ON postulacion (estudiante_id, estado);
CREATE INDEX postulacion_vacante_idx      ON postulacion (vacante_id, estado);
CREATE INDEX postulacion_super_like_idx   ON postulacion (estudiante_id, interes_en) WHERE es_super_like;
CREATE INDEX historial_postulacion_idx    ON postulacion_historial (postulacion_id, cambiado_en);
CREATE INDEX nota_postulacion_idx         ON nota_candidato (postulacion_id);
CREATE INDEX entrevista_postulacion_idx   ON entrevista (postulacion_id, inicia_en);
CREATE INDEX notificacion_no_leida_idx    ON notificacion (usuario_id, creada_en DESC) WHERE leida_en IS NULL;
CREATE INDEX vista_perfil_semana_idx      ON vista_perfil (estudiante_id, vista_en);
CREATE INDEX postulacion_documento_revision_idx ON postulacion_documento (postulacion_id, estado_revision);
CREATE INDEX oferta_estado_idx ON oferta (estado, responder_antes_de);
-- versión 5
CREATE INDEX notificacion_usuario_idx         ON notificacion (usuario_id, creada_en DESC, id DESC);
CREATE INDEX vacante_vista_estudiante_idx     ON vacante_vista (estudiante_id, vacante_id, vista_en);
CREATE INDEX empresa_vista_estudiante_idx     ON empresa_vista (estudiante_id, empresa_id, vista_en);
CREATE INDEX estudiante_habilidad_habilidad_idx ON estudiante_habilidad (habilidad_id);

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

-- Máximo 3 valores por empresa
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

-- Máximo 5 preguntas por vacante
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

-- La respuesta corresponde al tipo de la pregunta, y la opción es de esa pregunta;
-- la pregunta es de la vacante de la postulación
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

-- Máximo 5 super likes en los últimos 7 días
CREATE FUNCTION revisar_super_likes() RETURNS trigger AS $$
BEGIN
    IF NEW.es_super_like AND (TG_OP = 'INSERT' OR NOT OLD.es_super_like) THEN
        IF (SELECT count(*) FROM postulacion
             WHERE estudiante_id = NEW.estudiante_id AND es_super_like
               AND interes_en > now() - INTERVAL '7 days') >= 5 THEN
            RAISE EXCEPTION 'Ya usaste tus 5 prioridades de esta semana';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER super_likes_semana
    BEFORE INSERT OR UPDATE OF es_super_like ON postulacion
    FOR EACH ROW EXECUTE FUNCTION revisar_super_likes();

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

-- El reclutador que invita, agenda o escribe notas tiene que ser de la empresa de la vacante
CREATE FUNCTION revisar_reclutador_de_la_empresa(p_reclutador UUID, p_postulacion INTEGER, p_vacante INTEGER)
RETURNS VOID AS $$
BEGIN
    IF p_reclutador IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM reclutador r
          JOIN vacante v ON v.empresa_id = r.empresa_id
         WHERE r.usuario_id = p_reclutador
           AND v.id = COALESCE(p_vacante, (SELECT vacante_id FROM postulacion WHERE id = p_postulacion))) THEN
        RAISE EXCEPTION 'El reclutador no es de la empresa de esta vacante';
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION revisar_invitado_por() RETURNS trigger AS $$
BEGIN
    PERFORM revisar_reclutador_de_la_empresa(NEW.invitado_por, NULL, NEW.vacante_id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER invitado_por_de_la_empresa
    BEFORE INSERT OR UPDATE OF invitado_por ON postulacion
    FOR EACH ROW EXECUTE FUNCTION revisar_invitado_por();

CREATE FUNCTION revisar_autor_nota() RETURNS trigger AS $$
BEGIN
    PERFORM revisar_reclutador_de_la_empresa(NEW.autor_id, NEW.postulacion_id, NULL);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER autor_nota_de_la_empresa
    BEFORE INSERT ON nota_candidato
    FOR EACH ROW EXECUTE FUNCTION revisar_autor_nota();

CREATE FUNCTION revisar_agendada_por() RETURNS trigger AS $$
BEGIN
    PERFORM revisar_reclutador_de_la_empresa(NEW.agendada_por, NEW.postulacion_id, NULL);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER agendada_por_de_la_empresa
    BEFORE INSERT ON entrevista
    FOR EACH ROW EXECUTE FUNCTION revisar_agendada_por();

-- Cada estado nuevo de una postulación queda en el historial, con el estado
-- del que venía, quién lo cambió (scout.usuario_id, lo pone el backend) y el
-- mensaje: si fue rechazo, el que ve el estudiante; si no, el que haya puesto
-- el backend en scout.mensaje_historial (p. ej. «La oferta venció.»)
CREATE FUNCTION anotar_historial_postulacion() RETURNS trigger AS $$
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

CREATE TRIGGER historial_postulacion
    AFTER INSERT OR UPDATE OF estado ON postulacion
    FOR EACH ROW EXECUTE FUNCTION anotar_historial_postulacion();

-- (versión 5) Borrar una empresa o una cuenta: lo que cuelga de una postulación y de una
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

CREATE FUNCTION tocar_actualizada_en() RETURNS trigger AS $$
BEGIN
    NEW.actualizada_en := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER postulacion_actualizada_en
    BEFORE UPDATE ON postulacion
    FOR EACH ROW EXECUTE FUNCTION tocar_actualizada_en();

CREATE TRIGGER nota_actualizada_en
    BEFORE UPDATE ON nota_candidato
    FOR EACH ROW EXECUTE FUNCTION tocar_actualizada_en();

-- ---------------------------------------------------------------------
-- Vistas: los números que muestran las pantallas
-- (security_invoker: se calculan con los permisos de quien consulta,
--  así la interfaz automática de Supabase no puede leer nada por aquí)
-- ---------------------------------------------------------------------

-- % de match (versión 11, fórmula «2026-12-15»; la misma que backend/app/services/match.py, que es la
-- fuente de verdad: una prueba revisa que den lo mismo).
--   habilidades: crédito de cada una = min(nivel del estudiante / nivel pedido, 1), 0 si no la tiene
--     (Básico 1, Intermedio 2, Avanzado 3). Se cuenta en sextos para que todo sea entero: crédito·6.
--     Con las dos listas: 0.8·M + 0.2·G = (4·cm·ng + cg·nm) / (30·nm·ng). Sólo una: esa. Ninguna: no hay.
--     TODO(decisión 1): con «las deseables no tapan a las indispensables» sería M·(0.8 + 0.2·G)
--     = cm·(24·ng + cg) / (180·nm·ng). Cambiarlo aquí y en COMBINAR_HABILIDADES de match.py.
--   preferencias: sólo las que el estudiante tiene (activas). Peso w = n − lugar + 1 (= α·n; la n se cancela).
--     El lugar sale de estudiante_prioridad, compactado entre las activas (1, 3, 4 = 1, 2, 3); las que no ordenó
--     van después de las ordenadas, empatadas; si no ordenó ninguna, todas pesan igual.
--     Sueldo no visible: no cumplido; si el estudiante puso ignora_sueldo_no_divulgado, el sueldo no cuenta en
--     esa vacante (no es activa y los lugares se recompactan entre las demás). TODO(decisión 3): sueldo y ciudad
--     son preferencias, no requisitos. Vacante remota: la ciudad cuenta como cumplida.
--   requisitos (BM): semestre mínimo y promedio mínimo sólo si la vacante los marcó imprescindibles
--     (*_imprescindible; si no, se muestran pero no cuentan), carrera (sólo con solo_carreras_preferidas y alguna
--     carrera en la lista) y universidad (igual). Si falta uno: 0 y elegible = false (faltantes dice cuáles).
--   match: √(habilidades · preferencias); si falta un término, el otro; si faltan los dos, NULL (sin match).
--     Redondeo exacto, floor(100·x + 0.5): con raíz, k = (⌊√⌊40000·q⌋⌋ + 1) / 2 (q = h·p, fracción de enteros).
-- La vista califica cualquier vacante: lo que ve el estudiante ya filtra las cerradas y vencidas.
CREATE VIEW match_estudiante_vacante WITH (security_invoker = true) AS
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
                        e.sueldo_minimo_deseado IS NOT NULL AND (v.sueldo_visible OR NOT e.ignora_sueldo_no_divulgado),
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
                  CASE WHEN v.semestre_minimo IS NOT NULL AND v.semestre_minimo_imprescindible AND NOT COALESCE(e.semestre >= v.semestre_minimo, false)
                       THEN 'semestre' END,
                  CASE WHEN v.promedio_minimo IS NOT NULL AND v.promedio_minimo_imprescindible AND NOT COALESCE(e.promedio >= v.promedio_minimo, false)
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

-- % de perfil completo: 10 apartados de 10 % cada uno
CREATE VIEW perfil_completo WITH (security_invoker = true) AS
SELECT e.usuario_id AS estudiante_id,
       10 * (
           (e.foto_ruta IS NOT NULL)::int
         + (e.portada_ruta IS NOT NULL)::int
         + (e.bio IS NOT NULL)::int
         + (e.sobre_mi IS NOT NULL)::int
         + (e.universidad_id IS NOT NULL AND e.carrera_id IS NOT NULL AND e.semestre IS NOT NULL)::int
         + (e.linkedin_url IS NOT NULL OR e.github_url IS NOT NULL OR e.portafolio_url IS NOT NULL)::int
         + EXISTS (SELECT 1 FROM documento d WHERE d.estudiante_id = e.usuario_id AND d.tipo = 'cv')::int
         + EXISTS (SELECT 1 FROM experiencia x WHERE x.estudiante_id = e.usuario_id
                   UNION ALL SELECT 1 FROM proyecto p WHERE p.estudiante_id = e.usuario_id)::int
         + EXISTS (SELECT 1 FROM estudiante_area_interes a WHERE a.estudiante_id = e.usuario_id)::int
         + ((SELECT count(*) FROM estudiante_habilidad h WHERE h.estudiante_id = e.usuario_id) >= 6)::int
       ) AS porcentaje
  FROM estudiante e;

-- Inicio y Perfil del estudiante
CREATE VIEW resumen_estudiante WITH (security_invoker = true) AS
SELECT e.usuario_id AS estudiante_id,
       (SELECT count(*) FROM vista_perfil vp WHERE vp.estudiante_id = e.usuario_id
           AND vp.vista_en > now() - INTERVAL '7 days')                                     AS vistas_semana,
       (SELECT count(DISTINCT vp.empresa_id) FROM vista_perfil vp WHERE vp.estudiante_id = e.usuario_id
           AND vp.vista_en > now() - INTERVAL '7 days')                                     AS empresas_semana,
       (SELECT count(*) FROM postulacion p WHERE p.estudiante_id = e.usuario_id
           AND p.estado IN ('interesado', 'invitado', 'aplico', 'entrevista', 'oferta'))   AS postulaciones_activas,
       (SELECT count(*) FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
         WHERE p.estudiante_id = e.usuario_id AND en.estado = 'agendada')                   AS entrevistas,
       (SELECT count(*) FROM vacante_guardada g WHERE g.estudiante_id = e.usuario_id)       AS vacantes_guardadas,
       5 - (SELECT count(*) FROM postulacion p WHERE p.estudiante_id = e.usuario_id
              AND p.es_super_like AND p.interes_en > now() - INTERVAL '7 days')             AS prioridades_disponibles,
       -- «Tiempo promedio de respuesta en Scout»: de la invitación a su respuesta, en horas
       (SELECT round(avg(EXTRACT(EPOCH FROM (h.cambiado_en - p.invitado_en)) / 3600))
          FROM postulacion p
          JOIN LATERAL (SELECT min(cambiado_en) AS cambiado_en FROM postulacion_historial ph
                         WHERE ph.postulacion_id = p.id AND ph.estado IN ('aplico', 'declinado')
                           AND ph.cambiado_en >= p.invitado_en) h ON h.cambiado_en IS NOT NULL
         WHERE p.estudiante_id = e.usuario_id AND p.invitado_en IS NOT NULL)                AS horas_tipicas_respuesta
  FROM estudiante e;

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

-- Desde cuándo espera cada candidato a que la empresa haga algo (y cuántos días, fecha de CDMX).
-- Sólo cuenta cuando la siguiente jugada es de la empresa: Mostró interés, Aplicó, o Entrevista ya hecha
-- (o el estudiante avisó que agendó y falta la hora). Invitado y Oferta esperan al estudiante.
CREATE FUNCTION espera_de_postulaciones(p_ahora TIMESTAMPTZ)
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

CREATE VIEW espera_postulacion WITH (security_invoker = true) AS
SELECT * FROM espera_de_postulaciones(now());

-- Panel del reclutador (por empresa)
CREATE VIEW resumen_empresa WITH (security_invoker = true) AS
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

-- «Así te ven los estudiantes»: sobre sus últimas 30 postulaciones
CREATE VIEW respuesta_empresa WITH (security_invoker = true) AS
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

-- ---------------------------------------------------------------------
-- Versión 9: unir con IA lo que está escrito distinto (habilidades y carreras)
-- ---------------------------------------------------------------------
-- Una fila por llamada a la IA: tokens, costo en dólares y qué se hizo con la respuesta.
CREATE TABLE uso_ia (
    id                      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    creada_en               TIMESTAMPTZ NOT NULL DEFAULT now(),
    tarea                   VARCHAR(40) NOT NULL,             -- unir_catalogos, revision_inicial, prueba_ia
    catalogo                VARCHAR(20) NOT NULL CHECK (catalogo IN ('habilidad', 'carrera')),
    modelo                  VARCHAR(60) NOT NULL,
    tokens_entrada          INTEGER NOT NULL DEFAULT 0 CHECK (tokens_entrada >= 0),
    tokens_salida           INTEGER NOT NULL DEFAULT 0 CHECK (tokens_salida >= 0),
    tokens_cache_lectura    INTEGER NOT NULL DEFAULT 0 CHECK (tokens_cache_lectura >= 0),
    tokens_cache_escritura  INTEGER NOT NULL DEFAULT 0 CHECK (tokens_cache_escritura >= 0),
    costo_usd               NUMERIC(12,6) NOT NULL DEFAULT 0 CHECK (costo_usd >= 0),
    terminos_revisados      INTEGER NOT NULL DEFAULT 0,
    uniones                 INTEGER NOT NULL DEFAULT 0,
    error                   VARCHAR(500)
);
CREATE INDEX uso_ia_creada_en ON uso_ia (creada_en);

-- Qué se unió con qué («B dentro de A») y lo que se movió, para poder deshacerlo.
CREATE TABLE union_catalogo (
    id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalogo      VARCHAR(20) NOT NULL CHECK (catalogo IN ('habilidad', 'carrera')),
    b_nombre      VARCHAR(150) NOT NULL,     -- el nombre que desapareció (o el texto que se propuso)
    b_id          INTEGER,                   -- su número (NULL si se resolvió al proponer y nunca existió)
    a_id          INTEGER NOT NULL,          -- la que queda
    capa          VARCHAR(20) NOT NULL CHECK (capa IN ('al_proponer', 'ia', 'revision_inicial')),
    movido        JSONB NOT NULL DEFAULT '{}'::jsonb,
    uso_ia_id     INTEGER REFERENCES uso_ia(id) ON DELETE SET NULL,
    unida_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deshecha_en   TIMESTAMPTZ,
    deshecha_por  UUID REFERENCES usuario(id) ON DELETE SET NULL
);
CREATE INDEX union_catalogo_unida_en ON union_catalogo (unida_en DESC);
CREATE INDEX union_catalogo_b ON union_catalogo (catalogo, b_id) WHERE b_id IS NOT NULL;

-- Una escritura (minúsculas, sin acentos ni espacios de más) que ya se sabe a qué habilidad o carrera va.
-- Si la habilidad o carrera se borra (rechazar una propuesta), su equivalencia se va con ella.
CREATE TABLE habilidad_equivalencia (
    texto_normalizado  VARCHAR(100) PRIMARY KEY,
    habilidad_id       INTEGER NOT NULL REFERENCES habilidad(id) ON DELETE CASCADE,
    creada_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    union_id           INTEGER REFERENCES union_catalogo(id) ON DELETE SET NULL
);
CREATE INDEX habilidad_equivalencia_habilidad ON habilidad_equivalencia (habilidad_id);

CREATE TABLE carrera_equivalencia (
    texto_normalizado  VARCHAR(150) PRIMARY KEY,
    carrera_id         INTEGER NOT NULL REFERENCES carrera(id) ON DELETE CASCADE,
    creada_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    union_id           INTEGER REFERENCES union_catalogo(id) ON DELETE SET NULL
);
CREATE INDEX carrera_equivalencia_carrera ON carrera_equivalencia (carrera_id);

-- ---------------------------------------------------------------------
-- Nadie entra por la interfaz automática de Supabase: seguridad por
-- filas encendida en todas las tablas y ningún permiso. El backend se
-- conecta con el usuario dueño de la base y no le afecta.
-- ---------------------------------------------------------------------
DO $$
DECLARE t record;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END;
$$;

COMMIT;
