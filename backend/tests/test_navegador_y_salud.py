"""Configuración (C1), quién puede llamar desde el navegador (C9) y salud (C11)."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import ConfiguracionIncompleta, cargar_configuracion
from app.main import crear_app
from conftest import ADMIN_A, config_de_pruebas, con_sesion


def test_peticion_de_7_mb(cliente):
    r = cliente.post("/v1/_pruebas/carreras", content=b"x" * 7_000_000,
                     headers={**con_sesion(ADMIN_A), "Content-Type": "application/json"})
    assert r.status_code == 413
    assert r.json()["error"]["tipo"] == "peticion_muy_grande" and r.json()["error"]["peticion"]


def test_peticion_de_7_mb_sin_decir_su_tamano(cliente):
    def trozos():
        for _ in range(7):
            yield b"x" * 1_000_000
    r = cliente.post("/v1/_pruebas/carreras", content=trozos(),
                     headers={**con_sesion(ADMIN_A), "Content-Type": "application/json"})
    assert r.status_code == 413 and r.json()["error"]["tipo"] == "peticion_muy_grande"


def test_origen_permitido(cliente):
    r = cliente.options("/v1/reclutador/yo", headers={
        "Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization,content-type"})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    r = cliente.get("/health", headers={"Origin": "http://localhost:3000"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "x-peticion" in r.headers["access-control-expose-headers"].lower()


def test_origen_no_permitido(cliente):
    r = cliente.options("/v1/reclutador/yo", headers={
        "Origin": "https://malo.example.com", "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in r.headers
    r = cliente.get("/health", headers={"Origin": "https://malo.example.com"})
    assert "access-control-allow-origin" not in r.headers


def _minima():
    return dict(_env_file=None, database_url="postgresql://u:clave-secreta@localhost/db",
                supabase_url="https://p.supabase.co", origenes_permitidos="http://localhost:3000",
                entorno="pruebas")


def test_nunca_asterisco():
    with pytest.raises(ConfiguracionIncompleta) as e:
        cargar_configuracion(**{**_minima(), "origenes_permitidos": "*"})
    assert "ORIGENES_PERMITIDOS" in str(e.value)


def test_falta_una_variable_obligatoria_no_arranca_y_no_muestra_valores():
    datos = _minima()
    del datos["supabase_url"]
    datos["entorno"] = "otro-valor-raro"
    with pytest.raises(ConfiguracionIncompleta) as e:
        cargar_configuracion(**datos)
    mensaje = str(e.value)
    assert "SUPABASE_URL" in mensaje and "ENTORNO" in mensaje
    assert "clave-secreta" not in mensaje and "otro-valor-raro" not in mensaje


def test_las_llaves_no_se_imprimen():
    config = cargar_configuracion(**{**_minima(), "supabase_service_role_key": "llave-de-servicio-x"})
    assert "llave-de-servicio-x" not in repr(config) and "clave-secreta" not in str(config)


def test_health_sin_base():
    app = crear_app(config=config_de_pruebas())        # apunta a 127.0.0.1:1, donde no hay nada
    with TestClient(app, raise_server_exceptions=False) as c:
        assert c.get("/health").status_code == 200
        r = c.get("/health/listo")
        assert r.status_code == 503 and r.json()["error"]["tipo"] == "base_no_disponible"
        # Una llamada que sí necesita la base contesta 503, no 500.
        r = c.get("/v1/reclutador/yo", headers=con_sesion(ADMIN_A))
        assert r.status_code == 503 and r.json()["error"]["tipo"] == "base_no_disponible"
        # Sin comprobante no hace falta la base: 401.
        assert c.get("/v1/reclutador/yo").status_code == 401


def test_health_listo_con_la_base_al_dia(cliente):
    r = cliente.get("/health/listo")
    assert r.status_code == 200
    assert r.json() == {"base": "ok", "version": "0004_lo_que_pide_el_backend_completo"}


def test_health_listo_con_otra_version(cliente, conexion):
    conexion.execute(text("UPDATE alembic_version SET version_num = '0002_pasos_publicar_vacante_y_registro'"))
    r = cliente.get("/health/listo")
    assert r.status_code == 503 and r.json()["error"]["tipo"] == "version_distinta"


def test_docs_tiene_la_llamada_del_reclutador_y_no_las_de_prueba(cliente):
    esquema = cliente.get("/openapi.json").json()
    assert "/v1/reclutador/yo" in esquema["paths"]
    assert not any(p.startswith("/v1/_pruebas") for p in esquema["paths"])


def test_rutas_de_prueba_no_existen_fuera_de_pruebas(base):
    app = crear_app(config=config_de_pruebas(entorno="local"), base=base)
    with TestClient(app, raise_server_exceptions=False) as c:
        assert c.get("/v1/_pruebas/falla").status_code == 404
