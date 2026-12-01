"""Formato único de errores y traducción de los errores de la base.

Todos los errores salen así:

    {"error": {"tipo": "...", "mensaje": "...", "campos": [...], "peticion": "..."}}

`campos` sólo aparece en los errores de validación. Nunca se devuelve el texto
original de la base, el SQL ni el detalle de Python: eso va sólo al registro,
con el número de petición.
"""
from dataclasses import dataclass

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import exc as sa_exc
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.registro import peticion_actual, registro


@dataclass
class CampoConError:
    campo: str
    mensaje: str


class ErrorDeAPI(Exception):
    """Lo que lanza cualquier parte del backend para contestar con un error."""

    def __init__(self, estado: int, tipo: str, mensaje: str, campos: list[CampoConError] | None = None):
        super().__init__(mensaje)
        self.estado = estado
        self.tipo = tipo
        self.mensaje = mensaje
        self.campos = campos


# ---------------------------------------------------------------------------
# Los «tipo» que puede recibir la app (docs/api.md tiene qué hacer con cada uno)
# ---------------------------------------------------------------------------
MENSAJE_INTERNO = "Algo salió mal de nuestro lado. Intenta de nuevo en un momento."

def sin_sesion() -> ErrorDeAPI:
    return ErrorDeAPI(401, "sin_sesion", "Inicia sesión para continuar.")

def sesion_caducada() -> ErrorDeAPI:
    return ErrorDeAPI(401, "sesion_caducada", "Tu sesión caducó. Vuelve a iniciar sesión.")

def registro_incompleto() -> ErrorDeAPI:
    return ErrorDeAPI(409, "registro_incompleto", "Termina tu registro para continuar.")

def no_encontrado() -> ErrorDeAPI:
    return ErrorDeAPI(404, "no_encontrado", "No encontramos lo que buscas.")

def error_de_validacion(campos: list[CampoConError]) -> ErrorDeAPI:
    return ErrorDeAPI(422, "validacion", "Revisa los datos marcados.", campos)


# ---------------------------------------------------------------------------
# Restricciones de db/schema.sql que un usuario puede provocar → mensaje.
# Los nombres los pone PostgreSQL (el esquema no les da nombre); una prueba
# revisa que todos existan en la base, para enterarse si cambian.
# ---------------------------------------------------------------------------
MENSAJES_DE_RESTRICCIONES: dict[str, str] = {
    # Repetidos (23505)
    "usuario_pkey": "Esta cuenta ya está registrada.",
    "estudiante_pkey": "Ya tienes un perfil de estudiante.",
    "reclutador_pkey": "Ya estás registrado como reclutador.",
    "empresa_nombre_key": "Ya hay una empresa registrada con ese nombre.",
    "empresa_dominio_correo_key": "Ya hay una empresa registrada con el dominio de ese correo.",
    "ciudad_nombre_estado_key": "Esa ciudad ya existe.",
    "universidad_nombre_key": "Esa universidad ya existe.",
    "carrera_nombre_key": "Esa carrera ya existe.",
    "area_interes_nombre_key": "Esa área de interés ya existe.",
    "idioma_nombre_key": "Ese idioma ya existe.",
    "valor_nombre_key": "Ese valor ya existe.",
    "habilidad_nombre_tipo_key": "Esa habilidad ya existe.",
    "documento_un_cv_predeterminado": "Ya tienes un CV predeterminado.",
    "empresa_valor_pkey": "La empresa ya tiene ese valor.",
    "empresa_carrera_pkey": "La empresa ya tiene esa carrera.",
    "empresa_foto_empresa_id_orden_key": "Ya hay una foto en ese lugar.",
    "empresa_beneficio_empresa_id_orden_key": "Ya hay un beneficio en ese lugar.",
    "estudiante_area_interes_pkey": "Ya elegiste esa área de interés.",
    "estudiante_tipo_puesto_pkey": "Ya elegiste ese tipo de puesto.",
    "estudiante_modalidad_pkey": "Ya elegiste esa modalidad.",
    "estudiante_ciudad_deseada_pkey": "Ya elegiste esa ciudad.",
    "estudiante_habilidad_pkey": "Ya tienes esa habilidad.",
    "estudiante_idioma_pkey": "Ya tienes ese idioma.",
    "vacante_habilidad_pkey": "La vacante ya tiene esa habilidad.",
    "vacante_habilidad_vacante_id_peso_orden_key": "Ya hay una habilidad en ese lugar.",
    "vacante_carrera_pkey": "La vacante ya tiene esa carrera.",
    "vacante_universidad_pkey": "La vacante ya tiene esa universidad.",
    "vacante_documento_requerido_pkey": "La vacante ya pide ese documento.",
    "vacante_responsabilidad_vacante_id_orden_key": "Ya hay una responsabilidad en ese lugar.",
    "vacante_beneficio_vacante_id_orden_key": "Ya hay un beneficio en ese lugar.",
    "vacante_pregunta_vacante_id_orden_key": "Ya hay una pregunta en ese lugar.",
    "vacante_pregunta_opcion_pregunta_id_orden_key": "Ya hay una opción en ese lugar.",
    "vacante_descartada_pkey": "Ya descartaste esta vacante.",
    "vacante_guardada_pkey": "Ya guardaste esta vacante.",
    "empresa_guardada_pkey": "Ya guardaste esta empresa.",
    "candidato_guardado_pkey": "Ya guardaron a este candidato.",
    "postulacion_estudiante_id_vacante_id_key": "Ya existe una postulación para esta vacante.",
    "postulacion_documento_pkey": "Ya enviaste un documento de ese tipo.",
    "respuesta_pregunta_pkey": "Ya respondiste esa pregunta.",
    "oferta_postulacion_id_key": "Esta postulación ya tiene una oferta.",
    # Restricciones de valores (23514)
    "usuario_es_mayor_de_edad_check": "Tienes que tener 18 años o más.",
    "estudiante_semestre_check": "El semestre va de 1 a 14.",
    "estudiante_promedio_check": "El promedio va de 0 a 10.",
    "estudiante_horas_por_semana_check": "Las horas por semana van de 1 a 48.",
    "estudiante_sueldo_minimo_deseado_check": "El sueldo no puede ser negativo.",
    "documento_tamano_bytes_check": "El archivo pesa más de 5 MB.",
    "experiencia_check": "La fecha de fin no puede ser antes de la de inicio.",
    "actividad_extracurricular_check": "La fecha de fin no puede ser antes de la de inicio.",
    "proyecto_anio_check": "El año va de 1990 a 2100.",
    "empresa_anio_fundacion_check": "El año de fundación va de 1800 a 2100.",
    "empresa_cupo_invitaciones_mes_check": "El cupo de invitaciones no puede ser negativo.",
    "empresa_check": "Una empresa verificada necesita fecha y método de verificación.",
    "vacante_horas_por_semana_check": "Las horas por semana van de 1 a 48.",
    "vacante_sueldo_minimo_check": "El sueldo no puede ser negativo.",
    "vacante_semestre_minimo_check": "El semestre mínimo va de 1 a 14.",
    "vacante_duracion_meses_check": "La duración tiene que ser de al menos un mes.",
    "vacante_check": "El sueldo máximo no puede ser menor que el mínimo.",
    "vacante_check1": "Para publicar la vacante faltan la descripción, la modalidad, el tipo de puesto o la ciudad.",
    "postulacion_check": "Falta la fecha de interés.",
    "postulacion_check1": "Falta la fecha de la invitación.",
    "postulacion_check2": "Una prioridad necesita fecha de interés.",
    "postulacion_check3": "Falta la fecha de aplicación.",
    "postulacion_match_al_postular_check": "El match va de 0 a 100.",
    "postulacion_documento_check": "Un documento revisado necesita fecha de revisión.",
    "respuesta_pregunta_check": "Elige una sola forma de responder.",
    "entrevista_check": "Falta la liga para agendar la entrevista.",
    "entrevista_check1": "Falta la hora de la entrevista.",
    "entrevista_duracion_min_check": "La duración tiene que ser mayor que cero.",
    "oferta_sueldo_mensual_check": "El sueldo no puede ser negativo.",
    "oferta_duracion_meses_check": "La duración tiene que ser de al menos un mes.",
    "oferta_horas_por_semana_check": "Las horas por semana van de 1 a 48.",
    "oferta_check": "Una oferta respondida necesita fecha de respuesta.",
}


def _con_punto(texto: str) -> str:
    texto = texto.strip()
    return texto if texto.endswith((".", "!", "?", "»")) else texto + "."


def traducir_error_de_base(error: sa_exc.SQLAlchemyError) -> ErrorDeAPI:
    """Convierte un error de la base en la respuesta que ve la app."""
    if isinstance(error, sa_exc.TimeoutError):            # no hubo conexión libre a tiempo
        return ErrorDeAPI(503, "base_no_disponible", "No pudimos conectarnos con la base. Intenta de nuevo en un momento.")
    original = getattr(error, "orig", None)
    codigo = getattr(original, "pgcode", None)
    diag = getattr(original, "diag", None)
    restriccion = getattr(diag, "constraint_name", None)

    if codigo == "P0001":   # RAISE EXCEPTION de una regla del esquema
        mensaje = getattr(diag, "message_primary", None) or "No se puede hacer esto."
        return ErrorDeAPI(422, "regla_de_negocio", _con_punto(mensaje))
    if codigo == "23505":
        return ErrorDeAPI(409, "ya_existe", MENSAJES_DE_RESTRICCIONES.get(restriccion, "Eso ya existe."))
    if codigo == "23503":
        return ErrorDeAPI(422, "referencia_invalida",
                          "Uno de los datos hace referencia a algo que no existe o que todavía se usa.")
    if codigo == "23514":
        return ErrorDeAPI(422, "dato_invalido", MENSAJES_DE_RESTRICCIONES.get(restriccion, "Uno de los datos no es válido."))
    if codigo == "23502":
        return ErrorDeAPI(422, "dato_invalido", "Falta un dato obligatorio.")
    if codigo == "22P02":
        return ErrorDeAPI(422, "dato_invalido", "Uno de los valores no está permitido.")
    if codigo == "22001":
        return ErrorDeAPI(422, "dato_invalido", "Uno de los textos es más largo de lo permitido.")
    if codigo == "22003":
        return ErrorDeAPI(422, "dato_invalido", "Uno de los números está fuera de rango.")
    if codigo == "57014":
        return ErrorDeAPI(503, "tiempo_agotado", "La consulta tardó demasiado. Intenta de nuevo.")
    if codigo in ("40001", "40P01"):
        return ErrorDeAPI(409, "intenta_de_nuevo", "Alguien más cambió esto al mismo tiempo. Intenta de nuevo.")
    if codigo is None and isinstance(error, (sa_exc.OperationalError, sa_exc.InterfaceError)):
        return ErrorDeAPI(503, "base_no_disponible", "No pudimos conectarnos con la base. Intenta de nuevo en un momento.")
    return ErrorDeAPI(500, "error_interno", MENSAJE_INTERNO)


def anotar_error_de_base(error: sa_exc.SQLAlchemyError, respuesta: ErrorDeAPI) -> None:
    """Al registro va el código, la restricción y el SQL, pero no los valores."""
    original = getattr(error, "orig", None)
    diag = getattr(original, "diag", None)
    nivel = registro.error if respuesta.estado >= 500 else registro.info
    nivel(
        "error de la base: tipo=%s codigo=%s restriccion=%s mensaje=%s sql=%s",
        respuesta.tipo,
        getattr(original, "pgcode", None),
        getattr(diag, "constraint_name", None),
        getattr(diag, "message_primary", None) or type(original or error).__name__,
        " ".join(str(getattr(error, "statement", "") or "").split())[:500],
    )


# ---------------------------------------------------------------------------
# Mensajes de validación en español
# ---------------------------------------------------------------------------
def _mensaje_de_validacion(e: dict) -> str:
    tipo = e.get("type", "")
    ctx = e.get("ctx") or {}
    if tipo == "missing":
        return "Falta este dato."
    if tipo == "extra_forbidden":
        return "Este campo no existe."
    if tipo == "string_too_long":
        return f"Es muy largo: máximo {ctx.get('max_length')} caracteres."
    if tipo == "string_too_short":
        minimo = ctx.get("min_length")
        return "No puede ir vacío." if minimo == 1 else f"Es muy corto: mínimo {minimo} caracteres."
    if tipo in ("too_long",):
        return f"Son demasiados: máximo {ctx.get('max_length')}."
    if tipo in ("too_short",):
        return f"Son muy pocos: mínimo {ctx.get('min_length')}."
    if tipo in ("int_parsing", "int_type", "float_parsing", "float_type", "decimal_parsing",
                "decimal_type", "int_from_float", "decimal_max_digits", "decimal_max_places"):
        return "Tiene que ser un número." if "max" not in tipo else "El número tiene demasiados dígitos."
    if tipo in ("greater_than_equal", "greater_than"):
        return f"Tiene que ser {'al menos' if tipo.endswith('equal') else 'mayor que'} {ctx.get('ge', ctx.get('gt'))}."
    if tipo in ("less_than_equal", "less_than"):
        return f"Tiene que ser {'como máximo' if tipo.endswith('equal') else 'menor que'} {ctx.get('le', ctx.get('lt'))}."
    if tipo.startswith("url_"):
        return "No es una dirección web válida."
    if tipo in ("enum", "literal_error"):
        return "Valor no permitido."
    if tipo in ("bool_parsing", "bool_type"):
        return "Tiene que ser sí o no."
    if tipo in ("string_type",):
        return "Tiene que ser texto."
    if tipo.startswith("date") or tipo.startswith("datetime"):
        return "No es una fecha válida."
    if tipo.startswith("uuid"):
        return "No es un identificador válido."
    if tipo in ("list_type",):
        return "Tiene que ser una lista."
    if tipo in ("json_invalid", "model_attributes_type", "dict_type"):
        return "Los datos no tienen el formato esperado."
    if tipo == "value_error":
        if "email" in str(e.get("msg", "")).lower():
            return "No es un correo válido."
        mensaje = str(ctx.get("error", ""))
        return mensaje if mensaje and mensaje[0].isupper() and mensaje.endswith(".") else "Dato no válido."
    return "Dato no válido."


def _nombre_del_campo(loc: tuple) -> str:
    partes = [str(p) for p in loc if p not in ("body", "query", "path", "header", "cookie")]
    return ".".join(partes) or "cuerpo"


def campos_de_validacion(errores: list[dict]) -> list[CampoConError]:
    return [CampoConError(_nombre_del_campo(tuple(e.get("loc", ()))), _mensaje_de_validacion(e)) for e in errores]


# ---------------------------------------------------------------------------
# Respuestas
# ---------------------------------------------------------------------------
def respuesta_de_error(error: ErrorDeAPI, peticion: str | None = None) -> JSONResponse:
    cuerpo: dict = {"tipo": error.tipo, "mensaje": error.mensaje}
    if error.campos:
        cuerpo["campos"] = [{"campo": c.campo, "mensaje": c.mensaje} for c in error.campos]
    cuerpo["peticion"] = peticion or peticion_actual.get()
    return JSONResponse({"error": cuerpo}, status_code=error.estado)


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorDeAPI)
    async def _error_de_api(request: Request, error: ErrorDeAPI):
        return respuesta_de_error(error)

    @app.exception_handler(RequestValidationError)
    async def _validacion(request: Request, error: RequestValidationError):
        return respuesta_de_error(error_de_validacion(campos_de_validacion(list(error.errors()))))

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, error: StarletteHTTPException):
        if error.status_code == 404:
            respuesta = no_encontrado()
        elif error.status_code == 405:
            respuesta = ErrorDeAPI(405, "metodo_no_permitido", "Esta dirección no acepta ese método.")
        elif error.status_code < 500:
            respuesta = ErrorDeAPI(error.status_code, "peticion_invalida", "La petición no es válida.")
        else:
            respuesta = ErrorDeAPI(error.status_code, "error_interno", MENSAJE_INTERNO)
        r = respuesta_de_error(respuesta)
        for nombre, valor in (error.headers or {}).items():
            r.headers[nombre] = valor
        return r

    @app.exception_handler(sa_exc.SQLAlchemyError)
    async def _base(request: Request, error: sa_exc.SQLAlchemyError):
        # No se anota str(error): trae los valores de la consulta (podrían ser correos o textos del usuario).
        respuesta = traducir_error_de_base(error)
        anotar_error_de_base(error, respuesta)
        return respuesta_de_error(respuesta)
