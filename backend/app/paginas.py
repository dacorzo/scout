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

Listas en orden alfabético (catálogos): `pedido_de_pagina_por_nombre` y
`armar_pagina_por_nombre`; la marca guarda el nombre y el id de la última
fila, y la consulta usa `(nombre, id) > (:despues_nombre, :despues_id)`.
Una marca de un tipo no sirve en una lista del otro (422).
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
class MarcaDeNombre:
    nombre: str
    id: int


@dataclass(frozen=True)
class PedidoDePagina:
    limite: int
    despues: Marca | MarcaDeNombre | None
    por_nombre: bool = False

    def parametros(self) -> dict:
        """Los parámetros para la consulta (ver el ejemplo de arriba)."""
        if self.por_nombre:
            return {"despues_nombre": self.despues.nombre if self.despues else None,
                    "despues_id": self.despues.id if self.despues else None,
                    "limite_mas_uno": self.limite + 1}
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


# ---------------------------------------------------------------------------
# Listas en orden alfabético (catálogos)
# ---------------------------------------------------------------------------
def codificar_marca_de_nombre(nombre: str, id_: int) -> str:
    crudo = json.dumps(["n", nombre, id_], separators=(",", ":"), ensure_ascii=False).encode()
    return base64.urlsafe_b64encode(crudo).decode().rstrip("=")


def decodificar_marca_de_nombre(marca: str) -> MarcaDeNombre:
    try:
        crudo = base64.urlsafe_b64decode(marca + "=" * (-len(marca) % 4))
        clase, nombre, id_ = json.loads(crudo)
    except (binascii.Error, ValueError, TypeError, UnicodeDecodeError):
        raise _marca_invalida() from None
    if clase != "n" or not isinstance(nombre, str) or isinstance(id_, bool) or not isinstance(id_, int):
        raise _marca_invalida()
    return MarcaDeNombre(nombre, id_)


def pedido_de_pagina_por_nombre(
    limite: int = Query(LIMITE_POR_OMISION, ge=1, le=LIMITE_MAXIMO, description="Cuántos elementos por página (1 a 100)."),
    despues: str | None = Query(None, max_length=400, description="La marca `siguiente` de la página anterior."),
) -> PedidoDePagina:
    return PedidoDePagina(limite, decodificar_marca_de_nombre(despues) if despues else None, por_nombre=True)


def armar_pagina_por_nombre(filas: list, pedido: PedidoDePagina) -> dict:
    """Como `armar_pagina`, para filas con `nombre` e `id` en orden alfabético."""
    hay_mas = len(filas) > pedido.limite
    filas = filas[: pedido.limite]
    siguiente = codificar_marca_de_nombre(filas[-1]["nombre"], filas[-1]["id"]) if hay_mas and filas else None
    return {"elementos": filas, "siguiente": siguiente}


# ---------------------------------------------------------------------------
# Listas por match (Descubrir, sugeridos): la marca guarda el match, la fecha y el id
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class MarcaDeMatch:
    match: int
    fecha: datetime
    id: int | str


def codificar_marca_de_match(match: int, fecha: datetime, id_: int | str) -> str:
    crudo = json.dumps(["m", int(match), fecha.isoformat(), id_], separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(crudo).decode().rstrip("=")


def decodificar_marca_de_match(marca: str) -> MarcaDeMatch:
    try:
        crudo = base64.urlsafe_b64decode(marca + "=" * (-len(marca) % 4))
        clase, match, fecha_texto, id_ = json.loads(crudo)
        fecha = datetime.fromisoformat(fecha_texto)
    except (binascii.Error, ValueError, TypeError, UnicodeDecodeError):
        raise _marca_invalida() from None
    if (clase != "m" or isinstance(match, bool) or not isinstance(match, int) or fecha.tzinfo is None
            or isinstance(id_, bool) or not isinstance(id_, (int, str))):
        raise _marca_invalida()
    return MarcaDeMatch(match, fecha, id_)


def pedido_de_pagina_por_match(
    limite: int = Query(LIMITE_POR_OMISION, ge=1, le=LIMITE_MAXIMO, description="Cuántos elementos por página (1 a 100)."),
    despues: str | None = Query(None, max_length=300, description="La marca `siguiente` de la página anterior."),
) -> PedidoDePagina:
    return PedidoDePagina(limite, decodificar_marca_de_match(despues) if despues else None)


def parametros_por_match(pedido: PedidoDePagina) -> dict:
    m = pedido.despues
    return {"despues_match": m.match if m else None, "despues_fecha": m.fecha if m else None,
            "despues_id": m.id if m else None, "limite_mas_uno": pedido.limite + 1}


def armar_pagina_por_match(filas: list, pedido: PedidoDePagina, match_de, fecha_de, id_de) -> dict:
    hay_mas = len(filas) > pedido.limite
    filas = filas[: pedido.limite]
    siguiente = (codificar_marca_de_match(match_de(filas[-1]), fecha_de(filas[-1]), id_de(filas[-1]))
                 if hay_mas and filas else None)
    return {"elementos": filas, "siguiente": siguiente}
