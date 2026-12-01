"""SQL del registro de empresa (paso 2).

El correo y si está confirmado se leen de auth.users, nunca del comprobante.
"""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

# Clases de candado (pg_advisory_xact_lock(clase, llave)): ordenan dos
# registros que llegan al mismo tiempo. Se toman siempre en este orden.
CANDADO_USUARIO = 1
CANDADO_DOMINIO = 2
CANDADO_NOMBRE = 3


def bloquear(conexion: Connection, clase: int, llave: str) -> None:
    """Espera a que termine cualquier otro registro con la misma llave (hasta el fin de la transacción)."""
    conexion.execute(text("SELECT pg_advisory_xact_lock(:clase, hashtext(:llave))"),
                     {"clase": clase, "llave": llave})


def cuenta_de_supabase(conexion: Connection, usuario_id: UUID) -> RowMapping | None:
    """El correo y cuándo se confirmó, de auth.users."""
    return conexion.execute(
        text("SELECT email, email_confirmed_at FROM auth.users WHERE id = :id"), {"id": usuario_id}
    ).mappings().one_or_none()


def ya_tiene_usuario(conexion: Connection, usuario_id: UUID) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM usuario WHERE id = :id)"), {"id": usuario_id}
    ).scalar_one()


def empresa_por_dominio(conexion: Connection, dominio: str) -> RowMapping | None:
    return conexion.execute(
        text("SELECT id, nombre FROM empresa WHERE dominio_correo = :dominio"), {"dominio": dominio}
    ).mappings().one_or_none()


def nombre_ocupado(conexion: Connection, nombre: str, salvo_empresa_id: int | None = None) -> bool:
    """¿Hay otra empresa con ese nombre, sin importar mayúsculas?"""
    return conexion.execute(
        text("""
            SELECT EXISTS (SELECT 1 FROM empresa
                            WHERE lower(nombre) = lower(:nombre)
                              AND (CAST(:salvo AS integer) IS NULL OR id <> CAST(:salvo AS integer)))
        """),
        {"nombre": nombre, "salvo": salvo_empresa_id},
    ).scalar_one()


def crear_usuario_reclutador(conexion: Connection, usuario_id: UUID, es_mayor_de_edad: bool,
                             acepto_terminos_en: datetime | None = None) -> None:
    conexion.execute(
        text("""
            INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en)
            VALUES (:id, 'reclutador', :mayor, COALESCE(CAST(:acepto AS timestamptz), now()))
        """),
        {"id": usuario_id, "mayor": es_mayor_de_edad, "acepto": acepto_terminos_en},
    )


def crear_empresa(conexion: Connection, datos: dict, dominio_correo: str | None, verificada: bool) -> int:
    return conexion.execute(
        text("""
            INSERT INTO empresa (nombre, sitio_web, industria, tamano, ciudad_id, colonia, anio_fundacion,
                                 dominio_correo, estado_verificacion, metodo_verificacion, verificada_en)
            VALUES (:nombre, :sitio_web, :industria, :tamano, :ciudad_id, :colonia, :anio_fundacion,
                    :dominio_correo,
                    CASE WHEN :verificada THEN 'verificada' ELSE 'en_revision' END::estado_verificacion,
                    CASE WHEN :verificada THEN 'dominio'::metodo_verificacion END,
                    CASE WHEN :verificada THEN now() END)
            RETURNING id
        """),
        {"nombre": datos["nombre"], "sitio_web": datos.get("sitio_web"), "industria": datos.get("industria"),
         "tamano": datos.get("tamano"), "ciudad_id": datos.get("ciudad_id"), "colonia": datos.get("colonia"),
         "anio_fundacion": datos.get("anio_fundacion"), "dominio_correo": dominio_correo,
         "verificada": verificada},
    ).scalar_one()


def crear_reclutador(conexion: Connection, usuario_id: UUID, empresa_id: int, nombre_completo: str,
                     puesto: str | None, papel: str) -> None:
    conexion.execute(
        text("""
            INSERT INTO reclutador (usuario_id, empresa_id, nombre_completo, puesto, papel)
            VALUES (:usuario_id, :empresa_id, :nombre_completo, :puesto, CAST(:papel AS papel_reclutador))
        """),
        {"usuario_id": usuario_id, "empresa_id": empresa_id, "nombre_completo": nombre_completo,
         "puesto": puesto, "papel": papel},
    )
