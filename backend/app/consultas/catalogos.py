"""Catálogos: ciudades, carreras y valores.

La búsqueda no distingue acentos ni mayúsculas. El esquema no tiene la
extensión `unaccent` (y no se crea): se usa translate(lower(...)) en los dos
lados de la comparación.
"""
from sqlalchemy import Connection, text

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
