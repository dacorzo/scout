from app.modelos.base import Salida


class Prendido(Salida):
    status: str


class Listo(Salida):
    base: str
    version: str
