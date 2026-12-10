"""Costos y uniones de la IA para el administrador de Scout, y deshacer por la ruta."""
from datetime import date
from decimal import Decimal

from sqlalchemy import text

from app.consultas import unir
from conftest import ADMIN_A, ADMIN_SCOUT, con_sesion


def _uso(conexion, cuando, costo="0.000100", **cambios):
    datos = dict(e=1000, s=100, cl=50, ce=25, r=3, u=1, err=None)
    datos.update(cambios)
    conexion.execute(text("""INSERT INTO uso_ia (creada_en, tarea, catalogo, modelo, tokens_entrada, tokens_salida,
                                tokens_cache_lectura, tokens_cache_escritura, costo_usd, terminos_revisados, uniones, error)
                             VALUES (CAST(:c AS timestamptz), 'unir_catalogos', 'habilidad', 'claude-haiku-5-5',
                                     :e, :s, :cl, :ce, :costo, :r, :u, :err)"""),
                     {"c": cuando, "costo": costo, **datos})


def test_costos_por_dia_en_hora_de_mexico_con_ceros(cliente, conexion):
    _uso(conexion, "2026-12-05T23:30:00-06:00")                # 23:30 en México: cuenta para el 5, no el 6
    _uso(conexion, "2026-12-05T10:00:00-06:00", costo="0.000200", err="La API contestó 529")
    _uso(conexion, "2026-12-07T00:10:00-06:00")
    r = cliente.get("/v1/admin/ia/costos", params={"desde": "2026-12-04", "hasta": "2026-12-07"},
                    headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    dias = {d["dia"]: d for d in r.json()["dias"]}
    assert list(dias) == ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]
    assert dias["2026-12-04"]["llamadas"] == 0 and Decimal(dias["2026-12-04"]["costo_usd"]) == 0
    assert dias["2026-12-05"]["llamadas"] == 2 and Decimal(dias["2026-12-05"]["costo_usd"]) == Decimal("0.0003")
    assert dias["2026-12-05"]["errores"] == 1 and dias["2026-12-05"]["tokens_entrada"] == 2000
    assert dias["2026-12-06"]["llamadas"] == 0 and dias["2026-12-07"]["llamadas"] == 1
    total = r.json()["total"]
    assert total["llamadas"] == 3 and Decimal(total["costo_usd"]) == Decimal("0.0004") and total["uniones"] == 3


def test_costos_periodo_por_omision_y_limites(cliente):
    r = cliente.get("/v1/admin/ia/costos", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and len(r.json()["dias"]) == 30
    assert cliente.get("/v1/admin/ia/costos", params={"desde": "2026-01-01", "hasta": "2026-12-01"},
                       headers=con_sesion(ADMIN_SCOUT)).status_code == 422
    assert cliente.get("/v1/admin/ia/costos", params={"desde": "2026-12-05", "hasta": "2026-12-01"},
                       headers=con_sesion(ADMIN_SCOUT)).status_code == 422
    assert cliente.get("/v1/admin/ia/costos", params={"desde": "2026-09-01", "hasta": "2026-12-01"},
                       headers=con_sesion(ADMIN_SCOUT)).status_code == 200      # 92 días justos
    assert cliente.get("/v1/admin/ia/costos", headers=con_sesion(ADMIN_A)).status_code == 403
    assert cliente.get("/v1/admin/ia/costos").status_code == 401


def test_uniones_por_paginas_y_deshacer(cliente, conexion):
    excel = conexion.execute(text("SELECT id FROM habilidad WHERE nombre = 'Excel'")).scalar_one()
    ids = []
    for nombre in ("Eccel", "Exell", "Ecxel"):
        b = conexion.execute(text("INSERT INTO habilidad (nombre, tipo, aprobada) VALUES (:n, 'tecnica', false) "
                                  "RETURNING id"), {"n": nombre}).scalar_one()
        ids.append(unir.unir_habilidades(conexion, b, excel, "ia"))
    r = cliente.get("/v1/admin/ia/uniones", params={"limite": 2}, headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert [u["id"] for u in r.json()["elementos"]] == [ids[2], ids[1]]
    u = r.json()["elementos"][0]
    assert (u["b_nombre"], u["a_nombre"], u["capa"], u["deshecha_en"]) == ("Ecxel", "Excel", "ia", None)
    r2 = cliente.get("/v1/admin/ia/uniones", params={"limite": 2, "despues": r.json()["siguiente"]},
                     headers=con_sesion(ADMIN_SCOUT))
    assert [u["id"] for u in r2.json()["elementos"]] == [ids[0]] and r2.json()["siguiente"] is None

    r = cliente.post(f"/v1/admin/ia/uniones/{ids[0]}/deshacer", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["a_id"] == excel
    assert conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :b"), {"b": r.json()["b_id"]}).scalar_one() == "Eccel"
    r = cliente.post(f"/v1/admin/ia/uniones/{ids[0]}/deshacer", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 422 and r.json()["error"]["tipo"] == "regla_de_negocio"
    assert cliente.post("/v1/admin/ia/uniones/99999999/deshacer", headers=con_sesion(ADMIN_SCOUT)).status_code == 404
    assert cliente.post(f"/v1/admin/ia/uniones/{ids[1]}/deshacer", headers=con_sesion(ADMIN_A)).status_code == 403


def test_las_rutas_nuevas_estan_en_la_prueba_de_seguridad(app):
    from test_seguridad_rutas import _quien_debe, todas_las_rutas
    rutas = todas_las_rutas(app)
    for ruta in [("GET", "/v1/admin/ia/costos"), ("GET", "/v1/admin/ia/uniones"),
                 ("POST", "/v1/admin/ia/uniones/{union_id}/deshacer")]:
        assert ruta in rutas and _quien_debe(*ruta) == "administrador"


def test_script_de_costos(motor, capsys):
    from scripts import costos_ia
    assert costos_ia.main(["--dias", "3"], motor=motor) == 0
    salida = capsys.readouterr().out.splitlines()
    assert salida[0].split()[0] == "Día" and len(salida) == 5 and salida[-1].split()[0] == "Total"
    assert salida[1].split()[0].count("-") == 2          # la fecha, AAAA-MM-DD
    assert costos_ia.main(["--dias", "200"], motor=motor) == 2
