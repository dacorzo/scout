from typing import Literal

from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.tipos import Texto
from app.modelos.base import Salida


class Ciudad(Salida):
    id: int
    nombre: str
    estado: str


class Carrera(Salida):
    id: int
    nombre: str


class Valor(Salida):
    id: int
    nombre: str


class PaginaDeCiudades(Salida):
    elementos: list[Ciudad]
    siguiente: str | None

    model_config = {"json_schema_extra": {"examples": [{
        "elementos": [{"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"}],
        "siguiente": None,
    }]}}


class PaginaDeCarreras(Salida):
    elementos: list[Carrera]
    siguiente: str | None

    model_config = {"json_schema_extra": {"examples": [{
        "elementos": [{"id": 1, "nombre": "Actuaría"}, {"id": 2, "nombre": "Administración"}],
        "siguiente": "WyJuIiwiQWRtaW5pc3RyYWNpw7NuIiwyXQ",
    }]}}


class Universidad(Salida):
    id: int
    nombre: str
    siglas: str | None


class PaginaDeUniversidades(Salida):
    elementos: list[Universidad]
    siguiente: str | None

    model_config = {"json_schema_extra": {"examples": [{
        "elementos": [{"id": 4, "nombre": "Instituto Tecnológico Autónomo de México", "siglas": "ITAM"}],
        "siguiente": None}]}}


class Catalogo(Salida):
    id: int
    nombre: str


class Habilidad(Salida):
    id: int
    nombre: str
    tipo: Literal["tecnica", "blanda"]
    aprobada: bool


class HabilidadPropuesta(Habilidad):
    parecidas: list[Habilidad] = []


class PaginaDeHabilidades(Salida):
    elementos: list[Habilidad]
    siguiente: str | None

    model_config = {"json_schema_extra": {"examples": [{
        "elementos": [{"id": 1, "nombre": "Python", "tipo": "tecnica", "aprobada": True}], "siguiente": None}]}}


class HabilidadNueva(Entrada):
    nombre: Texto(largos.HABILIDAD_NOMBRE)
    tipo: Literal["tecnica", "blanda"]


class ValorNuevo(Entrada):
    nombre: Texto(largos.VALOR_NOMBRE)


class ValorPropuesto(Salida):
    id: int
    nombre: str
    aprobado: bool
