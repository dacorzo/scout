"""Archivos (C8), con un Storage falso."""
import httpx
import pytest

from app.archivos import AlmacenSupabase, ruta_documento_estudiante, ruta_foto_empresa
from conftest import ESTUDIANTE, config_de_pruebas, con_sesion

SUBIR = "/v1/_pruebas/documentos"
PDF = b"%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%" + b"EOF\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + b"\x00" * 40


def _subir(cliente, contenido, nombre="cv.pdf", tipo="application/pdf", **query):
    return cliente.post(SUBIR, params=query, files={"archivo": (nombre, contenido, tipo)},
                        headers=con_sesion(ESTUDIANTE))


def test_pdf_bueno(cliente, almacen, base):
    base.transacciones_abiertas = 0
    r = _subir(cliente, PDF)
    assert r.status_code == 200, r.text
    assert base.transacciones_abiertas == 1          # la del permiso y la del archivo son la misma
    ruta = r.json()["ruta"]
    assert ruta.startswith(f"estudiantes/{ESTUDIANTE}/documentos/") and ruta.endswith(".pdf")
    assert ("documentos", ruta) in almacen.archivos
    assert "cv" not in ruta.split("/")[-1]          # la ruta no usa el nombre que mandó el usuario


def test_pdf_de_6_mb(cliente, almacen):
    r = _subir(cliente, PDF + b"0" * (6_000_000 - len(PDF)))
    assert r.status_code == 422 and r.json()["error"]["tipo"] == "archivo_invalido"
    assert almacen.archivos == {}


def test_pdf_que_en_realidad_es_imagen(cliente, almacen):
    r = _subir(cliente, PNG, nombre="cv.pdf", tipo="application/pdf")
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "El documento tiene que ser un PDF."
    assert almacen.archivos == {}


def test_la_base_falla_despues_de_subir(cliente, almacen):
    r = _subir(cliente, PDF, fallar_la_base="true")
    assert r.status_code == 422 and r.json()["error"]["tipo"] == "referencia_invalida"
    assert almacen.archivos == {}                     # se subió y luego se borró


def test_sin_llave_de_servicio_no_hay_archivos(base):
    from fastapi.testclient import TestClient
    from app.main import crear_app
    app = crear_app(config=config_de_pruebas(), base=base)   # sin almacén
    with TestClient(app, raise_server_exceptions=False) as c:
        r = _subir(c, PDF)
    assert r.status_code == 503 and r.json()["error"]["tipo"] == "almacenamiento_no_disponible"


def test_rutas_con_identificadores():
    assert ruta_foto_empresa(7, "jpg").startswith("empresas/7/fotos/")
    with pytest.raises(ValueError):
        ruta_documento_estudiante("../../otro")


def test_almacen_supabase_habla_bien_con_storage():
    pedidas = []

    def responder(p: httpx.Request):
        pedidas.append((p.method, str(p.url), p.headers.get("apikey"), p.headers.get("authorization")))
        if "/object/sign/" in str(p.url):
            return httpx.Response(200, json={"signedURL": "/object/sign/documentos/a/b.pdf?token=t"})
        return httpx.Response(200, json={})

    s = AlmacenSupabase("https://p.supabase.co", "llave-servicio-falsa",
                        httpx.Client(transport=httpx.MockTransport(responder)))
    s.subir("documentos", "a/b.pdf", PDF, "application/pdf")
    assert s.liga_temporal("a/b.pdf") == "https://p.supabase.co/storage/v1/object/sign/documentos/a/b.pdf?token=t"
    assert s.liga_publica("e/1.jpg") == "https://p.supabase.co/storage/v1/object/public/fotos/e/1.jpg"
    s.borrar("documentos", "a/b.pdf")
    assert [(m, u) for m, u, _, _ in pedidas] == [
        ("POST", "https://p.supabase.co/storage/v1/object/documentos/a/b.pdf"),
        ("POST", "https://p.supabase.co/storage/v1/object/sign/documentos/a/b.pdf"),
        ("DELETE", "https://p.supabase.co/storage/v1/object/documentos/a/b.pdf"),
    ]
    # La llave va sólo en `apikey`: las llaves nuevas de Supabase no se aceptan en Authorization.
    assert all(k == "llave-servicio-falsa" and a is None for _, _, k, a in pedidas)


def test_encabezados_de_supabase():
    from app.archivos import encabezados_de_supabase
    assert encabezados_de_supabase("sb_secret_x") == {"apikey": "sb_secret_x"}
    assert encabezados_de_supabase("sb_publishable_y", "comprobante") == {
        "apikey": "sb_publishable_y", "Authorization": "Bearer comprobante"}


def test_almacen_supabase_copia():
    pedidas = []

    def responder(p: httpx.Request):
        import json
        pedidas.append((p.method, str(p.url), json.loads(p.content), p.headers.get("authorization")))
        return httpx.Response(200, json={"Key": "documentos/b"})

    s = AlmacenSupabase("https://p.supabase.co", "llave-servicio-falsa",
                        httpx.Client(transport=httpx.MockTransport(responder)))
    s.copiar("documentos", "estudiantes/x/documentos/a.pdf", "postulaciones/1/cv-z.pdf")
    assert pedidas == [("POST", "https://p.supabase.co/storage/v1/object/copy",
                        {"bucketId": "documentos", "sourceKey": "estudiantes/x/documentos/a.pdf",
                         "destinationKey": "postulaciones/1/cv-z.pdf"}, None)]
