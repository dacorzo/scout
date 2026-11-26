"""Registro de empresa, paso 2 (/v1/reclutador/registro/...).

- El correo y si está confirmado salen de auth.users, nunca del comprobante.
- Una sola llamada crea el usuario, la empresa y al reclutador (R1), en la
  transacción de la petición.
- Dos registros con el mismo dominio o el mismo nombre al mismo tiempo van uno
  tras otro (candados de la transacción): el segundo recibe 409, nunca 500.
"""
from dataclasses import dataclass
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import Connection
from sqlalchemy import exc as sa_exc

from app import dominios
from app.base_de_datos import DependenciaDeConexion
from app.consultas import registro as consultas
from app.errores import ErrorDeAPI
from app.modelos.empresa import MiDominio, Registro
from app.modelos.errores import respuestas
from app.modelos.reclutador import ReclutadorYo
from app.rutas.reclutador import datos_de_yo
from app.sesion import UsuarioActual, UsuarioSinRegistro, quien_llama

router = APIRouter(prefix="/v1/reclutador/registro", tags=["registro de empresa"])


@dataclass(frozen=True)
class Situacion:
    correo: str | None
    confirmado: bool
    personal: bool
    dominio_util: str | None            # sólo si está confirmado y no es personal (R3)
    empresa: dict | None                # la empresa de ese dominio, si hay


def situacion(conexion: Connection, usuario_id: UUID) -> Situacion:
    cuenta = consultas.cuenta_de_supabase(conexion, usuario_id)
    correo = cuenta["email"] if cuenta else None
    confirmado = bool(cuenta and cuenta["email_confirmed_at"] is not None)
    dominio = dominios.dominio_del_correo(correo)
    personal = dominios.es_personal(dominio)
    util = dominio if (dominio and confirmado and not personal) else None
    empresa = consultas.empresa_por_dominio(conexion, util) if util else None
    return Situacion(correo, confirmado, personal, util, dict(empresa) if empresa else None)


def ya_registrado() -> ErrorDeAPI:
    return ErrorDeAPI(409, "ya_registrado", "Ya terminaste tu registro.")


def empresa_ya_registrada(nombre: str | None) -> ErrorDeAPI:
    if nombre:
        return ErrorDeAPI(409, "empresa_ya_registrada",
                          f"{nombre} ya está registrada con el dominio de tu correo. "
                          "Únete a ella en lugar de registrar otra empresa.")
    return ErrorDeAPI(409, "empresa_ya_registrada",
                      "Ya hay una empresa registrada con el dominio de tu correo. "
                      "Únete a ella en lugar de registrar otra empresa.")


def nombre_ya_existe() -> ErrorDeAPI:
    return ErrorDeAPI(409, "ya_existe", "Ya hay una empresa registrada con ese nombre.")


@router.get(
    "/mi-dominio",
    response_model=MiDominio,
    summary="¿Ya hay una empresa con mi dominio?",
    description=(
        "Para el paso 2 de «Registro de empresa». Dice el correo de la cuenta, si está confirmado, si es un "
        "correo personal (Gmail, Hotmail, Outlook…) y la empresa que ya tiene el dominio de ese correo.\n\n"
        "`empresa_de_mi_dominio` vale `null` si no hay ninguna, o si el correo es personal o no está "
        "confirmado. Si trae una empresa, la app ofrece unirse a ella (registro sin `empresa`); si no, "
        "pide los datos de la empresa nueva."
    ),
    responses=respuestas(401),
)
def mi_dominio(usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
               conexion: Connection = DependenciaDeConexion):
    s = situacion(conexion, usuario.id)
    return {"correo": s.correo, "correo_confirmado": s.confirmado, "correo_personal": s.personal,
            "empresa_de_mi_dominio": s.empresa}


@router.post(
    "",
    status_code=201,
    response_model=ReclutadorYo,
    summary="Registrarme como reclutador",
    description=(
        "Paso 2 de «Registro de empresa». Crea, todo junto, el usuario, la empresa y al reclutador.\n\n"
        "- **Con `empresa`:** crea la empresa y deja al reclutador como `administrador`. Se verifica sola "
        "si el correo está confirmado y su dominio es el del sitio web (o un subdominio); si no, queda "
        "`en_revision`.\n"
        "- **Sin `empresa`:** se une como `miembro` a la empresa de su dominio (ver `mi-dominio`).\n\n"
        "Contesta 201 con lo mismo que `GET /v1/reclutador/yo`.\n\n"
        "Errores: 409 `ya_registrado` (ya tiene registro), 409 `empresa_ya_registrada` (su dominio ya es "
        "de otra empresa; el mensaje trae su nombre), 409 `ya_existe` (nombre repetido), 422 `validacion` "
        "(p. ej. las casillas en `false`), 422 `regla_de_negocio` (sin `empresa` y sin empresa para su "
        "dominio), 422 `referencia_invalida` (`ciudad_id` no existe), 409 `intenta_de_nuevo`."
    ),
    responses=respuestas(401, 409, 422),
)
def registrar(datos: Registro, usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
              conexion: Connection = DependenciaDeConexion):
    if isinstance(usuario, UsuarioActual):
        raise ya_registrado()
    # Si la misma cuenta manda dos registros a la vez, el segundo espera y ve el primero.
    consultas.bloquear(conexion, consultas.CANDADO_USUARIO, str(usuario.id))
    if consultas.ya_tiene_usuario(conexion, usuario.id):
        raise ya_registrado()
    s = situacion(conexion, usuario.id)
    cuenta = datos.cuenta
    try:
        if datos.empresa is None:
            if s.empresa is None:
                raise ErrorDeAPI(422, "regla_de_negocio",
                                 "Para unirte a una empresa necesitas un correo confirmado con su dominio.")
            empresa_id = s.empresa["id"]
            consultas.crear_usuario_reclutador(conexion, usuario.id, cuenta.es_mayor_de_edad)
            consultas.crear_reclutador(conexion, usuario.id, empresa_id, cuenta.nombre_completo, cuenta.puesto,
                                       "miembro")
        else:
            empresa = datos.empresa
            if s.dominio_util:
                consultas.bloquear(conexion, consultas.CANDADO_DOMINIO, s.dominio_util)
                duena = consultas.empresa_por_dominio(conexion, s.dominio_util)
                if duena is not None:
                    raise empresa_ya_registrada(duena["nombre"])
            consultas.bloquear(conexion, consultas.CANDADO_NOMBRE, empresa.nombre.lower())
            if consultas.nombre_ocupado(conexion, empresa.nombre):
                raise nombre_ya_existe()
            verificada = dominios.coincide_con_el_sitio(s.dominio_util, empresa.sitio_web)
            consultas.crear_usuario_reclutador(conexion, usuario.id, cuenta.es_mayor_de_edad)
            empresa_id = consultas.crear_empresa(conexion, empresa.model_dump(), s.dominio_util, verificada)
            consultas.crear_reclutador(conexion, usuario.id, empresa_id, cuenta.nombre_completo, cuenta.puesto,
                                       "administrador")
    except sa_exc.IntegrityError as error:
        # Por si dos registros chocan a pesar de los candados.
        restriccion = getattr(getattr(getattr(error, "orig", None), "diag", None), "constraint_name", None)
        if restriccion in ("usuario_pkey", "reclutador_pkey"):
            raise ya_registrado() from None
        if restriccion == "empresa_dominio_correo_key":
            raise empresa_ya_registrada(None) from None
        if restriccion == "empresa_nombre_key":
            raise nombre_ya_existe() from None
        raise
    return datos_de_yo(conexion, usuario.id, empresa_id)
