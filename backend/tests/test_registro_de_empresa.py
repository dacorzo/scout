"""Registro de empresa, paso 2 (C2)."""
import threading
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import crear_app
from conftest import ADMIN_A, ESTUDIANTE, config_de_pruebas, con_sesion, cuenta_nueva

MI_DOMINIO = "/v1/reclutador/registro/mi-dominio"
REGISTRO = "/v1/reclutador/registro"


def _cuenta(**cambios):
    return {"nombre_completo": "Ana López", "puesto": "Líder de Talento",
            "es_mayor_de_edad": True, "acepto_terminos": True} | cambios


def _empresa(**cambios):
    return {"nombre": "TechWave", "sitio_web": "techwave.mx", "industria": "Tecnología · Software",
            "tamano": "20–50 personas", "colonia": "Roma Norte", "anio_fundacion": 2019} | cambios


def _tipo(r):
    return r.json()["error"]["tipo"]


def _empresa_en_base(conexion, nombre):
    return conexion.execute(text(
        "SELECT id, estado_verificacion::text AS estado, metodo_verificacion::text AS metodo, verificada_en, "
        "dominio_correo, sitio_web FROM empresa WHERE nombre = :n"), {"n": nombre}).mappings().one()


# --- mi-dominio -----------------------------------------------------------------

def test_mi_dominio_con_correo_de_empresa_confirmado(cliente, conexion, ids):
    uid = cuenta_nueva(conexion, "carla@a.mx")
    r = cliente.get(MI_DOMINIO, headers=con_sesion(uid, email="mentira@gmail.com"))
    assert r.status_code == 200
    assert r.json() == {"correo": "carla@a.mx", "correo_confirmado": True, "correo_personal": False,
                        "empresa_de_mi_dominio": {"id": ids["empresa_a"], "nombre": "Empresa A"}}


def test_mi_dominio_con_gmail(cliente, conexion):
    uid = cuenta_nueva(conexion, "luis@gmail.com")
    r = cliente.get(MI_DOMINIO, headers=con_sesion(uid))
    assert r.json()["correo_personal"] is True and r.json()["empresa_de_mi_dominio"] is None


def test_mi_dominio_sin_confirmar(cliente, conexion):
    uid = cuenta_nueva(conexion, "carla@a.mx", confirmado=False)
    r = cliente.get(MI_DOMINIO, headers=con_sesion(uid))
    assert r.json() == {"correo": "carla@a.mx", "correo_confirmado": False, "correo_personal": False,
                        "empresa_de_mi_dominio": None}


def test_el_correo_no_sale_del_comprobante(cliente, conexion):
    """El comprobante dice que el correo es de A y está confirmado; la base dice que no."""
    uid = cuenta_nueva(conexion, "carla@otra.mx", confirmado=False)
    r = cliente.get(MI_DOMINIO, headers=con_sesion(uid, email="carla@a.mx", email_verified=True,
                                                   user_metadata={"email_verified": True}))
    assert r.json()["correo"] == "carla@otra.mx" and r.json()["empresa_de_mi_dominio"] is None
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta()}, headers=con_sesion(uid, email="carla@a.mx"))
    assert r.status_code == 422 and _tipo(r) == "regla_de_negocio"


# --- Con empresa nueva -------------------------------------------------------------

def test_empresa_nueva_que_coincide_se_verifica_sola(cliente, conexion):
    uid = cuenta_nueva(conexion, "Ana@TechWave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(sitio_web="https://www.techwave.mx")},
                     headers=con_sesion(uid))
    assert r.status_code == 201
    assert r.json()["papel"] == "administrador"
    assert r.json()["empresa"]["estado_verificacion"] == "verificada"
    assert r.json()["usuario_id"] == str(uid) and r.json()["nombre_completo"] == "Ana López"
    e = _empresa_en_base(conexion, "TechWave")
    assert (e["estado"], e["metodo"], e["dominio_correo"]) == ("verificada", "dominio", "techwave.mx")
    assert e["verificada_en"] is not None
    usuario = conexion.execute(text("SELECT rol::text, es_mayor_de_edad, acepto_terminos_en FROM usuario WHERE id = :u"),
                               {"u": uid}).one()
    assert usuario[0] == "reclutador" and usuario[1] is True and usuario[2] is not None
    # Y /yo ya contesta lo mismo.
    assert cliente.get("/v1/reclutador/yo", headers=con_sesion(uid)).json() == r.json()


@pytest.mark.parametrize("correo, confirmado, sitio, dominio_guardado", [
    ("luis@gmail.com", True, "gmail.com", None),        # Gmail: nunca por dominio, y sin dominio guardado
    ("ana@techwave.mx", False, "techwave.mx", None),    # sin confirmar (decisión de Juan Pablo: sin dominio)
    ("ana@techwave.mx", True, "otra.mx", "techwave.mx"),  # sitio de otro dominio
])
def test_empresa_nueva_queda_en_revision(cliente, conexion, correo, confirmado, sitio, dominio_guardado):
    uid = cuenta_nueva(conexion, correo, confirmado)
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(sitio_web=sitio)},
                     headers=con_sesion(uid))
    assert r.status_code == 201, r.json()
    assert r.json()["empresa"]["estado_verificacion"] == "en_revision"
    e = _empresa_en_base(conexion, "TechWave")
    assert (e["estado"], e["metodo"], e["verificada_en"], e["dominio_correo"]) == (
        "en_revision", None, None, dominio_guardado)


def test_dos_empresas_con_gmail(cliente, conexion):
    for i, nombre in enumerate(("Taller Uno", "Taller Dos")):
        uid = cuenta_nueva(conexion, f"persona{i}@gmail.com")
        r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(nombre=nombre)},
                         headers=con_sesion(uid))
        assert r.status_code == 201
    assert conexion.execute(text("SELECT count(*) FROM empresa WHERE nombre LIKE 'Taller %' "
                                 "AND dominio_correo IS NULL")).scalar_one() == 2


def test_empresa_nueva_con_dominio_que_ya_tiene_duena(cliente, conexion):
    uid = cuenta_nueva(conexion, "carla@a.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(nombre="Otra A")},
                     headers=con_sesion(uid))
    assert r.status_code == 409 and _tipo(r) == "empresa_ya_registrada"
    assert "Empresa A" in r.json()["error"]["mensaje"]
    assert conexion.execute(text("SELECT count(*) FROM usuario WHERE id = :u"), {"u": uid}).scalar_one() == 0


def test_nombre_repetido_con_otras_mayusculas(cliente, conexion):
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(nombre="EMPRESA a")},
                     headers=con_sesion(uid))
    assert r.status_code == 409 and _tipo(r) == "ya_existe"
    assert r.json()["error"]["mensaje"] == "Ya hay una empresa registrada con ese nombre."


def test_ciudad_que_no_existe(cliente, conexion):
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(ciudad_id=999999)},
                     headers=con_sesion(uid))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"


def test_campos_de_validacion(cliente, conexion):
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(sitio_web="no es un sitio",
                                                                              nombre="x" * 151)},
                     headers=con_sesion(uid))
    assert r.status_code == 422
    campos = {c["campo"] for c in r.json()["error"]["campos"]}
    assert campos == {"empresa.sitio_web", "empresa.nombre"}


# --- Sin empresa: unirse ----------------------------------------------------------

def test_sin_empresa_se_une_como_miembro(cliente, conexion, ids):
    uid = cuenta_nueva(conexion, "carla@a.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(nombre_completo="Carla Cruz")}, headers=con_sesion(uid))
    assert r.status_code == 201
    assert r.json()["papel"] == "miembro"
    assert r.json()["empresa"] == {"id": ids["empresa_a"], "nombre": "Empresa A", "estado_verificacion": "verificada"}
    assert conexion.execute(text("SELECT count(*) FROM empresa WHERE nombre = 'Empresa A'")).scalar_one() == 1


@pytest.mark.parametrize("correo, confirmado", [("nadie@sinempresa.mx", True), ("carla@a.mx", False),
                                                ("luis@gmail.com", True)])
def test_sin_empresa_y_sin_empresa_para_su_dominio(cliente, conexion, correo, confirmado):
    uid = cuenta_nueva(conexion, correo, confirmado)
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta()}, headers=con_sesion(uid))
    assert r.status_code == 422 and _tipo(r) == "regla_de_negocio"
    assert r.json()["error"]["mensaje"] == "Para unirte a una empresa necesitas un correo confirmado con su dominio."


# --- Otros errores ------------------------------------------------------------------

def test_registrarse_dos_veces(cliente, conexion):
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    assert cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa()},
                        headers=con_sesion(uid)).status_code == 201
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(nombre="Otra")}, headers=con_sesion(uid))
    assert r.status_code == 409 and _tipo(r) == "ya_registrado"
    for quien in (ADMIN_A, ESTUDIANTE):
        r = cliente.post(REGISTRO, json={"cuenta": _cuenta()}, headers=con_sesion(quien))
        assert r.status_code == 409 and _tipo(r) == "ya_registrado"


@pytest.mark.parametrize("casilla", ["es_mayor_de_edad", "acepto_terminos"])
def test_casillas_en_false(cliente, conexion, casilla):
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(**{casilla: False}), "empresa": _empresa()},
                     headers=con_sesion(uid))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    assert r.json()["error"]["campos"][0]["campo"] == f"cuenta.{casilla}"


def test_falla_a_la_mitad_no_deja_nada(cliente, conexion, monkeypatch):
    from app.consultas import registro as consultas

    def falla(*args, **kwargs):
        raise RuntimeError("falla a propósito antes de crear al reclutador")
    monkeypatch.setattr(consultas, "crear_reclutador", falla)
    uid = cuenta_nueva(conexion, "ana@techwave.mx")
    r = cliente.post(REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa()}, headers=con_sesion(uid))
    assert r.status_code == 500
    assert conexion.execute(text("SELECT count(*) FROM usuario WHERE id = :u"), {"u": uid}).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM empresa WHERE nombre = 'TechWave'")).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM reclutador WHERE usuario_id = :u"), {"u": uid}).scalar_one() == 0


# --- Dos registros al mismo tiempo (grupo de conexiones real) -----------------------

def test_dos_registros_al_mismo_tiempo_con_el_mismo_dominio(motor, url_de_base):
    uno, dos = uuid.uuid4(), uuid.uuid4()
    with motor.begin() as c:
        for uid, correo in ((uno, "uno@simultanea.mx"), (dos, "dos@simultanea.mx")):
            c.execute(text("INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (:id, :e, now())"),
                      {"id": uid, "e": correo})
    app = crear_app(config=config_de_pruebas(url=url_de_base))
    try:
        for _ in range(3):                           # varias rondas, por si una no se encima
            with motor.begin() as c:
                c.execute(text("DELETE FROM usuario WHERE id IN (:a, :b)"), {"a": uno, "b": dos})
                c.execute(text("DELETE FROM empresa WHERE nombre LIKE 'Simultánea %'"))
            respuestas: dict = {}
            barrera = threading.Barrier(2)
            with TestClient(app, raise_server_exceptions=False) as cliente:
                def registrar(uid, nombre):
                    barrera.wait()
                    respuestas[nombre] = cliente.post(
                        REGISTRO, json={"cuenta": _cuenta(), "empresa": _empresa(nombre=nombre, sitio_web="simultanea.mx")},
                        headers=con_sesion(uid))
                hilos = [threading.Thread(target=registrar, args=(uno, "Simultánea Uno")),
                         threading.Thread(target=registrar, args=(dos, "Simultánea Dos"))]
                for h in hilos:
                    h.start()
                for h in hilos:
                    h.join()
            estados = sorted(r.status_code for r in respuestas.values())
            assert estados == [201, 409], [r.json() for r in respuestas.values()]
            perdedora = next(r for r in respuestas.values() if r.status_code == 409)
            assert _tipo(perdedora) in ("empresa_ya_registrada", "intenta_de_nuevo")
            with motor.connect() as c:
                assert c.execute(text("SELECT count(*) FROM empresa WHERE dominio_correo = 'simultanea.mx'")).scalar_one() == 1
                assert c.execute(text("SELECT count(*) FROM usuario WHERE id IN (:a, :b)"),
                                 {"a": uno, "b": dos}).scalar_one() == 1
    finally:
        app.state.base.cerrar()
        with motor.begin() as c:
            c.execute(text("DELETE FROM empresa WHERE nombre LIKE 'Simultánea %'"))
            c.execute(text("DELETE FROM auth.users WHERE id IN (:a, :b)"), {"a": uno, "b": dos})
