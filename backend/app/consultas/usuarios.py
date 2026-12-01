from uuid import UUID

from sqlalchemy import Connection, text


def rol_de_usuario(conexion: Connection, usuario_id: UUID) -> str | None:
    return conexion.execute(
        text("SELECT rol::text FROM usuario WHERE id = :id"), {"id": usuario_id}
    ).scalar_one_or_none()


def anotar_quien(conexion: Connection, usuario_id: UUID) -> None:
    """set_config(..., true): sólo dura lo que la transacción de la petición."""
    conexion.execute(text("SELECT set_config('scout.usuario_id', :id, true)"), {"id": str(usuario_id)})
