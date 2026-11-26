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
