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


def cambiar_yo(conexion: Connection, usuario_id: UUID, cambios: dict) -> None:
    columnas = [c for c in ("nombre_completo", "puesto") if c in cambios]      # lista fija
    if not columnas:
        return
    conexion.execute(
        text(f"UPDATE reclutador SET {', '.join(f'{c} = :{c}' for c in columnas)} WHERE usuario_id = :id"),
        {**{c: cambios[c] for c in columnas}, "id": usuario_id},
    )


def equipo(conexion: Connection, empresa_id: int) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT usuario_id, nombre_completo, puesto, papel::text AS papel
              FROM reclutador WHERE empresa_id = :e
             ORDER BY papel = 'administrador' DESC, nombre_completo, usuario_id
        """),
        {"e": empresa_id},
    ).mappings().all()
    return [dict(f) for f in filas]


def bloquear_equipo(conexion: Connection, empresa_id: int) -> dict[UUID, str]:
    """Toma las filas del equipo (dos cambios a la vez van uno tras otro) y da {usuario: papel}."""
    filas = conexion.execute(
        text("SELECT usuario_id, papel::text FROM reclutador WHERE empresa_id = :e ORDER BY usuario_id FOR UPDATE"),
        {"e": empresa_id},
    ).all()
    return {f[0]: f[1] for f in filas}


def cambiar_papel(conexion: Connection, empresa_id: int, usuario_id: UUID, papel: str) -> None:
    conexion.execute(
        text("UPDATE reclutador SET papel = CAST(:p AS papel_reclutador) WHERE usuario_id = :u AND empresa_id = :e"),
        {"p": papel, "u": usuario_id, "e": empresa_id},
    )


def quitar(conexion: Connection, empresa_id: int, usuario_id: UUID) -> None:
    conexion.execute(text("DELETE FROM reclutador WHERE usuario_id = :u AND empresa_id = :e"),
                     {"u": usuario_id, "e": empresa_id})
