"""Catálogos que usan los formularios (/v1/catalogos/...).

Cualquiera con sesión los puede leer, aunque todavía no termine su registro.
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import catalogos as consultas
from app.errores import ErrorDeAPI
from app.modelos.catalogos import (Catalogo, Habilidad, HabilidadNueva, HabilidadPropuesta, PaginaDeCarreras, PaginaDeCiudades,
                                   PaginaDeHabilidades, PaginaDeUniversidades, Valor, ValorNuevo, ValorPropuesto)
from app.normalizar import parecidas
from app.modelos.errores import con_ejemplo, respuestas
from app.permisos import ReclutadorActual, reclutador_actual, usuario_registrado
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


@router.get(
    "/universidades",
    response_model=PaginaDeUniversidades,
    summary="Universidades",
    description=(
        "Universidades de México con sus siglas, en orden alfabético y por páginas. `buscar` encuentra el texto "
        "en el nombre o en las siglas (`itam`), sin importar acentos ni mayúsculas."
    ),
    responses=respuestas(401, 422),
)
def universidades(buscar: str | None = Buscar, pedido: PedidoDePagina = Depends(pedido_de_pagina_por_nombre),
                  usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
                  conexion: Connection = DependenciaDeConexion):
    return armar_pagina_por_nombre(consultas.universidades(conexion, buscar, **pedido.parametros()), pedido)


@router.get(
    "/areas-interes",
    response_model=list[Catalogo],
    summary="Áreas de interés",
    description="Las áreas de interés (Datos, Finanzas, Diseño…), en orden alfabético. Sin páginas: son pocas.",
    responses=con_ejemplo([{"id": 1, "nombre": "Consultoría"}, {"id": 2, "nombre": "Datos"}], 401),
)
def areas_interes(usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
                  conexion: Connection = DependenciaDeConexion):
    return consultas.areas_interes(conexion)


@router.get(
    "/idiomas",
    response_model=list[Catalogo],
    summary="Idiomas",
    description="Los idiomas, en orden alfabético. Sin páginas: son pocos.",
    responses=con_ejemplo([{"id": 1, "nombre": "Alemán"}, {"id": 2, "nombre": "Español"}], 401),
)
def idiomas(usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
            conexion: Connection = DependenciaDeConexion):
    return consultas.idiomas(conexion)


@router.get(
    "/habilidades",
    response_model=PaginaDeHabilidades,
    summary="Habilidades",
    description=(
        "Habilidades técnicas y blandas, en orden alfabético y por páginas. `tipo` filtra por `tecnica` o "
        "`blanda`; `buscar` no distingue acentos ni mayúsculas y también busca en las escrituras que ya se "
        "unieron (`eccel` trae Excel). Salen las aprobadas y las que propuso quien "
        "llama (con `aprobada: false`); las que propuso otro no salen hasta que se aprueben."
    ),
    responses=respuestas(401, 422),
)
def habilidades(tipo: Literal["tecnica", "blanda"] | None = Query(None, description="`tecnica` o `blanda`."),
                buscar: str | None = Buscar, pedido: PedidoDePagina = Depends(pedido_de_pagina_por_nombre),
                usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
                conexion: Connection = DependenciaDeConexion):
    filas = consultas.habilidades(conexion, usuario.id, tipo, buscar, **pedido.parametros())
    return armar_pagina_por_nombre(filas, pedido)


def _en_revision(que: str) -> ErrorDeAPI:
    return ErrorDeAPI(409, "ya_existe", f"{que} ya está propuesta por alguien más y la estamos revisando.")


@router.post(
    "/habilidades",
    response_model=HabilidadPropuesta,
    status_code=201,
    summary="Proponer una habilidad",
    description=(
        "Para «Otra» habilidad que no está en la lista. **Usa siempre el `id` que regresa**: puede ser una que ya "
        "existía.\n\n"
        "- Primero se normaliza lo escrito (minúsculas, sin acentos ni espacios de más; `+`, `#` y `.` cuentan: "
        "C, C++ y C# son distintas) y se busca en los nombres del catálogo y en las escrituras que ya se unieron "
        "(«Eccel» → Excel), sin importar si es técnica o blanda. Si aparece, contesta **200** con esa (la aprobada "
        "o la que sigue en revisión) y no crea nada.\n"
        "- Si no aparece, se crea sin aprobar (`aprobada: false`) y contesta **201**: sólo la ve en la búsqueda "
        "quien la propuso hasta que un administrador de Scout la apruebe. Trae `parecidas`: hasta 3 aprobadas con "
        "letras parecidas, para mostrar «¿Quisiste decir…?». Nunca se unen solas: cada hora la IA revisa las "
        "propuestas y une las que son lo mismo escrito distinto."
    ),
    responses=con_ejemplo({"id": 140, "nombre": "Exel avanzado", "tipo": "tecnica", "aprobada": False,
                           "parecidas": [{"id": 12, "nombre": "Excel", "tipo": "tecnica", "aprobada": True}]},
                          401, 409, 422, codigo=201),
)
def proponer_habilidad(datos: HabilidadNueva, response: Response,
                       usuario: UsuarioActual = Depends(usuario_registrado),
                       conexion: Connection = DependenciaDeConexion):
    existente = consultas.habilidad_por_escritura(conexion, datos.nombre)
    if existente is None:
        nueva = consultas.proponer_habilidad(conexion, datos.nombre, datos.tipo, usuario.id)
        if nueva is not None:
            nueva["parecidas"] = parecidas(datos.nombre, consultas.habilidades_aprobadas(conexion))
            return nueva
        existente = consultas.habilidad_por_nombre(conexion, datos.nombre, datos.tipo)
    elif existente["por_equivalencia"]:
        consultas.anotar_union_al_proponer(conexion, datos.nombre, existente["id"])
    response.status_code = 200
    return {**existente, "parecidas": []}


@router.post(
    "/valores",
    response_model=ValorPropuesto,
    status_code=201,
    summary="Proponer un valor de empresa",
    description=(
        "Sólo reclutadores. Para «Otro» valor de empresa. Se crea sin aprobar: sólo lo ve la empresa de quien lo "
        "propuso (en su perfil) hasta que un administrador de Scout lo apruebe; no sale en "
        "`GET /v1/catalogos/valores` hasta entonces. Para ponerlo en la empresa se usa "
        "`PUT /v1/reclutador/empresa/cultura`.\n\n"
        "- Si ya existe aprobado, o lo propuso alguien de la misma empresa: 200 con ese.\n"
        "- Si lo propuso otra empresa y sigue en revisión: 409 `ya_existe`."
    ),
    responses=con_ejemplo({"id": 12, "nombre": "Bienestar", "aprobado": False}, 401, 403, 409, 422, codigo=201),
)
def proponer_valor(datos: ValorNuevo, response: Response,
                   reclutador: ReclutadorActual = Depends(reclutador_actual),
                   conexion: Connection = DependenciaDeConexion):
    existente = consultas.valor_por_nombre(conexion, datos.nombre)
    if existente is None:
        nuevo = consultas.proponer_valor(conexion, datos.nombre, reclutador.usuario_id)
        if nuevo is not None:
            return nuevo
        existente = consultas.valor_por_nombre(conexion, datos.nombre)
    if existente["aprobado"] or existente["empresa_de_quien_lo_propuso"] == reclutador.empresa_id:
        response.status_code = 200
        return existente
    raise _en_revision("Ese valor")
