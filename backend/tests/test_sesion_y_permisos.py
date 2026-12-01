"""Quién llama (C3) y qué puede ver cada quien (C4)."""
import base64
import json
import time

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.sesion import LlavesPublicas, RevisorDeComprobantes
from conftest import (ADMIN_A, ESTUDIANTE, MIEMBRO_A, RECLUTADOR_B, SIN_REGISTRO, SUPABASE_URL,
                      config_de_pruebas, con_sesion, firmar, sin_peticion)

YO = "/v1/reclutador/yo"


def _tipo(r):
    return r.json()["error"]["tipo"]


# --- Comprobantes ---------------------------------------------------------

def test_sin_comprobante(cliente):
    r = cliente.get(YO)
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_comprobante_mal_formado(cliente):
    r = cliente.get(YO, headers={"Authorization": "Bearer esto-no-es-un-comprobante"})
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_comprobante_caducado(cliente):
    r = cliente.get(YO, headers=con_sesion(caduca_en=-120))
    assert r.status_code == 401 and _tipo(r) == "sesion_caducada"


def test_caducado_hace_poco_entra_por_la_tolerancia_de_30_segundos(cliente):
    r = cliente.get(YO, headers=con_sesion(caduca_en=-10))
    assert r.status_code == 200


def test_firmado_con_otra_llave(cliente):
    r = cliente.get(YO, headers=con_sesion(llave="otra-llave-que-no-es-la-de-prueba-0123456789"))
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_audiencia_distinta(cliente):
    r = cliente.get(YO, headers=con_sesion(aud="anon"))
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_emisor_distinto(cliente):
    r = cliente.get(YO, headers=con_sesion(iss="https://otro.supabase.co/auth/v1"))
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_sin_sub(cliente):
    r = cliente.get(YO, headers=con_sesion(sub=None))
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_algoritmo_none(cliente):
    def b64(d):
        return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    ahora = int(time.time())
    comprobante = b64({"alg": "none", "typ": "JWT"}) + "." + b64({
        "sub": str(ADMIN_A), "aud": "authenticated", "iss": f"{SUPABASE_URL}/auth/v1", "exp": ahora + 3600,
    }) + "."
    r = cliente.get(YO, headers={"Authorization": f"Bearer {comprobante}"})
    assert r.status_code == 401 and _tipo(r) == "sin_sesion"


def test_la_llave_de_prueba_no_vale_fuera_de_pruebas():
    revisor = RevisorDeComprobantes(config_de_pruebas(entorno="local"))
    with pytest.raises(Exception) as e:
        revisor.revisar(firmar())
    assert getattr(e.value, "tipo", None) == "sin_sesion"


def test_llaves_publicas_es256():
    """Supabase con llaves públicas: se bajan del JWKS y se vuelven a bajar con una llave nueva."""
    privada = ec.generate_private_key(ec.SECP256R1())
    jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(privada.public_key()))
    jwk.update({"kid": "llave-1", "alg": "ES256", "use": "sig"})
    descargas = []

    def responder(peticion: httpx.Request):
        descargas.append(str(peticion.url))
        return httpx.Response(200, json={"keys": [jwk]})

    llaves = LlavesPublicas(f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json",
                            httpx.Client(transport=httpx.MockTransport(responder)))
    revisor = RevisorDeComprobantes(config_de_pruebas(entorno="produccion"), llaves)
    datos = revisor.revisar(firmar(llave=privada, algoritmo="ES256", encabezado={"kid": "llave-1"}))
    assert str(datos["sub"]) == str(ADMIN_A)
    assert descargas == [f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"]
    # Una llave que no se conoce: no entra.
    with pytest.raises(Exception) as e:
        revisor.revisar(firmar(llave=privada, algoritmo="ES256", encabezado={"kid": "otra"}))
    assert getattr(e.value, "tipo", None) == "sin_sesion"
    # Y un HS256 sin llave compartida configurada tampoco.
    with pytest.raises(Exception) as e:
        revisor.revisar(firmar())
    assert getattr(e.value, "tipo", None) == "sin_sesion"


# --- El rol sale de la base, no del comprobante ---------------------------

def test_user_metadata_dice_reclutador_pero_es_estudiante(cliente):
    r = cliente.get(YO, headers=con_sesion(ESTUDIANTE, user_metadata={"rol": "reclutador"},
                                           app_metadata={"rol": "reclutador"}, role="reclutador"))
    assert r.status_code == 403 and _tipo(r) == "solo_reclutadores"


# --- GET /v1/reclutador/yo -------------------------------------------------

def test_yo_reclutador_de_a(cliente, ids):
    r = cliente.get(YO, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    assert r.json() == {
        "usuario_id": str(ADMIN_A),
        "nombre_completo": "Ana Admin",
        "puesto": "Líder de Talento",
        "papel": "administrador",
        "empresa": {"id": ids["empresa_a"], "nombre": "Empresa A", "estado_verificacion": "verificada"},
    }


def test_yo_reclutador_de_b_ve_su_empresa_en_revision(cliente, ids):
    r = cliente.get(YO, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 200
    assert r.json()["empresa"] == {"id": ids["empresa_b"], "nombre": "Empresa B", "estado_verificacion": "en_revision"}


def test_yo_estudiante(cliente):
    r = cliente.get(YO, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 403 and _tipo(r) == "solo_reclutadores"


def test_yo_usuario_sin_registro(cliente):
    r = cliente.get(YO, headers=con_sesion(SIN_REGISTRO))
    assert r.status_code == 409 and _tipo(r) == "registro_incompleto"


def test_yo_reclutador_sin_fila_en_reclutador(cliente, conexion):
    from sqlalchemy import text
    conexion.execute(text("DELETE FROM reclutador WHERE usuario_id = :u"), {"u": MIEMBRO_A})
    r = cliente.get(YO, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 409 and _tipo(r) == "registro_incompleto"


# --- Pertenencia y papeles --------------------------------------------------

def test_vacante_de_otra_empresa_igual_que_si_no_existiera(cliente, ids):
    propia = cliente.get(f"/v1/_pruebas/vacantes/{ids['vacante_a']}", headers=con_sesion(ADMIN_A))
    assert propia.status_code == 200
    ajena = cliente.get(f"/v1/_pruebas/vacantes/{ids['vacante_b']}", headers=con_sesion(ADMIN_A))
    no_existe = cliente.get("/v1/_pruebas/vacantes/999999", headers=con_sesion(ADMIN_A))
    assert ajena.status_code == no_existe.status_code == 404
    assert _tipo(ajena) == "no_encontrado"
    assert sin_peticion(ajena.json()) == sin_peticion(no_existe.json())
    assert ajena.headers.get("content-length") == no_existe.headers.get("content-length")


def test_miembro_en_ruta_de_administrador(cliente):
    r = cliente.post("/v1/_pruebas/solo-administrador", headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 403 and _tipo(r) == "solo_administrador"
    assert cliente.post("/v1/_pruebas/solo-administrador", headers=con_sesion(ADMIN_A)).status_code == 200


def test_empresa_verificada_y_estudiante_actual(conexion, ids):
    """Las piezas que todavía no usa ninguna ruta, probadas directo."""
    from app.errores import ErrorDeAPI
    from app.permisos import (ReclutadorActual, UsuarioActual, empresa_verificada, estudiante_actual)
    en_revision = ReclutadorActual(RECLUTADOR_B, ids["empresa_b"], "administrador", "en_revision")
    with pytest.raises(ErrorDeAPI) as e:
        empresa_verificada(en_revision)
    assert (e.value.estado, e.value.tipo) == (403, "empresa_en_revision")
    with pytest.raises(ErrorDeAPI) as e:
        estudiante_actual(UsuarioActual(ADMIN_A, "reclutador"), conexion)
    assert (e.value.estado, e.value.tipo) == (403, "solo_estudiantes")
    assert estudiante_actual(UsuarioActual(ESTUDIANTE, "estudiante"), conexion).usuario_id == ESTUDIANTE


def test_postulacion_de_otra_empresa(conexion, ids):
    from sqlalchemy import text
    from app.errores import ErrorDeAPI
    from app.permisos import ReclutadorActual, postulacion_de_mi_empresa
    pid = conexion.execute(text(
        "INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, interes_en) "
        "VALUES (:e, :v, 'estudiante', 'interesado', now()) RETURNING id"),
        {"e": ESTUDIANTE, "v": ids["vacante_b"]}).scalar_one()
    de_b = ReclutadorActual(RECLUTADOR_B, ids["empresa_b"], "administrador", "en_revision")
    de_a = ReclutadorActual(ADMIN_A, ids["empresa_a"], "administrador", "verificada")
    assert postulacion_de_mi_empresa(conexion, de_b, pid) == pid
    for otro_id in (pid, 999999):
        with pytest.raises(ErrorDeAPI) as e:
            postulacion_de_mi_empresa(conexion, de_a, otro_id)
        assert (e.value.estado, e.value.tipo) == (404, "no_encontrado")
