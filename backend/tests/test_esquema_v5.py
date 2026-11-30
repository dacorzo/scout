"""Migración 0004 (versión 5): quién hizo cada cambio, borrados y catálogos."""
from sqlalchemy import text

from conftest import ADMIN_A, ESTUDIANTE


def test_catalogos_ampliados(conexion):
    cuenta = lambda t: conexion.execute(text(f"SELECT count(*) FROM {t}")).scalar_one()
    assert cuenta("universidad") >= 40
    assert conexion.execute(text("SELECT count(*) FROM universidad WHERE siglas IS NULL")).scalar_one() == 0
    assert cuenta("area_interes") >= 15
    assert cuenta("idioma") >= 15
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE aprobada AND tipo = 'tecnica'")).scalar_one() >= 80
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE aprobada AND tipo = 'blanda'")).scalar_one() >= 25
    for nombre in ("Python", "SQL", "Excel", "R", "Figma"):
        assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one() == 1


def test_valor_guarda_quien_lo_propuso(conexion):
    vid = conexion.execute(text("INSERT INTO valor (nombre, aprobado, propuesta_por) VALUES ('Prueba v5', false, :u) "
                                "RETURNING id"), {"u": ADMIN_A}).scalar_one()
    assert conexion.execute(text("SELECT propuesta_por FROM valor WHERE id = :id"), {"id": vid}).scalar_one() == ADMIN_A


def test_historial_con_quien_y_mensaje(conexion, ids):
    conexion.execute(text("UPDATE vacante SET estado = 'activa', descripcion = 'd', modalidad = 'remoto', "
                          "tipo = 'proyecto', publicada_en = now() WHERE id = :v"), {"v": ids["vacante_a"]})
    conexion.execute(text("SELECT set_config('scout.usuario_id', :u, true)"), {"u": str(ESTUDIANTE)})
    pid = conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, interes_en) "
                                "VALUES (:e, :v, 'estudiante', 'interesado', now()) RETURNING id"),
                           {"e": ESTUDIANTE, "v": ids["vacante_a"]}).scalar_one()
    conexion.execute(text("SELECT set_config('scout.usuario_id', '', true), "
                          "set_config('scout.mensaje_historial', 'Se fue.', true)"))
    conexion.execute(text("UPDATE postulacion SET estado = 'retirado' WHERE id = :p"), {"p": pid})
    conexion.execute(text("SELECT set_config('scout.mensaje_historial', '', true)"))
    filas = conexion.execute(text("SELECT estado::text, cambiado_por, mensaje FROM postulacion_historial "
                                  "WHERE postulacion_id = :p ORDER BY id"), {"p": pid}).all()
    assert filas == [("interesado", ESTUDIANTE, None), ("retirado", None, "Se fue.")]
    # Y ahora se puede borrar la empresa entera (en la versión 4 fallaba con datos así).
    conexion.execute(text("DELETE FROM empresa WHERE id = :e"), {"e": ids["empresa_a"]})
    assert conexion.execute(text("SELECT count(*) FROM postulacion WHERE id = :p"), {"p": pid}).scalar_one() == 0
