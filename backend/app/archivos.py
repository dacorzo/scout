"""Archivos en Supabase Storage: subir, ligas que caducan y borrar.

- Espacios (db/supabase/espacios_de_archivos.sql): `fotos` (pública) y
  `documentos` (privada).
- Antes de subir se revisa el tipo REAL por el contenido, no por el nombre.
- Las rutas se arman con identificadores, nunca con el nombre del usuario.
- Se usa la interfaz de Storage con la llave de servicio, que nunca sale del servidor.
  Las llaves de Supabase son del formato nuevo (`sb_secret_…`): van SÓLO en el
  encabezado `apikey`. `Authorization` sólo lleva el comprobante de un usuario,
  y aquí no hay ninguno (ver `encabezados_de_supabase`).
- Si la base falla después de subir, el archivo se borra (ver `subir_en_transaccion`).
"""
import uuid
from typing import Literal, Protocol
from urllib.parse import quote

import filetype
import httpx
from fastapi import Request

from app.base_de_datos import Transaccion
from app.errores import ErrorDeAPI
from app.registro import registro

Espacio = Literal["fotos", "documentos"]

TIPOS_PERMITIDOS: dict[str, dict[str, str]] = {
    "documentos": {"application/pdf": "pdf"},
    "fotos": {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"},
}
MINUTOS_LIGA_TEMPORAL = 10


def _archivo_invalido(mensaje: str) -> ErrorDeAPI:
    return ErrorDeAPI(422, "archivo_invalido", mensaje)


def revisar_archivo(espacio: Espacio, contenido: bytes, limite_bytes: int) -> tuple[str, str]:
    """Devuelve (tipo, extensión) si el archivo sirve; si no, 422."""
    if len(contenido) == 0:
        raise _archivo_invalido("El archivo está vacío.")
    if len(contenido) > limite_bytes:
        raise _archivo_invalido(f"El archivo pesa más de {limite_bytes // (1024 * 1024)} MB.")
    adivinado = filetype.guess(contenido)
    tipo = adivinado.mime if adivinado else None
    permitidos = TIPOS_PERMITIDOS[espacio]
    if tipo not in permitidos:
        if espacio == "documentos":
            raise _archivo_invalido("El documento tiene que ser un PDF.")
        raise _archivo_invalido("La foto tiene que ser JPG, PNG o WebP.")
    return tipo, permitidos[tipo]


def ruta_foto_empresa(empresa_id: int, extension: str) -> str:
    return f"empresas/{int(empresa_id)}/fotos/{uuid.uuid4()}.{extension}"


def ruta_imagen_empresa(empresa_id: int, cual: Literal["logo", "portada"], extension: str) -> str:
    if cual not in ("logo", "portada"):
        raise ValueError(cual)
    return f"empresas/{int(empresa_id)}/{cual}/{uuid.uuid4()}.{extension}"


def ruta_documento_estudiante(estudiante_id: uuid.UUID) -> str:
    return f"estudiantes/{uuid.UUID(str(estudiante_id))}/documentos/{uuid.uuid4()}.pdf"


def liga_publica_de_foto(supabase_url: str, ruta: str) -> str:
    """La liga pública de un archivo del espacio `fotos` (no necesita la llave de servicio)."""
    return f"{supabase_url}/storage/v1/object/public/fotos/" + quote(ruta, safe="/")


def encabezados_de_supabase(llave: str, comprobante: str | None = None) -> dict[str, str]:
    """Encabezados para hablar con Supabase (Storage, Auth).

    La llave (secreta o pública) va sólo en `apikey`: Supabase rechaza las
    llaves nuevas en `Authorization: Bearer`. Ahí sólo va el comprobante de un
    usuario, cuando lo hay.
    """
    encabezados = {"apikey": llave}
    if comprobante:
        encabezados["Authorization"] = f"Bearer {comprobante}"
    return encabezados


def ruta_documento_postulacion(postulacion_id: int, tipo: str) -> str:
    """La copia congelada de un documento enviado con una postulación (G7)."""
    return f"postulaciones/{int(postulacion_id)}/{tipo}-{uuid.uuid4()}.pdf"


def ruta_foto_estudiante(estudiante_id: uuid.UUID, cual: str, extension: str) -> str:
    if cual not in ("foto", "portada", "proyectos"):
        raise ValueError(cual)
    return f"estudiantes/{uuid.UUID(str(estudiante_id))}/{cual}/{uuid.uuid4()}.{extension}"


class Almacen(Protocol):
    def subir(self, espacio: Espacio, ruta: str, contenido: bytes, tipo: str) -> None: ...
    def copiar(self, espacio: Espacio, origen: str, destino: str) -> None: ...
    def liga_temporal(self, ruta: str) -> str: ...
    def liga_publica(self, ruta: str) -> str: ...
    def borrar(self, espacio: Espacio, ruta: str) -> None: ...


def _almacenamiento_no_disponible() -> ErrorDeAPI:
    return ErrorDeAPI(503, "almacenamiento_no_disponible",
                      "No pudimos guardar el archivo. Intenta de nuevo en un momento.")


class AlmacenSupabase:
    """La interfaz de Storage de Supabase, con httpx y la llave de servicio."""

    def __init__(self, supabase_url: str, llave_de_servicio: str, cliente: httpx.Client | None = None):
        self.base = f"{supabase_url}/storage/v1"
        self._cliente = cliente or httpx.Client(timeout=30)
        self._encabezados = encabezados_de_supabase(llave_de_servicio)

    def _url(self, *partes: str) -> str:
        return self.base + "/" + "/".join(quote(p, safe="/") for p in partes)

    def _pedir(self, metodo: str, url: str, **kwargs) -> httpx.Response:
        try:
            respuesta = self._cliente.request(metodo, url, headers={**self._encabezados, **kwargs.pop("headers", {})}, **kwargs)
        except httpx.HTTPError:
            registro.error("Storage no respondió: %s %s", metodo, url.replace(self.base, ""))
            raise _almacenamiento_no_disponible() from None
        if respuesta.status_code >= 400:
            registro.error("Storage contestó %s: %s %s", respuesta.status_code, metodo, url.replace(self.base, ""))
            raise _almacenamiento_no_disponible()
        return respuesta

    def subir(self, espacio: Espacio, ruta: str, contenido: bytes, tipo: str) -> None:
        self._pedir("POST", self._url("object", espacio, ruta), content=contenido,
                    headers={"Content-Type": tipo, "x-upsert": "false"})

    def copiar(self, espacio: Espacio, origen: str, destino: str) -> None:
        self._pedir("POST", self._url("object", "copy"),
                    json={"bucketId": espacio, "sourceKey": origen, "destinationKey": destino})

    def liga_temporal(self, ruta: str) -> str:
        datos = self._pedir("POST", self._url("object", "sign", "documentos", ruta),
                            json={"expiresIn": MINUTOS_LIGA_TEMPORAL * 60}).json()
        return self.base + datos["signedURL"]

    def liga_publica(self, ruta: str) -> str:
        return liga_publica_de_foto(self.base.removesuffix("/storage/v1"), ruta)

    def borrar(self, espacio: Espacio, ruta: str) -> None:
        self._pedir("DELETE", self._url("object", espacio, ruta))


def almacen(request: Request) -> Almacen:
    """Dependencia: el almacén de archivos (si no está la llave de servicio, 503)."""
    actual = request.app.state.almacen
    if actual is None:
        registro.error("falta SUPABASE_SERVICE_ROLE_KEY para usar archivos")
        raise _almacenamiento_no_disponible()
    return actual


def subir_en_transaccion(
    t: Transaccion, almacen_: Almacen, espacio: Espacio, ruta: str, contenido: bytes, tipo: str
) -> str:
    """Sube el archivo y deja anotado que se borre si la transacción se deshace."""
    almacen_.subir(espacio, ruta, contenido, tipo)
    t.al_deshacer.append(lambda: almacen_.borrar(espacio, ruta))
    return ruta


def copiar_en_transaccion(t: Transaccion, almacen_: Almacen, espacio: Espacio, origen: str, destino: str) -> str:
    """Copia el archivo y deja anotado que la copia se borre si la transacción se deshace."""
    almacen_.copiar(espacio, origen, destino)
    t.al_deshacer.append(lambda: almacen_.borrar(espacio, destino))
    return destino


def borrar_despues_de_confirmar(t: Transaccion, almacen_: Almacen, espacio: Espacio, ruta: str) -> None:
    """Deja anotado que se borre el archivo SÓLO si la transacción se confirma.

    Si el borrado falla, sólo se anota en el registro (el archivo queda suelto,
    pero la base ya no lo usa).
    """
    t.al_confirmar.append(lambda: almacen_.borrar(espacio, ruta))


def paginas_del_pdf(contenido: bytes) -> int:
    """E7: el número de páginas, leído del archivo. Si no se puede leer el PDF: 422."""
    import io
    import logging

    from pypdf import PdfReader
    from pypdf.errors import PyPdfError
    logging.getLogger("pypdf").setLevel(logging.ERROR)      # pypdf anota detalles del archivo; no hacen falta
    try:
        return len(PdfReader(io.BytesIO(contenido)).pages)
    except (PyPdfError, ValueError, KeyError, TypeError, IndexError, AttributeError, RecursionError, OSError):
        raise _archivo_invalido("No pudimos leer el PDF. Revisa que no esté dañado ni protegido con contraseña.") from None
