"""Capa 1 (gratis, al proponer): normalizar, equivalencias, parecidas y buscar."""
from sqlalchemy import text

from app.normalizar import normalizar, parecidas
from conftest import ADMIN_A, ESTUDIANTE, con_sesion


def _hab(conexion, nombre):
    return conexion.execute(text("SELECT id FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one()


def _cuantas(conexion):
    return conexion.execute(text("SELECT count(*) FROM habilidad")).scalar_one()


def test_normalizar():
    assert normalizar("  Comunicación   ESCRITA ") == "comunicacion escrita"
    assert normalizar("Actuaría") == normalizar("ACTUARIA") == "actuaria"
    assert normalizar("Diseño\tUX") == "diseno ux"
    assert len({normalizar("C"), normalizar("C++"), normalizar("C#")}) == 3
    assert normalizar("Node.js") == "node.js"


def test_parecidas_sugiere_sin_unir():
    cands = [{"id": 1, "nombre": "Excel"}, {"id": 2, "nombre": "Python"}, {"id": 3, "nombre": "Exceso"}]
    assert [c["id"] for c in parecidas("Exel", cands)][0] == 1
    assert parecidas("Kubernetes avanzadísimo", cands) == []
    assert parecidas("excel", cands) == []    # lo mismo no es «parecida»


def test_escrito_igual_regresa_la_existente_sin_crear(cliente, conexion):
    antes = _cuantas(conexion)
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "  comunicacion ", "tipo": "tecnica"},
                     headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200
    assert r.json() == {"id": _hab(conexion, "Comunicación"), "nombre": "Comunicación", "tipo": "blanda",
                        "aprobada": True, "parecidas": []}
    assert _cuantas(conexion) == antes


def test_con_equivalencia_regresa_la_existente_y_lo_anota(cliente, conexion):
    excel = _hab(conexion, "Excel")
    conexion.execute(text("INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES ('eccel', :h)"),
                     {"h": excel})
    antes = _cuantas(conexion)
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Eccel", "tipo": "tecnica"},
                     headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["id"] == excel and r.json()["nombre"] == "Excel"
    assert _cuantas(conexion) == antes
    capa = conexion.execute(text("SELECT capa, a_id, b_id FROM union_catalogo WHERE b_nombre = 'Eccel'")).one()
    assert tuple(capa) == ("al_proponer", excel, None)


def test_sin_parecido_crea_la_propuesta_con_parecidas(cliente, conexion):
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Exel", "tipo": "tecnica"},
                     headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 201
    cuerpo = r.json()
    assert cuerpo["aprobada"] is False and cuerpo["nombre"] == "Exel"
    assert "Excel" in [p["nombre"] for p in cuerpo["parecidas"]]
    assert len(cuerpo["parecidas"]) <= 3 and all(p["aprobada"] for p in cuerpo["parecidas"])
    # Las parecidas nunca se unen solas: la propuesta sigue aparte y sin equivalencias.
    assert conexion.execute(text("SELECT count(*) FROM habilidad_equivalencia")).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :h"), {"h": cuerpo["id"]}).scalar_one() == 1
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Kxqzw", "tipo": "tecnica"},
                     headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 201 and r.json()["parecidas"] == []


def test_c_cmasmas_y_csharp_no_se_confunden(cliente, conexion):
    for nombre in ("C", "C++", "C#"):
        r = cliente.post("/v1/catalogos/habilidades", json={"nombre": nombre.lower(), "tipo": "tecnica"},
                         headers=con_sesion(ADMIN_A))
        assert r.status_code == 200 and r.json()["nombre"] == nombre


def test_buscar_en_equivalencias(cliente, conexion):
    excel = _hab(conexion, "Excel")
    conexion.execute(text("INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES ('eccel', :h)"),
                     {"h": excel})
    r = cliente.get("/v1/catalogos/habilidades", params={"buscar": "Eccel"}, headers=con_sesion(ESTUDIANTE))
    assert [h["nombre"] for h in r.json()["elementos"]] == ["Excel"]
