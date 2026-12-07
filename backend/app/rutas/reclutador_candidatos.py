"""El reclutador y los estudiantes (/v1/reclutador/candidatos...): buscar (R14), perfil, CV y guardados.

Un estudiante se puede ver si tiene una postulación en una vacante de la empresa,
o si tiene el perfil visible y el registro terminado y la empresa está verificada.
Si no, el mismo 404 que si no existiera.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import Connection, text

from app.base_de_datos import DependenciaDeConexion
from app.consultas import candidatos as consultas
from app.consultas import descubrir as consultas_descubrir
from app import archivos
from app.errores import ErrorDeAPI, no_encontrado
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.vacante import Modalidad
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import (ReclutadorActual, empresa_verificada, estudiante_para_mi_empresa, reclutador_actual,
                          vacante_de_mi_empresa)

from app.rutas.estudiante import EJEMPLO_YO, datos_del_estudiante
from app.rutas.empresa import ligas_publicas
from app.rutas.reclutador_postulaciones import EJEMPLO_ESTUDIANTE, tarjeta_de_estudiante

router = APIRouter(prefix="/v1/reclutador/candidatos", tags=["reclutador: candidatos"])


@router.get(
    "",
    summary="Buscar estudiantes",
    description=(
        "R14: sólo estudiantes con el perfil visible y el registro terminado, de los más recientes a los más viejos, "
        "por páginas. Filtros: `carrera_id`, `universidad_id`, `habilidad_id`, `ciudad_id`, `modalidad`, "
        "`semestre_minimo` y `buscar` (texto en el nombre, sin importar acentos ni mayúsculas). Pide la empresa "
        "verificada (403 `empresa_en_revision`)."
    ),
    responses=con_ejemplo({"elementos": [EJEMPLO_ESTUDIANTE], "siguiente": None}, 401, 403, 409, 422),
)
def buscar(request: Request, carrera_id: int | None = Query(None, ge=1), universidad_id: int | None = Query(None, ge=1),
           habilidad_id: int | None = Query(None, ge=1), ciudad_id: int | None = Query(None, ge=1),
           modalidad: Modalidad | None = Query(None), semestre_minimo: int | None = Query(None, ge=1, le=14),
           buscar: str | None = Query(None, max_length=100), pedido: PedidoDePagina = Depends(pedido_de_pagina),
           reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    empresa_verificada(reclutador)
    filtros = {"carrera_id": carrera_id, "universidad_id": universidad_id, "habilidad_id": habilidad_id,
               "ciudad_id": ciudad_id, "modalidad": modalidad, "semestre_minimo": semestre_minimo, "buscar": buscar}
    filas = consultas.buscar(conexion, filtros, **pedido.parametros())
    pagina = armar_pagina(filas, pedido, lambda f: f["registro_terminado_en"], lambda f: str(f["id"]))
    liga = ligas_publicas(request)
    return {"elementos": [tarjeta_de_estudiante(f, liga) for f in pagina["elementos"]], "siguiente": pagina["siguiente"]}


@router.get(
    "/guardados",
    summary="Candidatos guardados",
    description="Los estudiantes que guardó la empresa (y que todavía puede ver), del más reciente al más viejo, por páginas.",
    responses=con_ejemplo({"elementos": [{**EJEMPLO_ESTUDIANTE, "guardado_en": "2026-11-30T16:00:00Z",
                                          "guardado_por": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc"}],
                           "siguiente": None}, 401, 403, 409, 422),
)
def guardados(request: Request, pedido: PedidoDePagina = Depends(pedido_de_pagina),
              reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    filas = consultas.guardados(conexion, reclutador.empresa_id, **pedido.parametros())
    pagina = armar_pagina(filas, pedido, lambda f: f["guardado_en"], lambda f: str(f["id"]))
    liga = ligas_publicas(request)
    return {"elementos": [tarjeta_de_estudiante(f, liga) for f in pagina["elementos"]], "siguiente": pagina["siguiente"]}


_PRIVADO = {"perfil_visible", "registro_terminado_en", "sueldo_minimo_deseado", "perfil_completo", "resumen"}

# Lo que la empresa sólo ve cuando el estudiante ya le aplicó (antes: la vista previa del perfil)
_DESPUES_DE_APLICAR = {"promedio": None, "linkedin_url": None, "github_url": None, "portafolio_url": None,
                       "idiomas": [], "proyectos": []}


def _sin_aplicar() -> ErrorDeAPI:
    return ErrorDeAPI(403, "sin_aplicar", "Podrás ver su CV cuando aplique a una de tus vacantes.")


@router.get(
    "/{estudiante_id}",
    summary="Perfil del candidato",
    description=(
        "El perfil del estudiante como lo ve una empresa (sin su sueldo deseado ni sus números privados), sus "
        "postulaciones en vacantes de esta empresa y si está guardado. Mientras no haya aplicado (a esa vacante si "
        "llega `vacante_id`; si no, a ninguna de la empresa) es la vista previa (`perfil_completo_visible: false`): sin promedio, idiomas, proyectos ni ligas "
        "(LinkedIn, GitHub, portafolio); la experiencia, las habilidades y «Sobre mí» sí van. Con `vacante_id` (de esta empresa), trae "
        "además el match con esa vacante. Guarda la vista (`vista_perfil`), salvo que el mismo reclutador ya lo "
        "haya visto en la última hora (G5). Un estudiante que no puede ver: 404."
    ),
    responses=con_ejemplo({**{k: v for k, v in EJEMPLO_YO.items() if k not in _PRIVADO},
                           "postulaciones": [{"id": 12, "vacante_id": 3, "vacante_titulo": "Analista de Datos",
                                              "estado": "aplico", "es_super_like": True, "creada_en": "2026-11-20T16:00:00Z"}],
                           "guardado": False, "match": None}, 401, 403, 404, 409, 422),
)
def perfil(estudiante_id: UUID, request: Request, vacante_id: int | None = Query(None, ge=1),
           reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    estudiante_para_mi_empresa(conexion, reclutador, estudiante_id)
    if vacante_id is not None:
        vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    habilidades_de_la_empresa = set(conexion.execute(
        text("SELECT DISTINCT vh.habilidad_id FROM vacante_habilidad vh JOIN vacante v ON v.id = vh.vacante_id "
             "WHERE v.empresa_id = :e"), {"e": reclutador.empresa_id}).scalars())
    d = datos_del_estudiante(conexion, request, estudiante_id, con_privado=False,
                             de_la_empresa=habilidades_de_la_empresa)
    d["postulaciones"] = consultas.postulaciones_en_empresa(conexion, estudiante_id, reclutador.empresa_id)
    d["guardado"] = consultas.esta_guardado(conexion, reclutador.empresa_id, estudiante_id)
    d["perfil_completo_visible"] = consultas.aplico_en_empresa(conexion, estudiante_id, reclutador.empresa_id, vacante_id)
    if not d["perfil_completo_visible"]:
        d.update(_DESPUES_DE_APLICAR)
    d["match"] = consultas_descubrir.match(conexion, estudiante_id, vacante_id) if vacante_id else None
    consultas.anotar_vista_de_perfil(conexion, estudiante_id, reclutador.empresa_id, reclutador.usuario_id)
    return d


@router.get(
    "/{estudiante_id}/cv",
    summary="CV del candidato",
    description=(
        "G8: una liga temporal (10 minutos) al CV predeterminado, sólo si el estudiante tiene el perfil visible y ya "
        "aplicó (a esa vacante si llega `vacante_id`; si no, a alguna de la empresa). Si no ha aplicado: 403 `sin_aplicar`. Si no tiene el perfil visible, "
        "o no tiene CV, o no lo puede ver: 404 (los CV enviados a sus vacantes están en la postulación)."
    ),
    responses=con_ejemplo({"nombre_archivo": "CV Ana.pdf", "paginas": 1,
                           "liga": {"url": "https://…/object/sign/documentos/…", "caduca_en": "2026-11-30T16:20:00Z"}},
                          401, 403, 404, 409, 503),
)
def cv(estudiante_id: UUID, request: Request, vacante_id: int | None = Query(None, ge=1),
       reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    estudiante_para_mi_empresa(conexion, reclutador, estudiante_id)
    if vacante_id is not None:
        vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    if not consultas.aplico_en_empresa(conexion, estudiante_id, reclutador.empresa_id, vacante_id):
        raise _sin_aplicar()
    if not consultas.perfil_visible(conexion, estudiante_id):
        raise no_encontrado()
    doc = consultas.cv_predeterminado(conexion, estudiante_id)
    if doc is None:
        raise no_encontrado()
    from app.rutas.estudiante_documentos import liga
    return {"nombre_archivo": doc["nombre_archivo"], "paginas": doc["paginas"],
            "liga": liga(archivos.almacen(request), doc["ruta"])}


@router.put(
    "/{estudiante_id}/guardado",
    status_code=204,
    summary="Guardar candidato",
    description="Lo guarda para la empresa (cualquiera del equipo lo ve). Un estudiante que no puede ver: 404. 204.",
    responses=respuestas(401, 403, 404, 409),
)
def guardar(estudiante_id: UUID, reclutador: ReclutadorActual = Depends(reclutador_actual),
            conexion: Connection = DependenciaDeConexion):
    estudiante_para_mi_empresa(conexion, reclutador, estudiante_id)
    consultas.guardar(conexion, reclutador.empresa_id, estudiante_id, reclutador.usuario_id)
    return Response(status_code=204)


@router.delete(
    "/{estudiante_id}/guardado",
    status_code=204,
    summary="Quitar de guardados",
    description="Lo quita de los guardados de la empresa (si no estaba, no cambia nada). 204.",
    responses=respuestas(401, 403, 409),
)
def quitar(estudiante_id: UUID, reclutador: ReclutadorActual = Depends(reclutador_actual),
           conexion: Connection = DependenciaDeConexion):
    consultas.quitar_guardado(conexion, reclutador.empresa_id, estudiante_id)
    return Response(status_code=204)
