"""SQL de la revisión a mano de empresas (administradores de Scout)."""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

_EMPRESA_PARA_REVISAR = """
    SELECT e.id, e.nombre, e.sitio_web, e.dominio_correo, e.industria, e.tamano,
           e.estado_verificacion::text AS estado_verificacion,
           e.metodo_verificacion::text AS metodo_verificacion, e.verificada_en, e.creada_en,
           adm.nombre_completo AS administrador_nombre, adm.correo AS administrador_correo
      FROM empresa e
      LEFT JOIN LATERAL (
            SELECT r.nombre_completo, au.email AS correo
              FROM reclutador r
              LEFT JOIN auth.users au ON au.id = r.usuario_id
             WHERE r.empresa_id = e.id AND r.papel = 'administrador'
             ORDER BY r.usuario_id
             LIMIT 1
      ) adm ON true
"""


def empresas_por_estado(conexion: Connection, estado: str, despues_fecha: datetime | None,
                        despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    """Las más viejas primero."""
    filas = conexion.execute(
        text(_EMPRESA_PARA_REVISAR + """
             WHERE e.estado_verificacion = CAST(:estado AS estado_verificacion)
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (e.creada_en, e.id) > (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer)))
             ORDER BY e.creada_en, e.id
             LIMIT :limite_mas_uno
        """),
        {"estado": estado, "despues_fecha": despues_fecha, "despues_id": despues_id,
         "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]


def empresa_para_revisar(conexion: Connection, empresa_id: int) -> RowMapping | None:
    return conexion.execute(text(_EMPRESA_PARA_REVISAR + " WHERE e.id = :id"), {"id": empresa_id}).mappings().one_or_none()


def estado_bloqueado(conexion: Connection, empresa_id: int) -> str | None:
    return conexion.execute(
        text("SELECT estado_verificacion::text FROM empresa WHERE id = :id FOR UPDATE"), {"id": empresa_id}
    ).scalar_one_or_none()


def notificar_reclutadores(conexion: Connection, empresa_id: int, titulo: str, cuerpo: str) -> int:
    return conexion.execute(
        text("""
            INSERT INTO notificacion (usuario_id, tipo, titulo, cuerpo)
            SELECT usuario_id, 'sistema', :titulo, :cuerpo FROM reclutador WHERE empresa_id = :empresa_id
        """),
        {"empresa_id": empresa_id, "titulo": titulo, "cuerpo": cuerpo},
    ).rowcount


# --- backend/scripts/hacer_administrador.py -----------------------------------

def cuenta_por_correo(conexion: Connection, correo: str) -> UUID | None:
    return conexion.execute(
        text("SELECT id FROM auth.users WHERE lower(email) = lower(:correo)"), {"correo": correo}
    ).scalar_one_or_none()


def rol_actual(conexion: Connection, usuario_id: UUID) -> str | None:
    return conexion.execute(
        text("SELECT rol::text FROM usuario WHERE id = :id"), {"id": usuario_id}
    ).scalar_one_or_none()


def poner_rol_administrador(conexion: Connection, usuario_id: UUID) -> None:
    conexion.execute(
        text("""
            INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en)
            VALUES (:id, 'administrador', true, now())
            ON CONFLICT (id) DO UPDATE SET rol = 'administrador'
        """),
        {"id": usuario_id},
    )
