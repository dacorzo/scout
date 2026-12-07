"""La IA que une catálogos, para el administrador de Scout (/v1/admin/ia/...): costo por día, uniones y deshacer."""
from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import costos_ia as consultas
from app.consultas import unir
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.ia import CostosDeIA, PaginaDeUniones, UnionDeshecha
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import administrador_de_scout
from app.sesion import UsuarioActual

router = APIRouter(prefix="/v1/admin/ia", tags=["administración de Scout"])

MAXIMO_DE_DIAS = 92


@router.get(
    "/costos",
    response_model=CostosDeIA,
    summary="Costo de la IA por día",
    description=(
        "Una fila por día, con la fecha de la Ciudad de México: llamadas a la IA, tokens de entrada, de salida, "
        "leídos de la caché y escritos en la caché, dólares, términos revisados, uniones y llamadas con error. "
        "Los días sin llamadas salen en cero. Trae también el total del periodo.\n\n"
        "`desde` y `hasta` (AAAA-MM-DD, incluidos): por omisión, los últimos 30 días hasta hoy. Máximo 92 días; "
        "si `desde` es posterior a `hasta` o el periodo es más largo: 422 `validacion`."
    ),
    responses=con_ejemplo({"desde": "2026-12-06", "hasta": "2026-12-07", "dias": [
        {"dia": "2026-12-06", "llamadas": 0, "tokens_entrada": 0, "tokens_salida": 0, "tokens_cache_lectura": 0,
         "tokens_cache_escritura": 0, "costo_usd": "0", "terminos_revisados": 0, "uniones": 0, "errores": 0},
        {"dia": "2026-12-07", "llamadas": 2, "tokens_entrada": 5210, "tokens_salida": 340,
         "tokens_cache_lectura": 1800, "tokens_cache_escritura": 1800, "costo_usd": "0.000937",
         "terminos_revisados": 4, "uniones": 3, "errores": 0}],
        "total": {"llamadas": 2, "tokens_entrada": 5210, "tokens_salida": 340, "tokens_cache_lectura": 1800,
                  "tokens_cache_escritura": 1800, "costo_usd": "0.000937", "terminos_revisados": 4, "uniones": 3,
                  "errores": 0}}, 401, 403, 409, 422),
)
def costos(desde: date | None = Query(None, description="Primer día (AAAA-MM-DD)."),
           hasta: date | None = Query(None, description="Último día (AAAA-MM-DD)."),
           admin: UsuarioActual = Depends(administrador_de_scout),
           conexion: Connection = DependenciaDeConexion):
    hasta = hasta or consultas.hoy_en_mexico(conexion)
    desde = desde or hasta - timedelta(days=29)
    if desde > hasta:
        raise error_de_validacion([CampoConError("desde", "Tiene que ser antes de «hasta».")])
    if (hasta - desde).days + 1 > MAXIMO_DE_DIAS:
        raise error_de_validacion([CampoConError("desde", f"El periodo puede ser de {MAXIMO_DE_DIAS} días como máximo.")])
    dias = consultas.costos_por_dia(conexion, desde, hasta)
    return {"desde": desde, "hasta": hasta, "dias": dias, "total": consultas.total(dias)}


@router.get(
    "/uniones",
    response_model=PaginaDeUniones,
    summary="Uniones hechas",
    description=(
        "Qué se unió con qué, de la más nueva a la más vieja y por páginas: el catálogo (`habilidad` o `carrera`), "
        "la que desapareció (`b_id`, `b_nombre`), la que quedó (`a_id`, `a_nombre`), cuándo y por qué capa: "
        "`al_proponer` (la escritura ya era conocida; no se movió nada), `ia` (la tarea de cada hora) o "
        "`revision_inicial`. `deshecha_en` dice si alguien la deshizo."
    ),
    responses=respuestas(401, 403, 409, 422),
)
def uniones(pedido: PedidoDePagina = Depends(pedido_de_pagina),
            admin: UsuarioActual = Depends(administrador_de_scout),
            conexion: Connection = DependenciaDeConexion):
    filas = consultas.uniones(conexion, **pedido.parametros())
    return armar_pagina(filas, pedido, lambda f: f["unida_en"], lambda f: f["id"])


@router.post(
    "/uniones/{union_id}/deshacer",
    response_model=UnionDeshecha,
    summary="Deshacer una unión",
    description=(
        "Vuelve a crear la que desapareció (B) con su mismo número, nombre y estado; le regresa lo que se movió "
        "(estudiantes, vacantes y empresas, con sus niveles, pesos y orden de antes) y borra su equivalencia. La "
        "unión queda marcada como deshecha y la IA no la vuelve a hacer sola.\n\n"
        "Si no existe: 404. Si ya se deshizo, se resolvió al proponer o algo cambió desde entonces y no se puede "
        "regresar limpio: 422 `regla_de_negocio`, con el motivo."
    ),
    responses=con_ejemplo({"id": 7, "catalogo": "habilidad", "b_id": 141, "a_id": 3}, 401, 403, 404, 409, 422),
)
def deshacer(union_id: int, admin: UsuarioActual = Depends(administrador_de_scout),
             conexion: Connection = DependenciaDeConexion):
    try:
        return unir.deshacer(conexion, union_id, admin.id)
    except LookupError:
        raise no_encontrado() from None
    except unir.NoSePuedeDeshacer as e:
        raise ErrorDeAPI(422, "regla_de_negocio", f"No se puede deshacer: {e}") from None
