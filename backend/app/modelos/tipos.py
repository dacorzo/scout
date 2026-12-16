"""Tipos de dato reusables con sus límites.

Los largos máximos son los de db/schema.sql (tests/test_largos.py revisa que
coincidan). Úsalos así:  nombre: Texto(largos.EMPRESA_NOMBRE)
"""
from decimal import Decimal
from typing import Annotated

from pydantic import AfterValidator, EmailStr, Field, HttpUrl


def Texto(maximo: int, minimo: int = 1):
    """Texto(150) = texto de 1 a 150 caracteres (sin contar los espacios de los lados)."""
    return Annotated[str, Field(min_length=minimo, max_length=maximo)]

Semestre = Annotated[int, Field(ge=1, le=14)]
Promedio = Annotated[Decimal, Field(ge=0, le=10, max_digits=4, decimal_places=2)]
Sueldo = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]
SueldoDeVacante = Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]   # versión 11: positivo
HorasPorSemana = Annotated[int, Field(ge=1, le=48)]
Anio = Annotated[int, Field(ge=1800, le=2100)]
Correo = Annotated[EmailStr, Field(max_length=255)]
DireccionWeb = Annotated[HttpUrl, AfterValidator(str)]   # https://… válida; se guarda como texto
