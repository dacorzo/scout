"""Catálogos que usan los formularios (/v1/catalogos/...).

Cualquiera con sesión los puede leer, aunque todavía no termine su registro.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import catalogos as consultas
from app.modelos.catalogos import PaginaDeCarreras, PaginaDeCiudades, Valor
from app.modelos.errores import respuestas
from app.paginas import PedidoDePagina, armar_pagina_por_nombre, pedido_de_pagina_por_nombre
from app.sesion import UsuarioActual, UsuarioSinRegistro, quien_llama

router = APIRouter(prefix="/v1/catalogos", tags=["catálogos"])

Buscar = Query(None, max_length=100, description="Texto a buscar, sin importar acentos ni mayúsculas.")


@router.get(
    "/ciudades",
    response_model=PaginaDeCiudades,
    summary="Ciudades",
    description=(
        "Ciudades de México con su estado, en orden alfabético y por páginas. `buscar` encuentra el texto "
        "en el nombre de la ciudad o del estado, sin importar acentos ni mayúsculas (`mexico` encuentra "
        "«Ciudad de México»). Sirve con sesión aunque todavía no se termine el registro."
    ),
    responses=respuestas(401, 422),
)
def ciudades(buscar: str | None = Buscar, pedido: PedidoDePagina = Depends(pedido_de_pagina_por_nombre),
             usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
             conexion: Connection = DependenciaDeConexion):
    filas = consultas.ciudades(conexion, buscar, **pedido.parametros())
    return armar_pagina_por_nombre(filas, pedido)


@router.get(
    "/carreras",
    response_model=PaginaDeCarreras,
    summary="Carreras",
    description=(
        "Licenciaturas, en orden alfabético y por páginas. `buscar` no distingue acentos ni mayúsculas. "
        "Sirve con sesión aunque todavía no se termine el registro."
    ),
    responses=respuestas(401, 422),
)
def carreras(buscar: str | None = Buscar, pedido: PedidoDePagina = Depends(pedido_de_pagina_por_nombre),
             usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
             conexion: Connection = DependenciaDeConexion):
    filas = consultas.carreras(conexion, buscar, **pedido.parametros())
    return armar_pagina_por_nombre(filas, pedido)


@router.get(
    "/valores",
    response_model=list[Valor],
    summary="Valores de empresa",
    description=(
        "Los valores aprobados para «Valores de tu empresa» (paso 3), en orden alfabético. Sin páginas: "
        "son pocos. Los que una empresa agregó con «Otro» no salen aquí hasta que se aprueben."
    ),
    responses={**respuestas(401), 200: {"content": {"application/json": {"example": [
        {"id": 1, "nombre": "Aprendizaje continuo"}, {"id": 4, "nombre": "Innovación"}]}}}},
)
def valores(usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
            conexion: Connection = DependenciaDeConexion):
    return consultas.valores_aprobados(conexion)
