from typing import Literal
from uuid import UUID

from app.modelos import largos
from app.modelos.base import Entrada, Salida
from app.modelos.tipos import Texto


class EmpresaDelReclutador(Salida):
    id: int
    nombre: str
    estado_verificacion: Literal["en_revision", "verificada", "rechazada"]


class ReclutadorYo(Salida):
    usuario_id: UUID
    nombre_completo: str
    puesto: str | None
    papel: Literal["administrador", "miembro"]
    empresa: EmpresaDelReclutador

    model_config = {
        "json_schema_extra": {
            "examples": [{
                "usuario_id": "6f1c2a9e-1b2c-4d3e-8f90-123456789abc",
                "nombre_completo": "Ana López",
                "puesto": "Líder de Talento",
                "papel": "administrador",
                "empresa": {"id": 1, "nombre": "Datos del Norte", "estado_verificacion": "verificada"},
            }]
        }
    }


class CambiosDeYo(Entrada):
    nombre_completo: Texto(largos.RECLUTADOR_NOMBRE_COMPLETO) | None = None
    puesto: Texto(largos.RECLUTADOR_PUESTO) | None = None

    model_config = {"json_schema_extra": {"examples": [{"nombre_completo": "Ana López", "puesto": "Head of Talent"}]}}


class MiembroDelEquipo(Salida):
    usuario_id: UUID
    nombre_completo: str
    puesto: str | None
    papel: Literal["administrador", "miembro"]
    soy_yo: bool


class CambioDePapel(Entrada):
    papel: Literal["administrador", "miembro"]
