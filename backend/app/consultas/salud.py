from sqlalchemy import Connection, text


def responde(conexion: Connection) -> bool:
    return conexion.execute(text("SELECT 1")).scalar_one() == 1


def version_de_migraciones(conexion: Connection) -> str | None:
    return conexion.execute(text("SELECT version_num FROM alembic_version")).scalar_one_or_none()
