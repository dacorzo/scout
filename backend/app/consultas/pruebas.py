"""SQL de las rutas que sólo existen con ENTORNO=pruebas."""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, text


def agregar_valor_a_empresa(conexion: Connection, empresa_id: int, valor_id: int) -> None:
    conexion.execute(
        text("INSERT INTO empresa_valor (empresa_id, valor_id) VALUES (:empresa_id, :valor_id)"),
        {"empresa_id": empresa_id, "valor_id": valor_id},
    )


def agregar_carrera_a_empresa(conexion: Connection, empresa_id: int, carrera_id: int) -> None:
    conexion.execute(
        text("INSERT INTO empresa_carrera (empresa_id, carrera_id) VALUES (:empresa_id, :carrera_id)"),
        {"empresa_id": empresa_id, "carrera_id": carrera_id},
    )


def crear_carrera(conexion: Connection, nombre: str) -> int:
    return conexion.execute(
        text("INSERT INTO carrera (nombre) VALUES (:nombre) RETURNING id"), {"nombre": nombre}
    ).scalar_one()


def dormir(conexion: Connection, segundos: float) -> None:
    conexion.execute(text("SELECT pg_sleep(:s)"), {"s": segundos})


def notificaciones(conexion: Connection, usuario_id: UUID, despues_fecha: datetime | None,
                   despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT id, titulo, creada_en
              FROM notificacion
             WHERE usuario_id = :usuario_id
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (creada_en, id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS bigint)))
             ORDER BY creada_en DESC, id DESC
             LIMIT :limite_mas_uno
        """),
        {"usuario_id": usuario_id, "despues_fecha": despues_fecha, "despues_id": despues_id,
         "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def guardar_documento(conexion: Connection, estudiante_id: UUID, nombre_archivo: str, ruta: str,
                      tamano_bytes: int) -> int:
    return conexion.execute(
        text("""
            INSERT INTO documento (estudiante_id, tipo, nombre_archivo, ruta, tamano_bytes)
            VALUES (:estudiante_id, 'cv', :nombre_archivo, :ruta, :tamano_bytes)
            RETURNING id
        """),
        {"estudiante_id": estudiante_id, "nombre_archivo": nombre_archivo, "ruta": ruta,
         "tamano_bytes": tamano_bytes},
    ).scalar_one()
