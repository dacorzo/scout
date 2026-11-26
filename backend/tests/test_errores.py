"""Errores siempre iguales (C6), revisar lo que llega (C5) y todo o nada (C2)."""
from sqlalchemy import text

from app.errores import MENSAJES_DE_RESTRICCIONES
from conftest import ADMIN_A, config_de_pruebas, con_sesion


def _error(r):
    return r.json()["error"]


def test_cuatro_valores_a_una_empresa(cliente, conexion):
    ids_valores = conexion.execute(text("SELECT id FROM valor ORDER BY id LIMIT 4")).scalars().all()
    r = cliente.post("/v1/_pruebas/empresa/valores", json={"valores": ids_valores}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
    assert _error(r)["tipo"] == "regla_de_negocio"
    assert _error(r)["mensaje"] == "Una empresa puede elegir hasta 3 valores."
    # Y no quedó ninguno de los 3 primeros (todo o nada).
    assert conexion.execute(text("SELECT count(*) FROM empresa_valor")).scalar_one() == 0


def test_algo_repetido(cliente):
    r = cliente.post("/v1/_pruebas/carreras", json={"nombre": "Actuaría"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 409
    assert _error(r) | {"peticion": "-"} == {"tipo": "ya_existe", "mensaje": "Esa carrera ya existe.", "peticion": "-"}


def test_referencia_a_algo_que_no_existe(cliente):
    r = cliente.post("/v1/_pruebas/empresa/carrera-que-no-existe", headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _error(r)["tipo"] == "referencia_invalida"


def test_consulta_mas_lenta_que_el_limite(cliente):
    r = cliente.get("/v1/_pruebas/lento?segundos=3", headers=con_sesion(ADMIN_A))
    assert r.status_code == 503 and _error(r)["tipo"] == "tiempo_agotado"


def test_error_cualquiera_de_python(cliente):
    r = cliente.get("/v1/_pruebas/falla")
    assert r.status_code == 500
    error = _error(r)
    assert error["tipo"] == "error_interno"
    assert set(error) == {"tipo", "mensaje", "peticion"}
    assert "secreta" not in r.text and "RuntimeError" not in r.text and "Traceback" not in r.text
    assert error["peticion"] == r.headers["x-peticion"]


def test_ruta_que_no_existe(cliente):
    r = cliente.get("/v1/no/existe")
    assert r.status_code == 404
    assert _error(r)["tipo"] == "no_encontrado" and _error(r)["peticion"] == r.headers["x-peticion"]


def test_metodo_no_permitido(cliente):
    r = cliente.delete("/health")
    assert r.status_code == 405 and _error(r)["tipo"] == "metodo_no_permitido"


def test_numero_de_peticion_del_frontend(cliente):
    r = cliente.get("/v1/no/existe", headers={"X-Peticion": "c1f2a9b3d4e5"})
    assert r.headers["x-peticion"] == "c1f2a9b3d4e5" and _error(r)["peticion"] == "c1f2a9b3d4e5"
    r = cliente.get("/v1/no/existe", headers={"X-Peticion": "no valido <script>"})
    assert r.headers["x-peticion"] != "no valido <script>" and len(r.headers["x-peticion"]) == 32


# --- Todo o nada ------------------------------------------------------------

def test_ruta_que_guarda_algo_y_luego_falla(cliente, conexion):
    r = cliente.post("/v1/_pruebas/carreras/guarda-y-falla", json={"nombre": "Carrera fantasma"},
                     headers=con_sesion(ADMIN_A))
    assert r.status_code == 500
    assert conexion.execute(text("SELECT count(*) FROM carrera WHERE nombre = 'Carrera fantasma'")).scalar_one() == 0


def test_todo_o_nada_con_la_base_de_verdad(motor, url_de_base):
    """Con el grupo de conexiones real: confirma antes de contestar y deshace con error."""
    from fastapi.testclient import TestClient
    from app.main import crear_app
    app = crear_app(config=config_de_pruebas(url=url_de_base))
    try:
        with TestClient(app, raise_server_exceptions=False) as c:
            r = c.post("/v1/_pruebas/carreras/guarda-y-falla", json={"nombre": "No debe quedar"},
                       headers=con_sesion(ADMIN_A))
            assert r.status_code == 500
            r = c.post("/v1/_pruebas/carreras", json={"nombre": "Sí debe quedar"}, headers=con_sesion(ADMIN_A))
            assert r.status_code == 200
            r = c.get("/v1/_pruebas/lento?segundos=7", headers=con_sesion(ADMIN_A))
            assert r.status_code == 503 and r.json()["error"]["tipo"] == "tiempo_agotado"
            motor_app = app.state.base.motor
            assert (motor_app.pool.size(), motor_app.pool._max_overflow) == (5, 5)
            assert motor_app.pool._pre_ping and motor_app.pool._recycle == 1800
        with motor.begin() as con:
            nombres = con.execute(text("SELECT nombre FROM carrera WHERE nombre IN ('No debe quedar', 'Sí debe quedar')")).scalars().all()
            con.execute(text("DELETE FROM carrera WHERE nombre = 'Sí debe quedar'"))
        assert nombres == ["Sí debe quedar"]
    finally:
        app.state.base.cerrar()


def test_una_sola_transaccion_por_peticion(cliente, base, ids):
    base.transacciones_abiertas = 0
    cliente.get(f"/v1/_pruebas/vacantes/{ids['vacante_a']}", headers=con_sesion(ADMIN_A))
    assert base.transacciones_abiertas == 1


# --- Revisar lo que llega ---------------------------------------------------

def test_campo_de_mas(cliente):
    r = cliente.post("/v1/_pruebas/carreras", json={"nombre": "Física", "es_admin": True}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
    assert _error(r)["tipo"] == "validacion"
    assert _error(r)["campos"] == [{"campo": "es_admin", "mensaje": "Este campo no existe."}]


def test_texto_mas_largo_que_la_base(cliente, conexion):
    r = cliente.post("/v1/_pruebas/carreras", json={"nombre": "x" * 151}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
    # «validacion» (y no «dato_invalido»): lo paró el modelo, antes de llegar a la base.
    assert _error(r)["tipo"] == "validacion"
    assert _error(r)["campos"] == [{"campo": "nombre", "mensaje": "Es muy largo: máximo 150 caracteres."}]


def test_falta_el_dato_y_espacios_de_los_lados(cliente, conexion):
    r = cliente.post("/v1/_pruebas/carreras", json={}, headers=con_sesion(ADMIN_A))
    assert _error(r)["campos"] == [{"campo": "nombre", "mensaje": "Falta este dato."}]
    r = cliente.post("/v1/_pruebas/carreras", json={"nombre": "   "}, headers=con_sesion(ADMIN_A))
    assert _error(r)["campos"] == [{"campo": "nombre", "mensaje": "No puede ir vacío."}]
    r = cliente.post("/v1/_pruebas/carreras", json={"nombre": "  Astronomía  "}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    assert conexion.execute(text("SELECT count(*) FROM carrera WHERE nombre = 'Astronomía'")).scalar_one() == 1


def test_mensajes_de_validacion_en_espanol():
    from pydantic import ValidationError
    from app.errores import campos_de_validacion
    from app.modelos.base import Entrada
    from app.modelos.tipos import Correo, DireccionWeb, Promedio, Semestre

    class Prueba(Entrada):
        semestre: Semestre
        promedio: Promedio
        correo: Correo
        sitio: DireccionWeb

    try:
        Prueba(semestre=15, promedio="diez", correo="no-es-correo", sitio="no es url")
    except ValidationError as e:
        campos = {c.campo: c.mensaje for c in campos_de_validacion(e.errors())}
    assert campos == {
        "semestre": "Tiene que ser como máximo 14.",
        "promedio": "Tiene que ser un número.",
        "correo": "No es un correo válido.",
        "sitio": "No es una dirección web válida.",
    }
    ok = Prueba(semestre=3, promedio="9.5", correo="a@b.mx", sitio="https://scout.mx")
    assert ok.sitio == "https://scout.mx/"


def test_todas_las_restricciones_de_la_tabla_existen_en_la_base(conexion):
    nombres = set(conexion.execute(text(
        "SELECT conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace "
        "UNION SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")).scalars())
    faltan = sorted(set(MENSAJES_DE_RESTRICCIONES) - nombres)
    assert faltan == []
