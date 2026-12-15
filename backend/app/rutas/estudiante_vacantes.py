"""App del estudiante: Descubrir, Ficha de vacante, empresas, guardadas e interés (/v1/estudiante/...).

Descubrir, la Ficha y el interés piden el registro terminado (E2). Una vacante
que el estudiante no puede ver da el mismo 404 que una que no existe.
"""
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import Field
from sqlalchemy import Connection

from app import estados
from app.base_de_datos import DependenciaDeConexion
from app.consultas import descubrir as consultas
from app.consultas import estudiantes as consultas_estudiantes
from app.consultas import match as consultas_match
from app.consultas import notificaciones
from app.consultas import postulaciones as consultas_postulaciones
from app.consultas import vacantes as consultas_vacantes
from app.errores import CampoConError, ErrorDeAPI, no_encontrado
from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.tipos import Texto
from app.modelos.vacante import Modalidad, TipoDePuesto
from app.paginas import (PedidoDePagina, armar_pagina_por_match, parametros_por_match, pedido_de_pagina_por_match)
from app.permisos import EstudianteActual, estudiante_actual, estudiante_con_registro_terminado
from app.rutas.empresa import ligas_publicas
from app.rutas.vacantes import armar_vacante

router = APIRouter(prefix="/v1/estudiante", tags=["estudiante: vacantes y empresas"])

SEGUNDOS_PARA_DESHACER = 10            # G6

EJEMPLO_TARJETA = {
    "id": 3, "titulo": "Analista de Datos", "departamento": "Ingeniería de Datos", "area_interes_id": 2,
    "modalidad": "hibrido", "tipo": "practicas_profesionales",
    "ciudad": {"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"}, "horas_por_semana": 30,
    "sueldo_minimo": "12000.00", "sueldo_maximo": "15000.00", "sueldo_visible": True, "moneda": "MXN",
    "fecha_limite": "2026-12-20", "publicada_en": "2026-11-29T10:00:00Z", "estado": "activa",
    "empresa": {"id": 1, "nombre": "Nopal Analytics", "logo_url": "https://…/fotos/empresas/1/logo/….png"},
    "porcentaje_match": 82, "compatibilidad": "alta",
    "match": {"porcentaje_match": 82, "compatibilidad": "alta", "elegible": True, "faltantes": [],
              "puntaje_habilidades": 0.9, "puntaje_preferencias": 0.75, "formula": "2026-12-15"},
}
EJEMPLO_POSTULACION = {
    "id": 12, "vacante_id": 3, "estado": "interesado", "etiqueta_reclutador": "Mostró interés",
    "etiqueta_estudiante": "Enviada", "origen": "estudiante", "es_super_like": True,
    "motivo": "Me encanta trabajar con datos", "interes_en": "2026-11-30T16:00:00Z", "invitado_en": None,
    "invitacion_vence": None, "nota_empresa": None, "aplico_en": None, "match_al_postular": None,
    "mensaje_rechazo": None, "creada_en": "2026-11-30T16:00:00Z", "actualizada_en": "2026-11-30T16:00:00Z",
}


def tarjeta(fila: dict, liga) -> dict:
    d = dict(fila)
    d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d["ciudad_nombre"], "estado": d["ciudad_estado"]}
                   if d["ciudad_id"] is not None else None)
    logo = d.pop("empresa_logo_ruta")
    d["empresa"] = {"id": d.pop("empresa_id"), "nombre": d.pop("empresa_nombre"), "logo_url": liga(logo) if logo else None}
    for k in ("ciudad_id", "ciudad_nombre", "ciudad_estado"):
        d.pop(k)
    return consultas_match.en_fila(d)


def postulacion_para_estudiante(fila: dict | None) -> dict | None:
    return {**fila, **estados.etiquetas(fila["estado"])} if fila else None


# --- Descubrir ---------------------------------------------------------------------------

@router.get(
    "/descubrir",
    summary="Descubrir",
    description=(
        "Las vacantes para el estudiante (E2): activas, con fecha límite vacía o de hoy en adelante, de empresas "
        "verificadas, sin postulación suya, sin X y en las que cumple los requisitos mínimos (una vacante con "
        "`elegible = false` no sale, en vez de salir con 0 %). Ordenadas por match (sin match cuenta como 0) y luego "
        "por la más reciente, por páginas. Cada una trae `match` (porcentaje, banda y las dos partes) y, como antes, "
        "`porcentaje_match` y `compatibilidad` (`null` si no hay con qué calcularlo). "
        "Filtros opcionales: `modalidad`, `tipo`, `ciudad_id`, `area_interes_id`. El sueldo sólo viene si la "
        "empresa lo hace visible. Sin registro terminado: 409 `registro_incompleto`."
    ),
    responses=con_ejemplo({"elementos": [EJEMPLO_TARJETA], "siguiente": None}, 401, 403, 409, 422),
)
def descubrir(request: Request, modalidad: Modalidad | None = Query(None), tipo: TipoDePuesto | None = Query(None),
              ciudad_id: int | None = Query(None, ge=1), area_interes_id: int | None = Query(None, ge=1),
              pedido: PedidoDePagina = Depends(pedido_de_pagina_por_match),
              estudiante: EstudianteActual = Depends(estudiante_con_registro_terminado),
              conexion: Connection = DependenciaDeConexion):
    filtros = {"modalidad": modalidad, "tipo": tipo, "ciudad_id": ciudad_id, "area_interes_id": area_interes_id}
    filas = consultas.descubrir(conexion, estudiante.usuario_id, filtros, **parametros_por_match(pedido))
    pagina = armar_pagina_por_match(filas, pedido, lambda f: f["m_porcentaje_match"] or 0, lambda f: f["publicada_en"],
                                    lambda f: f["id"])
    liga = ligas_publicas(request)
    return {"elementos": [tarjeta(f, liga) for f in pagina["elementos"]], "siguiente": pagina["siguiente"]}


def _visible(conexion: Connection, estudiante: EstudianteActual, vacante_id: int):
    fila = consultas.vacante_visible(conexion, estudiante.usuario_id, vacante_id)
    if fila is None:
        raise no_encontrado()
    return fila


@router.post(
    "/vacantes/{vacante_id}/vista",
    status_code=204,
    summary="Abrió la vacante",
    description=(
        "Guarda que el estudiante abrió la vacante (para «Visualizaciones» y la tasa de interés). Si ya la abrió en "
        "la última hora, no se vuelve a guardar (G5). Contesta 204. Una vacante que no puede ver: 404."
    ),
    responses=respuestas(401, 403, 404, 409),
)
def vista(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
          conexion: Connection = DependenciaDeConexion):
    _visible(conexion, estudiante, vacante_id)
    consultas.anotar_vista_de_vacante(conexion, estudiante.usuario_id, vacante_id)
    return Response(status_code=204)


@router.put(
    "/vacantes/{vacante_id}/descartada",
    status_code=204,
    summary="X en Descubrir",
    description=(
        "La vacante ya no sale en Descubrir. Si ya tiene una postulación en ella: 409 `ya_existe`. Una vacante que no "
        "puede ver: 404. Contesta 204 (hacerlo dos veces no cambia nada)."
    ),
    responses=respuestas(401, 403, 404, 409),
)
def descartar(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_con_registro_terminado),
              conexion: Connection = DependenciaDeConexion):
    fila = _visible(conexion, estudiante, vacante_id)
    if fila["con_postulacion"]:
        raise ErrorDeAPI(409, "ya_existe", "Ya tienes una postulación en esta vacante.")
    consultas.descartar(conexion, estudiante.usuario_id, vacante_id)
    return Response(status_code=204)


def _ya_no_se_puede_deshacer() -> ErrorDeAPI:
    return ErrorDeAPI(422, "regla_de_negocio", "Ya no se puede deshacer.")


@router.delete(
    "/vacantes/{vacante_id}/descartada",
    status_code=204,
    summary="Deshacer la X",
    description=(
        "«Deshacer» (G6): sólo dentro de los 10 segundos siguientes a la X. Después: 422 `regla_de_negocio`, «Ya no "
        "se puede deshacer.». Si no la había descartado: 404. Contesta 204."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def deshacer_descarte(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                      conexion: Connection = DependenciaDeConexion):
    hace = consultas.descartada_hace(conexion, estudiante.usuario_id, vacante_id)
    if hace is None:
        raise no_encontrado()
    if hace > SEGUNDOS_PARA_DESHACER:
        raise _ya_no_se_puede_deshacer()
    consultas.quitar_descarte(conexion, estudiante.usuario_id, vacante_id)
    return Response(status_code=204)


class Interes(Entrada):
    super_like: bool = False
    motivo: Texto(largos.POSTULACION_MOTIVO) | None = None

    model_config = {"json_schema_extra": {"examples": [{"super_like": True, "motivo": "Me encanta trabajar con datos"}]}}


@router.put(
    "/vacantes/{vacante_id}/interes",
    status_code=201,
    summary="Me interesa (corazón o estrella)",
    description=(
        "E3. Corazón: `{\"super_like\": false}`; estrella (prioridad): `{\"super_like\": true}`. Crea la postulación "
        "en `interesado` y contesta 201 con ella. `motivo` es «¿Por qué te interesa esta vacante?».\n\n"
        "- Un corazón se puede volver estrella mientras siga en `interesado` (contesta 200). Desde ese momento cuenta "
        "como prioridad de la semana.\n"
        "- Máximo 5 estrellas en 7 días: la sexta da 422 `regla_de_negocio`, «Ya usaste tus 5 prioridades de esta semana.».\n"
        "- Si ya tiene una postulación que no está en `interesado`: 409 `ya_existe`; `campos` trae su estado.\n"
        "- Con estrella, a todos los reclutadores de la empresa les llega `super_like`.\n"
        "- Una vacante que no puede ver o que ya no está activa: 404."
    ),
    responses=con_ejemplo(EJEMPLO_POSTULACION, 401, 403, 404, 409, 422, codigo=201),
)
def interes(vacante_id: int, datos: Interes, response: Response,
            estudiante: EstudianteActual = Depends(estudiante_con_registro_terminado),
            conexion: Connection = DependenciaDeConexion):
    fila = _visible(conexion, estudiante, vacante_id)
    actual = consultas.postulacion_en_vacante(conexion, estudiante.usuario_id, vacante_id)
    nueva_estrella = False
    if actual is None:
        if not fila["a_la_vista"]:
            raise no_encontrado()
        pid = consultas.crear_interes(conexion, estudiante.usuario_id, vacante_id, datos.super_like, datos.motivo)
        nueva_estrella = datos.super_like
        consultas.quitar_descarte(conexion, estudiante.usuario_id, vacante_id)
    else:
        if actual["estado"] != "interesado":
            raise ErrorDeAPI(409, "ya_existe",
                             f"Ya tienes una postulación en esta vacante ({estados.ETIQUETA_ESTUDIANTE[actual['estado']]}).",
                             [CampoConError("estado", actual["estado"])])
        pid = actual["id"]
        response.status_code = 200
        if datos.super_like and not actual["es_super_like"]:
            consultas.volver_estrella(conexion, pid, datos.motivo)
            nueva_estrella = True
        elif datos.motivo is not None:
            consultas.cambiar_motivo(conexion, pid, datos.motivo)
    if nueva_estrella:
        p = consultas_postulaciones.bloquear(conexion, pid)
        notificaciones.a_reclutadores(
            conexion, p["empresa_id"], "super_like", f"{p['estudiante_nombre']} marcó tu vacante como prioridad",
            p["vacante_titulo"], vacante_id=vacante_id, postulacion_id=pid)
    return postulacion_para_estudiante(consultas_postulaciones.del_estudiante(conexion, estudiante.usuario_id, pid))


@router.delete(
    "/vacantes/{vacante_id}/interes",
    status_code=204,
    summary="Deshacer el corazón o la estrella",
    description=(
        "«Deshacer» (G6): borra la postulación en `interesado` sólo dentro de los 10 segundos siguientes. Después, o "
        "si ya no está en `interesado`: 422 `regla_de_negocio`, «Ya no se puede deshacer.». Sin postulación: 404. 204."
    ),
    responses=respuestas(401, 403, 404, 409, 422),
)
def deshacer_interes(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                     conexion: Connection = DependenciaDeConexion):
    actual = consultas.postulacion_en_vacante(conexion, estudiante.usuario_id, vacante_id)
    if actual is None:
        raise no_encontrado()
    if (actual["estado"] != "interesado" or actual["origen"] != "estudiante"
            or actual["segundos_desde_interes"] is None or actual["segundos_desde_interes"] > SEGUNDOS_PARA_DESHACER):
        raise _ya_no_se_puede_deshacer()
    consultas.borrar_interes(conexion, estudiante.usuario_id, actual["id"])
    return Response(status_code=204)


# --- Ficha de vacante ---------------------------------------------------------------------

EJEMPLO_FICHA = {
    **{k: v for k, v in EJEMPLO_TARJETA.items() if k not in ("porcentaje_match", "compatibilidad", "match")},
    "candidato_ideal": "Alguien curioso…", "semestre_minimo": 6, "descripcion": "Vas a construir tableros…",
    "cultura": "Equipo pequeño…", "duracion_meses": 6, "fecha_inicio": "2027-01-11", "colonia": "Roma Norte",
    "area_interes": {"id": 2, "nombre": "Datos"},
    "empresa": {"id": 1, "nombre": "Nopal Analytics", "logo_url": None, "industria": "Tecnología", "tamano": "20–50",
                "verificada": True},
    "carreras": [], "universidades": [], "responsabilidades": ["Construir tableros"], "beneficios": ["Mentora"],
    "habilidades": [{"id": 1, "nombre": "Python", "tipo": "tecnica", "peso": "necesaria", "orden": 1, "la_tengo": True}],
    "habilidades_que_tengo": [{"id": 1, "nombre": "Python"}], "habilidades_que_me_faltan": [],
    "preguntas": [{"id": 9, "orden": 1, "texto": "¿Herramienta?", "tipo": "si_no", "privada": False,
                   "obligatoria": True, "opciones": []}],
    "documentos_requeridos": ["cv", "kardex"],
    "match": {"porcentaje_match": 82, "compatibilidad": "alta", "elegible": True, "faltantes": [],
              "puntaje_habilidades": 0.9, "puntaje_preferencias": 0.75, "formula": "2026-12-15",
              "necesarias_tiene": 2, "necesarias": 2, "suman_tiene": 0, "suman": 1},
    "guardada": False, "postulacion": None,
}


@router.get(
    "/vacantes/{vacante_id}",
    summary="Ficha de vacante",
    description=(
        "La vacante si está a la vista (activa, no vencida, de empresa verificada) o si tiene una postulación suya; si "
        "no, 404. Trae el match detallado (porcentaje, banda, `elegible`, `faltantes`, `puntaje_habilidades`, "
        "`puntaje_preferencias`, `formula`; `null` si la vacante ya no está a la vista), las habilidades que tiene y las que le faltan, las preguntas **no "
        "privadas** (G3), los documentos que pide, si la guardó y su postulación (o `null`). El sueldo sólo si la "
        "empresa lo hace visible. Pide registro terminado (409 `registro_incompleto`)."
    ),
    responses=con_ejemplo(EJEMPLO_FICHA, 401, 403, 404, 409),
)
def ficha(vacante_id: int, request: Request,
          estudiante: EstudianteActual = Depends(estudiante_con_registro_terminado),
          conexion: Connection = DependenciaDeConexion):
    visible = _visible(conexion, estudiante, vacante_id)
    d = armar_vacante(conexion, consultas_vacantes.detalle(conexion, vacante_id), con_privadas=False)
    for k in ("creada_por", "creada_en", "cerrada_en", "empresa_id"):
        d.pop(k, None)
    if not d["sueldo_visible"]:
        d["sueldo_minimo"] = d["sueldo_maximo"] = None
    tengo = consultas.ids_de_habilidades(conexion, estudiante.usuario_id)
    for h in d["habilidades"]:
        h["la_tengo"] = h["id"] in tengo
    d["habilidades_que_tengo"] = [{"id": h["id"], "nombre": h["nombre"]} for h in d["habilidades"] if h["la_tengo"]]
    d["habilidades_que_me_faltan"] = [{"id": h["id"], "nombre": h["nombre"]} for h in d["habilidades"] if not h["la_tengo"]]
    empresa = consultas.empresa_de_la_vacante(conexion, vacante_id)
    logo = empresa.pop("logo_ruta")
    empresa["logo_url"] = ligas_publicas(request)(logo) if logo else None
    d["empresa"] = empresa
    # Una vacante cerrada o vencida (la ve por su postulación) ya no se califica
    d["match"] = consultas.match(conexion, estudiante.usuario_id, vacante_id) if visible["a_la_vista"] else None
    d["guardada"] = consultas.vacante_guardada(conexion, estudiante.usuario_id, vacante_id)
    d["postulacion"] = postulacion_para_estudiante(
        consultas_postulaciones.del_estudiante(conexion, estudiante.usuario_id, vacante_id=vacante_id))
    return d


@router.put(
    "/vacantes/{vacante_id}/guardada",
    status_code=204,
    summary="Guardar vacante",
    description="La guarda (sale en Guardadas). Hacerlo dos veces no cambia nada. Una vacante que no puede ver: 404. 204.",
    responses=respuestas(401, 403, 404, 409),
)
def guardar_vacante(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                    conexion: Connection = DependenciaDeConexion):
    _visible(conexion, estudiante, vacante_id)
    consultas.guardar_vacante(conexion, estudiante.usuario_id, vacante_id)
    return Response(status_code=204)


@router.delete(
    "/vacantes/{vacante_id}/guardada",
    status_code=204,
    summary="Quitar de guardadas",
    description="La quita de Guardadas (si no estaba, no cambia nada). 204.",
    responses=respuestas(401, 403, 409),
)
def quitar_vacante(vacante_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                   conexion: Connection = DependenciaDeConexion):
    consultas.quitar_vacante_guardada(conexion, estudiante.usuario_id, vacante_id)
    return Response(status_code=204)


@router.get(
    "/guardadas",
    summary="Guardadas",
    description=(
        "Las vacantes que guardó y que todavía puede ver (`vacantes`, con `guardada_en`), sus prioridades (super likes "
        "que siguen en `interesado`, con `postulacion_id`) y cuántas prioridades le quedan esta semana."
    ),
    responses=con_ejemplo({"vacantes": [{**EJEMPLO_TARJETA, "guardada_en": "2026-11-30T16:00:00Z"}],
                           "prioridades": [{**EJEMPLO_TARJETA, "postulacion_id": 12, "interes_en": "2026-11-30T16:00:00Z"}],
                           "prioridades_disponibles": 4}, 401, 403, 409),
)
def guardadas(request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
              conexion: Connection = DependenciaDeConexion):
    liga = ligas_publicas(request)
    return {"vacantes": [tarjeta(f, liga) for f in consultas.guardadas(conexion, estudiante.usuario_id)],
            "prioridades": [tarjeta(f, liga) for f in consultas.prioridades(conexion, estudiante.usuario_id)],
            "prioridades_disponibles": consultas_estudiantes.resumen(conexion, estudiante.usuario_id)["prioridades_disponibles"]}


@router.get(
    "/descartadas",
    summary="Descartadas",
    description=(
        "Las vacantes a las que les dio X en Descubrir y que siguen a la vista (activas, no vencidas, de empresa "
        "verificada), con `descartada_en`, de la más reciente a la más vieja."
    ),
    responses=con_ejemplo([{**EJEMPLO_TARJETA, "descartada_en": "2026-11-30T16:00:00Z"}], 401, 403, 409),
)
def descartadas(request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
                conexion: Connection = DependenciaDeConexion):
    liga = ligas_publicas(request)
    return [tarjeta(f, liga) for f in consultas.descartadas(conexion, estudiante.usuario_id)]


# --- Empresas ---------------------------------------------------------------------------

EJEMPLO_EMPRESA = {
    "id": 1, "nombre": "Nopal Analytics", "logo_url": None, "portada_url": None, "industria": "Tecnología",
    "tamano": "20–50 personas", "ciudad": {"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"},
    "colonia": "Roma Norte", "anio_fundacion": 2019, "descripcion": "…", "como_es_trabajar": "…",
    "sitio_web": "nopal.mx", "linkedin_url": None, "instagram": None, "correo_contacto": None,
    "valores": [{"id": 4, "nombre": "Innovación"}], "carreras": [{"id": 12, "nombre": "Ciencia de Datos"}],
    "beneficios": ["Horario flexible"], "fotos": [],
    "respuesta_empresa": {"tasa_respuesta": 90, "dias_tipicos_respuesta": 2},
    "vacantes": [EJEMPLO_TARJETA], "guardada": False,
}


@router.get(
    "/empresas/{empresa_id}",
    summary="Perfil de empresa",
    description=(
        "El perfil público de una empresa verificada (las demás: 404): sus datos, valores aprobados, carreras, "
        "beneficios, fotos, «Así te ven los estudiantes» (`respuesta_empresa`), sus vacantes a la vista y si la "
        "guardó. Guarda la visita (`empresa_vista`), salvo que ya la haya visto en la última hora (G5)."
    ),
    responses=con_ejemplo(EJEMPLO_EMPRESA, 401, 403, 404, 409),
)
def empresa(empresa_id: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
            conexion: Connection = DependenciaDeConexion):
    from app.consultas import empresas as consultas_empresas
    fila = consultas.empresa_publica(conexion, empresa_id)
    if fila is None:
        raise no_encontrado()
    liga = ligas_publicas(request)
    d = dict(fila)
    d["logo_url"] = liga(d.pop("logo_ruta")) if fila["logo_ruta"] else d.pop("logo_ruta")
    d["portada_url"] = liga(d.pop("portada_ruta")) if fila["portada_ruta"] else d.pop("portada_ruta")
    d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d["ciudad_nombre"], "estado": d["ciudad_estado"]}
                   if d["ciudad_id"] is not None else None)
    for k in ("ciudad_id", "ciudad_nombre", "ciudad_estado"):
        d.pop(k)
    d["respuesta_empresa"] = {"tasa_respuesta": d.pop("tasa_respuesta"),
                              "dias_tipicos_respuesta": d.pop("dias_tipicos_respuesta")}
    d["valores"] = consultas.valores_aprobados_de_empresa(conexion, empresa_id)
    d["carreras"] = consultas_empresas.carreras(conexion, empresa_id)
    d["beneficios"] = consultas_empresas.beneficios(conexion, empresa_id)
    d["fotos"] = [{"orden": f["orden"], "url": liga(f["ruta"]), "pie": f["pie"]}
                  for f in consultas.fotos_de_empresa(conexion, empresa_id)]
    d["vacantes"] = [tarjeta(f, liga) for f in consultas.vacantes_activas_de_empresa(conexion, estudiante.usuario_id, empresa_id)]
    d["guardada"] = consultas.empresa_guardada(conexion, estudiante.usuario_id, empresa_id)
    consultas.anotar_vista_de_empresa(conexion, estudiante.usuario_id, empresa_id)
    return d


@router.put(
    "/empresas/{empresa_id}/guardada",
    status_code=204,
    summary="Guardar empresa",
    description="La guarda («Estudiantes que guardaron tu empresa»). Una empresa no verificada o que no existe: 404. 204.",
    responses=respuestas(401, 403, 404, 409),
)
def guardar_empresa(empresa_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                    conexion: Connection = DependenciaDeConexion):
    if not consultas.existe_empresa_verificada(conexion, empresa_id):
        raise no_encontrado()
    consultas.guardar_empresa(conexion, estudiante.usuario_id, empresa_id)
    return Response(status_code=204)


@router.delete(
    "/empresas/{empresa_id}/guardada",
    status_code=204,
    summary="Quitar empresa de guardadas",
    description="La quita (si no estaba, no cambia nada). 204.",
    responses=respuestas(401, 403, 409),
)
def quitar_empresa(empresa_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                   conexion: Connection = DependenciaDeConexion):
    consultas.quitar_empresa_guardada(conexion, estudiante.usuario_id, empresa_id)
    return Response(status_code=204)
