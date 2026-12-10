"""Catálogos: ciudades, carreras y valores.

La búsqueda no distingue acentos ni mayúsculas. El esquema no tiene la
extensión `unaccent` (y no se crea): se usa translate(lower(...)) en los dos
lados de la comparación.
"""
from sqlalchemy import Connection, text

from app.normalizar import normalizar

# translate(lower(x), …) quita acentos; las mayúsculas acentuadas van también
# por si la base usa una intercalación en la que lower() no las cambia.
SIN_ACENTOS = "translate(lower({}), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')"


def patron_de_busqueda(buscar: str | None) -> str | None:
    """`50%_x` → `%50\\%\\_x%` (los comodines del usuario se buscan tal cual)."""
    if not buscar or not buscar.strip():
        return None
    limpio = buscar.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{limpio}%"


def ciudades(conexion: Connection, buscar: str | None, despues_nombre: str | None,
             despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT id, nombre, estado
              FROM ciudad
             WHERE (CAST(:patron AS text) IS NULL
                    OR {SIN_ACENTOS.format('nombre')} LIKE {SIN_ACENTOS.format(':patron')}
                    OR {SIN_ACENTOS.format('estado')} LIKE {SIN_ACENTOS.format(':patron')})
               AND (CAST(:despues_nombre AS text) IS NULL
                    OR (nombre, id) > (CAST(:despues_nombre AS text), CAST(:despues_id AS integer)))
             ORDER BY nombre, id
             LIMIT :limite_mas_uno
        """),
        {"patron": patron_de_busqueda(buscar), "despues_nombre": despues_nombre,
         "despues_id": despues_id, "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def carreras(conexion: Connection, buscar: str | None, despues_nombre: str | None,
             despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT id, nombre
              FROM carrera
             WHERE (CAST(:patron AS text) IS NULL
                    OR {SIN_ACENTOS.format('nombre')} LIKE {SIN_ACENTOS.format(':patron')})
               AND (CAST(:despues_nombre AS text) IS NULL
                    OR (nombre, id) > (CAST(:despues_nombre AS text), CAST(:despues_id AS integer)))
             ORDER BY nombre, id
             LIMIT :limite_mas_uno
        """),
        {"patron": patron_de_busqueda(buscar), "despues_nombre": despues_nombre,
         "despues_id": despues_id, "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def valores_aprobados(conexion: Connection) -> list[dict]:
    filas = conexion.execute(
        text("SELECT id, nombre FROM valor WHERE aprobado ORDER BY nombre, id")
    ).mappings().all()
    return [dict(f) for f in filas]


def universidades(conexion: Connection, buscar: str | None, despues_nombre: str | None,
                  despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT id, nombre, siglas
              FROM universidad
             WHERE (CAST(:patron AS text) IS NULL
                    OR {SIN_ACENTOS.format('nombre')} LIKE {SIN_ACENTOS.format(':patron')}
                    OR {SIN_ACENTOS.format("coalesce(siglas, '')")} LIKE {SIN_ACENTOS.format(':patron')})
               AND (CAST(:despues_nombre AS text) IS NULL
                    OR (nombre, id) > (CAST(:despues_nombre AS text), CAST(:despues_id AS integer)))
             ORDER BY nombre, id
             LIMIT :limite_mas_uno
        """),
        {"patron": patron_de_busqueda(buscar), "despues_nombre": despues_nombre,
         "despues_id": despues_id, "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def areas_interes(conexion: Connection) -> list[dict]:
    return [dict(f) for f in conexion.execute(text("SELECT id, nombre FROM area_interes ORDER BY nombre, id")).mappings()]


def idiomas(conexion: Connection) -> list[dict]:
    return [dict(f) for f in conexion.execute(text("SELECT id, nombre FROM idioma ORDER BY nombre, id")).mappings()]


def habilidades(conexion: Connection, usuario_id, tipo: str | None, buscar: str | None,
                despues_nombre: str | None, despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    """Las aprobadas y las que propuso quien pregunta (sólo él las ve hasta que se aprueben)."""
    filas = conexion.execute(
        text(f"""
            SELECT id, nombre, tipo::text AS tipo, aprobada
              FROM habilidad
             WHERE (aprobada OR propuesta_por = :usuario)
               AND (CAST(:tipo AS text) IS NULL OR tipo = CAST(:tipo AS tipo_habilidad))
               AND (CAST(:patron AS text) IS NULL
                    OR {SIN_ACENTOS.format('nombre')} LIKE {SIN_ACENTOS.format(':patron')}
                    OR id IN (SELECT e.habilidad_id FROM habilidad_equivalencia e
                               WHERE e.texto_normalizado LIKE :patron_normalizado))
               AND (CAST(:despues_nombre AS text) IS NULL
                    OR (nombre, id) > (CAST(:despues_nombre AS text), CAST(:despues_id AS integer)))
             ORDER BY nombre, id
             LIMIT :limite_mas_uno
        """),
        {"usuario": usuario_id, "tipo": tipo, "patron": patron_de_busqueda(buscar),
         "patron_normalizado": patron_de_busqueda(normalizar(buscar)) if buscar else None,
         "despues_nombre": despues_nombre, "despues_id": despues_id, "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def habilidad_por_nombre(conexion: Connection, nombre: str, tipo: str):
    return conexion.execute(
        text("""SELECT id, nombre, tipo::text AS tipo, aprobada, propuesta_por FROM habilidad
                 WHERE lower(nombre) = lower(:nombre) AND tipo = CAST(:tipo AS tipo_habilidad)
                 ORDER BY id LIMIT 1"""),
        {"nombre": nombre, "tipo": tipo},
    ).mappings().one_or_none()


def habilidad_por_escritura(conexion: Connection, nombre: str) -> dict | None:
    """Capa 1, gratis: la habilidad que ya existe con esa escritura normalizada, sin importar el tipo.

    Busca en las equivalencias guardadas y en los nombres del catálogo. Si hay varias, gana la aprobada y luego
    la de número menor. `por_equivalencia` dice si se encontró por una escritura distinta a su nombre.
    """
    buscado = normalizar(nombre)
    fila = conexion.execute(
        text("""SELECT h.id, h.nombre, h.tipo::text AS tipo, h.aprobada, h.propuesta_por
                  FROM habilidad_equivalencia e JOIN habilidad h ON h.id = e.habilidad_id
                 WHERE e.texto_normalizado = :t"""), {"t": buscado}).mappings().one_or_none()
    if fila is not None:
        return {**fila, "por_equivalencia": True}
    # Los nombres se normalizan en Python (igual que lo escrito): el catálogo es chico.
    candidatas = [dict(f) for f in conexion.execute(
        text("""SELECT id, nombre, tipo::text AS tipo, aprobada, propuesta_por FROM habilidad
                 ORDER BY aprobada DESC, id""")).mappings() if normalizar(f["nombre"]) == buscado]
    if not candidatas:
        return None
    return {**candidatas[0], "por_equivalencia": False}


def habilidades_aprobadas(conexion: Connection) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT id, nombre, tipo::text AS tipo, aprobada FROM habilidad WHERE aprobada ORDER BY nombre, id"))
        .mappings()]


def anotar_union_al_proponer(conexion: Connection, texto: str, habilidad_id: int) -> None:
    """Deja anotado que lo escrito se resolvió con una equivalencia (no se movió nada: no hay qué deshacer)."""
    conexion.execute(
        text("""INSERT INTO union_catalogo (catalogo, b_nombre, b_id, a_id, capa)
                VALUES ('habilidad', :n, NULL, :a, 'al_proponer')"""),
        {"n": texto[:150], "a": habilidad_id})


def proponer_habilidad(conexion: Connection, nombre: str, tipo: str, usuario_id) -> dict | None:
    fila = conexion.execute(
        text("""INSERT INTO habilidad (nombre, tipo, aprobada, propuesta_por)
                VALUES (:nombre, CAST(:tipo AS tipo_habilidad), false, :u)
                ON CONFLICT (nombre, tipo) DO NOTHING
                RETURNING id, nombre, tipo::text AS tipo, aprobada"""),
        {"nombre": nombre, "tipo": tipo, "u": usuario_id},
    ).mappings().one_or_none()
    return dict(fila) if fila else None


def habilidades_usables(conexion: Connection, usuario_id, ids: list[int]) -> set[int]:
    """De esos ids, los que existen: aprobadas o en revisión (versión 8). Una propuesta en revisión la puede usar
    cualquiera que escriba el mismo nombre (así la vacante que la pide y el estudiante que la tiene hacen match);
    en la búsqueda sólo la ve quien la propuso. Si Scout la rechaza, se borra de todos lados."""
    if not ids:
        return set()
    return set(conexion.execute(
        text("SELECT id FROM habilidad WHERE id = ANY(:ids)"), {"ids": ids},
    ).scalars())


def valor_por_nombre(conexion: Connection, nombre: str):
    return conexion.execute(
        text("""SELECT v.id, v.nombre, v.aprobado, r.empresa_id AS empresa_de_quien_lo_propuso
                  FROM valor v LEFT JOIN reclutador r ON r.usuario_id = v.propuesta_por
                 WHERE lower(v.nombre) = lower(:nombre) ORDER BY v.id LIMIT 1"""),
        {"nombre": nombre},
    ).mappings().one_or_none()


def proponer_valor(conexion: Connection, nombre: str, usuario_id) -> dict | None:
    fila = conexion.execute(
        text("""INSERT INTO valor (nombre, aprobado, propuesta_por) VALUES (:nombre, false, :u)
                ON CONFLICT (nombre) DO NOTHING RETURNING id, nombre, aprobado"""),
        {"nombre": nombre, "u": usuario_id},
    ).mappings().one_or_none()
    return dict(fila) if fila else None
