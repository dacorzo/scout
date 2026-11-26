from uuid import UUID

from sqlalchemy import Connection, text


def existe(conexion: Connection, usuario_id: UUID) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM estudiante WHERE usuario_id = :id)"), {"id": usuario_id}
    ).scalar_one()
