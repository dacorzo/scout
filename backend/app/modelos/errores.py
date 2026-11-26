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
