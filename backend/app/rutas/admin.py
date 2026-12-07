"""Revisión a mano de empresas (/v1/admin/...). Sólo administradores de Scout.

Un administrador de Scout tiene `usuario.rol = 'administrador'`; no es el
administrador de una empresa. Se hace con backend/scripts/hacer_administrador.py.
"""
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends, Query
from pydantic import Field
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import admin as consultas
from app.consultas import empresas as consultas_empresas
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos.base import Entrada
from app.modelos.empresa import EmpresaParaRevisar, PaginaDeEmpresasParaRevisar
from app.modelos.errores import con_ejemplo, respuestas
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import administrador_de_scout
from app.sesion import UsuarioActual

router = APIRouter(prefix="/v1/admin", tags=["administración de Scout"])


@router.get(
    "/yo",
    summary="¿Soy administrador de Scout?",
    description="200 si quien llama es administrador de Scout; si no, 403. Lo usa el sitio para abrir /admin.",
    responses=con_ejemplo({"id": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc"}, 401, 403, 409),
)
def yo(admin: UsuarioActual = Depends(administrador_de_scout)):
    return {"id": admin.id}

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
        "Pasa una empresa `en_revision` a `rechazada` (se borran la fecha y el método de verificación, y también "
        "`dominio_correo`, para que no bloquee a la empresa real: R17). A cada "
        "reclutador de la empresa le llega una notificación «No pudimos verificar tu empresa». Desde otro "
        "estado: 422 `regla_de_negocio`."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def rechazar(empresa_id: int, admin: UsuarioActual = Depends(administrador_de_scout),
             conexion: Connection = DependenciaDeConexion):
    return _cambiar(conexion, empresa_id, ("en_revision",), "Sólo se puede rechazar una empresa en revisión.",
                    consultas_empresas.rechazar, AVISO_RECHAZADA)


# --- Valores y habilidades propuestos (R18) --------------------------------------

_EJEMPLO_PROPUESTAS = {
    "valores": [{"id": 12, "nombre": "Bienestar", "propuesta_por": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc",
                 "propuesto_por_nombre": "Ana López", "empresa": "TechWave", "lo_usan": 1}],
    "habilidades": [{"id": 140, "nombre": "Polars", "tipo": "tecnica",
                     "propuesta_por": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc",
                     "propuesto_por_nombre": "Esteban Ruiz", "lo_usan": 1}],
}


@router.get(
    "/propuestas",
    summary="Valores y habilidades propuestos",
    description=(
        "Los valores de empresa y las habilidades que alguien agregó con «Otro» y nadie ha aprobado, con quién los "
        "propuso y cuántos los usan (`lo_usan`). Sin páginas."
    ),
    responses=con_ejemplo(_EJEMPLO_PROPUESTAS, 401, 403, 409),
)
def propuestas(admin: UsuarioActual = Depends(administrador_de_scout),
               conexion: Connection = DependenciaDeConexion):
    return {"valores": consultas.valores_propuestos(conexion),
            "habilidades": consultas.habilidades_propuestas(conexion)}


class CorreccionDeNombre(Entrada):
    nombre: Annotated[str, Field(min_length=1, max_length=100)] | None = None


class Fusion(Entrada):
    con: int


@router.post(
    "/propuestas/habilidades/{propuesta_id}/fusionar",
    summary="Fusionar una habilidad propuesta con una aprobada",
    description=(
        "Para duplicados y errores de dedo («Exel» → «Excel»): quien usaba la propuesta (estudiantes y vacantes) "
        "pasa a la habilidad aprobada `con` (sin duplicarla) y la propuesta se borra. `movidos` dice a cuántos se les "
        "cambió. Si alguna no existe, o `con` no está aprobada: 404. Si la propuesta ya está aprobada: 422."
    ),
    responses=con_ejemplo({"id": 140, "accion": "fusionar", "con": 3, "movidos": 2}, 401, 403, 404, 409, 422),
)
def fusionar(propuesta_id: int, datos: Fusion, admin: UsuarioActual = Depends(administrador_de_scout),
             conexion: Connection = DependenciaDeConexion):
    pendiente = consultas.propuesta_sin_aprobar(conexion, "habilidades", propuesta_id)
    if pendiente is None or consultas.habilidad_aprobada(conexion, datos.con) is None:
        raise no_encontrado()
    if not pendiente:
        raise ErrorDeAPI(422, "regla_de_negocio", "Esa propuesta ya está aprobada.")
    movidos = consultas.fusionar_habilidad(conexion, propuesta_id, datos.con)
    return {"id": propuesta_id, "accion": "fusionar", "con": datos.con, "movidos": movidos}


@router.post(
    "/propuestas/{cual}/{propuesta_id}/{accion}",
    summary="Aprobar o rechazar una propuesta",
    description=(
        "`cual`: `valores` o `habilidades`; `accion`: `aprobar` o `rechazar` (R18).\n\n"
        "- **Aprobar:** desde ahora la ven todos en los catálogos. Con `{\"nombre\": \"…\"}` se corrige el nombre "
        "antes de aprobar (422 `validacion` si ya existe otra con ese nombre).\n"
        "- **Rechazar:** se quita de las empresas, estudiantes o vacantes que la usaban y se borra. "
        "`quitados` dice a cuántos se les quitó.\n\n"
        "Si no existe: 404. Si ya estaba aprobada: 422 `regla_de_negocio`."
    ),
    responses=con_ejemplo({"id": 12, "accion": "rechazar", "quitados": 1}, 401, 403, 404, 409, 422),
)
def resolver_propuesta(cual: Literal["valores", "habilidades"], propuesta_id: int,
                       accion: Literal["aprobar", "rechazar"],
                       datos: Annotated[CorreccionDeNombre | None, Body()] = None,
                       admin: UsuarioActual = Depends(administrador_de_scout),
                       conexion: Connection = DependenciaDeConexion):
    pendiente = consultas.propuesta_sin_aprobar(conexion, cual, propuesta_id)
    if pendiente is None:
        raise no_encontrado()
    if not pendiente:
        raise ErrorDeAPI(422, "regla_de_negocio", "Esa propuesta ya está aprobada.")
    quitados = 0
    if accion == "aprobar":
        nombre = (datos.nombre or "").strip() if datos else ""
        if nombre and not consultas.renombrar_propuesta(conexion, cual, propuesta_id, nombre):
            raise error_de_validacion([CampoConError(
                "nombre", "Ya existe otra con ese nombre: mejor fusiónala con esa.")])
        consultas.aprobar_propuesta(conexion, cual, propuesta_id)
    else:
        quitados = consultas.rechazar_propuesta(conexion, cual, propuesta_id)
    return {"id": propuesta_id, "accion": accion, "quitados": quitados}
