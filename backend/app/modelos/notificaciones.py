from datetime import datetime
from typing import Literal

from app.modelos.base import Salida

TipoDeNotificacion = Literal[
    "invitacion", "entrevista_agendada", "cambio_de_estado", "vistas_al_perfil", "oferta", "rechazo",
    "nuevo_interes", "super_like", "nueva_aplicacion", "entrevista_hoy", "oferta_aceptada",
    "cierra_pronto", "nuevos_interesados", "recordatorio_borrador", "candidatos_en_espera", "sistema"]


class Notificacion(Salida):
    id: int
    tipo: TipoDeNotificacion
    titulo: str
    cuerpo: str | None
    vacante_id: int | None
    postulacion_id: int | None
    entrevista_id: int | None
    leida_en: datetime | None
    creada_en: datetime


EJEMPLO = {"id": 41, "tipo": "invitacion", "titulo": "Nopal Analytics te invitó a aplicar",
           "cuerpo": "Analista de Datos · tienes hasta el 2026-12-07", "vacante_id": 3, "postulacion_id": 12,
           "entrevista_id": None, "leida_en": None, "creada_en": "2026-11-30T16:02:11.120Z"}


class PaginaDeNotificaciones(Salida):
    elementos: list[Notificacion]
    siguiente: str | None

    model_config = {"json_schema_extra": {"examples": [{"elementos": [EJEMPLO], "siguiente": None}]}}


class NoLeidas(Salida):
    no_leidas: int


class Marcadas(Salida):
    marcadas: int
