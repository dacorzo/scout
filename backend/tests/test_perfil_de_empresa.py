"""La empresa del reclutador: paso 3 y perfil de empresa (C3)."""

import pytest
from sqlalchemy import text

from conftest import ADMIN_A, MIEMBRO_A, RECLUTADOR_B, con_sesion

EMPRESA = "/v1/reclutador/empresa"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PDF = b"%PDF-1.4\n" + b"0" * 64


def _tipo(r):
    return r.json()["error"]["tipo"]


def _id_de(conexion, tabla, nombre):
    return conexion.execute(text(f"SELECT id FROM {tabla} WHERE nombre = :n"), {"n": nombre}).scalar_one()


# --- Ver ------------------------------------------------------------------------------

def test_el_miembro_ve_su_empresa(cliente, ids):
    r = cliente.get(EMPRESA, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200
    datos = r.json()
    assert datos["id"] == ids["empresa_a"] and datos["nombre"] == "Empresa A"
    assert datos["reclutadores"] == 2 and datos["estado_verificacion"] == "verificada"
    assert datos["valores"] == [] and datos["carreras"] == [] and datos["beneficios"] == []
    assert datos["logo_url"] is None and datos["ciudad"] is None


def test_sin_registro_o_estudiante_no_ve_empresa(cliente):
    from conftest import ESTUDIANTE, SIN_REGISTRO
    assert _tipo(cliente.get(EMPRESA, headers=con_sesion(SIN_REGISTRO))) == "registro_incompleto"
    assert _tipo(cliente.get(EMPRESA, headers=con_sesion(ESTUDIANTE))) == "solo_reclutadores"


# --- Sólo el administrador cambia ------------------------------------------------------

@pytest.mark.parametrize("metodo, ruta, cuerpo", [
    ("patch", EMPRESA, {"json": {"descripcion": "x"}}),
    ("put", EMPRESA + "/cultura", {"json": {"valores": []}}),
    ("put", EMPRESA + "/beneficios", {"json": {"beneficios": []}}),
    ("put", EMPRESA + "/imagen/logo", {"files": {"archivo": ("logo.png", PNG, "image/png")}}),
])
def test_el_miembro_no_cambia_nada(cliente, metodo, ruta, cuerpo):
    r = getattr(cliente, metodo)(ruta, headers=con_sesion(MIEMBRO_A), **cuerpo)
    assert r.status_code == 403 and _tipo(r) == "solo_administrador"


# --- PATCH -------------------------------------------------------------------------------

def test_patch_cambia_solo_lo_que_llega(cliente, conexion):
    ciudad = _id_de(conexion, "ciudad", "Monterrey")
    r = cliente.patch(EMPRESA, json={"descripcion": "Somos A.", "ciudad_id": ciudad, "instagram": "@a.mx",
                                     "correo_contacto": "talento@a.mx"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    datos = r.json()
    assert datos["descripcion"] == "Somos A." and datos["nombre"] == "Empresa A" and datos["sitio_web"] == "a.mx"
    assert datos["ciudad"] == {"id": ciudad, "nombre": "Monterrey", "estado": "Nuevo León"}
    r = cliente.patch(EMPRESA, json={"descripcion": None}, headers=con_sesion(ADMIN_A))
    assert r.json()["descripcion"] is None and r.json()["instagram"] == "@a.mx"


@pytest.mark.parametrize("campo, valor", [("estado_verificacion", "verificada"), ("dominio_correo", "x.mx"),
                                          ("cupo_invitaciones_mes", 99)])
def test_patch_de_campo_que_no_se_puede_cambiar(cliente, campo, valor):
    r = cliente.patch(EMPRESA, json={campo: valor}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    assert r.json()["error"]["campos"] == [{"campo": campo, "mensaje": "Este campo no existe."}]


def test_patch_nombre_vacio_o_repetido(cliente):
    r = cliente.patch(EMPRESA, json={"nombre": None}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 422 and r.json()["error"]["campos"][0]["campo"] == "nombre"
    r = cliente.patch(EMPRESA, json={"nombre": "empresa A"}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 409 and _tipo(r) == "ya_existe"
    # Cambiar sólo las mayúsculas de su propio nombre sí se puede.
    r = cliente.patch(EMPRESA, json={"nombre": "EMPRESA B"}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 200 and r.json()["nombre"] == "EMPRESA B"


def test_patch_sitio_web_en_revision_ahora_coincide(cliente, conexion, ids):
    conexion.execute(text("UPDATE empresa SET dominio_correo = 'b.mx', sitio_web = 'otra.mx' WHERE id = :b"),
                     {"b": ids["empresa_b"]})
    r = cliente.patch(EMPRESA, json={"sitio_web": "https://www.b.mx/empleos"}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 200
    assert (r.json()["estado_verificacion"], r.json()["metodo_verificacion"]) == ("verificada", "dominio")
    assert r.json()["verificada_en"] is not None


def test_patch_sitio_web_rechazada_no_cambia_de_estado(cliente, conexion, ids):
    conexion.execute(text("UPDATE empresa SET dominio_correo = 'b.mx', estado_verificacion = 'rechazada' "
                          "WHERE id = :b"), {"b": ids["empresa_b"]})
    r = cliente.patch(EMPRESA, json={"sitio_web": "b.mx"}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 200 and r.json()["estado_verificacion"] == "rechazada"


def test_patch_sitio_web_sin_dominio_guardado_no_verifica(cliente):
    r = cliente.patch(EMPRESA, json={"sitio_web": "b.mx"}, headers=con_sesion(RECLUTADOR_B))
    assert r.json()["estado_verificacion"] == "en_revision"


# --- Cultura ---------------------------------------------------------------------------

def test_cultura_con_4_valores_o_3_y_uno_nuevo(cliente, conexion):
    ids_ = [_id_de(conexion, "valor", n) for n in ("Innovación", "Transparencia", "Colaboración", "Autonomía")]
    for cuerpo in ({"valores": ids_}, {"valores": ids_[:3], "valor_nuevo": "Bienestar"}):
        r = cliente.put(EMPRESA + "/cultura", json=cuerpo, headers=con_sesion(ADMIN_A))
        assert r.status_code == 422 and _tipo(r) == "validacion"
        assert r.json()["error"]["campos"][0]["campo"] == "valores"
    assert conexion.execute(text("SELECT count(*) FROM valor WHERE nombre = 'Bienestar'")).scalar_one() == 0


def test_cultura_con_repetidos(cliente, conexion):
    v = _id_de(conexion, "valor", "Innovación")
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [v, v]}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [v], "valor_nuevo": "INNOVACIÓN"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and r.json()["error"]["campos"][0]["campo"] == "valor_nuevo"


def test_cultura_con_carrera_que_no_existe(cliente):
    r = cliente.put(EMPRESA + "/cultura", json={"carreras": [999999]}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"


def test_cultura_con_valor_que_no_existe(cliente):
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [999999]}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"


def test_cultura_con_valor_nuevo(cliente, conexion):
    v = _id_de(conexion, "valor", "Innovación")
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [v], "valor_nuevo": "Bienestar"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    assert {(x["nombre"], x["aprobado"]) for x in r.json()["valores"]} == {("Innovación", True), ("Bienestar", False)}
    assert conexion.execute(text("SELECT aprobado FROM valor WHERE nombre = 'Bienestar'")).scalar_one() is False
    assert "Bienestar" not in [x["nombre"] for x in cliente.get("/v1/catalogos/valores", headers=con_sesion(ADMIN_A)).json()]
    # Otra empresa no puede elegir ese valor sin aprobar por su id…
    nuevo = _id_de(conexion, "valor", "Bienestar")
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [nuevo]}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"
    # …pero la empresa que ya lo tenía sí lo puede volver a mandar por su id.
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [nuevo, v]}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and len(r.json()["valores"]) == 2
    # Y si alguien escribe el mismo nombre con otras mayúsculas, se usa el que ya existe.
    r = cliente.put(EMPRESA + "/cultura", json={"valor_nuevo": "bienestar"}, headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 200 and [x["id"] for x in r.json()["valores"]] == [nuevo]
    assert conexion.execute(text("SELECT count(*) FROM valor WHERE lower(nombre) = 'bienestar'")).scalar_one() == 1


def test_cultura_dos_veces_reemplaza(cliente, conexion):
    v1, v2, v3 = (_id_de(conexion, "valor", n) for n in ("Innovación", "Transparencia", "Excelencia"))
    c1, c2, c3 = (_id_de(conexion, "carrera", n) for n in ("Actuaría", "Economía", "Derecho"))
    cliente.put(EMPRESA + "/cultura", json={"valores": [v1, v2], "carreras": [c1, c2]}, headers=con_sesion(ADMIN_A))
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [v2, v3], "carreras": [c2, c3]}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    assert {x["id"] for x in r.json()["valores"]} == {v2, v3}
    assert {x["id"] for x in r.json()["carreras"]} == {c2, c3}
    assert conexion.execute(text("SELECT count(*) FROM empresa_valor ev JOIN empresa e ON e.id = ev.empresa_id "
                                 "WHERE e.nombre = 'Empresa A'")).scalar_one() == 2
    r = cliente.put(EMPRESA + "/cultura", json={"valores": [], "carreras": []}, headers=con_sesion(ADMIN_A))
    assert r.json()["valores"] == [] and r.json()["carreras"] == []


# --- Beneficios --------------------------------------------------------------------------

def test_beneficios_guardan_el_orden_y_la_lista_vacia_los_quita(cliente):
    lista = ["Seguro de gastos médicos", "Home office", "Aguinaldo de 30 días"]
    r = cliente.put(EMPRESA + "/beneficios", json={"beneficios": lista}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and r.json()["beneficios"] == lista
    r = cliente.put(EMPRESA + "/beneficios", json={"beneficios": list(reversed(lista))}, headers=con_sesion(ADMIN_A))
    assert r.json()["beneficios"] == list(reversed(lista))
    r = cliente.put(EMPRESA + "/beneficios", json={"beneficios": []}, headers=con_sesion(ADMIN_A))
    assert r.json()["beneficios"] == []


# --- Imagen --------------------------------------------------------------------------------

def _subir(cliente, contenido, cual="logo", nombre="logo.png", tipo="image/png", quien=ADMIN_A):
    return cliente.put(f"{EMPRESA}/imagen/{cual}", files={"archivo": (nombre, contenido, tipo)}, headers=con_sesion(quien))


def test_logo_png_sube_y_borra_el_anterior_despues_de_confirmar(cliente, almacen, conexion, ids):
    r = _subir(cliente, PNG)
    assert r.status_code == 200
    primera = conexion.execute(text("SELECT logo_ruta FROM empresa WHERE id = :a"), {"a": ids["empresa_a"]}).scalar_one()
    assert primera.startswith(f"empresas/{ids['empresa_a']}/logo/") and primera.endswith(".png")
    assert ("fotos", primera) in almacen.archivos
    assert r.json()["logo_url"] == f"https://falso/fotos/{primera}"
    r = _subir(cliente, PNG)
    segunda = conexion.execute(text("SELECT logo_ruta FROM empresa WHERE id = :a"), {"a": ids["empresa_a"]}).scalar_one()
    assert segunda != primera
    assert ("fotos", segunda) in almacen.archivos and ("fotos", primera) not in almacen.archivos
    # La portada va aparte.
    r = _subir(cliente, PNG, cual="portada")
    assert r.json()["portada_url"].startswith(f"https://falso/fotos/empresas/{ids['empresa_a']}/portada/")
    assert ("fotos", segunda) in almacen.archivos


def test_si_falla_la_base_no_se_borra_el_anterior(cliente, almacen, conexion, ids, monkeypatch):
    _subir(cliente, PNG)
    primera = conexion.execute(text("SELECT logo_ruta FROM empresa WHERE id = :a"), {"a": ids["empresa_a"]}).scalar_one()
    from app.consultas import empresas as consultas

    def falla(*args, **kwargs):
        raise RuntimeError("falla a propósito después de subir")
    monkeypatch.setattr(consultas, "empresa", falla)          # falla al armar la respuesta, ya subida la nueva
    r = _subir(cliente, PNG)
    assert r.status_code == 500
    assert set(almacen.archivos) == {("fotos", primera)}       # la nueva se borró; la anterior sigue
    assert conexion.execute(text("SELECT logo_ruta FROM empresa WHERE id = :a"),
                            {"a": ids["empresa_a"]}).scalar_one() == primera


def test_si_falla_el_borrado_del_anterior_solo_se_anota(cliente, almacen, monkeypatch):
    from conftest import CAPTURA
    _subir(cliente, PNG)

    def borrar_que_falla(espacio, ruta):
        raise RuntimeError("Storage no contestó")
    monkeypatch.setattr(almacen, "borrar", borrar_que_falla)
    r = _subir(cliente, PNG)
    assert r.status_code == 200
    assert any("después de confirmar" in linea for linea in CAPTURA.lineas)


@pytest.mark.parametrize("contenido, nombre, tipo", [
    (PDF, "logo.png", "image/png"),                                   # un PDF disfrazado
    (PNG + b"\x00" * (6_000_000 - len(PNG)), "logo.png", "image/png"),   # 6 MB, como en test_archivos.py
])
def test_logo_pdf_o_muy_grande(cliente, almacen, contenido, nombre, tipo):
    r = _subir(cliente, contenido, nombre=nombre, tipo=tipo)
    assert r.status_code == 422 and _tipo(r) == "archivo_invalido"
    assert almacen.archivos == {}


def test_imagen_que_no_es_logo_ni_portada(cliente):
    r = _subir(cliente, PNG, cual="fondo")
    assert r.status_code == 422


# --- Cada quien su empresa ------------------------------------------------------------------

def test_reclutador_de_a_solo_ve_y_cambia_a(cliente, conexion, ids):
    r = cliente.get(EMPRESA, headers=con_sesion(ADMIN_A))
    assert r.json()["id"] == ids["empresa_a"]
    cliente.patch(EMPRESA, json={"descripcion": "Cambio de A"}, headers=con_sesion(ADMIN_A))
    cliente.put(EMPRESA + "/beneficios", json={"beneficios": ["De A"]}, headers=con_sesion(ADMIN_A))
    cliente.put(EMPRESA + "/cultura", json={"valor_nuevo": "Sólo de A"}, headers=con_sesion(ADMIN_A))
    _subir(cliente, PNG)
    b = conexion.execute(text("SELECT descripcion, logo_ruta FROM empresa WHERE id = :b"), {"b": ids["empresa_b"]}).one()
    assert b == (None, None)
    assert conexion.execute(text("SELECT count(*) FROM empresa_beneficio WHERE empresa_id = :b"),
                            {"b": ids["empresa_b"]}).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM empresa_valor WHERE empresa_id = :b"),
                            {"b": ids["empresa_b"]}).scalar_one() == 0
    r = cliente.get(EMPRESA, headers=con_sesion(RECLUTADOR_B))
    assert r.json()["id"] == ids["empresa_b"] and r.json()["beneficios"] == [] and r.json()["valores"] == []
    # Nunca se recibe un id de empresa: mandarlo es un campo que no existe.
    r = cliente.patch(EMPRESA, json={"id": ids["empresa_b"], "descripcion": "x"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422
