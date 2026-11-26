"""Los largos de app/modelos/largos.py son los de db/schema.sql."""
import re
from pathlib import Path

from app.modelos import largos

ESQUEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"


def _varchars_del_esquema() -> dict[str, int]:
    resultado = {}
    texto = ESQUEMA.read_text(encoding="utf-8")
    for tabla, cuerpo in re.findall(r"CREATE TABLE (\w+) \((.*?)\n\);", texto, re.S):
        for columna, n in re.findall(r"^\s+(\w+)\s+VARCHAR\((\d+)\)", cuerpo, re.M):
            resultado[f"{tabla}_{columna}".upper()] = int(n)
    return resultado


def test_largos_iguales_al_esquema():
    esquema = _varchars_del_esquema()
    propios = {k: v for k, v in vars(largos).items() if k.isupper()}
    assert propios == esquema
