"""El formato de los errores, para que aparezca en /docs."""
from pydantic import BaseModel


class CampoDelError(BaseModel):
    campo: str
    mensaje: str


class DetalleDelError(BaseModel):
    tipo: str
    mensaje: str
    campos: list[CampoDelError] | None = None
    peticion: str


class RespuestaDeError(BaseModel):
    error: DetalleDelError


def respuestas(*estados: int) -> dict:
    """Para documentar en /docs los errores que puede dar una llamada."""
    return {e: {"model": RespuestaDeError} for e in estados}


def con_ejemplo(ejemplo, *estados: int, codigo: int = 200) -> dict:
    """Errores de una llamada más un ejemplo de su respuesta buena, para /docs."""
    r = respuestas(*estados)
    r[codigo] = {"content": {"application/json": {"example": ejemplo}}}
    return r
