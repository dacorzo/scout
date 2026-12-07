-- Scout — migración 0009: unir con IA lo que está escrito distinto en los catálogos del match (versión 9, 7-dic-2026)
--
-- Sólo agrega; no borra ni renombra nada.
-- 1. `habilidad_equivalencia` y `carrera_equivalencia`: una escritura normalizada → la habilidad o carrera
--    que le toca. Así «eccel» se resuelve gratis la siguiente vez. ON DELETE CASCADE: rechazar una propuesta
--    borra también sus equivalencias.
-- 2. `union_catalogo`: cada unión (B dentro de A), por qué capa (al proponer, la IA o la revisión inicial) y
--    lo que se movió, para que el administrador la pueda deshacer.
-- 3. `uso_ia`: una fila por llamada a la IA, con sus tokens y su costo en dólares.
-- 4. `habilidad.revisada_por_ia_en` y `carrera.revisada_por_ia_en`.
-- Las tablas nuevas, con la seguridad por filas encendida y sin permisos, como todas.

BEGIN;

ALTER TABLE habilidad ADD COLUMN IF NOT EXISTS revisada_por_ia_en TIMESTAMPTZ;   -- versión 9: ya la vio la IA
ALTER TABLE carrera   ADD COLUMN IF NOT EXISTS revisada_por_ia_en TIMESTAMPTZ;   -- versión 9: ya la vio la IA

-- Una fila por llamada a la IA: tokens, costo en dólares y qué se hizo con la respuesta.
CREATE TABLE IF NOT EXISTS uso_ia (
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
CREATE INDEX IF NOT EXISTS uso_ia_creada_en ON uso_ia (creada_en);

-- Qué se unió con qué («B dentro de A») y lo que se movió, para poder deshacerlo.
CREATE TABLE IF NOT EXISTS union_catalogo (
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
CREATE INDEX IF NOT EXISTS union_catalogo_unida_en ON union_catalogo (unida_en DESC);
CREATE INDEX IF NOT EXISTS union_catalogo_b ON union_catalogo (catalogo, b_id) WHERE b_id IS NOT NULL;

-- Una escritura (minúsculas, sin acentos ni espacios de más) que ya se sabe a qué habilidad o carrera va.
-- Si la habilidad o carrera se borra (rechazar una propuesta), su equivalencia se va con ella.
CREATE TABLE IF NOT EXISTS habilidad_equivalencia (
    texto_normalizado  VARCHAR(100) PRIMARY KEY,
    habilidad_id       INTEGER NOT NULL REFERENCES habilidad(id) ON DELETE CASCADE,
    creada_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    union_id           INTEGER REFERENCES union_catalogo(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS habilidad_equivalencia_habilidad ON habilidad_equivalencia (habilidad_id);

CREATE TABLE IF NOT EXISTS carrera_equivalencia (
    texto_normalizado  VARCHAR(150) PRIMARY KEY,
    carrera_id         INTEGER NOT NULL REFERENCES carrera(id) ON DELETE CASCADE,
    creada_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
    union_id           INTEGER REFERENCES union_catalogo(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS carrera_equivalencia_carrera ON carrera_equivalencia (carrera_id);

ALTER TABLE uso_ia                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE union_catalogo         ENABLE ROW LEVEL SECURITY;
ALTER TABLE habilidad_equivalencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE carrera_equivalencia   ENABLE ROW LEVEL SECURITY;

COMMIT;
