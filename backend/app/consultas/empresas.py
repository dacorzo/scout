"""SQL de la empresa del reclutador. Todo filtra por empresa_id dentro del SQL."""
from sqlalchemy import Connection, RowMapping, text

# Columnas que se pueden cambiar con PATCH /v1/reclutador/empresa. Los nombres
# de columna salen de esta lista fija, nunca de lo que manda el usuario.
COLUMNAS_EDITABLES = (
    "nombre", "sitio_web", "industria", "tamano", "ciudad_id", "colonia", "anio_fundacion",
    "descripcion", "como_es_trabajar", "linkedin_url", "instagram", "correo_contacto",
)


def empresa(conexion: Connection, empresa_id: int) -> RowMapping | None:
    return conexion.execute(
        text("""
            SELECT e.id, e.nombre, e.logo_ruta, e.portada_ruta, e.industria, e.tamano, e.ciudad_id,
                   c.nombre AS ciudad_nombre, c.estado AS ciudad_estado, e.colonia, e.anio_fundacion,
                   e.descripcion, e.como_es_trabajar, e.sitio_web, e.linkedin_url, e.instagram,
                   e.correo_contacto, e.dominio_correo, e.estado_verificacion::text AS estado_verificacion,
                   e.metodo_verificacion::text AS metodo_verificacion, e.verificada_en,
                   e.cupo_invitaciones_mes, e.creada_en,
                   (SELECT count(*) FROM reclutador r WHERE r.empresa_id = e.id) AS reclutadores
              FROM empresa e
              LEFT JOIN ciudad c ON c.id = e.ciudad_id
             WHERE e.id = :empresa_id
        """),
        {"empresa_id": empresa_id},
    ).mappings().one_or_none()


def bloquear_empresa(conexion: Connection, empresa_id: int) -> RowMapping | None:
    """Toma la fila de la empresa para cambiarla (dos cambios a la vez van uno tras otro)."""
    return conexion.execute(
        text("""
            SELECT id, sitio_web, dominio_correo, estado_verificacion::text AS estado_verificacion,
                   logo_ruta, portada_ruta
              FROM empresa WHERE id = :empresa_id FOR UPDATE
        """),
        {"empresa_id": empresa_id},
    ).mappings().one_or_none()


def valores(conexion: Connection, empresa_id: int) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT v.id, v.nombre, v.aprobado
              FROM empresa_valor ev JOIN valor v ON v.id = ev.valor_id
             WHERE ev.empresa_id = :empresa_id
             ORDER BY v.nombre, v.id
        """),
        {"empresa_id": empresa_id},
    ).mappings().all()
    return [dict(f) for f in filas]


def carreras(conexion: Connection, empresa_id: int) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT c.id, c.nombre
              FROM empresa_carrera ec JOIN carrera c ON c.id = ec.carrera_id
             WHERE ec.empresa_id = :empresa_id
             ORDER BY c.nombre, c.id
        """),
        {"empresa_id": empresa_id},
    ).mappings().all()
    return [dict(f) for f in filas]


def beneficios(conexion: Connection, empresa_id: int) -> list[str]:
    return list(conexion.execute(
        text("SELECT texto FROM empresa_beneficio WHERE empresa_id = :empresa_id ORDER BY orden"),
        {"empresa_id": empresa_id},
    ).scalars())


def cambiar(conexion: Connection, empresa_id: int, cambios: dict) -> None:
    columnas = [c for c in COLUMNAS_EDITABLES if c in cambios]
    if not columnas:
        return
    asignaciones = ", ".join(f"{c} = :{c}" for c in columnas)
    conexion.execute(
        text(f"UPDATE empresa SET {asignaciones} WHERE id = :empresa_id"),
        {**{c: cambios[c] for c in columnas}, "empresa_id": empresa_id},
    )


def verificar(conexion: Connection, empresa_id: int, metodo: str) -> None:
    conexion.execute(
        text("""
            UPDATE empresa
               SET estado_verificacion = 'verificada', metodo_verificacion = CAST(:metodo AS metodo_verificacion),
                   verificada_en = now()
             WHERE id = :empresa_id
        """),
        {"empresa_id": empresa_id, "metodo": metodo},
    )


def rechazar(conexion: Connection, empresa_id: int) -> None:
    conexion.execute(
        text("""
            UPDATE empresa
               SET estado_verificacion = 'rechazada', metodo_verificacion = NULL, verificada_en = NULL,
                   dominio_correo = NULL   -- R17: que no bloquee a la empresa real
             WHERE id = :empresa_id
        """),
        {"empresa_id": empresa_id},
    )


# --- Valores y carreras (paso 3) ---------------------------------------------

def valores_elegibles(conexion: Connection, empresa_id: int, ids: list[int]) -> set[int]:
    """De esos ids, los que esta empresa puede elegir: aprobados, o no aprobados que ya eran suyos."""
    if not ids:
        return set()
    return set(conexion.execute(
        text("""
            SELECT v.id FROM valor v
             WHERE v.id = ANY(:ids)
               AND (v.aprobado
                    OR EXISTS (SELECT 1 FROM empresa_valor ev
                                WHERE ev.valor_id = v.id AND ev.empresa_id = :empresa_id))
        """),
        {"ids": ids, "empresa_id": empresa_id},
    ).scalars())


def valor_por_nombre_o_nuevo(conexion: Connection, nombre: str, propuesta_por=None) -> int:
    """El valor con ese nombre (sin importar mayúsculas); si no hay, uno nuevo sin aprobar."""
    existente = conexion.execute(
        text("SELECT id FROM valor WHERE lower(nombre) = lower(:nombre) ORDER BY id LIMIT 1"), {"nombre": nombre}
    ).scalar_one_or_none()
    if existente is not None:
        return existente
    nuevo = conexion.execute(
        text("INSERT INTO valor (nombre, aprobado, propuesta_por) VALUES (:nombre, false, :propuesta_por) "
             "ON CONFLICT (nombre) DO NOTHING RETURNING id"),
        {"nombre": nombre, "propuesta_por": propuesta_por},
    ).scalar_one_or_none()
    if nuevo is not None:
        return nuevo
    # Otro lo creó con el mismo nombre justo ahora.
    return conexion.execute(text("SELECT id FROM valor WHERE nombre = :nombre"), {"nombre": nombre}).scalar_one()


def reemplazar_valores(conexion: Connection, empresa_id: int, ids: list[int]) -> None:
    conexion.execute(text("DELETE FROM empresa_valor WHERE empresa_id = :empresa_id"), {"empresa_id": empresa_id})
    for valor_id in ids:
        conexion.execute(text("INSERT INTO empresa_valor (empresa_id, valor_id) VALUES (:empresa_id, :valor_id)"),
                         {"empresa_id": empresa_id, "valor_id": valor_id})


def reemplazar_carreras(conexion: Connection, empresa_id: int, ids: list[int]) -> None:
    conexion.execute(text("DELETE FROM empresa_carrera WHERE empresa_id = :empresa_id"), {"empresa_id": empresa_id})
    for carrera_id in ids:
        conexion.execute(
            text("INSERT INTO empresa_carrera (empresa_id, carrera_id) VALUES (:empresa_id, :carrera_id)"),
            {"empresa_id": empresa_id, "carrera_id": carrera_id})


def reemplazar_beneficios(conexion: Connection, empresa_id: int, textos: list[str]) -> None:
    conexion.execute(text("DELETE FROM empresa_beneficio WHERE empresa_id = :empresa_id"), {"empresa_id": empresa_id})
    for orden, texto in enumerate(textos, start=1):
        conexion.execute(
            text("INSERT INTO empresa_beneficio (empresa_id, orden, texto) VALUES (:empresa_id, :orden, :texto)"),
            {"empresa_id": empresa_id, "orden": orden, "texto": texto})


def poner_imagen(conexion: Connection, empresa_id: int, cual: str, ruta: str) -> None:
    columna = {"logo": "logo_ruta", "portada": "portada_ruta"}[cual]     # lista fija
    conexion.execute(text(f"UPDATE empresa SET {columna} = :ruta WHERE id = :empresa_id"),
                     {"ruta": ruta, "empresa_id": empresa_id})
