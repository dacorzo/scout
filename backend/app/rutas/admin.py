"""Revisión a mano de empresas (/v1/admin/...). Sólo administradores de Scout.

Un administrador de Scout tiene `usuario.rol = 'administrador'`; no es el
administrador de una empresa. Se hace con backend/scripts/hacer_administrador.py.
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import admin as consultas
from app.consultas import empresas as consultas_empresas
from app.errores import ErrorDeAPI, no_encontrado
from app.modelos.empresa import EmpresaParaRevisar, PaginaDeEmpresasParaRevisar
from app.modelos.errores import respuestas
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import administrador_de_scout
from app.sesion import UsuarioActual

router = APIRouter(prefix="/v1/admin", tags=["administración de Scout"])

AVISO_VERIFICADA = ("Tu empresa ya está verificada",
                    "Revisamos los datos de tu empresa. Ya puedes publicar vacantes y buscar estudiantes en Scout.")
AVISO_RECHAZADA = ("No pudimos verificar tu empresa",
                   "Revisamos los datos de tu empresa y no pudimos confirmarlos. Escríbenos para revisarlo de nuevo.")


def _empresa(fila) -> dict:
    datos = dict(fila)
    nombre = datos.pop("administrador_nombre")
    correo = datos.pop("administrador_correo")
    datos["administrador"] = {"nombre_completo": nombre, "correo": correo} if nombre is not None else None
    return datos


@router.get(
    "/empresas",
    response_model=PaginaDeEmpresasParaRevisar,
    summary="Empresas por revisar",
    description=(
        "Empresas en un estado (`en_revision` por omisión), por páginas y de la más vieja a la más nueva: "
        "datos de la empresa, sitio web, dominio, cuándo se registró, y nombre y correo de su administrador."
    ),
    responses=respuestas(401, 403, 409, 422),
)
def empresas(estado: Literal["en_revision", "verificada", "rechazada"] = Query("en_revision"),
             pedido: PedidoDePagina = Depends(pedido_de_pagina),
             admin: UsuarioActual = Depends(administrador_de_scout),
             conexion: Connection = DependenciaDeConexion):
    filas = [_empresa(f) for f in consultas.empresas_por_estado(conexion, estado, **pedido.parametros())]
    return armar_pagina(filas, pedido, lambda f: f["creada_en"], lambda f: f["id"])


def _cambiar(conexion: Connection, empresa_id: int, permitidos: tuple[str, ...], mensaje: str,
             cambio, aviso: tuple[str, str]) -> dict:
    estado = consultas.estado_bloqueado(conexion, empresa_id)
    if estado is None:
        raise no_encontrado()
    if estado not in permitidos:
        raise ErrorDeAPI(422, "regla_de_negocio", mensaje)
    cambio(conexion, empresa_id)
    consultas.notificar_reclutadores(conexion, empresa_id, *aviso)
    return _empresa(consultas.empresa_para_revisar(conexion, empresa_id))


@router.post(
    "/empresas/{empresa_id}/verificar",
    response_model=EmpresaParaRevisar,
    summary="Verificar una empresa",
    description=(
        "Pasa una empresa `en_revision` o `rechazada` a `verificada`, con método `manual`. A cada reclutador "
        "de la empresa le llega una notificación «Tu empresa ya está verificada». Desde otro estado: 422 "
        "`regla_de_negocio`."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def verificar(empresa_id: int, admin: UsuarioActual = Depends(administrador_de_scout),
              conexion: Connection = DependenciaDeConexion):
    return _cambiar(conexion, empresa_id, ("en_revision", "rechazada"), "Esta empresa ya está verificada.",
                    lambda c, e: consultas_empresas.verificar(c, e, "manual"), AVISO_VERIFICADA)


@router.post(
    "/empresas/{empresa_id}/rechazar",
    response_model=EmpresaParaRevisar,
    summary="Rechazar una empresa",
    description=(
        "Pasa una empresa `en_revision` a `rechazada` (se borran la fecha y el método de verificación). A cada "
        "reclutador de la empresa le llega una notificación «No pudimos verificar tu empresa». Desde otro "
        "estado: 422 `regla_de_negocio`."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def rechazar(empresa_id: int, admin: UsuarioActual = Depends(administrador_de_scout),
             conexion: Connection = DependenciaDeConexion):
    return _cambiar(conexion, empresa_id, ("en_revision",), "Sólo se puede rechazar una empresa en revisión.",
                    consultas_empresas.rechazar, AVISO_RECHAZADA)
