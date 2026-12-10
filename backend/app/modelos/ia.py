from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from app.modelos.base import Salida


class CostoDelDia(Salida):
    dia: date
    llamadas: int
    tokens_entrada: int
    tokens_salida: int
    tokens_cache_lectura: int
    tokens_cache_escritura: int
    costo_usd: Decimal
    terminos_revisados: int
    uniones: int
    errores: int


class TotalDeCostos(Salida):
    llamadas: int
    tokens_entrada: int
    tokens_salida: int
    tokens_cache_lectura: int
    tokens_cache_escritura: int
    costo_usd: Decimal
    terminos_revisados: int
    uniones: int
    errores: int


class CostosDeIA(Salida):
    desde: date
    hasta: date
    dias: list[CostoDelDia]
    total: TotalDeCostos


class Union(Salida):
    id: int
    catalogo: Literal["habilidad", "carrera"]
    b_id: int | None
    b_nombre: str
    a_id: int
    a_nombre: str | None
    capa: Literal["al_proponer", "ia", "revision_inicial"]
    unida_en: datetime
    deshecha_en: datetime | None
    uso_ia_id: int | None


class PaginaDeUniones(Salida):
    elementos: list[Union]
    siguiente: str | None


class UnionDeshecha(Salida):
    id: int
    catalogo: Literal["habilidad", "carrera"]
    b_id: int
    a_id: int
