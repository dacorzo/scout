"""SQL de la revisión a mano de empresas (administradores de Scout)."""
from datetime import datetime
from uuid import UUID

from app.normalizar import normalizar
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


# --- Valores y habilidades propuestos (R18) --------------------------------------

def valores_propuestos(conexion: Connection) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT v.id, v.nombre, v.propuesta_por,
                   r.nombre_completo AS propuesto_por_nombre, e.nombre AS empresa,
                   (SELECT count(*) FROM empresa_valor ev WHERE ev.valor_id = v.id) AS lo_usan
              FROM valor v
              LEFT JOIN reclutador r ON r.usuario_id = v.propuesta_por
              LEFT JOIN empresa e ON e.id = r.empresa_id
             WHERE NOT v.aprobado
             ORDER BY v.id
        """)
    ).mappings().all()
    return [dict(f) for f in filas]


def habilidades_propuestas(conexion: Connection) -> list[dict]:
    filas = conexion.execute(
        text("""
            SELECT h.id, h.nombre, h.tipo::text AS tipo, h.propuesta_por,
                   COALESCE(es.nombre_completo, r.nombre_completo) AS propuesto_por_nombre,
                   (SELECT count(*) FROM estudiante_habilidad eh WHERE eh.habilidad_id = h.id)
                 + (SELECT count(*) FROM vacante_habilidad vh WHERE vh.habilidad_id = h.id) AS lo_usan
              FROM habilidad h
              LEFT JOIN estudiante es ON es.usuario_id = h.propuesta_por
              LEFT JOIN reclutador r ON r.usuario_id = h.propuesta_por
             WHERE NOT h.aprobada
             ORDER BY h.id
        """)
    ).mappings().all()
    return [dict(f) for f in filas]


def propuesta_sin_aprobar(conexion: Connection, cual: str, propuesta_id: int) -> bool | None:
    """None si no existe; si no, si está sin aprobar. Toma la fila."""
    tabla, columna = {"valores": ("valor", "aprobado"), "habilidades": ("habilidad", "aprobada")}[cual]   # lista fija
    aprobada = conexion.execute(
        text(f"SELECT {columna} FROM {tabla} WHERE id = :id FOR UPDATE"), {"id": propuesta_id}
    ).scalar_one_or_none()
    return None if aprobada is None else not aprobada


def aprobar_propuesta(conexion: Connection, cual: str, propuesta_id: int) -> None:
    tabla, columna = {"valores": ("valor", "aprobado"), "habilidades": ("habilidad", "aprobada")}[cual]
    conexion.execute(text(f"UPDATE {tabla} SET {columna} = true WHERE id = :id"), {"id": propuesta_id})


def rechazar_propuesta(conexion: Connection, cual: str, propuesta_id: int) -> int:
    """Quita el valor o la habilidad de quien lo usaba y lo borra. Dice a cuántos se les quitó."""
    if cual == "valores":
        quitados = conexion.execute(text("DELETE FROM empresa_valor WHERE valor_id = :id"), {"id": propuesta_id}).rowcount
        conexion.execute(text("DELETE FROM valor WHERE id = :id AND NOT aprobado"), {"id": propuesta_id})
    else:
        quitados = conexion.execute(text("DELETE FROM estudiante_habilidad WHERE habilidad_id = :id"),
                                    {"id": propuesta_id}).rowcount
        quitados += conexion.execute(text("DELETE FROM vacante_habilidad WHERE habilidad_id = :id"),
                                     {"id": propuesta_id}).rowcount
        conexion.execute(text("DELETE FROM habilidad WHERE id = :id AND NOT aprobada"), {"id": propuesta_id})
    return quitados


def renombrar_propuesta(conexion: Connection, cual: str, propuesta_id: int, nombre: str) -> bool:
    """Corrige el nombre antes de aprobar. False si ya hay otra con ese nombre (y tipo, en habilidades)."""
    if cual == "valores":
        choca = conexion.execute(text("SELECT 1 FROM valor WHERE lower(nombre) = lower(:n) AND id <> :id"),
                                 {"n": nombre, "id": propuesta_id}).first()
        if choca:
            return False
        conexion.execute(text("UPDATE valor SET nombre = :n WHERE id = :id"), {"n": nombre, "id": propuesta_id})
        return True
    choca = conexion.execute(
        text("""SELECT 1 FROM habilidad h JOIN habilidad p ON p.id = :id
                 WHERE lower(h.nombre) = lower(:n) AND h.tipo = p.tipo AND h.id <> :id"""),
        {"n": nombre, "id": propuesta_id}).first()
    if choca:
        return False
    conexion.execute(text("UPDATE habilidad SET nombre = :n WHERE id = :id"), {"n": nombre, "id": propuesta_id})
    return True


def fusionar_habilidad(conexion: Connection, propuesta_id: int, destino_id: int) -> int:
    """Pasa a `destino` a quien usaba la propuesta (sin duplicar) y la borra. Dice a cuántos se les cambió."""
    movidos = conexion.execute(
        text("""UPDATE estudiante_habilidad eh SET habilidad_id = :d
                 WHERE eh.habilidad_id = :p AND NOT EXISTS (
                       SELECT 1 FROM estudiante_habilidad x WHERE x.estudiante_id = eh.estudiante_id AND x.habilidad_id = :d)"""),
        {"p": propuesta_id, "d": destino_id}).rowcount
    movidos += conexion.execute(
        text("""UPDATE vacante_habilidad vh SET habilidad_id = :d
                 WHERE vh.habilidad_id = :p AND NOT EXISTS (
                       SELECT 1 FROM vacante_habilidad x WHERE x.vacante_id = vh.vacante_id AND x.habilidad_id = :d)"""),
        {"p": propuesta_id, "d": destino_id}).rowcount
    # La escritura de la propuesta queda apuntando al destino (versión 9): la próxima vez se resuelve sola.
    nombre = conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :p"), {"p": propuesta_id}).scalar_one()
    conexion.execute(text("""INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES (:t, :d)
                             ON CONFLICT (texto_normalizado) DO NOTHING"""), {"t": normalizar(nombre), "d": destino_id})
    conexion.execute(text("UPDATE habilidad_equivalencia SET habilidad_id = :d WHERE habilidad_id = :p"),
                     {"p": propuesta_id, "d": destino_id})
    # Quien ya tenía las dos se queda con la de destino
    conexion.execute(text("DELETE FROM estudiante_habilidad WHERE habilidad_id = :p"), {"p": propuesta_id})
    conexion.execute(text("DELETE FROM vacante_habilidad WHERE habilidad_id = :p"), {"p": propuesta_id})
    conexion.execute(text("DELETE FROM habilidad WHERE id = :p AND NOT aprobada"), {"p": propuesta_id})
    return movidos


def habilidad_aprobada(conexion: Connection, habilidad_id: int) -> dict | None:
    fila = conexion.execute(text("SELECT id, nombre, tipo::text AS tipo FROM habilidad WHERE id = :id AND aprobada"),
                            {"id": habilidad_id}).mappings().one_or_none()
    return dict(fila) if fila else None
