"""Migración 0011 (versión 11): semestre y promedio mínimos imprescindibles, y sueldo no divulgado."""
from sqlalchemy import text

from tests.conftest import ESTUDIANTE


def test_columnas_nuevas_apagadas_por_omision(conexion, ids):
    fila = conexion.execute(text(
        "SELECT semestre_minimo_imprescindible, promedio_minimo_imprescindible FROM vacante WHERE id = :v"),
        {"v": ids["vacante_a"]}).one()
    assert tuple(fila) == (False, False)
    assert conexion.execute(text("SELECT ignora_sueldo_no_divulgado FROM estudiante WHERE usuario_id = :e"),
                            {"e": ESTUDIANTE}).scalar_one() is False
