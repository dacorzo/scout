"""Lo que reciben las llamadas del camino de una postulación (las dos apps)."""
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, model_validator

from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.estudiante import TipoDeDocumento, Url
from app.modelos.tipos import HorasPorSemana, Sueldo, Texto
from app.modelos.vacante import Modalidad

ModalidadDeEntrevista = Literal["videollamada", "presencial", "telefono"]
Duracion = Annotated[int, Field(ge=5, le=480)]
Meses = Annotated[int, Field(ge=1, le=60)]
TEXTO_DE_NOTA_MAXIMO = 2000
MENSAJE_DE_OFERTA_MAXIMO = 2000


class Invitacion(Entrada):
    estudiante_id: UUID
    invitacion_vence: date | None = None       # 7 días si no llega (R12)

    model_config = {"json_schema_extra": {"examples": [{"estudiante_id": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc"}]}}


class RevisionDeDocumento(Entrada):
    estado: Literal["aprobado", "requiere_cambios", "pendiente"]


class NuevaEntrevista(Entrada):
    enlace_agenda: Url | None = None
    inicia_en: datetime | None = None
    duracion_min: Duracion = 30
    modalidad: ModalidadDeEntrevista = "videollamada"
    enlace: Url | None = None
    mensaje: Texto(largos.ENTREVISTA_MENSAJE) | None = None          # lo que la empresa le escribe al estudiante
    preparacion: Texto(largos.ENTREVISTA_PREPARACION) | None = None  # cómo prepararse, una idea por renglón

    @model_validator(mode="after")
    def _algo(self):
        if self.enlace_agenda is None and self.inicia_en is None:
            raise ValueError("Manda la liga para agendar (enlace_agenda) o la hora (inicia_en).")
        if self.inicia_en is not None and self.inicia_en.tzinfo is None:
            raise ValueError("La hora tiene que llevar zona horaria.")
        return self

    model_config = {"json_schema_extra": {"examples": [{"enlace_agenda": "https://calendly.com/nopal/30min"}]}}


class CambiosDeEntrevista(Entrada):
    inicia_en: datetime | None = None
    duracion_min: Duracion | None = None
    modalidad: ModalidadDeEntrevista | None = None
    enlace: Url | None = None
    enlace_agenda: Url | None = None
    mensaje: Texto(largos.ENTREVISTA_MENSAJE) | None = None
    preparacion: Texto(largos.ENTREVISTA_PREPARACION) | None = None
    estado: Literal["realizada", "cancelada"] | None = None

    @model_validator(mode="after")
    def _zona(self):
        if self.inicia_en is not None and self.inicia_en.tzinfo is None:
            raise ValueError("La hora tiene que llevar zona horaria.")
        return self


class Agendar(Entrada):
    inicia_en: datetime | None = None    # sin hora: sólo avisa que ya agendó en la liga de la empresa
    entrevista_id: int | None = None

    @model_validator(mode="after")
    def _zona(self):
        if self.inicia_en is not None and self.inicia_en.tzinfo is None:
            raise ValueError("La hora tiene que llevar zona horaria.")
        return self

    model_config = {"json_schema_extra": {"examples": [{"inicia_en": "2026-12-03T17:00:00-06:00"}]}}


class NuevaOferta(Entrada):
    sueldo_mensual: Sueldo
    frecuencia_pago: Texto(largos.OFERTA_FRECUENCIA_PAGO) = "quincenal"
    fecha_inicio: date
    duracion_meses: Meses
    horas_por_semana: HorasPorSemana | None = None
    modalidad: Modalidad | None = None
    mensaje: Annotated[str, Field(min_length=1, max_length=MENSAJE_DE_OFERTA_MAXIMO)] | None = None
    responder_antes_de: date

    model_config = {"json_schema_extra": {"examples": [{
        "sueldo_mensual": 18000, "fecha_inicio": "2027-01-11", "duracion_meses": 6, "responder_antes_de": "2026-12-10",
        "mensaje": "¡Nos encantaría que te unieras!"}]}}


class CambiosDeOferta(Entrada):
    sueldo_mensual: Sueldo | None = None
    frecuencia_pago: Texto(largos.OFERTA_FRECUENCIA_PAGO) | None = None
    fecha_inicio: date | None = None
    duracion_meses: Meses | None = None
    horas_por_semana: HorasPorSemana | None = None
    modalidad: Modalidad | None = None
    mensaje: Annotated[str, Field(min_length=1, max_length=MENSAJE_DE_OFERTA_MAXIMO)] | None = None
    responder_antes_de: date | None = None


class Rechazo(Entrada):
    motivo: Texto(largos.POSTULACION_MOTIVO_RECHAZO)
    mensaje: Texto(largos.POSTULACION_MENSAJE_RECHAZO)  # obligatorio: el estudiante siempre sabe por qué

    model_config = {"json_schema_extra": {"examples": [{
        "motivo": "Buscamos más experiencia en SQL",
        "mensaje": "Gracias por tu interés. Esta vez buscamos a alguien con más experiencia en SQL."}]}}


class NuevaNota(Entrada):
    texto: Annotated[str, Field(min_length=1, max_length=TEXTO_DE_NOTA_MAXIMO)]
    compartida_con_equipo: bool = False
    respuesta_a: int | None = None


class CambiosDeNota(Entrada):
    texto: Annotated[str, Field(min_length=1, max_length=TEXTO_DE_NOTA_MAXIMO)] | None = None
    compartida_con_equipo: bool | None = None


class Respuesta(Entrada):
    pregunta_id: int
    texto: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    si_no: bool | None = None
    opcion_id: int | None = None


class Aplicacion(Entrada):
    cv_id: int | None = None                      # el predeterminado si no llega
    documentos: dict[TipoDeDocumento, int] = {}   # {tipo: documento_id} de los que pide la vacante
    respuestas: Annotated[list[Respuesta], Field(max_length=5)] = []
    nota_empresa: Texto(largos.POSTULACION_NOTA_EMPRESA) | None = None

    model_config = {"json_schema_extra": {"examples": [{
        "cv_id": 7, "documentos": {"kardex": 9},
        "respuestas": [{"pregunta_id": 21, "texto": "Mi modelo de abandono"}, {"pregunta_id": 22, "si_no": True}],
        "nota_empresa": "Puedo empezar en enero."}]}}
