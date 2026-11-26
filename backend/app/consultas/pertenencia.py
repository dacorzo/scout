"""¿Esto es de la empresa del reclutador? El filtro va dentro del SQL."""
from sqlalchemy import Connection, text


def vacante_de_empresa(conexion: Connection, vacante_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("SELECT id FROM vacante WHERE id = :vacante_id AND empresa_id = :empresa_id"),
        {"vacante_id": vacante_id, "empresa_id": empresa_id},
    ).scalar_one_or_none()


def postulacion_de_empresa(conexion: Connection, postulacion_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("""
            SELECT p.id
              FROM postulacion p
              JOIN vacante v ON v.id = p.vacante_id
             WHERE p.id = :postulacion_id
               AND v.empresa_id = :empresa_id
        """),
        {"postulacion_id": postulacion_id, "empresa_id": empresa_id},
    ).scalar_one_or_none()
