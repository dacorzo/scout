"""Llamadas de la app del reclutador (/v1/reclutador/...): quién soy y el equipo."""
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import reclutadores as consultas_reclutadores
from app.errores import ErrorDeAPI, CampoConError, error_de_validacion, no_encontrado, registro_incompleto
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.reclutador import CambioDePapel, CambiosDeYo, MiembroDelEquipo, ReclutadorYo
from app.permisos import ReclutadorActual, reclutador_actual, reclutador_administrador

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


@router.patch(
    "/yo",
    response_model=ReclutadorYo,
    summary="Cambiar mi nombre o mi puesto",
    description=(
        "Cambia sólo lo que llegue: `nombre_completo` (no puede ir vacío ni `null`) y `puesto` (`null` lo borra). "
        "Contesta con lo mismo que `GET /v1/reclutador/yo`."
    ),
    responses=respuestas(401, 403, 409, 422),
)
def cambiar_yo(datos: CambiosDeYo, reclutador: ReclutadorActual = Depends(reclutador_actual),
               conexion: Connection = DependenciaDeConexion):
    cambios = datos.model_dump(exclude_unset=True)
    if "nombre_completo" in cambios and cambios["nombre_completo"] is None:
        raise error_de_validacion([CampoConError("nombre_completo", "No puede ir vacío.")])
    consultas_reclutadores.cambiar_yo(conexion, reclutador.usuario_id, cambios)
    return datos_de_yo(conexion, reclutador.usuario_id, reclutador.empresa_id)


_EJEMPLO_EQUIPO = [{"usuario_id": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc", "nombre_completo": "Ana López",
                    "puesto": "Líder de Talento", "papel": "administrador", "soy_yo": True}]


@router.get(
    "/equipo",
    response_model=list[MiembroDelEquipo],
    summary="Mi equipo",
    description="Los reclutadores de la empresa (primero los administradores, luego por nombre). Cualquiera del equipo lo ve.",
    responses=con_ejemplo(_EJEMPLO_EQUIPO, 401, 403, 409),
)
def equipo(reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    return [dict(f, soy_yo=f["usuario_id"] == reclutador.usuario_id)
            for f in consultas_reclutadores.equipo(conexion, reclutador.empresa_id)]


def _sin_administrador() -> ErrorDeAPI:
    return ErrorDeAPI(422, "regla_de_negocio", "Tu empresa tiene que tener al menos un administrador.")


@router.patch(
    "/equipo/{usuario_id}",
    response_model=list[MiembroDelEquipo],
    summary="Cambiar el papel de alguien del equipo",
    description=(
        "Sólo el administrador. `papel`: `administrador` o `miembro`. Siempre tiene que quedar al menos un "
        "administrador (422 `regla_de_negocio`). Si la persona no es de la empresa: 404. Contesta con el equipo."
    ),
    responses=con_ejemplo(_EJEMPLO_EQUIPO, 401, 403, 404, 409, 422),
)
def cambiar_papel(usuario_id: UUID, datos: CambioDePapel,
                  reclutador: ReclutadorActual = Depends(reclutador_administrador),
                  conexion: Connection = DependenciaDeConexion):
    papeles = consultas_reclutadores.bloquear_equipo(conexion, reclutador.empresa_id)
    if usuario_id not in papeles:
        raise no_encontrado()
    papeles[usuario_id] = datos.papel
    if "administrador" not in papeles.values():
        raise _sin_administrador()
    consultas_reclutadores.cambiar_papel(conexion, reclutador.empresa_id, usuario_id, datos.papel)
    return equipo(reclutador, conexion)


@router.delete(
    "/equipo/{usuario_id}",
    status_code=204,
    summary="Quitar a alguien del equipo",
    description=(
        "Sólo el administrador. La persona deja de ser reclutador de la empresa (su cuenta de Scout se queda, "
        "y sus notas, invitaciones y vacantes se quedan sin autor). No se puede dejar a la empresa sin "
        "administrador (422 `regla_de_negocio`). Si no es de la empresa: 404. Contesta 204 sin cuerpo."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def quitar(usuario_id: UUID, reclutador: ReclutadorActual = Depends(reclutador_administrador),
           conexion: Connection = DependenciaDeConexion):
    papeles = consultas_reclutadores.bloquear_equipo(conexion, reclutador.empresa_id)
    if usuario_id not in papeles:
        raise no_encontrado()
    papeles.pop(usuario_id)
    if "administrador" not in papeles.values():
        raise _sin_administrador()
    consultas_reclutadores.quitar(conexion, reclutador.empresa_id, usuario_id)
    return Response(status_code=204)
