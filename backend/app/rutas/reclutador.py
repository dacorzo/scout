"""Llamadas de la app del reclutador (/v1/reclutador/...)."""
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import reclutadores as consultas_reclutadores
from app.errores import registro_incompleto
from app.modelos.errores import respuestas
from app.modelos.reclutador import ReclutadorYo
from app.permisos import ReclutadorActual, reclutador_actual

router = APIRouter(prefix="/v1/reclutador", tags=["reclutador"])


@router.get(
    "/yo",
    response_model=ReclutadorYo,
    summary="Quién soy",
    description=(
        "Datos del reclutador que llama y de su empresa. La app la llama al iniciar sesión "
        "para saber a dónde mandarlo: con 409 `registro_incompleto` va al registro de empresa; "
        "si `empresa.estado_verificacion` no es `verificada`, va a «En revisión»; si no, al Panel."
    ),
    responses=respuestas(401, 403, 409),
)
def yo(reclutador: ReclutadorActual = Depends(reclutador_actual),
       conexion: Connection = DependenciaDeConexion):
    return datos_de_yo(conexion, reclutador.usuario_id, reclutador.empresa_id)


def datos_de_yo(conexion: Connection, usuario_id: UUID, empresa_id: int) -> dict:
    """Lo que contesta GET /v1/reclutador/yo (también lo usa el registro)."""
    fila = consultas_reclutadores.yo(conexion, usuario_id, empresa_id)
    if fila is None:
        raise registro_incompleto()
    return {
        "usuario_id": fila["usuario_id"],
        "nombre_completo": fila["nombre_completo"],
        "puesto": fila["puesto"],
        "papel": fila["papel"],
        "empresa": {
            "id": fila["empresa_id"],
            "nombre": fila["empresa_nombre"],
            "estado_verificacion": fila["estado_verificacion"],
        },
    }
