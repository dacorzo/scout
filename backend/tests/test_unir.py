"""Unir B dentro de A (habilidades y carreras) y deshacerlo, sin IA."""
import pytest
from sqlalchemy import text

from app.consultas import unir
from conftest import ADMIN_SCOUT, estudiante_nuevo, vacante_publicada


def _nueva_hab(conexion, nombre, aprobada=False, tipo="tecnica"):
    return conexion.execute(text("INSERT INTO habilidad (nombre, tipo, aprobada) VALUES (:n, CAST(:t AS tipo_habilidad), :a) "
                                 "RETURNING id"), {"n": nombre, "t": tipo, "a": aprobada}).scalar_one()


def _hab(conexion, nombre):
    return conexion.execute(text("SELECT id FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one()


def _vh(conexion, v):
    return [tuple(f) for f in conexion.execute(text(
        "SELECT habilidad_id, peso::text, orden FROM vacante_habilidad WHERE vacante_id = :v ORDER BY peso, orden"),
        {"v": v}).all()]


def _poner_vh(conexion, v, filas):
    for h, p, o in filas:
        conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, CAST(:p AS peso_habilidad), :o)"),
                         {"v": v, "h": h, "p": p, "o": o})


def _foto(conexion):
    """Todo lo que toca una unión, para comparar antes y después de deshacer."""
    return {t: sorted(map(tuple, conexion.execute(text(q)).all())) for t, q in {
        "habilidad": "SELECT id, nombre, tipo::text, aprobada FROM habilidad",
        "eh": "SELECT estudiante_id::text, habilidad_id, nivel::text FROM estudiante_habilidad",
        "vh": "SELECT vacante_id, habilidad_id, peso::text, orden FROM vacante_habilidad",
        "carrera": "SELECT id, nombre FROM carrera",
        "est": "SELECT usuario_id::text, coalesce(carrera_id, 0) FROM estudiante",
        "vc": "SELECT * FROM vacante_carrera", "ec": "SELECT * FROM empresa_carrera",
        "heq": "SELECT texto_normalizado, habilidad_id FROM habilidad_equivalencia",
        "ceq": "SELECT texto_normalizado, carrera_id FROM carrera_equivalencia",
    }.items()}


def test_unir_habilidades_con_choques(conexion, ids):
    excel = _hab(conexion, "Excel")
    python = _hab(conexion, "Python")
    sql = _hab(conexion, "SQL")
    eccel = _nueva_hab(conexion, "Eccel")
    e1 = estudiante_nuevo(conexion, "Tiene las dos")
    e2 = estudiante_nuevo(conexion, "Sólo la propuesta")
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :x, 'conoce'), (:e, :b, 'domina'), "
                          "(:e2, :b, 'basico')"), {"e": e1, "e2": e2, "x": excel, "b": eccel})
    v = vacante_publicada(conexion, ids["empresa_a"])
    # La vacante pide Excel como «suma» (lugar 2) y Eccel como «necesaria» (lugar 2).
    _poner_vh(conexion, v, [(python, "necesaria", 1), (eccel, "necesaria", 2), (sql, "suma_puntos", 1),
                            (excel, "suma_puntos", 2)])
    conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, match_al_postular, interes_en) "
                          "VALUES (:e, :v, 'estudiante', 'interesado', 42, now())"), {"e": e2, "v": v})
    match = lambda e: conexion.execute(text("SELECT porcentaje_match FROM match_estudiante_vacante "
                                            "WHERE estudiante_id = :e AND vacante_id = :v"), {"e": e, "v": v}).scalar_one()
    antes_e2 = match(e2)
    foto = _foto(conexion)

    uid = unir.unir_habilidades(conexion, eccel, excel, "ia")
    assert uid is not None
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :b"), {"b": eccel}).scalar_one() == 0
    niveles = dict(conexion.execute(text("SELECT estudiante_id, nivel::text FROM estudiante_habilidad "
                                         "WHERE habilidad_id = :x"), {"x": excel}).all())
    assert niveles == {e1: "domina", e2: "basico"}         # gana «domina»; e2 pasa a Excel
    assert _vh(conexion, v) == [(python, "necesaria", 1), (excel, "necesaria", 2), (sql, "suma_puntos", 1)]
    assert conexion.execute(text("SELECT habilidad_id FROM habilidad_equivalencia WHERE texto_normalizado = 'eccel'")
                            ).scalar_one() == excel
    assert match(e2) == antes_e2           # e2 tiene «Excel» ahora; la vacante pide Excel en vez de Eccel: igual
    assert conexion.execute(text("SELECT match_al_postular FROM postulacion WHERE estudiante_id = :e"),
                            {"e": e2}).scalar_one() == 42

    unir.deshacer(conexion, uid, ADMIN_SCOUT)
    assert _foto(conexion) == foto
    assert conexion.execute(text("SELECT deshecha_por FROM union_catalogo WHERE id = :u"), {"u": uid}).scalar_one() == ADMIN_SCOUT
    assert frozenset((eccel, excel)) in unir.pares_deshechos(conexion, "habilidad")
    with pytest.raises(unir.NoSePuedeDeshacer):
        unir.deshacer(conexion, uid, ADMIN_SCOUT)


def test_el_match_cuenta_la_unida(conexion, ids):
    excel = _hab(conexion, "Excel")
    eccel = _nueva_hab(conexion, "Eccel")
    e = estudiante_nuevo(conexion)
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :b, 'conoce')"), {"e": e, "b": eccel})
    v = vacante_publicada(conexion, ids["empresa_a"])
    _poner_vh(conexion, v, [(excel, "necesaria", 1)])
    match = lambda: conexion.execute(text("SELECT necesarias_tiene FROM match_estudiante_vacante "
                                          "WHERE estudiante_id = :e AND vacante_id = :v"), {"e": e, "v": v}).scalar_one()
    assert match() == 0
    unir.unir_habilidades(conexion, eccel, excel, "ia")
    assert match() == 1


def test_orden_sin_huecos_ni_repetidos(conexion, ids):
    hs = [_hab(conexion, n) for n in ("Python", "SQL", "R", "Figma")]
    pyhton = _nueva_hab(conexion, "Pyhton")
    v = vacante_publicada(conexion, ids["empresa_a"])
    _poner_vh(conexion, v, [(hs[1], "necesaria", 1), (hs[0], "necesaria", 2), (hs[2], "necesaria", 3),
                            (pyhton, "necesaria", 4), (hs[3], "suma_puntos", 1)])
    unir.unir_habilidades(conexion, pyhton, hs[0], "ia")
    assert _vh(conexion, v) == [(hs[1], "necesaria", 1), (hs[0], "necesaria", 2), (hs[2], "necesaria", 3),
                                (hs[3], "suma_puntos", 1)]
    # Mismo peso, la propuesta tenía el lugar más alto: Python sube a ese lugar.
    w = vacante_publicada(conexion, ids["empresa_a"])
    pyton = _nueva_hab(conexion, "Pyton")
    _poner_vh(conexion, w, [(pyton, "necesaria", 1), (hs[1], "necesaria", 2), (hs[0], "necesaria", 3)])
    unir.unir_habilidades(conexion, pyton, hs[0], "ia")
    assert _vh(conexion, w) == [(hs[0], "necesaria", 1), (hs[1], "necesaria", 2)]


def test_dos_aprobadas_queda_la_mas_usada_y_su_nombre(conexion):
    a = _nueva_hab(conexion, "Hoja Zeta", aprobada=True)
    b = _nueva_hab(conexion, "Hoja zeta.", aprobada=True)
    e = estudiante_nuevo(conexion)
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :b, 'conoce')"), {"e": e, "b": b})
    unir.unir_habilidades(conexion, a, b, "revision_inicial", nombre_corregido="Otro nombre")
    assert conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :b"), {"b": b}).scalar_one() == "Hoja zeta."
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :a"), {"a": a}).scalar_one() == 0
    # Empate (nadie las usa): queda la de número menor.
    c = _nueva_hab(conexion, "Kappa uno", aprobada=True)
    d = _nueva_hab(conexion, "Kappa 1", aprobada=True)
    unir.unir_habilidades(conexion, d, c, "revision_inicial")
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :c"), {"c": c}).scalar_one() == 1


def test_dos_propuestas_queda_la_mas_antigua_con_nombre_corregido(conexion):
    a = _nueva_hab(conexion, "tableu")
    b = _nueva_hab(conexion, "Tablau")
    unir.unir_habilidades(conexion, b, a, "ia", nombre_corregido="Tableu pro")    # choca? no: se aplica
    fila = conexion.execute(text("SELECT nombre, aprobada FROM habilidad WHERE id = :a"), {"a": a}).one()
    assert tuple(fila) == ("Tableu pro", False)
    # Si el nombre corregido choca con otra, no se aplica.
    c = _nueva_hab(conexion, "pandsa")
    d = _nueva_hab(conexion, "pandass")
    unir.unir_habilidades(conexion, c, d, "ia", nombre_corregido="pandas")
    assert conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :c"), {"c": c}).scalar_one() == "pandsa"


def test_corregir_nombre_de_una_nueva(conexion):
    h = _nueva_hab(conexion, "polras")
    assert unir.corregir_nombre_habilidad(conexion, h, "Polars")
    assert conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :h"), {"h": h}).scalar_one() == "Polars"
    assert not unir.corregir_nombre_habilidad(conexion, _hab(conexion, "Excel"), "EXCEL")   # aprobada: nunca
    x = _nueva_hab(conexion, "pithon")
    assert not unir.corregir_nombre_habilidad(conexion, x, "Python")     # choca con la aprobada
    assert not unir.corregir_nombre_habilidad(conexion, x, "Kubernetes")  # no es corregir la escritura


def test_unir_carreras_sin_repetidos_y_deshacer(conexion, ids):
    act = conexion.execute(text("SELECT id FROM carrera WHERE nombre = 'Actuaría'")).scalar_one()
    b = conexion.execute(text("INSERT INTO carrera (nombre) VALUES ('Actuaria') RETURNING id")).scalar_one()
    e = estudiante_nuevo(conexion)
    conexion.execute(text("UPDATE estudiante SET carrera_id = :b WHERE usuario_id = :e"), {"b": b, "e": e})
    v1 = vacante_publicada(conexion, ids["empresa_a"])
    v2 = vacante_publicada(conexion, ids["empresa_a"])
    conexion.execute(text("INSERT INTO vacante_carrera VALUES (:v1, :a), (:v1, :b), (:v2, :b)"),
                     {"v1": v1, "v2": v2, "a": act, "b": b})
    conexion.execute(text("INSERT INTO empresa_carrera VALUES (:e, :b)"), {"e": ids["empresa_b"], "b": b})
    foto = _foto(conexion)
    uid = unir.unir_carreras(conexion, b, act, "ia")
    assert conexion.execute(text("SELECT carrera_id FROM estudiante WHERE usuario_id = :e"), {"e": e}).scalar_one() == act
    assert sorted(conexion.execute(text("SELECT vacante_id FROM vacante_carrera WHERE carrera_id = :a "
                                        "AND vacante_id IN (:v1, :v2)"), {"a": act, "v1": v1, "v2": v2}).scalars()) == [v1, v2]
    assert conexion.execute(text("SELECT carrera_id FROM empresa_carrera WHERE empresa_id = :e"),
                            {"e": ids["empresa_b"]}).scalar_one() == act
    assert conexion.execute(text("SELECT carrera_id FROM carrera_equivalencia WHERE texto_normalizado = 'actuaria'")
                            ).scalar_one() == act
    unir.deshacer(conexion, uid, ADMIN_SCOUT)
    assert _foto(conexion) == foto


def test_deshacer_si_algo_cambio_no_se_puede(conexion, ids):
    excel = _hab(conexion, "Excel")
    eccel = _nueva_hab(conexion, "Eccel")
    v = vacante_publicada(conexion, ids["empresa_a"])
    _poner_vh(conexion, v, [(eccel, "necesaria", 1)])
    uid = unir.unir_habilidades(conexion, eccel, excel, "ia")
    conexion.execute(text("DELETE FROM vacante_habilidad WHERE vacante_id = :v"), {"v": v})
    with pytest.raises(unir.NoSePuedeDeshacer, match="vacante"):
        unir.deshacer(conexion, uid, ADMIN_SCOUT)
    # Y si alguien ya volvió a crear una con ese nombre:
    otra = _nueva_hab(conexion, "Exxcel")
    uid2 = unir.unir_habilidades(conexion, otra, excel, "ia")
    _nueva_hab(conexion, "Exxcel")
    with pytest.raises(unir.NoSePuedeDeshacer, match="Exxcel"):
        unir.deshacer(conexion, uid2, ADMIN_SCOUT)


def test_no_une_consigo_misma_ni_inexistentes(conexion):
    excel = _hab(conexion, "Excel")
    assert unir.unir_habilidades(conexion, excel, excel, "ia") is None
    assert unir.unir_habilidades(conexion, excel, 999999, "ia") is None
    assert unir.unir_carreras(conexion, 999998, 999999, "ia") is None


def test_rechazar_una_propuesta_borra_sus_equivalencias(cliente, conexion):
    from conftest import con_sesion
    h = _nueva_hab(conexion, "Cosa rara")
    conexion.execute(text("INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES ('cosa rarra', :h)"),
                     {"h": h})
    r = cliente.post(f"/v1/admin/propuestas/habilidades/{h}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert conexion.execute(text("SELECT count(*) FROM habilidad_equivalencia WHERE habilidad_id = :h"),
                            {"h": h}).scalar_one() == 0


def test_fusionar_a_mano_deja_la_equivalencia(cliente, conexion):
    from conftest import con_sesion
    h = _nueva_hab(conexion, "Exceel")
    excel = _hab(conexion, "Excel")
    r = cliente.post(f"/v1/admin/propuestas/habilidades/{h}/fusionar", json={"con": excel}, headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert conexion.execute(text("SELECT habilidad_id FROM habilidad_equivalencia WHERE texto_normalizado = 'exceel'")
                            ).scalar_one() == excel
