"""Lo que recibe y contesta Publicar vacante (los 5 pasos) y Mis vacantes."""
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field, model_validator

from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.empresa import IdDeCatalogo
from app.modelos.tipos import HorasPorSemana, Promedio, Semestre, SueldoDeVacante, Texto

# Columnas TEXT del esquema: el límite lo pone el backend.
TEXTO_LARGO_MAXIMO = 5000
LISTA_MAXIMO = 30
PREGUNTAS_MAXIMO = 5
OPCIONES_MAXIMO = 10

Modalidad = Literal["hibrido", "remoto", "presencial"]
TipoDePuesto = Literal["practicas_profesionales", "medio_tiempo", "tiempo_completo", "proyecto"]
TipoDeDocumento = Literal["cv", "carta_recomendacion", "carta_motivacion", "kardex", "portafolio",
                          "comprobante_inscripcion"]
EstadoDeVacante = Literal["borrador", "activa", "pausada", "cerrada"]
Moneda = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
TextoLargo = Annotated[str, Field(min_length=1, max_length=TEXTO_LARGO_MAXIMO)]
Meses = Annotated[int, Field(ge=1, le=60)]


class DatosDeVacante(Entrada):
    """Pasos 1, 2 y 4 (lo que no es lista). Todo es opcional en un borrador."""
    titulo: Texto(largos.VACANTE_TITULO) | None = None
    departamento: Texto(largos.VACANTE_DEPARTAMENTO) | None = None
    area_interes_id: IdDeCatalogo | None = None
    modalidad: Modalidad | None = None
    ciudad_id: IdDeCatalogo | None = None
    colonia: Texto(largos.VACANTE_COLONIA) | None = None
    tipo: TipoDePuesto | None = None
    horas_por_semana: HorasPorSemana | None = None
    # Versión 11: el rango de sueldo es obligatorio para publicar (positivo; en un borrador puede faltar).
    # sueldo_visible = false lo esconde a los estudiantes, pero igual se pide.
    sueldo_minimo: SueldoDeVacante | None = None
    sueldo_maximo: SueldoDeVacante | None = None
    sueldo_visible: bool | None = None
    moneda: Moneda | None = None
    fecha_limite: date | None = None
    candidato_ideal: TextoLargo | None = None
    semestre_minimo: Semestre | None = None
    # Versión 11: semestre y promedio mínimos sólo cuentan para el match si son imprescindibles
    semestre_minimo_imprescindible: bool | None = None
    # Versión 10: requisitos mínimos del match (quien no los cumple tiene 0 % y no ve la vacante en Descubrir)
    promedio_minimo: Promedio | None = None
    promedio_minimo_imprescindible: bool | None = None
    solo_carreras_preferidas: bool | None = None
    solo_universidades_preferidas: bool | None = None
    descripcion: TextoLargo | None = None
    cultura: TextoLargo | None = None
    duracion_meses: Meses | None = None
    fecha_inicio: date | None = None

    @model_validator(mode="after")
    def _sueldos(self):
        if (self.sueldo_minimo is not None and self.sueldo_maximo is not None
                and self.sueldo_maximo < self.sueldo_minimo):
            raise ValueError("El sueldo máximo no puede ser menor que el mínimo.")
        return self

    model_config = {"json_schema_extra": {"examples": [{
        "titulo": "Analista de Datos", "departamento": "Ingeniería de Datos", "area_interes_id": 2,
        "modalidad": "hibrido", "ciudad_id": 7, "tipo": "practicas_profesionales", "horas_por_semana": 30,
        "sueldo_minimo": 12000, "sueldo_maximo": 15000, "fecha_limite": "2026-12-20",
        "descripcion": "Vas a construir tableros…", "semestre_minimo": 6}]}}


class VacanteNueva(DatosDeVacante):
    titulo: Texto(largos.VACANTE_TITULO)


Columnas = tuple(DatosDeVacante.model_fields)       # las que se pueden cambiar (lista fija)


class ListaDeIds(Entrada):
    ids: Annotated[list[IdDeCatalogo], Field(max_length=LISTA_MAXIMO)]


class HabilidadDeVacante(Entrada):
    habilidad_id: IdDeCatalogo
    peso: Literal["necesaria", "suma_puntos"]
    # Versión 10: el nivel que pide. basico = Básico, conoce = Intermedio, domina = Avanzado (como el estudiante)
    nivel_requerido: Literal["basico", "conoce", "domina"] = "basico"


class HabilidadesDeVacante(Entrada):
    """En orden de importancia dentro de cada peso (el orden en que llegan)."""
    habilidades: Annotated[list[HabilidadDeVacante], Field(max_length=LISTA_MAXIMO)]


class Textos(Entrada):
    """Responsabilidades o beneficios, en orden."""
    textos: Annotated[list[Texto(largos.VACANTE_RESPONSABILIDAD_TEXTO)], Field(max_length=LISTA_MAXIMO)]


class Pregunta(Entrada):
    texto: Texto(largos.VACANTE_PREGUNTA_TEXTO)
    tipo: Literal["texto_libre", "si_no", "opcion_multiple"] = "texto_libre"
    privada: bool = False
    obligatoria: bool = True
    opciones: Annotated[list[Texto(largos.VACANTE_PREGUNTA_OPCION_TEXTO)], Field(max_length=OPCIONES_MAXIMO)] = []

    @model_validator(mode="after")
    def _opciones(self):
        if self.tipo == "opcion_multiple" and len(self.opciones) < 2:
            raise ValueError("Una pregunta de opción múltiple necesita al menos 2 opciones.")
        if self.tipo != "opcion_multiple" and self.opciones:
            raise ValueError("Sólo las preguntas de opción múltiple llevan opciones.")
        if len(set(o.lower() for o in self.opciones)) != len(self.opciones):
            raise ValueError("No repitas opciones.")
        return self


class Preguntas(Entrada):
    preguntas: Annotated[list[Pregunta], Field(max_length=PREGUNTAS_MAXIMO)]


class DocumentosRequeridos(Entrada):
    """Además del CV, que siempre va (mandar `cv` aquí no hace falta y se ignora)."""
    documentos: Annotated[list[TipoDeDocumento], Field(max_length=6)]


EJEMPLO_VACANTE = {
    "id": 3, "empresa_id": 1, "estado": "activa", "titulo": "Analista de Datos", "departamento": "Ingeniería de Datos",
    "area_interes": {"id": 2, "nombre": "Datos"}, "modalidad": "hibrido",
    "ciudad": {"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"}, "colonia": "Roma Norte",
    "tipo": "practicas_profesionales", "horas_por_semana": 30, "sueldo_minimo": "12000.00",
    "sueldo_maximo": "15000.00", "sueldo_visible": True, "moneda": "MXN", "fecha_limite": "2026-12-20",
    "candidato_ideal": "Alguien curioso…", "semestre_minimo": 6, "descripcion": "Vas a construir tableros…",
    "cultura": "Equipo pequeño…", "duracion_meses": 6, "fecha_inicio": "2027-01-11",
    "promedio_minimo": None, "semestre_minimo_imprescindible": True, "promedio_minimo_imprescindible": False,
    "solo_carreras_preferidas": False, "solo_universidades_preferidas": False,
    "creada_por": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc", "creada_en": "2026-11-28T15:00:00Z",
    "publicada_en": "2026-11-29T10:00:00Z", "cerrada_en": None,
    "carreras": [{"id": 12, "nombre": "Ciencia de Datos"}],
    "universidades": [{"id": 4, "nombre": "Instituto Tecnológico Autónomo de México", "siglas": "ITAM"}],
    "habilidades": [{"id": 1, "nombre": "Python", "tipo": "tecnica", "peso": "necesaria", "orden": 1,
                     "nivel_requerido": "conoce"}],
    "responsabilidades": ["Construir tableros en Power BI"], "beneficios": ["Mentora asignada"],
    "preguntas": [{"id": 9, "orden": 1, "texto": "¿Qué herramienta usas más?", "tipo": "opcion_multiple",
                   "privada": False, "obligatoria": True,
                   "opciones": [{"id": 1, "orden": 1, "texto": "Power BI"}, {"id": 2, "orden": 2, "texto": "Tableau"}]}],
    "documentos_requeridos": ["cv", "kardex"],
    "resumen": {"interesados": 14, "aplicaron": 6, "por_revisar": 3, "postulaciones": 20, "super_likes": 2,
                "visualizaciones": 310, "visualizaciones_semana": 85, "tasa_interes": 9, "dias_restantes": 20,
                "match_promedio": 74},
    "ya_aplicaron": True,
    "faltan_para_publicar": [],
}
