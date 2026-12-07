"""Etapa 2: PATCH /yo, equipo, notificaciones, propuestas (R18), R17 y la tabla de cambios de estado."""
import re

import pytest
from sqlalchemy import text

from app import estados
from app.errores import ErrorDeAPI
from conftest import ADMIN_A, ADMIN_SCOUT, ESTUDIANTE, MIEMBRO_A, RECLUTADOR_B, con_sesion, cuenta_nueva

YO = "/v1/reclutador/yo"
EQUIPO = "/v1/reclutador/equipo"
NOTIS = "/v1/notificaciones"


def _tipo(r):
    return r.json()["error"]["tipo"]


# --- PATCH /yo ----------------------------------------------------------------------

def test_cambiar_mi_nombre_y_puesto(cliente):
    r = cliente.patch(YO, json={"nombre_completo": "Ana María Admin", "puesto": None}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200, r.text
    assert (r.json()["nombre_completo"], r.json()["puesto"]) == ("Ana María Admin", None)
    assert cliente.get(YO, headers=con_sesion(ADMIN_A)).json()["nombre_completo"] == "Ana María Admin"
    # Al de B no le cambió nada.
    assert cliente.get(YO, headers=con_sesion(RECLUTADOR_B)).json()["nombre_completo"] == "Berta B"


def test_cambiar_yo_errores(cliente):
    for cuerpo in ({"nombre_completo": None}, {"nombre_completo": ""}, {"nombre_completo": "x" * 151},
                   {"papel": "administrador"}):
        r = cliente.patch(YO, json=cuerpo, headers=con_sesion(MIEMBRO_A))
        assert r.status_code == 422 and _tipo(r) == "validacion", cuerpo
    assert cliente.patch(YO, json={}, headers=con_sesion(ESTUDIANTE)).status_code == 403
    assert cliente.patch(YO, json={}).status_code == 401


# --- Equipo ---------------------------------------------------------------------------

def test_ver_equipo(cliente):
    r = cliente.get(EQUIPO, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200
    assert [(m["nombre_completo"], m["papel"], m["soy_yo"]) for m in r.json()] == [
        ("Ana Admin", "administrador", False), ("Mario Miembro", "miembro", True)]
    assert [m["nombre_completo"] for m in cliente.get(EQUIPO, headers=con_sesion(RECLUTADOR_B)).json()] == ["Berta B"]
    assert cliente.get(EQUIPO, headers=con_sesion(ESTUDIANTE)).status_code == 403


def test_cambiar_papel(cliente):
    r = cliente.patch(f"{EQUIPO}/{MIEMBRO_A}", json={"papel": "administrador"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and {m["papel"] for m in r.json()} == {"administrador"}
    # Ya hay dos administradores: Ana se puede bajar a miembro.
    r = cliente.patch(f"{EQUIPO}/{ADMIN_A}", json={"papel": "miembro"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    # Y ahora el único administrador es Mario: no se puede bajar.
    r = cliente.patch(f"{EQUIPO}/{MIEMBRO_A}", json={"papel": "miembro"}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Tu empresa tiene que tener al menos un administrador."


def test_equipo_solo_administrador_y_solo_mi_empresa(cliente):
    r = cliente.patch(f"{EQUIPO}/{ADMIN_A}", json={"papel": "miembro"}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 403 and _tipo(r) == "solo_administrador"
    assert cliente.delete(f"{EQUIPO}/{ADMIN_A}", headers=con_sesion(MIEMBRO_A)).status_code == 403
    # Alguien de otra empresa: el mismo 404 que alguien que no existe.
    otro = cliente.patch(f"{EQUIPO}/{RECLUTADOR_B}", json={"papel": "miembro"}, headers=con_sesion(ADMIN_A))
    nadie = cliente.patch(f"{EQUIPO}/{ESTUDIANTE}", json={"papel": "miembro"}, headers=con_sesion(ADMIN_A))
    assert otro.status_code == nadie.status_code == 404
    assert cliente.delete(f"{EQUIPO}/{RECLUTADOR_B}", headers=con_sesion(ADMIN_A)).status_code == 404
    r = cliente.patch(f"{EQUIPO}/{MIEMBRO_A}", json={"papel": "jefe"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422


def test_quitar_del_equipo(cliente, conexion):
    r = cliente.delete(f"{EQUIPO}/{MIEMBRO_A}", headers=con_sesion(ADMIN_A))
    assert r.status_code == 204
    assert [m["nombre_completo"] for m in cliente.get(EQUIPO, headers=con_sesion(ADMIN_A)).json()] == ["Ana Admin"]
    # Su cuenta se queda; ya no entra a la app del reclutador hasta tener empresa.
    assert conexion.execute(text("SELECT rol::text FROM usuario WHERE id = :u"), {"u": MIEMBRO_A}).scalar_one() == "reclutador"
    assert cliente.get(YO, headers=con_sesion(MIEMBRO_A)).status_code == 409
    # El último administrador no se puede quitar.
    r = cliente.delete(f"{EQUIPO}/{ADMIN_A}", headers=con_sesion(ADMIN_A))
    assert r.status_code == 422


# --- Notificaciones -----------------------------------------------------------------

def _notificar(conexion, usuario, titulo, leida=False):
    return conexion.execute(text("INSERT INTO notificacion (usuario_id, tipo, titulo, leida_en) VALUES "
                                 "(:u, 'sistema', :t, CASE WHEN :l THEN now() END) RETURNING id"),
                            {"u": usuario, "t": titulo, "l": leida}).scalar_one()


def test_notificaciones_solo_las_mias(cliente, conexion):
    mia = _notificar(conexion, ESTUDIANTE, "Para el estudiante")
    _notificar(conexion, ESTUDIANTE, "Ya leída", leida=True)
    ajena = _notificar(conexion, ADMIN_A, "Para Ana")
    r = cliente.get(NOTIS, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and [n["titulo"] for n in r.json()["elementos"]] == ["Ya leída", "Para el estudiante"]
    r = cliente.get(NOTIS, params={"solo_no_leidas": True}, headers=con_sesion(ESTUDIANTE))
    assert [n["id"] for n in r.json()["elementos"]] == [mia]
    assert cliente.get(f"{NOTIS}/no-leidas", headers=con_sesion(ESTUDIANTE)).json() == {"no_leidas": 1}
    # Marcar la ajena: 404, y no cambia.
    assert cliente.post(f"{NOTIS}/{ajena}/leida", headers=con_sesion(ESTUDIANTE)).status_code == 404
    assert cliente.post(f"{NOTIS}/99999999/leida", headers=con_sesion(ESTUDIANTE)).status_code == 404
    assert cliente.get(f"{NOTIS}/no-leidas", headers=con_sesion(ADMIN_A)).json() == {"no_leidas": 1}
    r = cliente.post(f"{NOTIS}/{mia}/leida", headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["leida_en"] is not None
    assert cliente.get(f"{NOTIS}/no-leidas", headers=con_sesion(ESTUDIANTE)).json() == {"no_leidas": 0}


def test_leer_todas_y_paginas(cliente, conexion):
    for n in range(25):
        _notificar(conexion, MIEMBRO_A, f"Aviso {n}")
    _notificar(conexion, ADMIN_A, "De Ana")
    r = cliente.get(NOTIS, params={"limite": 20}, headers=con_sesion(MIEMBRO_A))
    assert len(r.json()["elementos"]) == 20 and r.json()["siguiente"]
    r2 = cliente.get(NOTIS, params={"limite": 20, "despues": r.json()["siguiente"]}, headers=con_sesion(MIEMBRO_A))
    assert len(r2.json()["elementos"]) == 5 and r2.json()["siguiente"] is None
    assert cliente.post(f"{NOTIS}/leer-todas", headers=con_sesion(MIEMBRO_A)).json() == {"marcadas": 25}
    assert cliente.post(f"{NOTIS}/leer-todas", headers=con_sesion(MIEMBRO_A)).json() == {"marcadas": 0}
    assert cliente.get(f"{NOTIS}/no-leidas", headers=con_sesion(ADMIN_A)).json() == {"no_leidas": 1}


def test_notificaciones_sin_sesion_o_sin_registro(cliente, conexion):
    for metodo, ruta in (("get", NOTIS), ("get", f"{NOTIS}/no-leidas"), ("post", f"{NOTIS}/leer-todas"),
                         ("post", f"{NOTIS}/1/leida")):
        assert getattr(cliente, metodo)(ruta).status_code == 401
    nuevo = cuenta_nueva(conexion, "nuevo-noti@x.mx")
    assert cliente.get(NOTIS, headers=con_sesion(nuevo)).status_code == 409


# --- Catálogos nuevos y propuestas -----------------------------------------------------

def test_catalogos_nuevos(cliente):
    r = cliente.get("/v1/catalogos/universidades", params={"buscar": "itam"}, headers=con_sesion(ESTUDIANTE))
    assert [u["siglas"] for u in r.json()["elementos"]] == ["ITAM"]
    r = cliente.get("/v1/catalogos/universidades", params={"buscar": "autonoma de mexico"}, headers=con_sesion(ESTUDIANTE))
    assert "UNAM" in [u["siglas"] for u in r.json()["elementos"]]
    assert len(cliente.get("/v1/catalogos/areas-interes", headers=con_sesion(ESTUDIANTE)).json()) >= 15
    assert "Inglés" in [i["nombre"] for i in cliente.get("/v1/catalogos/idiomas", headers=con_sesion(ESTUDIANTE)).json()]
    r = cliente.get("/v1/catalogos/habilidades", params={"tipo": "blanda", "buscar": "comunicacion"},
                    headers=con_sesion(ESTUDIANTE))
    assert [h["nombre"] for h in r.json()["elementos"]] == ["Comunicación"]
    r = cliente.get("/v1/catalogos/habilidades", params={"tipo": "otra"}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 422
    for ruta in ("universidades", "areas-interes", "idiomas", "habilidades"):
        assert cliente.get(f"/v1/catalogos/{ruta}").status_code == 401


def test_proponer_habilidad_solo_la_ve_quien_la_propuso(cliente, conexion):
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Polars", "tipo": "tecnica"},
                     headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 201 and r.json()["aprobada"] is False
    hid = r.json()["id"]
    assert conexion.execute(text("SELECT propuesta_por FROM habilidad WHERE id = :h"), {"h": hid}).scalar_one() == ESTUDIANTE
    buscar = lambda quien: [h["id"] for h in cliente.get("/v1/catalogos/habilidades", params={"buscar": "polars"},
                                                          headers=con_sesion(quien)).json()["elementos"]]
    assert buscar(ESTUDIANTE) == [hid] and buscar(ADMIN_A) == []
    # La misma persona otra vez: 200 con la suya. Otra persona: también 200 con esa (versión 8).
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "POLARS", "tipo": "tecnica"}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["id"] == hid
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "polars", "tipo": "tecnica"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and r.json()["id"] == hid
    # Una que ya existe aprobada: 200 con esa.
    r = cliente.post("/v1/catalogos/habilidades", json={"nombre": "python", "tipo": "tecnica"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and r.json()["nombre"] == "Python" and r.json()["aprobada"]
    assert cliente.post("/v1/catalogos/habilidades", json={"nombre": "", "tipo": "tecnica"},
                        headers=con_sesion(ESTUDIANTE)).status_code == 422


def test_proponer_valor(cliente, conexion):
    r = cliente.post("/v1/catalogos/valores", json={"nombre": "Bienestar"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 201 and r.json()["aprobado"] is False
    vid = r.json()["id"]
    assert conexion.execute(text("SELECT propuesta_por FROM valor WHERE id = :v"), {"v": vid}).scalar_one() == ADMIN_A
    # Alguien de la misma empresa: 200 con ese. De otra empresa: 409.
    r = cliente.post("/v1/catalogos/valores", json={"nombre": "bienestar"}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200 and r.json()["id"] == vid
    assert cliente.post("/v1/catalogos/valores", json={"nombre": "Bienestar"}, headers=con_sesion(RECLUTADOR_B)).status_code == 409
    # No sale en el catálogo hasta que se apruebe.
    assert "Bienestar" not in [v["nombre"] for v in cliente.get("/v1/catalogos/valores", headers=con_sesion(ADMIN_A)).json()]
    r = cliente.post("/v1/catalogos/valores", json={"nombre": "Otro"}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 403


def test_cultura_guarda_quien_propuso_el_valor(cliente, conexion):
    r = cliente.put("/v1/reclutador/empresa/cultura", json={"valores": [], "carreras": [], "valor_nuevo": "Calma"},
                    headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    assert conexion.execute(text("SELECT propuesta_por FROM valor WHERE nombre = 'Calma'")).scalar_one() == ADMIN_A


def test_admin_aprueba_y_rechaza_propuestas(cliente, conexion):
    hab = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Polars", "tipo": "tecnica"},
                       headers=con_sesion(ESTUDIANTE)).json()["id"]
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'domina')"), {"e": ESTUDIANTE, "h": hab})
    cliente.put("/v1/reclutador/empresa/cultura", json={"valores": [], "carreras": [], "valor_nuevo": "Calma"},
                headers=con_sesion(ADMIN_A))
    val = conexion.execute(text("SELECT id FROM valor WHERE nombre = 'Calma'")).scalar_one()
    r = cliente.get("/v1/admin/propuestas", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert {(h["nombre"], h["lo_usan"], h["propuesto_por_nombre"]) for h in r.json()["habilidades"]} == {
        ("Polars", 1, "Esteban Estudiante")}
    assert [(v["nombre"], v["empresa"], v["lo_usan"]) for v in r.json()["valores"]] == [("Calma", "Empresa A", 1)]
    # Rechazar la habilidad: se le quita al estudiante y se borra.
    r = cliente.post(f"/v1/admin/propuestas/habilidades/{hab}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["quitados"] == 1
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :h"), {"h": hab}).scalar_one() == 0
    assert cliente.post(f"/v1/admin/propuestas/habilidades/{hab}/rechazar", headers=con_sesion(ADMIN_SCOUT)).status_code == 404
    # Aprobar el valor: ya sale en el catálogo; aprobarlo otra vez: 422.
    r = cliente.post(f"/v1/admin/propuestas/valores/{val}/aprobar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert "Calma" in [v["nombre"] for v in cliente.get("/v1/catalogos/valores", headers=con_sesion(RECLUTADOR_B)).json()]
    assert cliente.post(f"/v1/admin/propuestas/valores/{val}/aprobar", headers=con_sesion(ADMIN_SCOUT)).status_code == 422
    assert cliente.post(f"/v1/admin/propuestas/otros/{val}/aprobar", headers=con_sesion(ADMIN_SCOUT)).status_code == 422
    for quien in (ADMIN_A, ESTUDIANTE):
        assert cliente.get("/v1/admin/propuestas", headers=con_sesion(quien)).status_code == 403
        assert cliente.post(f"/v1/admin/propuestas/valores/{val}/rechazar", headers=con_sesion(quien)).status_code == 403


def test_rechazar_valor_lo_quita_de_la_empresa(cliente, conexion):
    cliente.put("/v1/reclutador/empresa/cultura", json={"valores": [], "carreras": [], "valor_nuevo": "Calma"},
                headers=con_sesion(ADMIN_A))
    val = conexion.execute(text("SELECT id FROM valor WHERE nombre = 'Calma'")).scalar_one()
    r = cliente.post(f"/v1/admin/propuestas/valores/{val}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["quitados"] == 1
    assert cliente.get("/v1/reclutador/empresa", headers=con_sesion(ADMIN_A)).json()["valores"] == []


# --- R17 ------------------------------------------------------------------------------

def test_rechazar_empresa_le_quita_el_dominio(cliente, conexion, ids):
    conexion.execute(text("UPDATE empresa SET dominio_correo = 'b.mx' WHERE id = :b"), {"b": ids["empresa_b"]})
    r = cliente.post(f"/v1/admin/empresas/{ids['empresa_b']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["dominio_correo"] is None
    assert conexion.execute(text("SELECT dominio_correo FROM empresa WHERE id = :b"), {"b": ids["empresa_b"]}).scalar_one() is None


# --- Cambios de estado: la tabla del backend es la de la base ---------------------------

def test_tabla_de_cambios_igual_a_la_de_la_base(conexion):
    fuente = conexion.execute(text("SELECT prosrc FROM pg_proc WHERE proname = 'revisar_cambio_de_estado'")).scalar_one()
    inicio = fuente.index("NEW.estado::text) NOT IN (")
    bloque = fuente[inicio:fuente.index("THEN", inicio)]
    pares = set(re.findall(r"\('(\w+)',\s*'(\w+)'\)", bloque))
    assert pares == set(estados.CAMBIOS_PERMITIDOS)
    valores = conexion.execute(text("SELECT unnest(enum_range(NULL::estado_postulacion))::text")).scalars().all()
    assert tuple(valores) == estados.ESTADOS
    assert set(estados.ETIQUETA_RECLUTADOR) == set(estados.ETIQUETA_ESTUDIANTE) == set(valores)


def test_mensaje_propio_de_cambio_no_permitido():
    estados.revisar_cambio("entrevista", "oferta")
    with pytest.raises(ErrorDeAPI) as e:
        estados.revisar_cambio("aplico", "oferta")
    assert (e.value.estado, e.value.tipo, e.value.mensaje) == (
        422, "regla_de_negocio", "Esta postulación todavía no puede pasar a Oferta: primero tiene que pasar por Entrevista.")
    with pytest.raises(ErrorDeAPI) as e:
        estados.revisar_cambio("oferta", "rechazado")
    assert e.value.mensaje == "No se puede rechazar a alguien con una oferta pendiente: primero retira la oferta."
    with pytest.raises(ErrorDeAPI) as e:
        estados.revisar_cambio("interesado", "aplico", para="estudiante")
    assert e.value.mensaje == "Esta postulación todavía no puede pasar a En revisión: primero tiene que pasar por Invitación."
    with pytest.raises(ErrorDeAPI) as e:
        estados.revisar_cambio("oferta", "aplico")
    assert e.value.mensaje == "Esta postulación ya no se puede mover a Aplicó."
    with pytest.raises(ErrorDeAPI) as e:
        estados.revisar_cambio("contratado", "retirado", para="estudiante")
    assert e.value.mensaje == "Esta postulación ya no se puede mover a Retirada."
