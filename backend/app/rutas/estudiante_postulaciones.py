"""El estudiante y sus postulaciones (/v1/estudiante/...): Inicio, Postulaciones, aplicar,
declinar, retirarse, agendar la entrevista y responder la oferta.

Una postulación de otro estudiante da el mismo 404 que una que no existe. El
estudiante nunca ve las notas, `motivo_rechazo`, quién de la empresa hizo cada
cosa ni las respuestas de otros.
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import Connection

from app import archivos, estados
from app.base_de_datos import DependenciaDeConexion, DependenciaDeTransaccion, Transaccion
from app.consultas import estudiantes as consultas_estudiantes
from app.consultas import match as consultas_match
from app.consultas import notificaciones as consultas_notificaciones
from app.consultas import postulaciones as consultas
from app.consultas import proceso as consultas_proceso
from app.consultas import vacantes as consultas_vacantes
from app.errores import CampoConError, ErrorDeAPI, no_encontrado
from app.modelos.errores import con_ejemplo
from app.modelos.proceso import Agendar, Aplicacion
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import EstudianteActual, estudiante_actual
from app.proceso import NOMBRE_DE_DOCUMENTO, a_la_empresa, al_estudiante, documentos_con_liga, mover
from app.rutas.empresa import ligas_publicas
from app.registro import registro
from app.rutas.estudiante_vacantes import EJEMPLO_POSTULACION, postulacion_para_estudiante
from app.services import match as formula_del_match

router = APIRouter(prefix="/v1/estudiante", tags=["estudiante: postulaciones"])

_ERR = (401, 403, 404, 409, 422)


def _mia(conexion: Connection, estudiante: EstudianteActual, postulacion_id: int):
    p = consultas.bloquear(conexion, postulacion_id)
    if p is None or p["estudiante_id"] != estudiante.usuario_id:
        raise no_encontrado()
    return p


def detalle(conexion: Connection, request: Request, estudiante: EstudianteActual, postulacion_id: int) -> dict:
    d = postulacion_para_estudiante(consultas.del_estudiante(conexion, estudiante.usuario_id, postulacion_id))
    if d is None:
        raise no_encontrado()
    vacante = consultas_vacantes.detalle(conexion, d["vacante_id"])
    from app.consultas import descubrir
    empresa = descubrir.empresa_de_la_vacante(conexion, d["vacante_id"])
    logo = empresa.pop("logo_ruta")
    empresa["logo_url"] = ligas_publicas(request)(logo) if logo else None
    d["vacante"] = {"id": vacante["id"], "titulo": vacante["titulo"], "estado": vacante["estado"],
                    "modalidad": vacante["modalidad"], "tipo": vacante["tipo"], "empresa": empresa}
    d["historial"] = consultas.historial(conexion, postulacion_id, con_quien=False)
    d["documentos"] = documentos_con_liga(conexion, request.app.state.almacen, postulacion_id, con_quien=False)
    d["respuestas"] = consultas_proceso.respuestas(conexion, postulacion_id, con_privadas=True)
    d["entrevistas"] = consultas_proceso.entrevistas(conexion, postulacion_id, con_quien=False)
    d["oferta"] = consultas_proceso.oferta_de_postulacion(conexion, postulacion_id, con_quien=False)
    # El match de hoy (el de cuando aplicó es `match_al_postular`); null si la vacante ya no está a la vista
    a_la_vista = descubrir.vacante_visible(conexion, estudiante.usuario_id, d["vacante_id"])["a_la_vista"]
    d["match"] = consultas_match.de_un_par(conexion, estudiante.usuario_id, d["vacante_id"]) if a_la_vista else None
    return d


EJEMPLO_DETALLE = {
    **EJEMPLO_POSTULACION,
    "vacante": {"id": 3, "titulo": "Analista de Datos", "estado": "activa", "modalidad": "hibrido",
                "tipo": "practicas_profesionales",
                "empresa": {"id": 1, "nombre": "Nopal Analytics", "logo_url": None, "industria": "Tecnología",
                            "tamano": "20–50", "verificada": True}},
    "historial": [{"estado_anterior": None, "estado": "interesado", "mensaje": None, "cambiado_en": "2026-11-30T16:00:00Z"}],
    "documentos": [], "respuestas": [], "entrevistas": [], "oferta": None,
}


# --- Inicio ------------------------------------------------------------------------------

@router.get(
    "/inicio",
    summary="Inicio",
    description=(
        "Lo de la pantalla de Inicio: `resumen` (números de `resumen_estudiante`), `perfil_completo`, próximas "
        "entrevistas (por agendar y agendadas que no han pasado), invitaciones que esperan respuesta (sin vencer), "
        "ofertas pendientes y cuántas notificaciones no ha leído."
    ),
    responses=con_ejemplo({
        "resumen": {"vistas_semana": 12, "vistas_por_dia": [1, 0, 3, 2, 0, 4, 2], "empresas_semana": 4, "postulaciones_activas": 3, "entrevistas": 1,
                    "vacantes_guardadas": 5, "prioridades_disponibles": 4, "horas_tipicas_respuesta": 20},
        "perfil_completo": 70,
        "proximas_entrevistas": [{"id": 4, "postulacion_id": 12, "enlace_agenda": "https://calendly.com/nopal/30min",
                                  "inicia_en": None, "duracion_min": 30, "modalidad": "videollamada", "enlace": None,
                                  "estado": "por_agendar", "creada_en": "2026-11-30T16:00:00Z",
                                  "vacante_titulo": "Analista de Datos", "empresa_nombre": "Nopal Analytics"}],
        "invitaciones": [], "ofertas": [], "notificaciones_no_leidas": 2}, 401, 403, 409),
)
def inicio(estudiante: EstudianteActual = Depends(estudiante_actual), conexion: Connection = DependenciaDeConexion):
    def pendientes(estado):
        return [{**f, **estados.etiquetas(f["estado"])}
                for f in consultas_proceso.pendientes_del_estudiante(conexion, estudiante.usuario_id, estado)]
    return {
        "resumen": consultas_estudiantes.resumen(conexion, estudiante.usuario_id),
        "perfil_completo": consultas_estudiantes.perfil_completo(conexion, estudiante.usuario_id),
        "proximas_entrevistas": consultas_proceso.proximas_entrevistas(conexion, estudiante.usuario_id),
        "invitaciones": pendientes("invitado"),
        "ofertas": pendientes("oferta"),
        "notificaciones_no_leidas": consultas_notificaciones.no_leidas(conexion, estudiante.usuario_id),
    }


# --- Postulaciones ----------------------------------------------------------------------------

@router.get(
    "/postulaciones",
    summary="Mis postulaciones",
    description=(
        "Sus postulaciones, de la que se movió más recientemente a la más vieja, por páginas. `estado` filtra. Cada "
        "una trae sus etiquetas, la vacante y la empresa en corto."
    ),
    responses=con_ejemplo({"elementos": [{**EJEMPLO_POSTULACION, "vacante_titulo": "Analista de Datos",
                                          "vacante_estado": "activa",
                                          "empresa": {"id": 1, "nombre": "Nopal Analytics", "logo_url": None}}],
                           "siguiente": None}, 401, 403, 409, 422),
)
def postulaciones(request: Request, estado: Literal[estados.ESTADOS] | None = Query(None),
                  pedido: PedidoDePagina = Depends(pedido_de_pagina),
                  estudiante: EstudianteActual = Depends(estudiante_actual),
                  conexion: Connection = DependenciaDeConexion):
    filas = consultas_proceso.del_estudiante_lista(conexion, estudiante.usuario_id, estado, **pedido.parametros())
    pagina = armar_pagina(filas, pedido, lambda f: f["actualizada_en"], lambda f: f["id"])
    liga = ligas_publicas(request)
    elementos = []
    for f in pagina["elementos"]:
        d = postulacion_para_estudiante(f)
        logo = d.pop("empresa_logo_ruta")
        d["empresa"] = {"id": d.pop("empresa_id"), "nombre": d.pop("empresa_nombre"), "logo_url": liga(logo) if logo else None}
        d["match"] = consultas_match.sacar(d)          # null si la vacante ya no está a la vista
        elementos.append(d)
    return {"elementos": elementos, "siguiente": pagina["siguiente"]}


@router.get(
    "/postulaciones/{postulacion_id}",
    summary="Una postulación",
    description=(
        "La postulación con sus etiquetas, la vacante y la empresa, el historial (sin quién de la empresa hizo cada "
        "cambio), los documentos que envió (con liga temporal y su revisión), sus respuestas, las entrevistas y la "
        "oferta. Nunca trae notas ni `motivo_rechazo`. De otro estudiante: 404."
    ),
    responses=con_ejemplo(EJEMPLO_DETALLE, 401, 403, 404, 409),
)
def ver(postulacion_id: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
        conexion: Connection = DependenciaDeConexion):
    return detalle(conexion, request, estudiante, postulacion_id)


# --- Aplicar -----------------------------------------------------------------------------

def _preguntas(conexion: Connection, vacante_id: int) -> list[dict]:
    lista = consultas_vacantes.preguntas(conexion, vacante_id, con_privadas=True)
    for q in lista:
        q["obligatoria"] = q["obligatoria"] and not q["privada"]          # G3: una privada nunca es obligatoria
    return lista


@router.get(
    "/postulaciones/{postulacion_id}/aplicar",
    summary="Qué me piden para aplicar",
    description=(
        "Para la pantalla «Confirmar aplicación»: si puede aplicar ahora (`puede_aplicar`: está invitado, la "
        "invitación no ha vencido y la vacante sigue activa), hasta cuándo, los documentos que pide la vacante (el CV "
        "siempre) con los suyos de cada tipo y cuál es el predeterminado, y todas las preguntas, también las privadas "
        "(G3: ésas no son obligatorias)."
    ),
    responses=con_ejemplo({
        "postulacion_id": 12, "estado": "invitado", "invitacion_vence": "2026-12-07", "puede_aplicar": True,
        "documentos_requeridos": [{"tipo": "cv", "nombre": "CV", "predeterminado_id": 7,
                                   "mis_documentos": [{"id": 7, "nombre_archivo": "CV Ana.pdf", "paginas": 1,
                                                       "es_predeterminado": True, "subido_en": "2026-11-30T16:10:00Z"}]}],
        "preguntas": [{"id": 21, "orden": 1, "texto": "¿Herramienta?", "tipo": "si_no", "privada": False,
                       "obligatoria": True, "opciones": []}]}, 401, 403, 404, 409),
)
def que_piden(postulacion_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
              conexion: Connection = DependenciaDeConexion):
    p = _mia(conexion, estudiante, postulacion_id)
    hoy = consultas_vacantes.hoy(conexion)
    mios = consultas_proceso.documentos_para_aplicar(conexion, estudiante.usuario_id)
    requeridos = []
    for tipo in consultas_vacantes.documentos_requeridos(conexion, p["vacante_id"]):
        de_tipo = [{k: d[k] for k in ("id", "nombre_archivo", "paginas", "es_predeterminado", "subido_en")}
                   for d in mios if d["tipo"] == tipo]
        predeterminado = next((d["id"] for d in de_tipo if d["es_predeterminado"]), de_tipo[0]["id"] if de_tipo else None)
        requeridos.append({"tipo": tipo, "nombre": NOMBRE_DE_DOCUMENTO[tipo], "predeterminado_id": predeterminado,
                           "mis_documentos": de_tipo})
    return {"postulacion_id": p["id"], "estado": p["estado"], "invitacion_vence": p["invitacion_vence"],
            "puede_aplicar": (p["estado"] == "invitado" and p["vacante_estado"] == "activa"
                              and (p["invitacion_vence"] is None or p["invitacion_vence"] >= hoy)),
            "documentos_requeridos": requeridos, "preguntas": _preguntas(conexion, p["vacante_id"])}


def _revisar_respuestas(preguntas: list[dict], respuestas: list) -> tuple[list[dict], list[CampoConError]]:
    por_id = {q["id"]: q for q in preguntas}
    campos, buenas, vistas = [], [], set()
    for r in respuestas:
        q = por_id.get(r.pregunta_id)
        if q is None:
            campos.append(CampoConError(f"respuestas.{r.pregunta_id}", "Esa pregunta no es de esta vacante."))
            continue
        if r.pregunta_id in vistas:
            campos.append(CampoConError(f"respuestas.{r.pregunta_id}", "Respondiste dos veces la misma pregunta."))
            continue
        vistas.add(r.pregunta_id)
        campo = {"texto_libre": "texto", "si_no": "si_no", "opcion_multiple": "opcion_id"}[q["tipo"]]
        dados = [c for c in ("texto", "si_no", "opcion_id") if getattr(r, c) is not None]
        if dados != [campo]:
            campos.append(CampoConError(f"respuestas.{r.pregunta_id}",
                                        {"texto": "Responde con texto.", "si_no": "Responde sí o no.",
                                         "opcion_id": "Elige una de las opciones."}[campo]))
            continue
        if campo == "opcion_id" and r.opcion_id not in {o["id"] for o in q["opciones"]}:
            campos.append(CampoConError(f"respuestas.{r.pregunta_id}", "Esa opción no es de esta pregunta."))
            continue
        buenas.append({"pregunta_id": r.pregunta_id, "texto": r.texto, "si_no": r.si_no, "opcion_id": r.opcion_id})
    for q in preguntas:
        if q["obligatoria"] and q["id"] not in vistas:
            campos.append(CampoConError(f"respuestas.{q['id']}", f"Falta responder: «{q['texto']}»."))
    return buenas, campos


@router.post(
    "/postulaciones/{postulacion_id}/aplicar",
    summary="Aplicar",
    description=(
        "E4. Sólo desde `invitado`, antes de que venza la invitación y con la vacante activa (si no, 422 "
        "`regla_de_negocio`). Lleva:\n\n"
        "- `cv_id` (si no llega, el predeterminado);\n"
        "- `documentos`: `{tipo: documento_id}` con los que pide la vacante;\n"
        "- `respuestas`: `[{pregunta_id, texto | si_no | opcion_id}]`, las obligatorias sin falta (las privadas se "
        "pueden contestar, pero no son obligatorias);\n"
        "- `nota_empresa` (opcional, hasta 300 caracteres).\n\n"
        "Si falta algo: 422 `validacion` con **todo** lo que falta en `campos` (`cv_id`, `documentos.kardex`, "
        "`respuestas.21`…). Cada documento se **copia** en Storage (G7): si el estudiante borra el original, la copia "
        "sigue. Si una copia falla, no queda nada (ni copias ni cambios). Guarda `match_al_postular` y a todos los "
        "reclutadores de la empresa les llega `nueva_aplicacion`. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "aplico", "etiqueta_estudiante": "En revisión"}, *_ERR, 503),
)
def aplicar(postulacion_id: int, datos: Aplicacion, request: Request,
            estudiante: EstudianteActual = Depends(estudiante_actual), t: Transaccion = DependenciaDeTransaccion,
            almacen: archivos.Almacen = Depends(archivos.almacen)):
    conexion = t.conexion
    p = _mia(conexion, estudiante, postulacion_id)
    if p["estado"] != "invitado":
        estados.revisar_cambio(p["estado"], "aplico", "estudiante")
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo puedes aplicar cuando la empresa te invita.")
    if p["invitacion_vence"] is not None and p["invitacion_vence"] < consultas_vacantes.hoy(conexion):
        raise ErrorDeAPI(422, "regla_de_negocio", "Tu invitación ya venció.")
    if p["vacante_estado"] != "activa":
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta vacante ya no recibe aplicaciones.")
    mios = {d["id"]: d for d in consultas_proceso.documentos_para_aplicar(conexion, estudiante.usuario_id)}
    requeridos = consultas_vacantes.documentos_requeridos(conexion, p["vacante_id"])
    campos: list[CampoConError] = []
    enviar: list[tuple[str, dict]] = []
    cv_id = datos.cv_id
    if cv_id is None:
        cv_id = next((d["id"] for d in mios.values() if d["tipo"] == "cv" and d["es_predeterminado"]), None)
    if cv_id is None or cv_id not in mios or mios[cv_id]["tipo"] != "cv":
        campos.append(CampoConError("cv_id", "Falta tu CV." if datos.cv_id is None else "Ese CV no es tuyo."))
    else:
        enviar.append(("cv", mios[cv_id]))
    for tipo in requeridos:
        if tipo == "cv":
            continue
        doc_id = datos.documentos.get(tipo)
        if doc_id is None or doc_id not in mios or mios[doc_id]["tipo"] != tipo:
            campos.append(CampoConError(f"documentos.{tipo}", f"Falta: {NOMBRE_DE_DOCUMENTO[tipo]}."))
        else:
            enviar.append((tipo, mios[doc_id]))
    for tipo in datos.documentos:
        if tipo not in requeridos or tipo == "cv":
            campos.append(CampoConError(f"documentos.{tipo}", "Esta vacante no pide este documento."))
    buenas, faltan = _revisar_respuestas(_preguntas(conexion, p["vacante_id"]), datos.respuestas)
    campos += faltan
    if campos:
        raise ErrorDeAPI(422, "validacion", "Para aplicar falta información.", campos)
    for tipo, doc in enviar:
        copia = archivos.copiar_en_transaccion(t, almacen, "documentos", doc["ruta"],
                                               archivos.ruta_documento_postulacion(postulacion_id, tipo))
        consultas_proceso.agregar_documento_enviado(conexion, postulacion_id, tipo, doc["id"], copia, doc["nombre_archivo"])
    for r in buenas:
        consultas_proceso.guardar_respuesta(conexion, postulacion_id, r["pregunta_id"], r["texto"], r["si_no"], r["opcion_id"])
    from sqlalchemy import text
    # Foto del match al aplicar, con la fuente de verdad (Python); no cambia después. Se anota el porcentaje
    # (no sólo la banda) y la fecha de la fórmula, para ajustar los pesos contra lo que pase de verdad.
    m = consultas_match.calcular(conexion, estudiante.usuario_id, p["vacante_id"])
    registro.info("match al aplicar: postulacion=%s porcentaje=%s banda=%s habilidades=%s preferencias=%s formula=%s",
                  postulacion_id, m["percent"], m["band"], m["skills"], m["prefs"], formula_del_match.FORMULA)
    mover(conexion, p, "aplico", para="estudiante", aplico_en=conexion.execute(text("SELECT now()")).scalar_one(),
          match_al_postular=m["percent"], match_formula=formula_del_match.FORMULA, nota_empresa=datos.nota_empresa)
    a_la_empresa(conexion, p, "nueva_aplicacion", f"{p['estudiante_nombre']} aplicó", p["vacante_titulo"])
    return detalle(conexion, request, estudiante, postulacion_id)


# --- Declinar, retirarse ---------------------------------------------------------------------

@router.post(
    "/postulaciones/{postulacion_id}/declinar",
    summary="Declinar la invitación",
    description=(
        "Pasa una postulación `invitado` a `declinado`. Para rechazar una oferta se usa `oferta/rechazar`. Desde otro "
        "estado: 422 con el mensaje propio. A todos los reclutadores de la empresa les llega `sistema`. Contesta con la "
        "postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "declinado", "etiqueta_estudiante": "Declinada"}, *_ERR),
)
def declinar(postulacion_id: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
             conexion: Connection = DependenciaDeConexion):
    p = _mia(conexion, estudiante, postulacion_id)
    if p["estado"] == "oferta":
        raise ErrorDeAPI(422, "regla_de_negocio", "Para rechazar la oferta usa «Rechazar oferta».")
    mover(conexion, p, "declinado", para="estudiante")
    a_la_empresa(conexion, p, "sistema", f"{p['estudiante_nombre']} declinó tu invitación", p["vacante_titulo"])
    return detalle(conexion, request, estudiante, postulacion_id)


@router.post(
    "/postulaciones/{postulacion_id}/retirarse",
    summary="Retirarme",
    description=(
        "Pasa la postulación a `retirado` desde `interesado`, `aplico` o `entrevista`. Desde otro estado: 422 con el "
        "mensaje propio. A todos los reclutadores de la empresa les llega `sistema`. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "retirado", "etiqueta_estudiante": "Retirada"}, *_ERR),
)
def retirarse(postulacion_id: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
              conexion: Connection = DependenciaDeConexion):
    p = _mia(conexion, estudiante, postulacion_id)
    mover(conexion, p, "retirado", para="estudiante")
    a_la_empresa(conexion, p, "sistema", f"{p['estudiante_nombre']} se retiró del proceso", p["vacante_titulo"])
    return detalle(conexion, request, estudiante, postulacion_id)


# --- Entrevista y oferta -------------------------------------------------------------------

@router.post(
    "/postulaciones/{postulacion_id}/entrevista/agendar",
    summary="Ya agendé mi entrevista",
    description=(
        "E5. Después de agendar en la liga de la empresa, el estudiante avisa aquí. Sin `inicia_en` sólo queda "
        "`estudiante_agendo_en` (la entrevista sigue por agendar hasta que la empresa ponga la hora); con `inicia_en` "
        "(con zona horaria; tiene que ser futura) la entrevista pasa a `agendada`. En los dos casos a los "
        "reclutadores les llega `sistema`. Sin `entrevista_id` se usa la que está por "
        "agendar (o la agendada, para cambiarle la hora). Sólo con la postulación en `entrevista` (422 si no). Le "
        "llega `entrevista_agendada` con la hora. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "entrevista"}, *_ERR),
)
def agendar(postulacion_id: int, datos: Agendar, request: Request,
            estudiante: EstudianteActual = Depends(estudiante_actual), conexion: Connection = DependenciaDeConexion):
    from sqlalchemy import text
    p = _mia(conexion, estudiante, postulacion_id)
    if p["estado"] != "entrevista":
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta postulación no tiene una entrevista por agendar.")
    en = consultas_proceso.entrevista_por_agendar(conexion, postulacion_id, datos.entrevista_id)
    if en is None:
        raise no_encontrado()
    ahora = conexion.execute(text("SELECT now()")).scalar_one()
    if datos.inicia_en is None:
        # Sólo avisa que ya agendó en la liga de la empresa: la empresa ve la hora en su calendario y la pone
        consultas_proceso.cambiar_entrevista(conexion, en["id"], {"estudiante_agendo_en": ahora})
        a_la_empresa(conexion, p, "sistema", f"{p['estudiante_nombre']} ya agendó su entrevista",
                     f"{p['vacante_titulo']} · pon la hora que eligió en su ficha")
        return detalle(conexion, request, estudiante, postulacion_id)
    if datos.inicia_en <= ahora:
        raise ErrorDeAPI(422, "validacion", "Revisa los datos marcados.",
                         [CampoConError("inicia_en", "La hora tiene que ser en el futuro.")])
    consultas_proceso.cambiar_entrevista(conexion, en["id"], {"inicia_en": datos.inicia_en, "estado": "agendada",
                                                               "estudiante_agendo_en": ahora})
    al_estudiante(conexion, p, "entrevista_agendada", f"Tu entrevista con {p['empresa_nombre']} quedó agendada",
                  f"{p['vacante_titulo']} · {datos.inicia_en.isoformat()}", entrevista_id=en["id"])
    a_la_empresa(conexion, p, "sistema", f"{p['estudiante_nombre']} agendó su entrevista",
                 f"{p['vacante_titulo']} · {datos.inicia_en.isoformat()}")
    return detalle(conexion, request, estudiante, postulacion_id)


def _oferta_pendiente(conexion: Connection, p) -> dict:
    if p["estado"] != "oferta":
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta postulación no tiene una oferta por responder.")
    o = consultas_proceso.oferta_de_postulacion(conexion, p["id"], con_quien=False, bloquear_=True)
    if o is None or o["estado"] != "pendiente":
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta postulación no tiene una oferta por responder.")
    if o["responder_antes_de"] < consultas_vacantes.hoy(conexion):
        raise ErrorDeAPI(422, "regla_de_negocio", "La oferta venció.")
    return o


@router.post(
    "/postulaciones/{postulacion_id}/oferta/{respuesta}",
    summary="Aceptar o rechazar la oferta",
    description=(
        "E6. `respuesta`: `aceptar` (oferta `aceptada` y postulación `contratado`; a los reclutadores les llega "
        "`oferta_aceptada`) o `rechazar` (oferta `rechazada` y postulación `declinado`; les llega `sistema`). Las dos "
        "cosas en la misma transacción. Sin oferta pendiente, o vencida: 422. Contesta con la postulación."
    ),
    responses=con_ejemplo({**EJEMPLO_DETALLE, "estado": "contratado", "etiqueta_estudiante": "Contratado"}, *_ERR),
)
def responder_oferta(postulacion_id: int, respuesta: Literal["aceptar", "rechazar"], request: Request,
                     estudiante: EstudianteActual = Depends(estudiante_actual),
                     conexion: Connection = DependenciaDeConexion):
    p = _mia(conexion, estudiante, postulacion_id)
    o = _oferta_pendiente(conexion, p)
    if respuesta == "aceptar":
        consultas_proceso.responder_oferta(conexion, o["id"], "aceptada")
        mover(conexion, p, "contratado", para="estudiante")
        a_la_empresa(conexion, p, "oferta_aceptada", f"{p['estudiante_nombre']} aceptó tu oferta", p["vacante_titulo"])
    else:
        consultas_proceso.responder_oferta(conexion, o["id"], "rechazada")
        mover(conexion, p, "declinado", para="estudiante")
        a_la_empresa(conexion, p, "sistema", f"{p['estudiante_nombre']} rechazó tu oferta", p["vacante_titulo"])
    return detalle(conexion, request, estudiante, postulacion_id)
