"""Normalizar un nombre de catálogo para compararlo: minúsculas, sin acentos y sin espacios de más.

No se quitan `+`, `#` ni `.`: C, C++ y C# son habilidades distintas.
"""
import difflib
import re
import unicodedata

_ESPACIOS = re.compile(r"\s+")


def normalizar(texto: str) -> str:
    sin_acentos = "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))
    return _ESPACIOS.sub(" ", sin_acentos.casefold()).strip()


def parecidas(texto: str, candidatas: list[dict], n: int = 3, corte: float = 0.75) -> list[dict]:
    """Hasta `n` de `candidatas` (dicts con `nombre`) con letras parecidas a `texto`. Sólo para sugerir."""
    buscado = normalizar(texto)
    por_nombre: dict[str, dict] = {}
    for c in candidatas:
        por_nombre.setdefault(normalizar(c["nombre"]), c)
    cercanas = difflib.get_close_matches(buscado, list(por_nombre), n=n, cutoff=corte)
    return [por_nombre[c] for c in cercanas if c != buscado]
