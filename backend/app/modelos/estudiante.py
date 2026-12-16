"""Lo que recibe la app del estudiante: registro, perfil y lo que va en él."""
from datetime import date
from typing import Annotated, Literal

from pydantic import AfterValidator, Field, model_validator

from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.empresa import IdDeCatalogo, _tiene_que_ser_si
from app.modelos.tipos import HorasPorSemana, Promedio, Semestre, Sueldo, Texto
from app.modelos.vacante import Modalidad, TipoDePuesto

TEXTO_MAXIMO = 2000         # descripciones (TEXT en la base)
URL_MAXIMO = 500
LISTA_MAXIMO = 30


def _url(valor: str | None) -> str | None:
    if valor is None:
        return None
    if not valor.lower().startswith(("https://", "http://")) or "." not in valor or " " in valor:
        raise ValueError("No es una dirección web válida.")
    return valor


Url = Annotated[str, Field(min_length=1, max_length=URL_MAXIMO), AfterValidator(_url)]
TextoLargo = Annotated[str, Field(min_length=1, max_length=TEXTO_MAXIMO)]


class RegistroDeEstudiante(Entrada):
    nombre_completo: Texto(largos.ESTUDIANTE_NOMBRE_COMPLETO)
    es_mayor_de_edad: Annotated[bool, _tiene_que_ser_si("Tienes que tener 18 años o más.")]
    acepto_terminos: Annotated[bool, _tiene_que_ser_si("Tienes que aceptar el aviso de privacidad y los términos.")]

    model_config = {"json_schema_extra": {"examples": [
        {"nombre_completo": "Ana García", "es_mayor_de_edad": True, "acepto_terminos": True}]}}


class CambiosDePerfil(Entrada):
    nombre_completo: Texto(largos.ESTUDIANTE_NOMBRE_COMPLETO) | None = None
    ciudad_id: IdDeCatalogo | None = None
    universidad_id: IdDeCatalogo | None = None
    carrera_id: IdDeCatalogo | None = None
    semestre: Semestre | None = None
    promedio: Promedio | None = None
    fecha_graduacion: date | None = None       # se guarda el día 1 del mes
    bio: Texto(largos.ESTUDIANTE_BIO) | None = None
    sobre_mi: Texto(largos.ESTUDIANTE_SOBRE_MI) | None = None
    linkedin_url: Url | None = None
    github_url: Url | None = None
    portafolio_url: Url | None = None
    horas_por_semana: HorasPorSemana | None = None
    disponible_desde: date | None = None
    sueldo_minimo_deseado: Sueldo | None = None
    # Versión 11: si la vacante no muestra el sueldo, que su preferencia de sueldo no cuente (en vez de no cumplida)
    ignora_sueldo_no_divulgado: bool | None = None
    perfil_visible: bool | None = None

    model_config = {"json_schema_extra": {"examples": [{
        "universidad_id": 4, "carrera_id": 12, "semestre": 7, "promedio": 8.7, "fecha_graduacion": "2027-06-01",
        "bio": "Datos y café", "perfil_visible": True}]}}


ColumnasDePerfil = tuple(CambiosDePerfil.model_fields)


class Ids(Entrada):
    ids: Annotated[list[IdDeCatalogo], Field(max_length=LISTA_MAXIMO)]


class AreasDeInteres(Entrada):
    ids: Annotated[list[IdDeCatalogo], Field(max_length=3)]


class TiposDePuesto(Entrada):
    tipos: Annotated[list[TipoDePuesto], Field(max_length=4)]


class Modalidades(Entrada):
    modalidades: Annotated[list[Modalidad], Field(max_length=3)]


# Versión 10: las preferencias que cuentan para el match, en orden de importancia (la primera, la más importante)
Preferencia = Literal["area_interes", "tipo_puesto", "modalidad", "ciudad", "sueldo", "disponibilidad"]


class Prioridades(Entrada):
    preferencias: Annotated[list[Preferencia], Field(max_length=6)]


class HabilidadDelEstudiante(Entrada):
    habilidad_id: IdDeCatalogo
    nivel: Literal["domina", "conoce", "basico"] = "conoce"   # Avanzado · Intermedio · Básico


class HabilidadesDelEstudiante(Entrada):
    habilidades: Annotated[list[HabilidadDelEstudiante], Field(max_length=60)]


class IdiomaDelEstudiante(Entrada):
    idioma_id: IdDeCatalogo
    nivel: Literal["nativo", "A1", "A2", "B1", "B2", "C1", "C2"]
    certificacion: Texto(largos.ESTUDIANTE_IDIOMA_CERTIFICACION) | None = None


class IdiomasDelEstudiante(Entrada):
    idiomas: Annotated[list[IdiomaDelEstudiante], Field(max_length=15)]


# --- Experiencias, actividades y proyectos ------------------------------------------

def _fechas_en_orden(self):
    inicio, fin = getattr(self, "fecha_inicio", None), getattr(self, "fecha_fin", None)
    if inicio is not None and fin is not None and fin < inicio:
        raise ValueError("La fecha de fin no puede ser antes de la de inicio.")
    return self


class Experiencia(Entrada):
    organizacion: Texto(largos.EXPERIENCIA_ORGANIZACION)
    puesto: Texto(largos.EXPERIENCIA_PUESTO)
    fecha_inicio: date
    fecha_fin: date | None = None
    descripcion: TextoLargo | None = None
    fechas_en_orden = model_validator(mode="after")(_fechas_en_orden)


class CambiosDeExperiencia(Entrada):
    organizacion: Texto(largos.EXPERIENCIA_ORGANIZACION) | None = None
    puesto: Texto(largos.EXPERIENCIA_PUESTO) | None = None
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    descripcion: TextoLargo | None = None
    fechas_en_orden = model_validator(mode="after")(_fechas_en_orden)


class Actividad(Entrada):
    titulo: Texto(largos.ACTIVIDAD_EXTRACURRICULAR_TITULO)
    organizacion: Texto(largos.ACTIVIDAD_EXTRACURRICULAR_ORGANIZACION) | None = None
    descripcion: TextoLargo | None = None
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    fechas_en_orden = model_validator(mode="after")(_fechas_en_orden)


class CambiosDeActividad(Entrada):
    titulo: Texto(largos.ACTIVIDAD_EXTRACURRICULAR_TITULO) | None = None
    organizacion: Texto(largos.ACTIVIDAD_EXTRACURRICULAR_ORGANIZACION) | None = None
    descripcion: TextoLargo | None = None
    fecha_inicio: date | None = None
    fecha_fin: date | None = None
    fechas_en_orden = model_validator(mode="after")(_fechas_en_orden)


class Proyecto(Entrada):
    titulo: Texto(largos.PROYECTO_TITULO)
    categoria: Texto(largos.PROYECTO_CATEGORIA) | None = None
    anio: Annotated[int, Field(ge=1990, le=2100)] | None = None
    descripcion: TextoLargo | None = None
    herramientas: Texto(largos.PROYECTO_HERRAMIENTAS) | None = None
    enlace: Url | None = None


class CambiosDeProyecto(Entrada):
    titulo: Texto(largos.PROYECTO_TITULO) | None = None
    categoria: Texto(largos.PROYECTO_CATEGORIA) | None = None
    anio: Annotated[int, Field(ge=1990, le=2100)] | None = None
    descripcion: TextoLargo | None = None
    herramientas: Texto(largos.PROYECTO_HERRAMIENTAS) | None = None
    enlace: Url | None = None


# Qué tabla y columnas usa cada lista (nombres de lista fija; nunca del usuario)
LISTAS_DEL_PERFIL = {
    "experiencias": ("experiencia", tuple(Experiencia.model_fields), Experiencia, CambiosDeExperiencia,
                     "fecha_fin DESC NULLS FIRST, fecha_inicio DESC, id DESC", ("organizacion", "puesto", "fecha_inicio")),
    "actividades": ("actividad_extracurricular", tuple(Actividad.model_fields), Actividad, CambiosDeActividad,
                    "fecha_inicio DESC NULLS LAST, id DESC", ("titulo",)),
    "proyectos": ("proyecto", tuple(Proyecto.model_fields), Proyecto, CambiosDeProyecto,
                  "anio DESC NULLS LAST, id DESC", ("titulo",)),
}

TipoDeDocumento = Literal["cv", "carta_recomendacion", "carta_motivacion", "kardex", "portafolio",
                          "comprobante_inscripcion"]


class CambioDeDocumento(Entrada):
    es_predeterminado: Literal[True]
