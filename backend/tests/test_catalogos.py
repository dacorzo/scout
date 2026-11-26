"""Catálogos (C1) y db/datos/catalogos.sql."""
from sqlalchemy import text

from conftest import ADMIN_A, ESTUDIANTE, SIN_REGISTRO, con_sesion

CIUDADES = "/v1/catalogos/ciudades"
CARRERAS = "/v1/catalogos/carreras"
VALORES = "/v1/catalogos/valores"


def test_catalogos_sql_cargado_sin_repetir(conexion):
    # conftest corre el archivo dos veces: no repite nada.
    cuenta = lambda tabla: conexion.execute(text(f"SELECT count(*) FROM {tabla}")).scalar_one()
    assert cuenta("ciudad") == 52
    assert cuenta("carrera") == 40
    assert cuenta("valor") == 8
    assert conexion.execute(text("SELECT count(DISTINCT estado) FROM ciudad")).scalar_one() == 32


def test_buscar_mexico_encuentra_ciudad_de_mexico(cliente):
    r = cliente.get(CIUDADES, params={"buscar": "mexico"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    nombres = [c["nombre"] for c in r.json()["elementos"]]
    assert "Ciudad de México" in nombres and "Toluca" in nombres      # también busca en el estado
    # Sin importar acentos ni mayúsculas, en los dos lados.
    r = cliente.get(CIUDADES, params={"buscar": "MÉXICO"}, headers=con_sesion(ADMIN_A))
    assert "Ciudad de México" in [c["nombre"] for c in r.json()["elementos"]]
    r = cliente.get(CIUDADES, params={"buscar": "queretaro"}, headers=con_sesion(ADMIN_A))
    assert r.json()["elementos"] == [{"id": r.json()["elementos"][0]["id"], "nombre": "Querétaro", "estado": "Querétaro"}]


def test_buscar_comodines_se_buscan_tal_cual(cliente):
    r = cliente.get(CIUDADES, params={"buscar": "%"}, headers=con_sesion(ADMIN_A))
    assert r.json()["elementos"] == []


def test_paginas_de_ciudades(cliente):
    vistos, por_pagina, marca = [], [], None
    while True:
        params = {"limite": 20} | ({"despues": marca} if marca else {})
        r = cliente.get(CIUDADES, params=params, headers=con_sesion(ADMIN_A))
        assert r.status_code == 200
        por_pagina.append(len(r.json()["elementos"]))
        vistos += r.json()["elementos"]
        marca = r.json()["siguiente"]
        if marca is None:
            break
    assert por_pagina == [20, 20, 12]
    assert len({c["id"] for c in vistos}) == 52
    # Mismo orden que todo de una vez (el orden alfabético es el de la base).
    todas = cliente.get(CIUDADES, params={"limite": 100}, headers=con_sesion(ADMIN_A)).json()
    assert todas["siguiente"] is None and vistos == todas["elementos"]


def test_marca_de_otra_lista_no_sirve(cliente, conexion):
    marca = cliente.get(CIUDADES, params={"limite": 5}, headers=con_sesion(ADMIN_A)).json()["siguiente"]
    # Una marca de nombre en una lista por fecha, y al revés: 422.
    r = cliente.get("/v1/_pruebas/notificaciones", params={"despues": marca}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
    conexion.execute(text("INSERT INTO notificacion (usuario_id, tipo, titulo) "
                          "SELECT :u, 'sistema', 'x' FROM generate_series(1, 3)"), {"u": ADMIN_A})
    marca_fecha = cliente.get("/v1/_pruebas/notificaciones?limite=1", headers=con_sesion(ADMIN_A)).json()["siguiente"]
    r = cliente.get(CIUDADES, params={"despues": marca_fecha}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and r.json()["error"]["campos"][0]["campo"] == "despues"


def test_carreras(cliente):
    r = cliente.get(CARRERAS, params={"buscar": "ingenieria", "limite": 100}, headers=con_sesion(ADMIN_A))
    nombres = [c["nombre"] for c in r.json()["elementos"]]
    assert "Ingeniería en Computación" in nombres and all("Ingeniería" in n for n in nombres)
    assert set(r.json()["elementos"][0]) == {"id", "nombre"}


def test_valores_sin_los_no_aprobados(cliente, conexion):
    conexion.execute(text("INSERT INTO valor (nombre, aprobado) VALUES ('Sin aprobar', false)"))
    r = cliente.get(VALORES, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    nombres = [v["nombre"] for v in r.json()]
    assert len(nombres) == 8 and "Sin aprobar" not in nombres and "Aprendizaje continuo" in nombres


def test_catalogos_con_cualquier_sesion_y_sin_sesion_no(cliente):
    for quien in (SIN_REGISTRO, ESTUDIANTE, ADMIN_A):
        assert cliente.get(VALORES, headers=con_sesion(quien)).status_code == 200
    r = cliente.get(VALORES)
    assert r.status_code == 401 and r.json()["error"]["tipo"] == "sin_sesion"
