"""Quién llama: revisa el comprobante de sesión de Supabase.

El frontend manda `Authorization: Bearer <comprobante>`. Se revisa la firma
(llaves públicas ES256/RS256 del proyecto, o la llave compartida antigua
HS256), que no esté caducado, la audiencia, el emisor y que traiga `sub`.

El rol NUNCA sale del comprobante (el usuario puede cambiar su
user_metadata): sale de `usuario.rol` en la base, buscando por `sub`.
"""
import threading
import time
from dataclasses import dataclass
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.config import Configuracion
from app.consultas import usuarios as consultas_usuarios
from app.errores import ErrorDeAPI, sesion_caducada, sin_sesion
from app.registro import registro

# Llave de prueba: SÓLO se acepta cuando ENTORNO=pruebas (la usa pytest para
# firmar comprobantes). En local y en producción se rechaza.
LLAVE_DE_PRUEBA = "llave-de-prueba-de-scout-solo-para-pytest-no-sirve-en-produccion"

ALGORITMOS_PUBLICOS = {"ES256", "RS256"}
TOLERANCIA_SEGUNDOS = 30


@dataclass(frozen=True)
class UsuarioActual:
    id: UUID
    rol: str


@dataclass(frozen=True)
class UsuarioSinRegistro:
    """Tiene cuenta en Supabase pero todavía no tiene fila en `usuario`."""
    id: UUID
    correo: str | None


class LlavesPublicas:
    """Las llaves públicas del proyecto (JWKS), guardadas en memoria.

    Se vuelven a bajar si llega un comprobante con una llave desconocida, pero
    no más de una vez cada 30 segundos (para que nadie las haga bajar sin fin).
    """

    ESPERA_ENTRE_DESCARGAS = 30.0

    def __init__(self, url_jwks: str, cliente: httpx.Client | None = None):
        self.url_jwks = url_jwks
        self.cliente = cliente
        self._llaves: dict[str, object] = {}
        self._ultima_descarga = 0.0
        self._candado = threading.Lock()

    def _bajar(self) -> None:
        cliente = self.cliente or httpx.Client(timeout=5)
        try:
            respuesta = cliente.get(self.url_jwks)
            respuesta.raise_for_status()
            datos = respuesta.json()
        finally:
            if self.cliente is None:
                cliente.close()
        llaves = {}
        for jwk in datos.get("keys", []):
            if jwk.get("kid") and jwk.get("alg", "ES256") in ALGORITMOS_PUBLICOS:
                try:
                    llaves[jwk["kid"]] = jwt.PyJWK(jwk).key
                except jwt.PyJWKError:
                    continue
        self._llaves = llaves
        self._ultima_descarga = time.monotonic()

    def llave(self, kid: str | None):
        if not kid:
            return None
        if kid in self._llaves:
            return self._llaves[kid]
        with self._candado:
            if kid not in self._llaves and time.monotonic() - self._ultima_descarga >= self.ESPERA_ENTRE_DESCARGAS:
                try:
                    self._bajar()
                except (httpx.HTTPError, ValueError):
                    registro.error("no se pudieron bajar las llaves públicas de Supabase")
                    raise ErrorDeAPI(503, "servicio_no_disponible",
                                     "No pudimos revisar tu sesión. Intenta de nuevo en un momento.") from None
        return self._llaves.get(kid)


class RevisorDeComprobantes:
    def __init__(self, config: Configuracion, llaves: LlavesPublicas | None = None):
        self.config = config
        self.llaves = llaves or LlavesPublicas(f"{config.supabase_url}/auth/v1/.well-known/jwks.json")

    def _llave_compartida(self) -> str | None:
        if self.config.entorno == "pruebas":
            return LLAVE_DE_PRUEBA
        if self.config.supabase_jwt_secret is not None:
            return self.config.supabase_jwt_secret.get_secret_value()
        return None

    def revisar(self, comprobante: str) -> dict:
        try:
            encabezado = jwt.get_unverified_header(comprobante)
        except jwt.PyJWTError:
            raise sin_sesion() from None
        algoritmo = encabezado.get("alg")
        if algoritmo in ALGORITMOS_PUBLICOS:
            llave = self.llaves.llave(encabezado.get("kid"))
        elif algoritmo == "HS256":
            llave = self._llave_compartida()
        else:                      # cualquier otro, y en especial «none»
            llave = None
        if llave is None:
            raise sin_sesion()
        try:
            datos = jwt.decode(
                comprobante,
                llave,
                algorithms=[algoritmo],
                audience="authenticated",
                issuer=self.config.emisor_de_comprobantes,
                leeway=TOLERANCIA_SEGUNDOS,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
        except jwt.ExpiredSignatureError:
            raise sesion_caducada() from None
        except jwt.PyJWTError:
            raise sin_sesion() from None
        try:
            datos["sub"] = UUID(str(datos["sub"]))
        except ValueError:
            raise sin_sesion() from None
        return datos


# Declara el encabezado en /docs (botón «Authorize»); si falta, contesta 401 con nuestro formato.
_encabezado_bearer = HTTPBearer(auto_error=False, description="Comprobante de sesión de Supabase (access_token).")


def comprobante_revisado(
    request: Request,
    credenciales: HTTPAuthorizationCredentials | None = Depends(_encabezado_bearer),
) -> dict:
    """Lee y revisa el comprobante. No toca la base."""
    if credenciales is None or not credenciales.credentials.strip():
        raise sin_sesion()
    return request.app.state.revisor.revisar(credenciales.credentials.strip())


def quien_llama(
    request: Request,
    datos: dict = Depends(comprobante_revisado),
    conexion: Connection = DependenciaDeConexion,
) -> UsuarioActual | UsuarioSinRegistro:
    usuario_id: UUID = datos["sub"]
    request.state.usuario_id = str(usuario_id)    # para la línea del registro
    rol = consultas_usuarios.rol_de_usuario(conexion, usuario_id)
    if rol is None:
        correo = datos.get("email")
        return UsuarioSinRegistro(usuario_id, correo if isinstance(correo, str) else None)
    # Quién hace los cambios de esta transacción: la regla del historial de
    # postulaciones lo guarda en `cambiado_por` (versión 5 del esquema).
    consultas_usuarios.anotar_quien(conexion, usuario_id)
    return UsuarioActual(usuario_id, rol)
