"""SQL de las notificaciones. Cada quien sólo ve las suyas (filtro por usuario_id en el SQL)."""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, text

_COLUMNAS = """id, tipo::text AS tipo, titulo, cuerpo, vacante_id, postulacion_id, entrevista_id,
               leida_en, creada_en"""


def crear(conexion: Connection, usuario_ids: list[UUID], tipo: str, titulo: str, cuerpo: str | None = None,
          vacante_id: int | None = None, postulacion_id: int | None = None,
          entrevista_id: int | None = None) -> int:
    if not usuario_ids:
        return 0
    return conexion.execute(
        text("""
            INSERT INTO notificacion (usuario_id, tipo, titulo, cuerpo, vacante_id, postulacion_id, entrevista_id)
            SELECT u, CAST(:tipo AS tipo_notificacion), :titulo, :cuerpo, :vacante_id, :postulacion_id, :entrevista_id
              FROM unnest(CAST(:usuarios AS uuid[])) AS u
        """),
        {"usuarios": [str(u) for u in usuario_ids], "tipo": tipo, "titulo": titulo[:200],
         "cuerpo": cuerpo[:500] if cuerpo else None, "vacante_id": vacante_id,
         "postulacion_id": postulacion_id, "entrevista_id": entrevista_id},
    ).rowcount


def reclutadores_de_empresa(conexion: Connection, empresa_id: int) -> list[UUID]:
    """G4: las notificaciones del reclutador llegan a todos los de la empresa."""
    return list(conexion.execute(
        text("SELECT usuario_id FROM reclutador WHERE empresa_id = :e ORDER BY usuario_id"), {"e": empresa_id}
    ).scalars())


def a_reclutadores(conexion: Connection, empresa_id: int, tipo: str, titulo: str, cuerpo: str | None = None,
                   **ids) -> int:
    return crear(conexion, reclutadores_de_empresa(conexion, empresa_id), tipo, titulo, cuerpo, **ids)


def listar(conexion: Connection, usuario_id: UUID, solo_no_leidas: bool, despues_fecha: datetime | None,
           despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT {_COLUMNAS}
              FROM notificacion
             WHERE usuario_id = :u
               AND (NOT :solo OR leida_en IS NULL)
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (creada_en, id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS bigint)))
             ORDER BY creada_en DESC, id DESC
             LIMIT :limite_mas_uno
        """),
        {"u": usuario_id, "solo": solo_no_leidas, "despues_fecha": despues_fecha, "despues_id": despues_id,
         "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def no_leidas(conexion: Connection, usuario_id: UUID) -> int:
    return conexion.execute(
        text("SELECT count(*) FROM notificacion WHERE usuario_id = :u AND leida_en IS NULL"), {"u": usuario_id}
    ).scalar_one()


def marcar_leida(conexion: Connection, usuario_id: UUID, notificacion_id: int) -> dict | None:
    fila = conexion.execute(
        text(f"""
            UPDATE notificacion SET leida_en = COALESCE(leida_en, now())
             WHERE id = :id AND usuario_id = :u
         RETURNING {_COLUMNAS}
        """),
        {"id": notificacion_id, "u": usuario_id},
    ).mappings().one_or_none()
    return dict(fila) if fila else None


def leer_todas(conexion: Connection, usuario_id: UUID) -> int:
    return conexion.execute(
        text("UPDATE notificacion SET leida_en = now() WHERE usuario_id = :u AND leida_en IS NULL"), {"u": usuario_id}
    ).rowcount
