"""¿Está sano el backend?

- GET /health: contesta sin tocar la base (¿está prendido?). Lo usa docker-compose.
- GET /health/listo: SELECT 1 y compara alembic_version con la última migración
  del código. Así nunca se usa el backend contra una base vieja sin darse cuenta.
"""
from fastapi import APIRouter, Request
from sqlalchemy.exc import SQLAlchemyError

from app.consultas import salud as consultas_salud
from app.errores import ErrorDeAPI, anotar_error_de_base, respuesta_de_error
from app.modelos.errores import respuestas
from app.modelos.salud import Listo, Prendido

router = APIRouter(tags=["salud"])


@router.get("/health", response_model=Prendido, summary="¿Está prendido?",
            description="Contesta sin tocar la base.")
def prendido():
    return {"status": "healthy"}


@router.get("/health/listo", response_model=Listo, summary="¿Está listo para usarse?",
            description="Revisa que haya base y que tenga la última migración del código.",
            responses=respuestas(503))
def listo(request: Request):
    esperada = request.app.state.version_de_migraciones
    try:
        with request.app.state.base.transaccion() as conexion:
            consultas_salud.responde(conexion)
            version = consultas_salud.version_de_migraciones(conexion)
    except SQLAlchemyError as error:
        respuesta = ErrorDeAPI(503, "base_no_disponible", "No pudimos conectarnos con la base.")
        anotar_error_de_base(error, respuesta)
        return respuesta_de_error(respuesta)
    if version != esperada:
        return respuesta_de_error(ErrorDeAPI(
            503, "version_distinta",
            f"La base está en la versión «{version}» y el código espera «{esperada}».",
        ))
    return {"base": "ok", "version": version}
