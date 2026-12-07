"""Revisión a mano de empresas (C4) y backend/scripts/hacer_administrador.py."""
from sqlalchemy import text

from conftest import ADMIN_A, ADMIN_SCOUT, ESTUDIANTE, MIEMBRO_A, RECLUTADOR_B, con_sesion, cuenta_nueva
from scripts.hacer_administrador import hacer_administrador

LISTA = "/v1/admin/empresas"


def _tipo(r):
    return r.json()["error"]["tipo"]


def _notificaciones(conexion, usuario_id):
    return conexion.execute(text("SELECT tipo::text, titulo FROM notificacion WHERE usuario_id = :u"),
                            {"u": usuario_id}).all()


def test_solo_administradores_de_scout(cliente, ids):
    for quien in (ADMIN_A, MIEMBRO_A, ESTUDIANTE):
        for metodo, ruta in (("get", LISTA), ("post", f"{LISTA}/{ids['empresa_b']}/verificar"),
                             ("post", f"{LISTA}/{ids['empresa_b']}/rechazar")):
            r = getattr(cliente, metodo)(ruta, headers=con_sesion(quien, user_metadata={"rol": "administrador"}))
            assert r.status_code == 403 and _tipo(r) == "solo_administradores_de_scout", (quien, ruta)
    assert cliente.get(LISTA).status_code == 401


def test_verificar_una_en_revision(cliente, conexion, ids):
    r = cliente.post(f"{LISTA}/{ids['empresa_b']}/verificar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert (r.json()["estado_verificacion"], r.json()["metodo_verificacion"]) == ("verificada", "manual")
    assert r.json()["verificada_en"] is not None
    assert _notificaciones(conexion, RECLUTADOR_B) == [("sistema", "Tu empresa ya está verificada")]
    assert _notificaciones(conexion, ADMIN_A) == []                    # a los de otra empresa, nada
    # Y el reclutador de B ya entra al panel.
    assert cliente.get("/v1/reclutador/yo", headers=con_sesion(RECLUTADOR_B)).json()["empresa"]["estado_verificacion"] == "verificada"


def test_una_notificacion_a_cada_reclutador(cliente, conexion, ids):
    conexion.execute(text("UPDATE empresa SET estado_verificacion = 'en_revision', metodo_verificacion = NULL, "
                          "verificada_en = NULL WHERE id = :a"), {"a": ids["empresa_a"]})
    r = cliente.post(f"{LISTA}/{ids['empresa_a']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    for quien in (ADMIN_A, MIEMBRO_A):
        assert _notificaciones(conexion, quien) == [("sistema", "No pudimos verificar tu empresa")]


def test_rechazar_y_despues_verificar(cliente, conexion, ids):
    r = cliente.post(f"{LISTA}/{ids['empresa_b']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    fila = conexion.execute(text("SELECT estado_verificacion::text, metodo_verificacion, verificada_en FROM empresa "
                                 "WHERE id = :b"), {"b": ids["empresa_b"]}).one()
    assert fila == ("rechazada", None, None)
    r = cliente.post(f"{LISTA}/{ids['empresa_b']}/verificar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["estado_verificacion"] == "verificada"
    assert len(_notificaciones(conexion, RECLUTADOR_B)) == 2


def test_rechazar_una_ya_verificada_o_rechazada(cliente, ids):
    r = cliente.post(f"{LISTA}/{ids['empresa_a']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 422 and _tipo(r) == "regla_de_negocio"
    assert r.json()["error"]["mensaje"] == "Sólo se puede rechazar una empresa en revisión."
    r = cliente.post(f"{LISTA}/{ids['empresa_a']}/verificar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Esta empresa ya está verificada."
    cliente.post(f"{LISTA}/{ids['empresa_b']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    r = cliente.post(f"{LISTA}/{ids['empresa_b']}/rechazar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 422


def test_empresa_que_no_existe(cliente):
    r = cliente.post(f"{LISTA}/999999/verificar", headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 404 and _tipo(r) == "no_encontrado"


def test_lista_en_revision_mas_viejas_primero_por_paginas(cliente, conexion, ids):
    # 25 empresas en revisión más la B; de 5 en 5 comparten fecha (desempate por id).
    conexion.execute(text("""
        INSERT INTO empresa (nombre, sitio_web, creada_en)
        SELECT 'Revisión ' || n, 'r' || n || '.mx', now() - make_interval(days => 1 + n / 5)
          FROM generate_series(1, 25) AS n
    """))
    vistos, por_pagina, marca = [], [], None
    while True:
        params = {"limite": 10} | ({"despues": marca} if marca else {})
        r = cliente.get(LISTA, params=params, headers=con_sesion(ADMIN_SCOUT))
        assert r.status_code == 200
        por_pagina.append(len(r.json()["elementos"]))
        vistos += r.json()["elementos"]
        marca = r.json()["siguiente"]
        if marca is None:
            break
    assert por_pagina == [10, 10, 6]
    assert len({e["id"] for e in vistos}) == 26
    fechas = [(e["creada_en"], e["id"]) for e in vistos]
    assert fechas == sorted(fechas)
    assert vistos[-1]["id"] == ids["empresa_b"]                      # la B es la más nueva
    assert vistos[-1]["administrador"] == {"nombre_completo": "Berta B", "correo": "rec@b.mx"}
    assert all(e["estado_verificacion"] == "en_revision" for e in vistos)
    # Otro estado
    r = cliente.get(LISTA, params={"estado": "verificada"}, headers=con_sesion(ADMIN_SCOUT))
    assert [e["id"] for e in r.json()["elementos"]] == [ids["empresa_a"]]


# --- backend/scripts/hacer_administrador.py ------------------------------------------------

def test_hacer_administrador_sin_fila_en_usuario(conexion):
    uid = cuenta_nueva(conexion, "Juan@Scout.MX")
    cambio, mensaje = hacer_administrador(conexion, "juan@scout.mx")
    assert cambio and "Listo" in mensaje
    fila = conexion.execute(text("SELECT rol::text, es_mayor_de_edad, acepto_terminos_en FROM usuario WHERE id = :u"),
                            {"u": uid}).one()
    assert fila[0] == "administrador" and fila[1] is True and fila[2] is not None
    assert hacer_administrador(conexion, "juan@scout.mx")[0] is False   # la segunda vez no cambia nada


def test_hacer_administrador_con_usuario_que_ya_existe(conexion):
    cambio, mensaje = hacer_administrador(conexion, "est@uni.mx")
    assert cambio and "antes era estudiante" in mensaje
    assert conexion.execute(text("SELECT rol::text FROM usuario WHERE id = :u"), {"u": ESTUDIANTE}).scalar_one() == "administrador"


def test_hacer_administrador_con_correo_que_no_existe(conexion):
    antes = conexion.execute(text("SELECT count(*), count(*) FILTER (WHERE rol = 'administrador') FROM usuario")).one()
    cambio, mensaje = hacer_administrador(conexion, "nadie@ningun-lado.mx")
    assert cambio is False and "No hay ninguna cuenta" in mensaje
    assert conexion.execute(text("SELECT count(*), count(*) FILTER (WHERE rol = 'administrador') FROM usuario")).one() == antes


def test_hacer_administrador_desde_la_terminal(url_de_base, motor, capsys, monkeypatch):
    """El script de verdad, con su propia conexión. No imprime la dirección de la base."""
    import uuid
    from scripts.hacer_administrador import main
    uid = uuid.uuid4()
    with motor.begin() as c:
        c.execute(text("INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (:id, 'terminal@scout.mx', now())"),
                  {"id": uid})
    monkeypatch.setenv("DATABASE_URL", url_de_base)
    try:
        assert main(["terminal@scout.mx"]) == 0
        assert main(["no-existe@scout.mx"]) == 0
        assert main([]) == 2
        salida = capsys.readouterr().out
        assert "Listo" in salida and "No hay ninguna cuenta" in salida and url_de_base not in salida
        with motor.connect() as c:
            assert c.execute(text("SELECT rol::text FROM usuario WHERE id = :u"), {"u": uid}).scalar_one() == "administrador"
    finally:
        with motor.begin() as c:
            c.execute(text("DELETE FROM auth.users WHERE id = :u"), {"u": uid})


def test_admin_yo_corregir_nombre_y_fusionar(cliente, conexion):
    """Versión 8: /admin/yo, aprobar con el nombre corregido y fusionar un duplicado con la aprobada."""
    assert cliente.get("/v1/admin/yo", headers=con_sesion(ADMIN_SCOUT)).status_code == 200
    assert cliente.get("/v1/admin/yo", headers=con_sesion(ESTUDIANTE)).status_code == 403
    h = con_sesion(ESTUDIANTE)
    mal = cliente.post("/v1/catalogos/habilidades", json={"nombre": "modelaje financiero", "tipo": "tecnica"}, headers=h).json()["id"]
    r = cliente.post(f"/v1/admin/propuestas/habilidades/{mal}/aprobar", json={"nombre": "Modelaje financiero"},
                     headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200
    assert conexion.execute(text("SELECT nombre, aprobada FROM habilidad WHERE id = :h"), {"h": mal}).one() == ("Modelaje financiero", True)
    # «Exel» lo usa el estudiante; al fusionarlo con Excel, lo tiene como Excel.
    exel = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Exel", "tipo": "tecnica"}, headers=h).json()["id"]
    assert cliente.put("/v1/estudiante/perfil/habilidades", json={"habilidades": [{"habilidad_id": exel}]}, headers=h).status_code == 200
    excel = conexion.execute(text("SELECT id FROM habilidad WHERE nombre = 'Excel' AND aprobada")).scalar_one()
    r = cliente.post(f"/v1/admin/propuestas/habilidades/{exel}/fusionar", json={"con": excel}, headers=con_sesion(ADMIN_SCOUT))
    assert r.status_code == 200 and r.json()["movidos"] == 1
    assert conexion.execute(text("SELECT habilidad_id FROM estudiante_habilidad WHERE estudiante_id = :e"),
                            {"e": ESTUDIANTE}).scalars().all() == [excel]
    assert conexion.execute(text("SELECT 1 FROM habilidad WHERE id = :h"), {"h": exel}).first() is None
