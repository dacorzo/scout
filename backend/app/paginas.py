"""Listas por páginas.

- Parámetros: `limite` (20 por omisión, máximo 100) y `despues` (la marca que
  devolvió la página anterior).
- Respuesta: {"elementos": [...], "siguiente": "<marca>" | null}.
- La marca guarda la fecha y el id de la última fila (no «sáltate N filas»):
  si entran filas nuevas, no se repite ni se brinca ninguna. El orden siempre
  desempata por id.

Cómo se usa en una consulta (orden de lo más nuevo a lo más viejo):

    WHERE <filtro del dueño>
      AND (CAST(:despues_fecha AS timestamptz) IS NULL
           OR (creada_en, id) < (:despues_fecha, :despues_id))
    ORDER BY creada_en DESC, id DESC
    LIMIT :limite_mas_uno
"""
import base64
import binascii
import json
from dataclasses import dataclass
from datetime import datetime
from typing import Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel

from app.errores import CampoConError, error_de_validacion

T = TypeVar("T")

LIMITE_POR_OMISION = 20
LIMITE_MAXIMO = 100


class Pagina(BaseModel, Generic[T]):
    elementos: list[T]
    siguiente: str | None


@dataclass(frozen=True)
class Marca:
    fecha: datetime
    id: int | str


@dataclass(frozen=True)
class PedidoDePagina:
    limite: int
    despues: Marca | None

    def parametros(self) -> dict:
        """Los parámetros para la consulta (ver el ejemplo de arriba)."""
        return {
            "despues_fecha": self.despues.fecha if self.despues else None,
            "despues_id": self.despues.id if self.despues else None,
            "limite_mas_uno": self.limite + 1,
        }


def codificar_marca(fecha: datetime, id_: int | str) -> str:
    crudo = json.dumps([fecha.isoformat(), id_], separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(crudo).decode().rstrip("=")


def _marca_invalida():
    return error_de_validacion([CampoConError("despues", "La marca de página no es válida.")])


def decodificar_marca(marca: str) -> Marca:
    try:
        crudo = base64.urlsafe_b64decode(marca + "=" * (-len(marca) % 4))
        fecha_texto, id_ = json.loads(crudo)
        fecha = datetime.fromisoformat(fecha_texto)
    except (binascii.Error, ValueError, TypeError, UnicodeDecodeError):
        raise _marca_invalida() from None
    if fecha.tzinfo is None or isinstance(id_, bool) or not isinstance(id_, (int, str)):
        raise _marca_invalida()
    return Marca(fecha, id_)


def pedido_de_pagina(
    limite: int = Query(LIMITE_POR_OMISION, ge=1, le=LIMITE_MAXIMO, description="Cuántos elementos por página (1 a 100)."),
    despues: str | None = Query(None, max_length=200, description="La marca `siguiente` de la página anterior."),
) -> PedidoDePagina:
    return PedidoDePagina(limite, decodificar_marca(despues) if despues else None)


def armar_pagina(filas: list, pedido: PedidoDePagina, fecha_de, id_de) -> dict:
    """`filas` viene de una consulta con LIMIT limite + 1; la fila de más dice si hay otra página."""
    hay_mas = len(filas) > pedido.limite
    filas = filas[: pedido.limite]
    siguiente = codificar_marca(fecha_de(filas[-1]), id_de(filas[-1])) if hay_mas and filas else None
    return {"elementos": filas, "siguiente": siguiente}
