"""Vacantes del reclutador (/v1/reclutador/vacantes...): Publicar vacante en 5 pasos y Mis vacantes.

Cualquier reclutador de la empresa maneja las vacantes (R8). Los borradores se
hacen aunque la empresa esté en revisión; publicar y reanudar piden la empresa
verificada (R9). Cada ruta con id revisa con `vacante_de_mi_empresa`: si no es
de su empresa, el mismo 404 que si no existiera.
"""
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import Connection, text

from app.base_de_datos import DependenciaDeConexion
from app.consultas import catalogos as consultas_catalogos
from app.consultas import postulaciones as consultas_postulaciones
from app.consultas import vacantes as consultas
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.errores import con_ejemplo
from app.modelos.tipos import Texto
from app.modelos.vacante import (EJEMPLO_VACANTE, DatosDeVacante, DocumentosRequeridos, EstadoDeVacante,
                                 HabilidadesDeVacante, ListaDeIds, Preguntas, Textos, VacanteNueva)
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.proceso import al_estudiante, mover
from app.permisos import ReclutadorActual, empresa_verificada, reclutador_actual, vacante_de_mi_empresa

router = APIRouter(prefix="/v1/reclutador/vacantes", tags=["vacantes del reclutador"])

_CONTESTA = "Contesta con la vacante completa, igual que `GET /v1/reclutador/vacantes/{id}`."
_ERRORES = (401, 403, 404, 409, 422)


def armar_vacante(conexion: Connection, fila, con_privadas: bool = True) -> dict:
    """La vacante con sus 5 pasos. La usan el reclutador y (sin privadas) la Ficha del estudiante."""
    d = dict(fila)
    vid = d["id"]
    d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d.pop("ciudad_nombre"), "estado": d.pop("ciudad_estado")}
                   if d["ciudad_id"] is not None else (d.pop("ciudad_nombre"), d.pop("ciudad_estado"), None)[2])
    d["area_interes"] = ({"id": d["area_interes_id"], "nombre": d.pop("area_interes_nombre")}
                         if d["area_interes_id"] is not None else (d.pop("area_interes_nombre"), None)[1])
    d["carreras"] = consultas.carreras(conexion, vid)
    d["universidades"] = consultas.universidades(conexion, vid)
    d["habilidades"] = consultas.habilidades(conexion, vid)
    d["responsabilidades"] = consultas.textos(conexion, "responsabilidades", vid)
    d["beneficios"] = consultas.textos(conexion, "beneficios", vid)
    d["preguntas"] = consultas.preguntas(conexion, vid, con_privadas=con_privadas)
    d["documentos_requeridos"] = consultas.documentos_requeridos(conexion, vid)
    return d


def faltan_para_publicar(fila, hoy) -> list[CampoConError]:
    """R9: TODO lo que falta, no sólo lo primero."""
    faltan = []
    if not fila["descripcion"]:
        faltan.append(CampoConError("descripcion", "Falta la descripción de la vacante."))
    if not fila["modalidad"]:
        faltan.append(CampoConError("modalidad", "Falta la modalidad."))
    if not fila["tipo"]:
        faltan.append(CampoConError("tipo", "Falta el tipo de puesto."))
    if fila["modalidad"] != "remoto" and fila["ciudad_id"] is None:
        faltan.append(CampoConError("ciudad_id", "Falta la ciudad (sólo las remotas no la necesitan)."))
    # Versión 11: el rango de sueldo es obligatorio (aunque no se muestre a los estudiantes)
    if fila["sueldo_minimo"] is None:
        faltan.append(CampoConError("sueldo_minimo", "Falta el sueldo mínimo (puedes no mostrarlo a los estudiantes)."))
    if fila["sueldo_maximo"] is None:
        faltan.append(CampoConError("sueldo_maximo", "Falta el sueldo máximo (puedes no mostrarlo a los estudiantes)."))
    for campo in ("sueldo_minimo", "sueldo_maximo"):
        if fila[campo] is not None and fila[campo] <= 0:
            faltan.append(CampoConError(campo, "El sueldo debe ser mayor que 0."))
    if (fila["sueldo_minimo"] is not None and fila["sueldo_maximo"] is not None
            and fila["sueldo_maximo"] < fila["sueldo_minimo"]):
        faltan.append(CampoConError("sueldo_maximo", "El sueldo máximo no puede ser menor que el mínimo."))
    if fila["fecha_limite"] is not None and fila["fecha_limite"] < hoy:
        faltan.append(CampoConError("fecha_limite", "La fecha límite ya pasó."))
    return faltan


def vacante_para_reclutador(conexion: Connection, vacante_id: int) -> dict:
    fila = consultas.detalle(conexion, vacante_id)
    if fila is None:
        raise no_encontrado()
    d = armar_vacante(conexion, fila)
    d["resumen"] = consultas.resumen(conexion, [vacante_id]).get(vacante_id)
    d["ya_aplicaron"] = consultas.ya_aplicaron(conexion, vacante_id)
    d["faltan_para_publicar"] = ([c.campo for c in faltan_para_publicar(fila, consultas.hoy(conexion))]
                                 if fila["estado"] == "borrador" else [])
    return d


def _mia_y_bloqueada(conexion: Connection, reclutador: ReclutadorActual, vacante_id: int):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    fila = consultas.bloquear(conexion, vacante_id, reclutador.empresa_id)
    if fila is None:
        raise no_encontrado()
    return fila


def _no_cerrada(fila) -> None:
    if fila["estado"] == "cerrada":
        raise ErrorDeAPI(422, "regla_de_negocio", "Una vacante cerrada no se puede cambiar. Duplícala para abrirla otra vez.")


def _revisar_catalogo(conexion: Connection, tabla: str, ids: list[int], campo: str) -> None:
    if len(set(ids)) != len(ids):
        raise error_de_validacion([CampoConError(campo, "No repitas elementos.")])
    if ids:
        existen = conexion.execute(text_existen(tabla), {"ids": ids}).scalar_one()
        if existen != len(set(ids)):
            raise ErrorDeAPI(422, "referencia_invalida", "Uno de los elementos no existe. Recarga la lista y vuelve a intentar.")


def text_existen(tabla: str):
    from sqlalchemy import text
    tabla = {"carrera": "carrera", "universidad": "universidad"}[tabla]       # lista fija
    return text(f"SELECT count(*) FROM {tabla} WHERE id = ANY(:ids)")


# ---------------------------------------------------------------------------------------

@router.post(
    "",
    status_code=201,
    summary="Crear un borrador",
    description=(
        "Paso 1 de Publicar vacante. Crea la vacante como `borrador` con lo que llegue (sólo `titulo` es "
        "obligatorio). Se puede hacer aunque la empresa esté en revisión. Si no trae `cultura`, toma «Cómo es "
        "trabajar aquí» de la empresa.\n\nContesta 201 con la vacante completa."
    ),
    responses=con_ejemplo({**EJEMPLO_VACANTE, "estado": "borrador"}, *_ERRORES, codigo=201),
)
def crear(datos: VacanteNueva, reclutador: ReclutadorActual = Depends(reclutador_actual),
          conexion: Connection = DependenciaDeConexion):
    vid = consultas.crear(conexion, reclutador.empresa_id, reclutador.usuario_id, datos.model_dump(exclude_unset=True))
    return vacante_para_reclutador(conexion, vid)


@router.get(
    "",
    summary="Mis vacantes",
    description=(
        "Las vacantes de la empresa, de la más nueva a la más vieja, por páginas. `estado` filtra (`borrador`, "
        "`activa`, `pausada`, `cerrada`). Cada una trae sus datos y `resumen` (los números de `resumen_vacante`: "
        "interesados, aplicaron, por revisar, visualizaciones, tasa de interés, días restantes, match promedio)."
    ),
    responses=con_ejemplo({"elementos": [{k: v for k, v in EJEMPLO_VACANTE.items() if k not in (
        "carreras", "universidades", "habilidades", "responsabilidades", "beneficios", "preguntas",
        "documentos_requeridos", "ya_aplicaron", "faltan_para_publicar")}], "siguiente": None}, 401, 403, 409, 422),
)
def mis_vacantes(estado: EstadoDeVacante | None = Query(None), pedido: PedidoDePagina = Depends(pedido_de_pagina),
                 reclutador: ReclutadorActual = Depends(reclutador_actual),
                 conexion: Connection = DependenciaDeConexion):
    filas = consultas.de_empresa(conexion, reclutador.empresa_id, estado, **pedido.parametros())
    pagina = armar_pagina(filas, pedido, lambda f: f["creada_en"], lambda f: f["id"])
    resumenes = consultas.resumen(conexion, [f["id"] for f in pagina["elementos"]])
    elementos = []
    for f in pagina["elementos"]:
        d = dict(f)
        d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d.pop("ciudad_nombre"), "estado": d.pop("ciudad_estado")}
                       if d["ciudad_id"] is not None else (d.pop("ciudad_nombre"), d.pop("ciudad_estado"), None)[2])
        d["area_interes"] = ({"id": d["area_interes_id"], "nombre": d.pop("area_interes_nombre")}
                             if d["area_interes_id"] is not None else (d.pop("area_interes_nombre"), None)[1])
        d["resumen"] = resumenes.get(d["id"])
        elementos.append(d)
    return {"elementos": elementos, "siguiente": pagina["siguiente"]}


@router.get(
    "/{vacante_id}",
    summary="Una vacante con sus 5 pasos",
    description=(
        "Todo lo de los 5 pasos (lo básico, el candidato, las habilidades, la vacante y las preguntas, con las "
        "privadas), `documentos_requeridos` (el CV siempre va primero), `resumen`, `ya_aplicaron` (si alguien "
        "ya aplicó: entonces no se pueden cambiar preguntas ni documentos) y `faltan_para_publicar` (los campos "
        "que faltan, sólo en borradores)."
    ),
    responses=con_ejemplo(EJEMPLO_VACANTE, 401, 403, 404, 409),
)
def ver(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
        conexion: Connection = DependenciaDeConexion):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    return vacante_para_reclutador(conexion, vacante_id)


@router.patch(
    "/{vacante_id}",
    summary="Cambiar datos de la vacante",
    description=(
        "Cambia sólo los campos que lleguen (`null` borra el dato, salvo `titulo`). Una vacante publicada se "
        "puede cambiar (R11), pero no puede quedar sin lo que pide para estar publicada (422). Una cerrada no "
        "se cambia (422 `regla_de_negocio`).\n\n" + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_VACANTE, *_ERRORES),
)
def cambiar(vacante_id: int, datos: DatosDeVacante, reclutador: ReclutadorActual = Depends(reclutador_actual),
            conexion: Connection = DependenciaDeConexion):
    cambios = datos.model_dump(exclude_unset=True)
    if "titulo" in cambios and cambios["titulo"] is None:
        raise error_de_validacion([CampoConError("titulo", "No puede ir vacío.")])
    sin_valor = [k for k in ("sueldo_visible", "solo_carreras_preferidas", "solo_universidades_preferidas",
                             "semestre_minimo_imprescindible", "promedio_minimo_imprescindible")
                 if k in cambios and cambios[k] is None]
    if sin_valor:
        raise error_de_validacion([CampoConError(k, "Tiene que ser true o false.") for k in sin_valor])
    fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
    _no_cerrada(fila)
    if fila["estado"] != "borrador":
        despues = {**dict(fila), **cambios}
        faltan = [c for c in faltan_para_publicar(despues, consultas.hoy(conexion)) if c.campo != "fecha_limite"]
        if "fecha_limite" in cambios and cambios["fecha_limite"] is not None and cambios["fecha_limite"] < consultas.hoy(conexion):
            faltan.append(CampoConError("fecha_limite", "La fecha límite ya pasó."))
        if faltan:
            raise ErrorDeAPI(422, "validacion", "Una vacante publicada no puede quedar sin estos datos.", faltan)
    consultas.cambiar(conexion, vacante_id, reclutador.empresa_id, cambios)
    return vacante_para_reclutador(conexion, vacante_id)


_LISTAS = Literal["carreras", "universidades", "habilidades", "responsabilidades", "beneficios", "preguntas",
                  "documentos-requeridos"]


def _cuerpo_de_lista(cual: str):
    return {"carreras": ListaDeIds, "universidades": ListaDeIds, "habilidades": HabilidadesDeVacante,
            "responsabilidades": Textos, "beneficios": Textos, "preguntas": Preguntas,
            "documentos-requeridos": DocumentosRequeridos}[cual]


def _poner_lista(cual: str, cuerpo_modelo):
    def poner(vacante_id: int, datos: cuerpo_modelo, reclutador: ReclutadorActual = Depends(reclutador_actual),
              conexion: Connection = DependenciaDeConexion):
        fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
        _no_cerrada(fila)
        if cual in ("preguntas", "documentos-requeridos") and consultas.ya_aplicaron(conexion, vacante_id):
            raise ErrorDeAPI(422, "regla_de_negocio",
                             "Alguien ya aplicó a esta vacante: ya no se pueden cambiar las preguntas ni los documentos que pide.")
        if cual in ("carreras", "universidades"):
            _revisar_catalogo(conexion, cual[:-1] if cual == "carreras" else "universidad", datos.ids, "ids")
            consultas.reemplazar_ids(conexion, cual, vacante_id, datos.ids)
        elif cual == "habilidades":
            ids = [h.habilidad_id for h in datos.habilidades]
            if len(set(ids)) != len(ids):
                raise error_de_validacion([CampoConError("habilidades", "No repitas habilidades.")])
            if set(ids) - consultas_catalogos.habilidades_usables(conexion, reclutador.usuario_id, ids):
                raise ErrorDeAPI(422, "referencia_invalida", "Una de las habilidades no existe. Recarga la lista y vuelve a intentar.")
            consultas.reemplazar_habilidades(conexion, vacante_id, [h.model_dump() for h in datos.habilidades])
        elif cual in ("responsabilidades", "beneficios"):
            consultas.reemplazar_textos(conexion, cual, vacante_id, list(datos.textos))
        elif cual == "preguntas":
            consultas.reemplazar_preguntas(conexion, vacante_id, [p.model_dump() for p in datos.preguntas])
        else:
            consultas.reemplazar_documentos(conexion, vacante_id, list(datos.documentos))
        return vacante_para_reclutador(conexion, vacante_id)
    return poner


_DESCRIPCIONES_DE_LISTAS = {
    "carreras": ("Carreras preferidas (paso 2)", "`{\"ids\": [12, 15]}`. Vacía = cualquier carrera."),
    "universidades": ("Universidades preferidas (paso 2)", "`{\"ids\": [4]}`. Vacía = cualquier universidad."),
    "habilidades": ("Habilidades (paso 3)",
                    "`{\"habilidades\": [{\"habilidad_id\": 1, \"peso\": \"necesaria\"}, …]}`. `necesaria` = "
                    "«Indispensable», `suma_puntos` = «Deseable». El orden en que llegan es el de importancia dentro "
                    "de cada peso. Aprobadas o en revisión (versión 8: una propuesta en revisión la puede usar cualquiera)."),
    "responsabilidades": ("Responsabilidades (paso 4)", "`{\"textos\": [\"…\", \"…\"]}`, en orden."),
    "beneficios": ("Beneficios (paso 4)", "`{\"textos\": [\"…\"]}`, en orden."),
    "preguntas": ("Preguntas para candidatos (paso 5)",
                  "`{\"preguntas\": [{\"texto\": \"…\", \"tipo\": \"si_no\", \"privada\": false, \"obligatoria\": true}]}`. "
                  "Máximo 5. `opcion_multiple` lleva `opciones` (2 a 10). Una pregunta privada no sale en la Ficha "
                  "de vacante; el estudiante la ve al aplicar y no es obligatoria. **Si alguien ya aplicó: 422.**"),
    "documentos-requeridos": ("Documentos que pide (paso 5)",
                              "`{\"documentos\": [\"kardex\", \"carta_motivacion\"]}`. El CV siempre va. "
                              "**Si alguien ya aplicó: 422.**"),
}

for _cual, (_resumen, _detalle) in _DESCRIPCIONES_DE_LISTAS.items():
    router.add_api_route(
        f"/{{vacante_id}}/{_cual}", _poner_lista(_cual, _cuerpo_de_lista(_cual)), methods=["PUT"],
        summary=_resumen,
        description=f"**Reemplaza** la lista completa. {_detalle}\n\nUna cerrada no se cambia (422). " + _CONTESTA,
        responses=con_ejemplo(EJEMPLO_VACANTE, *_ERRORES),
        name=f"poner_{_cual.replace('-', '_')}",
    )


# --- Estados ---------------------------------------------------------------------------

@router.post(
    "/{vacante_id}/publicar",
    summary="Publicar",
    description=(
        "Pasa un `borrador` a `activa`. Necesita la empresa verificada (403 `empresa_en_revision`). Si falta algo, "
        "contesta 422 `validacion` con **todo** lo que falta en `campos` (descripción, modalidad, tipo de puesto, "
        "ciudad si no es remota, y que la fecha límite no haya pasado). Desde otro estado: 422 `regla_de_negocio`.\n\n"
        + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_VACANTE, *_ERRORES),
)
def publicar(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
             conexion: Connection = DependenciaDeConexion):
    fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
    empresa_verificada(reclutador)
    if fila["estado"] != "borrador":
        raise ErrorDeAPI(422, "regla_de_negocio", "Esta vacante ya está publicada.")
    faltan = faltan_para_publicar(fila, consultas.hoy(conexion))
    if faltan:
        raise ErrorDeAPI(422, "validacion", "Para publicar la vacante faltan datos.", faltan)
    consultas.publicar(conexion, vacante_id)
    return vacante_para_reclutador(conexion, vacante_id)


def _cambio_de_estado(nombre: str, desde: tuple[str, ...], hacia: str, mensaje: str, pide_verificada: bool):
    def cambiar_estado(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
                       conexion: Connection = DependenciaDeConexion):
        fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
        if pide_verificada:
            empresa_verificada(reclutador)
        if fila["estado"] not in desde:
            raise ErrorDeAPI(422, "regla_de_negocio", mensaje)
        consultas.poner_estado(conexion, vacante_id, hacia)
        return vacante_para_reclutador(conexion, vacante_id)
    cambiar_estado.__name__ = nombre
    return cambiar_estado


for _ruta, _desde, _hacia, _mensaje, _verificada, _texto in (
    ("pausar", ("activa",), "pausada", "Sólo se puede pausar una vacante activa.", False,
     "Pasa una vacante `activa` a `pausada`: deja de salir en Descubrir."),
    ("reanudar", ("pausada",), "activa", "Sólo se puede reanudar una vacante pausada.", True,
     "Pasa una vacante `pausada` a `activa`. Necesita la empresa verificada."),
):
    router.add_api_route(
        f"/{{vacante_id}}/{_ruta}", _cambio_de_estado(_ruta, _desde, _hacia, _mensaje, _verificada),
        methods=["POST"], summary=_ruta.capitalize(),
        description=f"{_texto} Desde otro estado: 422 `regla_de_negocio`.\n\n" + _CONTESTA,
        responses=con_ejemplo(EJEMPLO_VACANTE, *_ERRORES))


# --- Cerrar (versión 8): quien sigue en proceso se cierra con el mensaje de la empresa ---------------

_ABIERTOS = ("interesado", "invitado", "aplico", "entrevista")


class CierreDeVacante(Entrada):
    mensaje: Texto(largos.POSTULACION_MENSAJE_RECHAZO) | None = None


def _en_proceso(conexion: Connection, vacante_id: int) -> dict[str, int]:
    return {f["estado"]: f["n"] for f in conexion.execute(
        text("""SELECT estado::text AS estado, count(*) AS n FROM postulacion
                 WHERE vacante_id = :v AND estado IN ('interesado', 'invitado', 'aplico', 'entrevista', 'oferta')
                 GROUP BY estado"""), {"v": vacante_id}).mappings()}


@router.get(
    "/{vacante_id}/cierre",
    summary="Antes de cerrar",
    description=(
        "Cuántos candidatos siguen en proceso, por estado (`en_proceso`), para la ventana de «Cerrar vacante». "
        "Con alguien en `oferta` no se puede cerrar: primero se retira la oferta o se espera su respuesta."
    ),
    responses=con_ejemplo({"en_proceso": {"interesado": 4, "aplico": 2, "entrevista": 1}}, 401, 403, 404, 409),
)
def antes_de_cerrar(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
                    conexion: Connection = DependenciaDeConexion):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    return {"en_proceso": _en_proceso(conexion, vacante_id)}


@router.post(
    "/{vacante_id}/cerrar",
    summary="Cerrar",
    description=(
        "Pasa una vacante `activa` o `pausada` a `cerrada`. Una cerrada no se reabre: se duplica (R10).\n\n"
        "Quien siga en proceso (Mostró interés, Invitado, Aplicó, Entrevista) pasa a `cerrado` (`cierre`: `vacante`), "
        "sus entrevistas pendientes se cancelan y le llega `rechazo` con `mensaje`, que entonces es obligatorio "
        "(422 `validacion` en `mensaje`). Con alguien en Oferta: 422 `regla_de_negocio` (primero retira la oferta). "
        "Desde otro estado: 422 `regla_de_negocio`.\n\n" + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_VACANTE, *_ERRORES),
)
def cerrar(vacante_id: int, datos: CierreDeVacante | None = None,
           reclutador: ReclutadorActual = Depends(reclutador_actual), conexion: Connection = DependenciaDeConexion):
    fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
    if fila["estado"] not in ("activa", "pausada"):
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo se puede cerrar una vacante activa o pausada.")
    cuantos = _en_proceso(conexion, vacante_id)
    if cuantos.get("oferta"):
        raise ErrorDeAPI(422, "regla_de_negocio",
                         "Hay una oferta pendiente en esta vacante: retírala o espera la respuesta antes de cerrarla.")
    mensaje = (datos.mensaje or "").strip() if datos else ""
    if sum(cuantos.values()) and not mensaje:
        raise error_de_validacion([CampoConError(
            "mensaje", "Escribe el mensaje que les llegará a quienes siguen en proceso.")])
    ids = list(conexion.execute(
        text("SELECT id FROM postulacion WHERE vacante_id = :v AND estado IN ('interesado', 'invitado', 'aplico', "
             "'entrevista') ORDER BY id"), {"v": vacante_id}).scalars())
    for pid in ids:
        p = consultas_postulaciones.bloquear(conexion, pid)
        mover(conexion, p, "cerrado", cierre="vacante", mensaje_rechazo=mensaje)
        al_estudiante(conexion, p, "rechazo", f"Actualización de {p['empresa_nombre']}", mensaje)
    if ids:
        conexion.execute(text("UPDATE entrevista SET estado = 'cancelada' WHERE postulacion_id = ANY(:ids) "
                              "AND estado IN ('por_agendar', 'agendada')"), {"ids": ids})
    consultas.poner_estado(conexion, vacante_id, "cerrada")
    return vacante_para_reclutador(conexion, vacante_id)


@router.post(
    "/{vacante_id}/duplicar",
    status_code=201,
    summary="Duplicar",
    description=(
        "Crea un `borrador` nuevo con todos los datos y listas de esta vacante (sin postulaciones ni vistas). "
        "Sirve para «reabrir» una cerrada. Contesta 201 con la vacante nueva."
    ),
    responses=con_ejemplo({**EJEMPLO_VACANTE, "id": 4, "estado": "borrador"}, 401, 403, 404, 409, codigo=201),
)
def duplicar(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
             conexion: Connection = DependenciaDeConexion):
    vacante_de_mi_empresa(conexion, reclutador, vacante_id)
    nueva = consultas.duplicar(conexion, vacante_id, reclutador.empresa_id, reclutador.usuario_id)
    return vacante_para_reclutador(conexion, nueva)


@router.delete(
    "/{vacante_id}",
    status_code=204,
    summary="Borrar un borrador",
    description="Sólo un `borrador` se puede borrar (422 `regla_de_negocio` si no). Contesta 204 sin cuerpo.",
    responses=con_ejemplo(None, 401, 403, 404, 409, 422, codigo=204),
)
def borrar(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
           conexion: Connection = DependenciaDeConexion):
    fila = _mia_y_bloqueada(conexion, reclutador, vacante_id)
    if fila["estado"] != "borrador":
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo se puede borrar un borrador. Una publicada se cierra.")
    consultas.borrar(conexion, vacante_id, reclutador.empresa_id)
    return Response(status_code=204)
