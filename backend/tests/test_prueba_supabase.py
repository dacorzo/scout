"""scripts/prueba_supabase.py (etapa 9): lo que se puede probar sin Supabase."""
import httpx
import pytest

from scripts import prueba_supabase


def test_argumentos():
    assert prueba_supabase.main(["--otra-cosa"]) == 2


def test_faltan_llaves(monkeypatch, tmp_path):
    monkeypatch.setattr(prueba_supabase, "ARCHIVO_ENV", tmp_path / "no-existe.env")
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY", "DATABASE_URL"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(SystemExit) as e:
        prueba_supabase.variables()
    assert "SUPABASE_ANON_KEY" in str(e.value)


def test_habla_con_supabase_sólo_con_apikey():
    """Las llaves nuevas van sólo en `apikey`; nunca en Authorization."""
    pedidas = []

    def responder(p: httpx.Request):
        pedidas.append((p.method, p.url.path, p.headers.get("apikey"), p.headers.get("authorization")))
        if p.url.path.endswith("/admin/users"):
            return httpx.Response(200, json={"id": "u1"})
        if p.url.path.endswith("/token"):
            return httpx.Response(200, json={"access_token": "comprobante"})
        if "/object/list/" in p.url.path:
            return httpx.Response(200, json=[{"name": "a.pdf", "id": "x"}, {"name": "carpeta", "id": None}])
        return httpx.Response(200, json={})

    sb = prueba_supabase.Supabase({"SUPABASE_URL": "https://p.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": "sb_secret_x",
                                   "SUPABASE_ANON_KEY": "sb_publishable_y", "DATABASE_URL": "x"})
    sb.http = httpx.Client(transport=httpx.MockTransport(responder))
    assert sb.crear_usuario("a@prueba-scout.mx", "clave") == "u1"
    assert sb.iniciar_sesion("a@prueba-scout.mx", "clave") == "comprobante"
    assert sb.listar("documentos", "estudiantes/u1/documentos") == ["estudiantes/u1/documentos/a.pdf"]
    sb.borrar_archivos("documentos", ["estudiantes/u1/documentos/a.pdf"])
    sb.borrar_usuario("u1")
    assert [(m, k) for m, _, k, _ in pedidas] == [("POST", "sb_secret_x"), ("POST", "sb_publishable_y"),
                                                  ("POST", "sb_secret_x"), ("DELETE", "sb_secret_x"),
                                                  ("DELETE", "sb_secret_x")]
    assert all(a is None for *_, a in pedidas)
