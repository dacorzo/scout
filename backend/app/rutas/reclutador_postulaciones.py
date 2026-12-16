"""El reclutador y el camino de una postulación (/v1/reclutador/...).

Panel, candidatos de una vacante, sugeridos, invitar, una postulación, revisión
de documentos, entrevista, oferta, rechazo y notas. Cualquier reclutador de la
empresa los maneja (R8). Cada id se revisa con `postulacion_de_mi_empresa` (o la
pieza igual para entrevistas, ofertas y notas): si no es de su empresa, el mismo
404 que si no existiera.
"""
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import Connection

from app import estados
from app.base_de_datos import DependenciaDeConexion
from app.consultas import candidatos as consultas_candidatos
from app.consultas import match as consultas_match
from app.consultas import notas as consultas_notas
from app.consultas import postulaciones as consultas
from app.consultas import proceso as consultas_proceso
from app.consultas import vacantes as consultas_vacantes
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.estudiante import TipoDeDocumento
from app.modelos.proceso import (CambiosDeEntrevista, CambiosDeNota, CambiosDeOferta, Invitacion, NuevaEntrevista,
                                 NuevaNota, NuevaOferta, Rechazo, RevisionDeDocumento)
from app.paginas import (PedidoDePagina, armar_pagina, armar_pagina_por_match, decodificar_marca,
                         decodificar_marca_de_match, parametros_por_match, pedido_de_pagina_por_match)
from app.permisos import (ReclutadorActual, empresa_verificada, entrevista_de_mi_empresa, nota_de_mi_empresa,
                          oferta_de_mi_empresa, postulacion_de_mi_empresa, reclutador_actual, vacante_de_mi_empresa)
from app.proceso import NOMBRE_DE_DOCUMENTO, a_la_empresa, al_estudiante, documentos_con_liga, mover
from app.rutas.empresa import ligas_publicas

router = APIRouter(prefix="/v1/reclutador", tags=["reclutador: postulaciones"])

DIAS_PARA_RESPONDER_INVITACION = 7          # R12
_ERR = (401, 403, 404, 409, 422)

EJEMPLO_EN_LISTA = {
    "id": 12, "vacante_id": 3, "estado": "aplico", "etiqueta_reclutador": "Aplicó", "etiqueta_estudiante": "En revisión",
    "origen": "estudiante", "es_super_like": True, "motivo": "Me encanta trabajar con datos",
    "interes_en": "2026-11-20T16:00:00Z", "invitado_en": "2026-11-21T10:00:00Z", "invitacion_vence": "2026-11-28",
    "nota_empresa": None, "aplico_en": "2026-11-22T12:00:00Z", "match_al_postular": 82, "mensaje_rechazo": None,
    "motivo_rechazo": None, "revisada_en": "2026-11-21T09:00:00Z", "invitado_por": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc",
    "creada_en": "2026-11-20T16:00:00Z", "actualizada_en": "2026-11-22T12:00:00Z",
    "estudiante": {"id": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc", "nombre_completo": "Ana García", "foto_url": None,
                   "semestre": 7, "universidad": "ITAM", "carrera": "Ciencia de Datos"},
    "porcentaje_match": 82, "compatibilidad": "alta",
    "match": {"porcentaje_match": 82, "compatibilidad": "alta", "elegible": True, "faltantes": [],
              "puntaje_habilidades": 0.9, "puntaje_preferencias": 0.75, "formula": "2026-12-15"},
}


def _estudiante_en_lista(d: dict, liga) -> dict:
    foto = d.pop("estudiante_foto_ruta")
    d["estudiante"] = {"id": d.pop("estudiante_id"), "nombre_completo": d.pop("estudiante_nombre"),
                       "foto_url": liga(foto) if foto else None, "semestre": d.pop("estudiante_semestre"),
                       "universidad": d.pop("universidad_siglas") or d.pop("universidad_nombre"),
                       "carrera": d.pop("carrera_nombre")}
    d.pop("universidad_nombre", None)
    d.update(estados.etiquetas(d["estado"]))
    d["espera"] = estados.espera(d.pop("dias_en_espera", None))
    if "m_formula" in d:
        consultas_match.en_fila(d)
    return d


def _bloquear_mia(conexion: Connection, reclutador: ReclutadorActual, postulacion_id: int):
    postulacion_de_mi_empresa(conexion, reclutador, postulacion_id)
    p = consultas.bloquear(conexion, postulacion_id)
    if p is None:
        raise no_encontrado()
    return p


def detalle(conexion: Connection, request: Request, postulacion_id: int, reclutador: ReclutadorActual) -> dict:
    d = consultas_proceso.para_reclutador(conexion, postulacion_id, reclutador.empresa_id)
    if d is None:
        raise no_encontrado()
    d["vacante"] = {"id": d["vacante_id"], "titulo": d.pop("vacante_titulo"), "estado": d.pop("vacante_estado")}
    _estudiante_en_lista(d, ligas_publicas(request))
    d["historial"] = consultas.historial(conexion, postulacion_id, con_quien=True)
    d["documentos"] = documentos_con_liga(conexion, request.app.state.almacen, postulacion_id, con_quien=True)
    d["respuestas"] = consultas_proceso.respuestas(conexion, postulacion_id, con_privadas=True)
    d["notas"] = consultas_notas.visibles(conexion, postulacion_id, reclutador.usuario_id)
    d["entrevistas"] = consultas_proceso.entrevistas(conexion, postulacion_id, con_quien=True)
    d["oferta"] = consultas_proceso.oferta_de_postulacion(conexion, postulacion_id, con_quien=True)
    return d


EJEMPLO_DETALLE = {
    **EJEMPLO_EN_LISTA, "invitado_por_nombre": "Ana López",
    "vacante": {"id": 3, "titulo": "Analista de Datos", "estado": "activa"},
    "historial": [{"estado_anterior": None, "estado": "interesado", "mensaje": None, "cambiado_en": "2026-11-20T16:00:00Z",
                   "cambiado_por": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc", "cambiado_por_nombre": "Ana García"}],
    "documentos": [{"tipo": "cv", "nombre": "CV", "nombre_archivo": "CV Ana.pdf", "estado_revision": "pendiente",
                    "revisado_en": None, "revisado_por": None, "revisado_por_nombre": None,
                    "liga": {"url": "https://…/object/sign/documentos/postulaciones/12/cv-….pdf?token=…",
                             "caduca_en": "2026-11-30T16:20:00Z"}}],
    "respuestas": [{"pregunta_id": 21, "orden": 1, "pregunta": "¿Herramienta?", "tipo": "si_no", "privada": False,
                    "texto": None, "si_no": True, "opcion_id": None, "opcion": None}],
    "notas": [{"id": 5, "postulacion_id": 12, "autor_id": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc", "autor_nombre": "Ana López",
               "respuesta_a": None, "texto": "Buena candidata", "compartida_con_equipo": True,
               "creada_en": "2026-11-22T13:00:00Z", "actualizada_en": "2026-11-22T13:00:00Z"}],
    "entrevistas": [], "oferta": None,
}


# --- Panel ---------------------------------------------------------------------------------

@router.get(
    "/panel",
    summary="Panel",
    description=(
        "Los números del Panel (`resumen_empresa` y `respuesta_empresa`), las invitaciones directas usadas este mes "
        "contra el cupo, y tres listas: quienes esperan a la empresa 7 días o más (Mostró interés, Aplicó o "
        "Entrevista ya hecha; los que más llevan primero, con `espera`: días, nivel `atencion` / `urgente` / "
        "`por_cerrar` y cuántos días faltan para que se cierren solos a los 30), entrevistas agendadas de esta semana y vacantes activas que cierran en los "
        "próximos 7 días."
    ),
    responses=con_ejemplo({
        "resumen": {"candidatos_activos": 42, "candidatos_nuevos_semana": 9, "sin_revisar": 6, "esperan_mas_de_7_dias": 2,
                    "vacantes_activas": 4, "entrevistas_semana": 3, "visitas_perfil_semana": 120,
                    "estudiantes_que_la_guardaron": 35, "vistas_vacantes_semana": 410, "estudiantes_contratados": 2,
                    "tasa_respuesta": 90, "dias_tipicos_respuesta": 2},
        "invitaciones": {"usadas": 3, "cupo": 10},
        "esperan_mas_de_7_dias": [{"postulacion_id": 12, "vacante_id": 3, "vacante_titulo": "Analista de Datos",
                                   "estudiante_id": "0b7c…", "estudiante_nombre": "Ana García", "es_super_like": True,
                                   "interes_en": "2026-11-20T16:00:00Z", "estado": "aplico",
                                   "etiqueta_reclutador": "Aplicó", "espera_desde": "2026-11-20T16:00:00Z",
                                   "espera": {"dias": 15, "nivel": "urgente", "cierra_en_dias": 15}}],
        "entrevistas_semana": [], "cierran_pronto": [{"id": 3, "titulo": "Analista de Datos",
                                                     "fecha_limite": "2026-12-03", "dias_restantes": 3}]},
        401, 403, 409),
)
def panel(reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    return {
        "resumen": consultas_candidatos.resumen_empresa(conexion, reclutador.empresa_id),
        "invitaciones": consultas_proceso.invitaciones_del_mes(conexion, reclutador.empresa_id),
        "esperan_mas_de_7_dias": [
            {**f, "etiqueta_reclutador": estados.ETIQUETA_RECLUTADOR[f["estado"]],
             "espera": estados.espera(f.pop("dias_en_espera"))}
            for f in consultas_candidatos.esperan_mas_de_7_dias(conexion, reclutador.empresa_id)],
        "entrevistas_semana": consultas_candidatos.entrevistas_de_la_semana(conexion, reclutador.empresa_id),
        "cierran_pronto": consultas_candidatos.cierran_pronto(conexion, reclutador.empresa_id),
    }


# --- Candidatos de una vacante -----------------------------------------------------------

@router.get(
    "/vacantes/{vacante_id}/postulaciones",
    summary="Candidatos de una vacante",
    description=(
        "Las postulaciones de la vacante (las columnas del Panel), por páginas. Filtros: `estado`, `compatibilidad` "
        "(`alta`, `media`, `baja`) y `super_like`. `orden`: `match` (por omisión) o `reciente`. Cada una trae sus "
        "etiquetas, el estudiante en corto y el match actual: `match` (porcentaje, banda, `elegible`, `faltantes`, "
        "`puntaje_habilidades`, `puntaje_preferencias`, `formula`) y, sueltos, `porcentaje_match` y `compatibilidad` "
        "(`null` sin match; el filtro `baja` también los trae). Quien no cumple un requisito mínimo sale con 0 % y "
        "`faltantes` dice cuál. La marca `siguiente` sólo sirve con el mismo `orden`."
    ),
    responses=con_ejemplo({"elementos": [EJEMPLO_EN_LISTA], "siguiente": None}, *_ERR),
)
def postulaciones_de_vacante(
    vacante_id: int, request: Request,
    estado: Literal[estados.ESTADOS] | None = Query(None),
    compatibilidad: Literal["alta", "media", "baja"] | None = Query(None),
    super_like: bool | None = Query(None), orden: Literal["match", "reciente"] = Query("match"),
    limite: int = Query(20, ge=1, le=100), despues: str | None = Query(None, max_length=300),
    reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion,
):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    filtros = {"estado": estado, "compatibilidad": compatibilidad, "super_like": super_like}
    if orden == "match":
        pedido = PedidoDePagina(limite, decodificar_marca_de_match(despues) if despues else None)
        filas = consultas_proceso.de_vacante(conexion, vacante_id, reclutador.empresa_id, filtros, orden,
                                             **parametros_por_match(pedido))
        pagina = armar_pagina_por_match(filas, pedido, lambda f: f["m_porcentaje_match"] or 0, lambda f: f["creada_en"],
                                        lambda f: f["id"])
    else:
        pedido = PedidoDePagina(limite, decodificar_marca(despues) if despues else None)
        filas = consultas_proceso.de_vacante(conexion, vacante_id, reclutador.empresa_id, filtros, orden,
                                             despues_match=None, **pedido.parametros())
        pagina = armar_pagina(filas, pedido, lambda f: f["creada_en"], lambda f: f["id"])
    liga = ligas_publicas(request)
    return {"elementos": [_estudiante_en_lista(f, liga) for f in pagina["elementos"]], "siguiente": pagina["siguiente"]}


def tarjeta_de_estudiante(f: dict, liga) -> dict:
    d = dict(f)
    foto = d.pop("foto_ruta")
    d["foto_url"] = liga(foto) if foto else None
    d["universidad"] = ({"id": d["universidad_id"], "nombre": d["universidad_nombre"], "siglas": d["universidad_siglas"]}
                        if d["universidad_id"] is not None else None)
    d["carrera"] = {"id": d["carrera_id"], "nombre": d["carrera_nombre"]} if d["carrera_id"] is not None else None
    d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d["ciudad_nombre"], "estado": d["ciudad_estado"]}
                   if d["ciudad_id"] is not None else None)
    for k in ("universidad_id", "universidad_nombre", "universidad_siglas", "carrera_id", "carrera_nombre",
              "ciudad_id", "ciudad_nombre", "ciudad_estado"):
        d.pop(k)
    return d


EJEMPLO_ESTUDIANTE = {"id": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc", "nombre_completo": "Ana García", "foto_url": None,
                      "semestre": 7, "bio": "Datos y café", "registro_terminado_en": "2026-11-01T10:00:00Z",
                      "universidad": {"id": 4, "nombre": "Instituto Tecnológico Autónomo de México", "siglas": "ITAM"},
                      "carrera": {"id": 12, "nombre": "Ciencia de Datos"}, "ciudad": None}


@router.get(
    "/vacantes/{vacante_id}/sugeridos",
    summary="Candidatos sugeridos",
    description=(
        "R13 (la columna «Sugerido» del Panel): estudiantes con perfil visible y registro terminado, sin postulación "
        "en esta vacante y con match de 70 o más, del mejor match al menor, por páginas. Pide la empresa verificada "
        "(403 `empresa_en_revision`)."
    ),
    responses=con_ejemplo({"elementos": [{**EJEMPLO_ESTUDIANTE, "porcentaje_match": 88, "compatibilidad": "alta"}],
                           "siguiente": None}, *_ERR),
)
def sugeridos(vacante_id: int, request: Request, pedido: PedidoDePagina = Depends(pedido_de_pagina_por_match),
              reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    empresa_verificada(reclutador)
    filas = consultas_candidatos.sugeridos(conexion, vacante_id, **parametros_por_match(pedido))
    pagina = armar_pagina_por_match(filas, pedido, lambda f: f["porcentaje_match"], lambda f: f["registro_terminado_en"],
                                    lambda f: str(f["id"]))
    liga = ligas_publicas(request)
    return {"elementos": [tarjeta_de_estudiante(f, liga) for f in pagina["elementos"]], "siguiente": pagina["siguiente"]}


@router.post(
    "/vacantes/{vacante_id}/invitar",
    status_code=201,
    summary="Invitar a aplicar",
    description=(
        "R12. Pide la vacante `activa` y la empresa verificada (403 `empresa_en_revision`).\n\n"
        "- Si el estudiante ya mostró interés en esta vacante, su postulación pasa a `invitado` y **no gasta cupo**.\n"
        "- Si no, es una invitación directa: gasta una del cupo mensual (la 11.ª del mes da 422 `regla_de_negocio`) y el "
        "estudiante tiene que tener el perfil visible y el registro terminado (si no, 404).\n"
        "- Si ya tiene otra postulación en la vacante: 409 `ya_existe`.\n\n"
        "`invitacion_vence`: 7 días si no se manda otra fecha. Al estudiante le llega `invitacion`. Contesta 201 con la "
        "postulación, igual que `GET /postulaciones/{id}`."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "invitado"}, *_ERR, codigo=201),
)
def invitar(vacante_id: int, datos: Invitacion, request: Request,
            reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    empresa_verificada(reclutador)
    vacante = consultas_vacantes.bloquear(conexion, vacante_id, reclutador.empresa_id)
    if vacante["estado"] != "activa":
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo se puede invitar a una vacante activa.")
    hoy = consultas_vacantes.hoy(conexion)
    if vacante["fecha_limite"] is not None and vacante["fecha_limite"] < hoy:
        raise ErrorDeAPI(422, "regla_de_negocio",
                         "La fecha límite ya pasó: la vacante ya no recibe aplicaciones nuevas. Sigue con quienes ya están en proceso.")
    vence = datos.invitacion_vence or hoy + timedelta(days=DIAS_PARA_RESPONDER_INVITACION)
    if vence < hoy:
        raise error_de_validacion([CampoConError("invitacion_vence", "La fecha ya pasó.")])
    from app.consultas import descubrir as consultas_descubrir
    actual = consultas_descubrir.postulacion_en_vacante(conexion, datos.estudiante_id, vacante_id)
    if actual is None:
        if not consultas_proceso.estudiante_invitable(conexion, datos.estudiante_id):
            raise no_encontrado()
        pid = consultas_proceso.invitar_nuevo(conexion, datos.estudiante_id, vacante_id, reclutador.usuario_id, vence)
    elif actual["estado"] == "interesado":
        pid = actual["id"]
        p = consultas.bloquear(conexion, pid)
        mover(conexion, p, "invitado", invitado_por=reclutador.usuario_id, invitado_en=_ahora(conexion),
              invitacion_vence=vence, revisada_en=_ahora(conexion))
    else:
        raise ErrorDeAPI(409, "ya_existe",
                         f"Este estudiante ya tiene una postulación en esta vacante ({estados.ETIQUETA_RECLUTADOR[actual['estado']]}).",
                         [CampoConError("estado", actual["estado"])])
    p = consultas.bloquear(conexion, pid)
    al_estudiante(conexion, p, "invitacion", f"{p['empresa_nombre']} te invitó a aplicar",
                  f"{p['vacante_titulo']} · tienes hasta el {vence.isoformat()}")
    return detalle(conexion, request, pid, reclutador)


def _ahora(conexion: Connection):
    from sqlalchemy import text
    return conexion.execute(text("SELECT now()")).scalar_one()


# --- Una postulación -------------------------------------------------------------------------

@router.get(
    "/postulaciones/{postulacion_id}",
    summary="Una postulación",
    description=(
        "Todo de la postulación: datos, etiquetas, el estudiante en corto, la vacante, el historial (con quién hizo cada "
        "cambio), los documentos enviados con su liga temporal (10 min, G8) y su revisión, **todas** las respuestas "
        "(también las privadas), las notas que puede ver, las entrevistas y la oferta."
    ),
    responses=con_ejemplo(EJEMPLO_DETALLE, 401, 403, 404, 409),
)
def ver(postulacion_id: int, request: Request, reclutador: ReclutadorActual = Depends(reclutador_actual),
        conexion: Connection = DependenciaDeConexion):
    postulacion_de_mi_empresa(conexion, reclutador, postulacion_id)
    return detalle(conexion, request, postulacion_id, reclutador)


@router.post(
    "/postulaciones/{postulacion_id}/revisada",
    summary="Marcar como revisada",
    description="Quita la postulación de «sin revisar» (pone `revisada_en` si estaba vacía). Contesta con la postulación.",
    responses=con_ejemplo(EJEMPLO_DETALLE, 401, 403, 404, 409),
)
def revisada(postulacion_id: int, request: Request, reclutador: ReclutadorActual = Depends(reclutador_actual),
             conexion: Connection = DependenciaDeConexion):
    _bloquear_mia(conexion, reclutador, postulacion_id)
    consultas_proceso.marcar_revisada(conexion, postulacion_id)
    return detalle(conexion, request, postulacion_id, reclutador)


@router.put(
    "/postulaciones/{postulacion_id}/documentos/{tipo}/revision",
    summary="Revisar un documento enviado",
    description=(
        "`{\"estado\": \"aprobado\" | \"requiere_cambios\" | \"pendiente\"}`. Con `requiere_cambios` al estudiante le "
        "llega `cambio_de_estado` («Te piden cambios en un documento»). Si la postulación no tiene ese documento: 404. "
        "Contesta con la postulación."
    ),
    responses=con_ejemplo(EJEMPLO_DETALLE, *_ERR),
)
def revisar_documento(postulacion_id: int, tipo: TipoDeDocumento, datos: RevisionDeDocumento, request: Request,
                      reclutador: ReclutadorActual = Depends(reclutador_actual),
                      conexion: Connection = DependenciaDeConexion):
    p = _bloquear_mia(conexion, reclutador, postulacion_id)
    if consultas_proceso.revisar_documento(conexion, postulacion_id, tipo, datos.estado, reclutador.usuario_id) == 0:
        raise no_encontrado()
    if datos.estado == "requiere_cambios":
        al_estudiante(conexion, p, "cambio_de_estado", "Te piden cambios en un documento",
                      f"{NOMBRE_DE_DOCUMENTO[tipo]} · {p['vacante_titulo']} ({p['empresa_nombre']})")
    return detalle(conexion, request, postulacion_id, reclutador)


# --- Entrevista ----------------------------------------------------------------------------

@router.post(
    "/postulaciones/{postulacion_id}/entrevista",
    status_code=201,
    summary="Pasar a entrevista (mandar la liga para agendar)",
    description=(
        "E5. Crea la entrevista con la liga para agendar (`enlace_agenda`, estado `por_agendar`) o, si ya se sabe, con "
        "la hora (`inicia_en`, estado `agendada`), con `mensaje` y `preparacion` opcionales (los ve el estudiante en "
        "su pantalla de Entrevista), y en la misma transacción pasa la postulación a `entrevista` "
        "(desde `aplico`, o desde `oferta` si se retiró la oferta). Si ya está en `entrevista`, agrega otra entrevista "
        "(otra ronda). Desde otro estado: 422 con el mensaje propio. Al estudiante le llega `entrevista_agendada`. "
        "Contesta 201 con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "entrevista"}, *_ERR, codigo=201),
)
def entrevista(postulacion_id: int, datos: NuevaEntrevista, request: Request,
               reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    p = _bloquear_mia(conexion, reclutador, postulacion_id)
    if p["estado"] != "entrevista":
        estados.revisar_cambio(p["estado"], "entrevista")
    eid = consultas_proceso.crear_entrevista(conexion, postulacion_id, reclutador.usuario_id, datos.model_dump())
    if p["estado"] != "entrevista":
        mover(conexion, p, "entrevista")
    if datos.inicia_en is None:
        al_estudiante(conexion, p, "entrevista_agendada", f"{p['empresa_nombre']} quiere entrevistarte",
                      f"Agenda tu entrevista para {p['vacante_titulo']}.", entrevista_id=eid)
    else:
        al_estudiante(conexion, p, "entrevista_agendada", f"Tu entrevista con {p['empresa_nombre']} quedó agendada",
                      f"{p['vacante_titulo']} · {datos.inicia_en.isoformat()}", entrevista_id=eid)
    return detalle(conexion, request, postulacion_id, reclutador)


@router.get(
    "/mensajes-de-entrevista",
    summary="Mensajes de entrevista para reusar",
    description=(
        "Los últimos 10 mensajes distintos (`mensaje` y `preparacion`) que la empresa ya mandó al pasar a alguien a "
        "entrevista, del más reciente al más viejo, para volver a usarlos."
    ),
    responses=con_ejemplo([{"mensaje": "¡Nos encantó tu perfil! Elige el horario que mejor te quede.",
                            "preparacion": "Repasa la vacante\nConéctate 5 min antes", "usado_en": "2026-12-05T16:00:00Z"}],
                          401, 403, 409),
)
def mensajes_de_entrevista(reclutador: ReclutadorActual = Depends(reclutador_actual),
                           conexion: Connection = DependenciaDeConexion):
    return consultas_proceso.mensajes_de_entrevista(conexion, reclutador.empresa_id)


@router.patch(
    "/entrevistas/{entrevista_id}",
    summary="Cambiar una entrevista",
    description=(
        "Poner o cambiar la hora (`inicia_en`; la entrevista pasa a `agendada` y al estudiante le llega "
        "`entrevista_agendada`), la duración, la modalidad, la liga de la videollamada o la liga para agendar; "
        "`estado: realizada` o `cancelada`. Una cancelada o realizada ya no se cambia (422). Si no es de su empresa: "
        "404. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "entrevista"}, *_ERR),
)
def cambiar_entrevista(entrevista_id: int, datos: CambiosDeEntrevista, request: Request,
                       reclutador: ReclutadorActual = Depends(reclutador_actual),
                       conexion: Connection = DependenciaDeConexion):
    pid = entrevista_de_mi_empresa(conexion, reclutador, entrevista_id)
    p = consultas.bloquear(conexion, pid)
    actual = consultas_proceso.entrevista(conexion, entrevista_id, bloquear_=True)
    cambios = datos.model_dump(exclude_unset=True)
    for campo in ("inicia_en", "duracion_min", "modalidad", "estado"):
        if campo in cambios and cambios[campo] is None:
            raise error_de_validacion([CampoConError(campo, "No puede ir vacío.")])
    if actual["estado"] in ("cancelada", "realizada"):
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta entrevista ya terminó o se canceló: ya no se puede cambiar.")
    if cambios.get("estado") == "realizada" and actual["inicia_en"] is None and "inicia_en" not in cambios:
        raise ErrorDeAPI(422, "regla_de_negocio", "Primero pon la hora de la entrevista.")
    nueva_hora = "inicia_en" in cambios and cambios.get("estado") is None
    if nueva_hora:
        cambios["estado"] = "agendada"
    consultas_proceso.cambiar_entrevista(conexion, entrevista_id, cambios)
    if nueva_hora:
        al_estudiante(conexion, p, "entrevista_agendada", f"Tu entrevista con {p['empresa_nombre']} quedó agendada",
                      f"{p['vacante_titulo']} · {cambios['inicia_en'].isoformat()}", entrevista_id=entrevista_id)
    return detalle(conexion, request, pid, reclutador)


# --- Oferta --------------------------------------------------------------------------------

@router.post(
    "/postulaciones/{postulacion_id}/oferta",
    status_code=201,
    summary="Hacer una oferta",
    description=(
        "Crea la oferta (`pendiente`) y en la misma transacción pasa la postulación de `entrevista` a `oferta`. Desde "
        "otro estado: 422 con el mensaje propio. `responder_antes_de` no puede haber pasado. Al estudiante le llega "
        "`oferta`. Contesta 201 con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "oferta"}, *_ERR, codigo=201),
)
def hacer_oferta(postulacion_id: int, datos: NuevaOferta, request: Request,
                 reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    p = _bloquear_mia(conexion, reclutador, postulacion_id)
    estados.revisar_cambio(p["estado"], "oferta")
    if datos.responder_antes_de < consultas_vacantes.hoy(conexion):
        raise error_de_validacion([CampoConError("responder_antes_de", "La fecha ya pasó.")])
    if consultas_proceso.oferta_de_postulacion(conexion, postulacion_id, con_quien=False) is not None:
        raise ErrorDeAPI(409, "ya_existe", "Esta postulación ya tiene una oferta.")
    consultas_proceso.crear_oferta(conexion, postulacion_id, reclutador.usuario_id, datos.model_dump())
    mover(conexion, p, "oferta")
    al_estudiante(conexion, p, "oferta", f"Recibiste una oferta de {p['empresa_nombre']}",
                  f"{p['vacante_titulo']} · responde antes del {datos.responder_antes_de.isoformat()}")
    return detalle(conexion, request, postulacion_id, reclutador)


def _oferta_pendiente(conexion: Connection, reclutador: ReclutadorActual, oferta_id: int):
    pid = oferta_de_mi_empresa(conexion, reclutador, oferta_id)
    p = consultas.bloquear(conexion, pid)
    o = consultas_proceso.oferta(conexion, oferta_id, bloquear_=True)
    if o["estado"] != "pendiente":
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo se puede cambiar o retirar una oferta pendiente.")
    return p, o


@router.patch(
    "/ofertas/{oferta_id}",
    summary="Cambiar una oferta",
    description=(
        "Sólo mientras está `pendiente` (si no, 422). Cambia sólo lo que llegue; al estudiante le llega `oferta` "
        "(«Actualizaron tu oferta»). Si no es de su empresa: 404. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "oferta"}, *_ERR),
)
def cambiar_oferta(oferta_id: int, datos: CambiosDeOferta, request: Request,
                   reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    p, _ = _oferta_pendiente(conexion, reclutador, oferta_id)
    cambios = datos.model_dump(exclude_unset=True)
    for campo in ("sueldo_mensual", "frecuencia_pago", "fecha_inicio", "duracion_meses", "responder_antes_de"):
        if campo in cambios and cambios[campo] is None:
            raise error_de_validacion([CampoConError(campo, "No puede ir vacío.")])
    if cambios.get("responder_antes_de") is not None and cambios["responder_antes_de"] < consultas_vacantes.hoy(conexion):
        raise error_de_validacion([CampoConError("responder_antes_de", "La fecha ya pasó.")])
    consultas_proceso.cambiar_oferta(conexion, oferta_id, cambios)
    al_estudiante(conexion, p, "oferta", f"{p['empresa_nombre']} actualizó tu oferta", p["vacante_titulo"])
    return detalle(conexion, request, p["id"], reclutador)


@router.delete(
    "/ofertas/{oferta_id}",
    summary="Retirar una oferta",
    description=(
        "R15. Sólo una oferta `pendiente` (si no, 422). Se borra la oferta y la postulación regresa a `entrevista`. "
        "Si no es de su empresa: 404. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "entrevista"}, *_ERR),
)
def retirar_oferta(oferta_id: int, request: Request, reclutador: ReclutadorActual = Depends(reclutador_actual),
                   conexion: Connection = DependenciaDeConexion):
    p, _ = _oferta_pendiente(conexion, reclutador, oferta_id)
    if not consultas_proceso.hay_entrevista_vigente(conexion, p["id"]):
        raise ErrorDeAPI(422, "regla_de_negocio",
                         "La postulación regresaría a Entrevista, pero no tiene ninguna entrevista vigente. "
                         "Primero registra una entrevista.")
    consultas_proceso.borrar_oferta(conexion, oferta_id)
    mover(conexion, p, "entrevista")
    return detalle(conexion, request, p["id"], reclutador)


# --- Rechazo -----------------------------------------------------------------------------

@router.post(
    "/postulaciones/{postulacion_id}/rechazar",
    summary="Rechazar",
    description=(
        "Pasa la postulación a `rechazado` desde `interesado`, `invitado`, `aplico` o `entrevista` (desde otro estado: "
        "422 con el mensaje propio). `motivo` es el que elige el reclutador (el estudiante nunca lo ve); `mensaje` es "
        "el que ve el estudiante (obligatorio). Al estudiante le llega `rechazo` con ese mensaje. Contesta con la "
        "postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "rechazado"}, *_ERR),
)
def rechazar(postulacion_id: int, datos: Rechazo, request: Request,
             reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    p = _bloquear_mia(conexion, reclutador, postulacion_id)
    mover(conexion, p, "rechazado", motivo_rechazo=datos.motivo, mensaje_rechazo=datos.mensaje,
          revisada_en=_ahora(conexion))
    al_estudiante(conexion, p, "rechazo", f"Actualización de {p['empresa_nombre']}",
                  datos.mensaje)
    return detalle(conexion, request, postulacion_id, reclutador)


# --- Notas -------------------------------------------------------------------------------

EJEMPLO_NOTA = EJEMPLO_DETALLE["notas"][0]


@router.get(
    "/postulaciones/{postulacion_id}/notas",
    summary="Notas de una postulación",
    description="Sus notas y las compartidas con el equipo (R16), de la más vieja a la más nueva. El estudiante nunca las ve.",
    responses=con_ejemplo([EJEMPLO_NOTA], 401, 403, 404, 409),
)
def notas(postulacion_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
          conexion: Connection = DependenciaDeConexion):
    postulacion_de_mi_empresa(conexion, reclutador, postulacion_id)
    return consultas_notas.visibles(conexion, postulacion_id, reclutador.usuario_id)


@router.post(
    "/postulaciones/{postulacion_id}/notas",
    status_code=201,
    summary="Escribir una nota",
    description=(
        "`texto` (hasta 2000 caracteres) y `compartida_con_equipo`. Con `respuesta_a`, es una respuesta: la nota a la "
        "que responde tiene que ser de esta postulación y poderla ver (si no, 404), y la respuesta se ve igual que ella "
        "(toma su `compartida_con_equipo`). Contesta 201 con la nota."
    ),
    responses=con_ejemplo(EJEMPLO_NOTA, *_ERR, codigo=201),
)
def escribir_nota(postulacion_id: int, datos: NuevaNota, reclutador: ReclutadorActual = Depends(reclutador_actual),
                  conexion: Connection = DependenciaDeConexion):
    postulacion_de_mi_empresa(conexion, reclutador, postulacion_id)
    compartida = datos.compartida_con_equipo
    if datos.respuesta_a is not None:
        if nota_de_mi_empresa(conexion, reclutador, datos.respuesta_a) != postulacion_id:
            raise no_encontrado()
        compartida = consultas_notas.una(conexion, datos.respuesta_a)["compartida_con_equipo"]
    nid = consultas_notas.crear(conexion, postulacion_id, reclutador.usuario_id, datos.texto, compartida, datos.respuesta_a)
    return consultas_notas.una(conexion, nid)


def _nota_mia(conexion: Connection, reclutador: ReclutadorActual, nota_id: int) -> dict:
    nota_de_mi_empresa(conexion, reclutador, nota_id)
    nota = consultas_notas.una(conexion, nota_id, bloquear_=True)
    if nota["autor_id"] != reclutador.usuario_id:
        raise ErrorDeAPI(403, "solo_el_autor", "Sólo quien escribió la nota la puede cambiar o borrar.")
    return nota


@router.patch(
    "/notas/{nota_id}",
    summary="Cambiar una nota",
    description=(
        "Sólo el autor (403 `solo_el_autor` si es de otro del equipo; 404 si no la puede ver). Cambia `texto` y/o "
        "`compartida_con_equipo`. Una respuesta no cambia sola si se comparte: se ve igual que la nota a la que "
        "responde; al cambiar una nota, sus respuestas cambian con ella. Contesta con la nota."
    ),
    responses=con_ejemplo(EJEMPLO_NOTA, *_ERR),
)
def cambiar_nota(nota_id: int, datos: CambiosDeNota, reclutador: ReclutadorActual = Depends(reclutador_actual),
                 conexion: Connection = DependenciaDeConexion):
    nota = _nota_mia(conexion, reclutador, nota_id)
    cambios = datos.model_dump(exclude_unset=True)
    for campo in ("texto", "compartida_con_equipo"):
        if campo in cambios and cambios[campo] is None:
            raise error_de_validacion([CampoConError(campo, "No puede ir vacío.")])
    if nota["respuesta_a"] is not None and "compartida_con_equipo" in cambios:
        raise ErrorDeAPI(422, "regla_de_negocio", "Una respuesta se ve igual que la nota a la que responde.")
    consultas_notas.cambiar(conexion, nota_id, cambios)
    return consultas_notas.una(conexion, nota_id)


@router.delete(
    "/notas/{nota_id}",
    status_code=204,
    summary="Borrar una nota",
    description="Sólo el autor (403 `solo_el_autor`; 404 si no la puede ver). Se borran también sus respuestas. 204.",
    responses=respuestas(401, 403, 404, 409),
)
def borrar_nota(nota_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
                conexion: Connection = DependenciaDeConexion):
    _nota_mia(conexion, reclutador, nota_id)
    consultas_notas.borrar(conexion, nota_id)
    return Response(status_code=204)
