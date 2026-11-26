from uuid import UUID

from sqlalchemy import Connection, RowMapping, text


def para_permisos(conexion: Connection, usuario_id: UUID) -> RowMapping | None:
    """Lo que necesitan los permisos: su empresa, su papel y si la empresa está verificada."""
    return conexion.execute(
        text("""
            SELECT r.usuario_id, r.empresa_id, r.papel::text AS papel,
                   e.estado_verificacion::text AS estado_verificacion
              FROM reclutador r
              JOIN empresa e ON e.id = r.empresa_id
             WHERE r.usuario_id = :id
        """),
        {"id": usuario_id},
    ).mappings().one_or_none()


def yo(conexion: Connection, usuario_id: UUID, empresa_id: int) -> RowMapping | None:
    """Datos del reclutador y de su empresa para GET /v1/reclutador/yo."""
    return conexion.execute(
        text("""
            SELECT r.usuario_id, r.nombre_completo, r.puesto, r.papel::text AS papel,
                   e.id AS empresa_id, e.nombre AS empresa_nombre,
                   e.estado_verificacion::text AS estado_verificacion
              FROM reclutador r
              JOIN empresa e ON e.id = r.empresa_id
             WHERE r.usuario_id = :id
               AND r.empresa_id = :empresa_id
        """),
        {"id": usuario_id, "empresa_id": empresa_id},
    ).mappings().one_or_none()
