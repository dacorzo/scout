"""Migración 0010 (versión 10): el match nuevo (nivel pedido, requisitos mínimos, prioridades del estudiante)."""
import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from tests.conftest import ESTUDIANTE


def test_tabla_nueva_con_seguridad_por_filas_y_sin_permisos(conexion):
    assert conexion.execute(text(
        "SELECT relrowsecurity FROM pg_class WHERE relname = 'estudiante_prioridad' "
        "AND relnamespace = 'public'::regnamespace")).scalar_one() is True
    assert conexion.execute(text(
        "SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' "
        "AND table_name = 'estudiante_prioridad' AND grantee IN ('anon', 'authenticated', 'PUBLIC')")).scalar_one() == 0


def test_columnas_nuevas_con_sus_valores_por_defecto(conexion, ids):
    v = ids["vacante_a"]
    fila = conexion.execute(text(
        "SELECT promedio_minimo, solo_carreras_preferidas, solo_universidades_preferidas FROM vacante WHERE id = :v"),
        {"v": v}).one()
    assert tuple(fila) == (None, False, False)
    h = conexion.execute(text("INSERT INTO habilidad (nombre, tipo) VALUES ('Zzz v10', 'tecnica') RETURNING id")).scalar_one()
    conexion.execute(text("INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden) "
                          "VALUES (:v, :h, 'necesaria', 99)"), {"v": v, "h": h})
    assert conexion.execute(text("SELECT nivel_requerido::text FROM vacante_habilidad WHERE vacante_id = :v "
                                 "AND habilidad_id = :h"), {"v": v, "h": h}).scalar_one() == "basico"


def test_promedio_minimo_entre_0_y_10(conexion, ids):
    with pytest.raises(IntegrityError):
        with conexion.begin_nested():
            conexion.execute(text("UPDATE vacante SET promedio_minimo = 10.5 WHERE id = :v"), {"v": ids["vacante_a"]})


def test_prioridades_sin_lugares_repetidos_al_terminar_la_transaccion(conexion):
    conexion.execute(text("INSERT INTO estudiante_prioridad VALUES (:e, 'ciudad', 1), (:e, 'sueldo', 2)"),
                     {"e": ESTUDIANTE})
    # Intercambiar lugares en dos pasos se puede: la regla se revisa al final (DEFERRABLE)
    with conexion.begin_nested():
        conexion.execute(text("UPDATE estudiante_prioridad SET posicion = 2 WHERE estudiante_id = :e AND preferencia = 'ciudad'"),
                         {"e": ESTUDIANTE})
        conexion.execute(text("UPDATE estudiante_prioridad SET posicion = 1 WHERE estudiante_id = :e AND preferencia = 'sueldo'"),
                         {"e": ESTUDIANTE})
    with pytest.raises(IntegrityError):
        with conexion.begin_nested():
            conexion.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
            conexion.execute(text("INSERT INTO estudiante_prioridad VALUES (:e, 'modalidad', 1)"), {"e": ESTUDIANTE})
    with pytest.raises(IntegrityError):
        with conexion.begin_nested():
            conexion.execute(text("INSERT INTO estudiante_prioridad VALUES (:e, 'tipo_puesto', 7)"), {"e": ESTUDIANTE})


def test_vista_trae_las_columnas_de_antes_y_las_nuevas(conexion):
    columnas = conexion.execute(text(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'match_estudiante_vacante' "
        "ORDER BY ordinal_position")).scalars().all()
    assert columnas == ["estudiante_id", "vacante_id", "necesarias_tiene", "necesarias", "suman_tiene", "suman",
                        "porcentaje_match", "compatibilidad", "elegible", "faltantes", "puntaje_habilidades",
                        "puntaje_preferencias", "formula"]
