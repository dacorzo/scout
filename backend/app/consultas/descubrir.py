"""SQL de lo que ve el estudiante de vacantes y empresas: Descubrir, Ficha, empresas y guardadas.

Todo filtra por el id del estudiante dentro del SQL. El match sale de la vista
`match_estudiante_vacante` filtrada ANTES por estudiante (no se cambia la vista).
"""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

from app.consultas.vacantes import HOY_MX

# Lo que puede ver un estudiante de una vacante en una lista (tarjeta).
TARJETA = """
    v.id, v.titulo, v.departamento, v.area_interes_id, v.modalidad::text AS modalidad, v.tipo::text AS tipo,
    v.ciudad_id, c.nombre AS ciudad_nombre, c.estado AS ciudad_estado, v.horas_por_semana,
    CASE WHEN v.sueldo_visible THEN v.sueldo_minimo END AS sueldo_minimo,
    CASE WHEN v.sueldo_visible THEN v.sueldo_maximo END AS sueldo_maximo,
    v.sueldo_visible, v.moneda, v.fecha_limite, v.publicada_en, v.estado::text AS estado,
    e.id AS empresa_id, e.nombre AS empresa_nombre, e.logo_ruta AS empresa_logo_ruta,
    COALESCE(m.porcentaje_match, 0) AS porcentaje_match, COALESCE(m.compatibilidad, 'baja') AS compatibilidad
"""

# Una vacante está «a la vista» si está activa, no venció y su empresa está verificada.
A_LA_VISTA = f"""(v.estado = 'activa' AND (v.fecha_limite IS NULL OR v.fecha_limite >= {HOY_MX})
                  AND e.estado_verificacion = 'verificada')"""


def descubrir(conexion: Connection, estudiante_id: UUID, filtros: dict, despues_match: int | None,
              despues_fecha: datetime | None, despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    """E2: activas, no vencidas, de empresas verificadas, sin postulación ni X; por match y luego la más reciente."""
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT vacante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE estudiante_id = :est)
            SELECT {TARJETA}
              FROM vacante v
              JOIN empresa e ON e.id = v.empresa_id
              LEFT JOIN ciudad c ON c.id = v.ciudad_id
              LEFT JOIN m ON m.vacante_id = v.id
             WHERE {A_LA_VISTA}
               AND NOT EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = v.id AND p.estudiante_id = :est)
               AND NOT EXISTS (SELECT 1 FROM vacante_descartada d WHERE d.vacante_id = v.id AND d.estudiante_id = :est)
               AND (CAST(:modalidad AS text) IS NULL OR v.modalidad = CAST(:modalidad AS modalidad_trabajo))
               AND (CAST(:tipo AS text) IS NULL OR v.tipo = CAST(:tipo AS tipo_puesto))
               AND (CAST(:ciudad_id AS integer) IS NULL OR v.ciudad_id = :ciudad_id)
               AND (CAST(:area_interes_id AS integer) IS NULL OR v.area_interes_id = :area_interes_id)
               AND (CAST(:despues_match AS integer) IS NULL
                    OR (COALESCE(m.porcentaje_match, 0), v.publicada_en, v.id)
                       < (CAST(:despues_match AS integer), CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer)))
             ORDER BY COALESCE(m.porcentaje_match, 0) DESC, v.publicada_en DESC, v.id DESC
             LIMIT :limite_mas_uno
        """),
        {"est": estudiante_id, **filtros, "despues_match": despues_match, "despues_fecha": despues_fecha,
         "despues_id": despues_id, "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def vacante_visible(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> RowMapping | None:
    """La vacante si el estudiante la puede ver: a la vista, o con una postulación suya. Si no, None (404)."""
    return conexion.execute(
        text(f"""
            SELECT v.id, v.estado::text AS estado, v.empresa_id, {A_LA_VISTA} AS a_la_vista,
                   EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = v.id AND p.estudiante_id = :est)
                       AS con_postulacion
              FROM vacante v JOIN empresa e ON e.id = v.empresa_id
             WHERE v.id = :v
               AND ({A_LA_VISTA}
                    OR EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = v.id AND p.estudiante_id = :est))
        """),
        {"est": estudiante_id, "v": vacante_id},
    ).mappings().one_or_none()


def match(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> dict:
    fila = conexion.execute(
        text("""SELECT porcentaje_match, compatibilidad, necesarias_tiene, necesarias, suman_tiene, suman
                  FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"""),
        {"e": estudiante_id, "v": vacante_id}).mappings().one_or_none()
    return dict(fila) if fila else {}


def ids_de_habilidades(conexion: Connection, estudiante_id: UUID) -> set[int]:
    return set(conexion.execute(text("SELECT habilidad_id FROM estudiante_habilidad WHERE estudiante_id = :e"),
                                {"e": estudiante_id}).scalars())


def empresa_de_la_vacante(conexion: Connection, vacante_id: int) -> dict:
    return dict(conexion.execute(
        text("""SELECT e.id, e.nombre, e.logo_ruta, e.industria, e.tamano,
                       e.estado_verificacion = 'verificada' AS verificada
                  FROM vacante v JOIN empresa e ON e.id = v.empresa_id WHERE v.id = :v"""),
        {"v": vacante_id}).mappings().one())


# --- Vistas (G5: la misma dentro de 1 hora no se vuelve a guardar) -------------------

def anotar_vista_de_vacante(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> bool:
    return conexion.execute(
        text("""INSERT INTO vacante_vista (vacante_id, estudiante_id)
                SELECT :v, :e WHERE NOT EXISTS (
                    SELECT 1 FROM vacante_vista WHERE estudiante_id = :e AND vacante_id = :v
                       AND vista_en > now() - INTERVAL '1 hour')"""),
        {"v": vacante_id, "e": estudiante_id}).rowcount == 1


def anotar_vista_de_empresa(conexion: Connection, estudiante_id: UUID, empresa_id: int) -> bool:
    return conexion.execute(
        text("""INSERT INTO empresa_vista (empresa_id, estudiante_id)
                SELECT :em, :e WHERE NOT EXISTS (
                    SELECT 1 FROM empresa_vista WHERE estudiante_id = :e AND empresa_id = :em
                       AND vista_en > now() - INTERVAL '1 hour')"""),
        {"em": empresa_id, "e": estudiante_id}).rowcount == 1


# --- X y «Deshacer» ----------------------------------------------------------------------

def descartar(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> None:
    conexion.execute(text("INSERT INTO vacante_descartada (estudiante_id, vacante_id) VALUES (:e, :v) "
                          "ON CONFLICT DO NOTHING"), {"e": estudiante_id, "v": vacante_id})


def descartada_hace(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> float | None:
    """Cuántos segundos hace que la descartó (None si no la ha descartado). Toma la fila."""
    return conexion.execute(
        text("SELECT EXTRACT(EPOCH FROM now() - descartada_en) FROM vacante_descartada "
             "WHERE estudiante_id = :e AND vacante_id = :v FOR UPDATE"),
        {"e": estudiante_id, "v": vacante_id}).scalar_one_or_none()


def quitar_descarte(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> None:
    conexion.execute(text("DELETE FROM vacante_descartada WHERE estudiante_id = :e AND vacante_id = :v"),
                     {"e": estudiante_id, "v": vacante_id})


# --- Interés (corazón y estrella) -----------------------------------------------------

def postulacion_en_vacante(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> RowMapping | None:
    return conexion.execute(
        text("""SELECT id, estado::text AS estado, origen::text AS origen, es_super_like,
                       EXTRACT(EPOCH FROM now() - interes_en) AS segundos_desde_interes
                  FROM postulacion WHERE estudiante_id = :e AND vacante_id = :v FOR UPDATE"""),
        {"e": estudiante_id, "v": vacante_id}).mappings().one_or_none()


def crear_interes(conexion: Connection, estudiante_id: UUID, vacante_id: int, super_like: bool,
                  motivo: str | None) -> int:
    return conexion.execute(
        text("""INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, es_super_like, motivo, interes_en)
                VALUES (:e, :v, 'estudiante', 'interesado', :s, :m, now()) RETURNING id"""),
        {"e": estudiante_id, "v": vacante_id, "s": super_like, "m": motivo}).scalar_one()


def volver_estrella(conexion: Connection, postulacion_id: int, motivo: str | None) -> None:
    """Un corazón que se vuelve estrella cuenta como prioridad desde ahora (interes_en = ahora)."""
    conexion.execute(
        text("UPDATE postulacion SET es_super_like = true, interes_en = now(), motivo = COALESCE(:m, motivo) "
             "WHERE id = :p"), {"p": postulacion_id, "m": motivo})


def cambiar_motivo(conexion: Connection, postulacion_id: int, motivo: str) -> None:
    conexion.execute(text("UPDATE postulacion SET motivo = :m WHERE id = :p"), {"p": postulacion_id, "m": motivo})


def borrar_interes(conexion: Connection, estudiante_id: UUID, postulacion_id: int) -> None:
    conexion.execute(text("DELETE FROM postulacion WHERE id = :p AND estudiante_id = :e AND estado = 'interesado' "
                          "AND origen = 'estudiante'"), {"p": postulacion_id, "e": estudiante_id})


# --- Guardadas ---------------------------------------------------------------------------

def guardar_vacante(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> None:
    conexion.execute(text("INSERT INTO vacante_guardada (estudiante_id, vacante_id) VALUES (:e, :v) "
                          "ON CONFLICT DO NOTHING"), {"e": estudiante_id, "v": vacante_id})


def quitar_vacante_guardada(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> None:
    conexion.execute(text("DELETE FROM vacante_guardada WHERE estudiante_id = :e AND vacante_id = :v"),
                     {"e": estudiante_id, "v": vacante_id})


def vacante_guardada(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> bool:
    return conexion.execute(text("SELECT EXISTS (SELECT 1 FROM vacante_guardada WHERE estudiante_id = :e AND vacante_id = :v)"),
                            {"e": estudiante_id, "v": vacante_id}).scalar_one()


def guardadas(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    """Sus vacantes guardadas que todavía puede ver, de la más reciente a la más vieja."""
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT vacante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE estudiante_id = :est)
            SELECT {TARJETA}, g.guardada_en
              FROM vacante_guardada g
              JOIN vacante v ON v.id = g.vacante_id
              JOIN empresa e ON e.id = v.empresa_id
              LEFT JOIN ciudad c ON c.id = v.ciudad_id
              LEFT JOIN m ON m.vacante_id = v.id
             WHERE g.estudiante_id = :est
               AND ({A_LA_VISTA}
                    OR EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = v.id AND p.estudiante_id = :est))
             ORDER BY g.guardada_en DESC, v.id DESC
        """), {"est": estudiante_id}).mappings().all()
    return [dict(f) for f in filas]


def descartadas(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    """Las vacantes a las que les dio X y que siguen a la vista, de la más reciente a la más vieja."""
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT vacante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE estudiante_id = :est)
            SELECT {TARJETA}, d.descartada_en
              FROM vacante_descartada d
              JOIN vacante v ON v.id = d.vacante_id
              JOIN empresa e ON e.id = v.empresa_id
              LEFT JOIN ciudad c ON c.id = v.ciudad_id
              LEFT JOIN m ON m.vacante_id = v.id
             WHERE d.estudiante_id = :est AND {A_LA_VISTA}
             ORDER BY d.descartada_en DESC, v.id DESC
        """), {"est": estudiante_id}).mappings().all()
    return [dict(f) for f in filas]


def prioridades(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    """Sus super likes que siguen en «interesado» (Guardadas › Prioridades)."""
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT vacante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE estudiante_id = :est)
            SELECT {TARJETA}, p.id AS postulacion_id, p.interes_en
              FROM postulacion p
              JOIN vacante v ON v.id = p.vacante_id
              JOIN empresa e ON e.id = v.empresa_id
              LEFT JOIN ciudad c ON c.id = v.ciudad_id
              LEFT JOIN m ON m.vacante_id = v.id
             WHERE p.estudiante_id = :est AND p.es_super_like AND p.estado = 'interesado'
             ORDER BY p.interes_en DESC, p.id DESC
        """), {"est": estudiante_id}).mappings().all()
    return [dict(f) for f in filas]


# --- Empresas ---------------------------------------------------------------------------

def empresa_publica(conexion: Connection, empresa_id: int) -> RowMapping | None:
    """Sólo empresas verificadas (las demás dan 404)."""
    return conexion.execute(
        text("""
            SELECT e.id, e.nombre, e.logo_ruta, e.portada_ruta, e.industria, e.tamano, e.ciudad_id,
                   c.nombre AS ciudad_nombre, c.estado AS ciudad_estado, e.colonia, e.anio_fundacion, e.descripcion,
                   e.como_es_trabajar, e.sitio_web, e.linkedin_url, e.instagram, e.correo_contacto,
                   r.tasa_respuesta, r.dias_tipicos_respuesta
              FROM empresa e
              LEFT JOIN ciudad c ON c.id = e.ciudad_id
              LEFT JOIN respuesta_empresa r ON r.empresa_id = e.id
             WHERE e.id = :id AND e.estado_verificacion = 'verificada'
        """), {"id": empresa_id}).mappings().one_or_none()


def fotos_de_empresa(conexion: Connection, empresa_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT orden, ruta, pie FROM empresa_foto WHERE empresa_id = :e ORDER BY orden"), {"e": empresa_id}).mappings()]


def valores_aprobados_de_empresa(conexion: Connection, empresa_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT v.id, v.nombre FROM empresa_valor ev JOIN valor v ON v.id = ev.valor_id "
             "WHERE ev.empresa_id = :e AND v.aprobado ORDER BY v.nombre"), {"e": empresa_id}).mappings()]


def vacantes_activas_de_empresa(conexion: Connection, estudiante_id: UUID, empresa_id: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT vacante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE estudiante_id = :est)
            SELECT {TARJETA}
              FROM vacante v JOIN empresa e ON e.id = v.empresa_id
              LEFT JOIN ciudad c ON c.id = v.ciudad_id
              LEFT JOIN m ON m.vacante_id = v.id
             WHERE v.empresa_id = :em AND {A_LA_VISTA}
             ORDER BY v.publicada_en DESC, v.id DESC
        """), {"est": estudiante_id, "em": empresa_id}).mappings().all()
    return [dict(f) for f in filas]


def guardar_empresa(conexion: Connection, estudiante_id: UUID, empresa_id: int) -> None:
    conexion.execute(text("INSERT INTO empresa_guardada (estudiante_id, empresa_id) VALUES (:e, :em) "
                          "ON CONFLICT DO NOTHING"), {"e": estudiante_id, "em": empresa_id})


def quitar_empresa_guardada(conexion: Connection, estudiante_id: UUID, empresa_id: int) -> None:
    conexion.execute(text("DELETE FROM empresa_guardada WHERE estudiante_id = :e AND empresa_id = :em"),
                     {"e": estudiante_id, "em": empresa_id})


def empresa_guardada(conexion: Connection, estudiante_id: UUID, empresa_id: int) -> bool:
    return conexion.execute(text("SELECT EXISTS (SELECT 1 FROM empresa_guardada WHERE estudiante_id = :e AND empresa_id = :em)"),
                            {"e": estudiante_id, "em": empresa_id}).scalar_one()


def existe_empresa_verificada(conexion: Connection, empresa_id: int) -> bool:
    return conexion.execute(text("SELECT EXISTS (SELECT 1 FROM empresa WHERE id = :e AND estado_verificacion = 'verificada')"),
                            {"e": empresa_id}).scalar_one()
