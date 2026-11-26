from uuid import UUID

from sqlalchemy import Connection, text


def rol_de_usuario(conexion: Connection, usuario_id: UUID) -> str | None:
    return conexion.execute(
        text("SELECT rol::text FROM usuario WHERE id = :id"), {"id": usuario_id}
    ).scalar_one_or_none()
