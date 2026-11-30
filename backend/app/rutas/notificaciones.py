"""Notificaciones (/v1/notificaciones). Las dos apps y los administradores; cada quien sólo ve las suyas."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import notificaciones as consultas
from app.errores import no_encontrado
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.notificaciones import EJEMPLO, Marcadas, NoLeidas, Notificacion, PaginaDeNotificaciones
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import usuario_registrado
from app.sesion import UsuarioActual

router = APIRouter(prefix="/v1/notificaciones", tags=["notificaciones"])


@router.get(
    "",
    response_model=PaginaDeNotificaciones,
    summary="Mis notificaciones",
    description=(
        "Las notificaciones de quien llama, de la más nueva a la más vieja, por páginas. Con "
        "`solo_no_leidas=true` sólo las que no ha leído. `tipo` dice qué pasó (ver docs/api.md) y los ids "
        "(`vacante_id`, `postulacion_id`, `entrevista_id`) dicen a qué pantalla llevar."
    ),
    responses=respuestas(401, 409, 422),
)
def listar(solo_no_leidas: bool = Query(False, description="Sólo las no leídas."),
           pedido: PedidoDePagina = Depends(pedido_de_pagina),
           usuario: UsuarioActual = Depends(usuario_registrado),
           conexion: Connection = DependenciaDeConexion):
    filas = consultas.listar(conexion, usuario.id, solo_no_leidas, **pedido.parametros())
    return armar_pagina(filas, pedido, lambda f: f["creada_en"], lambda f: f["id"])


@router.get(
    "/no-leidas",
    response_model=NoLeidas,
    summary="Cuántas no he leído",
    description="El número para la campanita.",
    responses=con_ejemplo({"no_leidas": 3}, 401, 409),
)
def no_leidas(usuario: UsuarioActual = Depends(usuario_registrado), conexion: Connection = DependenciaDeConexion):
    return {"no_leidas": consultas.no_leidas(conexion, usuario.id)}


@router.post(
    "/leer-todas",
    response_model=Marcadas,
    summary="Marcar todas como leídas",
    description="Marca como leídas todas las suyas que no lo estaban y dice cuántas fueron.",
    responses=con_ejemplo({"marcadas": 3}, 401, 409),
)
def leer_todas(usuario: UsuarioActual = Depends(usuario_registrado), conexion: Connection = DependenciaDeConexion):
    return {"marcadas": consultas.leer_todas(conexion, usuario.id)}


@router.post(
    "/{notificacion_id}/leida",
    response_model=Notificacion,
    summary="Marcar una como leída",
    description="Marca la notificación como leída (si ya lo estaba, no cambia la fecha). Si no es suya: 404.",
    responses=con_ejemplo({**EJEMPLO, "leida_en": "2026-11-30T16:05:00Z"}, 401, 404, 409),
)
def marcar_leida(notificacion_id: int, usuario: UsuarioActual = Depends(usuario_registrado),
                 conexion: Connection = DependenciaDeConexion):
    fila = consultas.marcar_leida(conexion, usuario.id, notificacion_id)
    if fila is None:
        raise no_encontrado()
    return fila
