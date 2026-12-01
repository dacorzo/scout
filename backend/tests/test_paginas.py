"""Listas por páginas (C7)."""
from sqlalchemy import text

from conftest import ADMIN_A, MIEMBRO_A, con_sesion

LISTA = "/v1/_pruebas/notificaciones"


def _cargar_45(conexion):
    # 45 filas; de 3 en 3 comparten la misma fecha, para probar el desempate por id.
    conexion.execute(text("""
        INSERT INTO notificacion (usuario_id, tipo, titulo, creada_en)
        SELECT :u, 'sistema', 'aviso ' || n, now() - make_interval(mins => n / 3)
          FROM generate_series(1, 45) AS n
    """), {"u": ADMIN_A})
    return set(conexion.execute(text("SELECT id FROM notificacion WHERE usuario_id = :u"), {"u": ADMIN_A}).scalars())


def test_45_filas_en_paginas_de_20_aunque_entre_una_nueva(cliente, conexion):
    originales = _cargar_45(conexion)
    vistos, por_pagina, marca = [], [], None
    while True:
        url = f"{LISTA}?limite=20" + (f"&despues={marca}" if marca else "")
        r = cliente.get(url, headers=con_sesion(ADMIN_A))
        assert r.status_code == 200
        datos = r.json()
        por_pagina.append(len(datos["elementos"]))
        vistos += [e["id"] for e in datos["elementos"]]
        if len(por_pagina) == 1:   # entra una fila nueva a la mitad
            conexion.execute(text("INSERT INTO notificacion (usuario_id, tipo, titulo) VALUES (:u, 'sistema', 'nueva')"),
                             {"u": ADMIN_A})
        marca = datos["siguiente"]
        if marca is None:
            break
    assert por_pagina == [20, 20, 5]
    assert len(vistos) == len(set(vistos)) == 45          # ninguna repetida
    assert set(vistos) == originales                       # ninguna brincada


def test_limite_por_omision_y_otro_usuario_no_ve_nada(cliente, conexion):
    _cargar_45(conexion)
    r = cliente.get(LISTA, headers=con_sesion(ADMIN_A))
    assert len(r.json()["elementos"]) == 20 and r.json()["siguiente"]
    r = cliente.get(LISTA, headers=con_sesion(MIEMBRO_A))
    assert r.json() == {"elementos": [], "siguiente": None}


def test_limite_101(cliente):
    r = cliente.get(f"{LISTA}?limite=101", headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
    assert r.json()["error"]["campos"] == [{"campo": "limite", "mensaje": "Tiene que ser como máximo 100."}]


def test_marca_alterada(cliente, conexion):
    _cargar_45(conexion)
    marca = cliente.get(f"{LISTA}?limite=5", headers=con_sesion(ADMIN_A)).json()["siguiente"]
    for alterada in (marca[:-3] + "!!!", "x" + marca, "bm8tZXMtanNvbg", "WzEsMl0"):
        r = cliente.get(LISTA, params={"despues": alterada}, headers=con_sesion(ADMIN_A))
        assert r.status_code == 422, alterada
        assert r.json()["error"]["campos"][0]["campo"] == "despues"
