"""Migración 0009 (versión 9): equivalencias, uniones y uso de la IA."""
from sqlalchemy import text


def test_tablas_nuevas_con_seguridad_por_filas(conexion):
    filas = dict(conexion.execute(text(
        "SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace "
        "AND relname IN ('uso_ia', 'union_catalogo', 'habilidad_equivalencia', 'carrera_equivalencia')")).all())
    assert filas == {"uso_ia": True, "union_catalogo": True, "habilidad_equivalencia": True,
                     "carrera_equivalencia": True}
    permisos = conexion.execute(text(
        "SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema = 'public' "
        "AND table_name IN ('uso_ia', 'union_catalogo', 'habilidad_equivalencia', 'carrera_equivalencia') "
        "AND grantee IN ('anon', 'authenticated', 'PUBLIC')")).scalar_one()
    assert permisos == 0


def test_revisada_por_ia_en(conexion):
    columnas = conexion.execute(text(
        "SELECT table_name FROM information_schema.columns WHERE column_name = 'revisada_por_ia_en' "
        "AND table_schema = 'public' ORDER BY 1")).scalars().all()
    assert columnas == ["carrera", "habilidad"]


def test_borrar_habilidad_borra_sus_equivalencias(conexion):
    h = conexion.execute(text("INSERT INTO habilidad (nombre, tipo, aprobada) VALUES ('Zzz prueba', 'tecnica', false) "
                              "RETURNING id")).scalar_one()
    conexion.execute(text("INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES ('zz', :h)"),
                     {"h": h})
    c = conexion.execute(text("INSERT INTO carrera (nombre) VALUES ('Zzz carrera') RETURNING id")).scalar_one()
    conexion.execute(text("INSERT INTO carrera_equivalencia (texto_normalizado, carrera_id) VALUES ('zzc', :c)"),
                     {"c": c})
    conexion.execute(text("DELETE FROM habilidad WHERE id = :h"), {"h": h})
    conexion.execute(text("DELETE FROM carrera WHERE id = :c"), {"c": c})
    assert conexion.execute(text("SELECT count(*) FROM habilidad_equivalencia WHERE texto_normalizado = 'zz'")).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM carrera_equivalencia WHERE texto_normalizado = 'zzc'")).scalar_one() == 0
