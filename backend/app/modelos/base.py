"""Bases de todos los modelos.

- Entrada: un campo que no existe da error; a los textos se les quitan los
  espacios de los lados.
- Salida: sólo los campos declarados. Nunca se devuelve una fila completa.
"""
from pydantic import BaseModel, ConfigDict


class Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Salida(BaseModel):
    model_config = ConfigDict(extra="ignore")
