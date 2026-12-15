"""Etapa 6: el camino completo de una postulación, para las dos apps, con sus notificaciones."""
from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import text

from conftest import (ADMIN_A, ESTUDIANTE, MIEMBRO_A, RECLUTADOR_B, con_sesion, estudiante_nuevo, pdf_valido,
                      vacante_publicada)

R = "/v1/reclutador"
E = "/v1/estudiante"


def _tipo(r):
    return r.json()["error"]["tipo"]


def _msg(r):
    return r.json()["error"]["mensaje"]


class Escenario:
    """Una vacante activa de A con una pregunta obligatoria, una privada y el kárdex; un estudiante con CV y kárdex."""

    def __init__(self, cliente, conexion, ids, nombre="Ana García", documentos=True):
        self.c, self.cx = cliente, conexion
        self.vacante = vacante_publicada(conexion, ids["empresa_a"], "Analista de Datos", creada_por=ADMIN_A)
        conexion.execute(text("INSERT INTO vacante_documento_requerido VALUES (:v, 'kardex')"), {"v": self.vacante})
        self.p_oblig = conexion.execute(text(
            "INSERT INTO vacante_pregunta (vacante_id, orden, texto, tipo) VALUES (:v, 1, '¿Presencial?', 'si_no') "
            "RETURNING id"), {"v": self.vacante}).scalar_one()
        self.p_priv = conexion.execute(text(
            "INSERT INTO vacante_pregunta (vacante_id, orden, texto, privada) VALUES (:v, 2, '¿Sueldo?', true) "
            "RETURNING id"), {"v": self.vacante}).scalar_one()
        self.est = estudiante_nuevo(conexion, nombre=nombre)
        if documentos:
            self.cv = self.subir("cv")
            self.kardex = self.subir("kardex")

    def subir(self, tipo):
        r = self.c.post(f"{E}/documentos", data={"tipo": tipo}, files={"archivo": (f"{tipo}.pdf", pdf_valido(), "application/pdf")},
                        headers=con_sesion(self.est))
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def interes(self, super_like=False):
        r = self.c.put(f"{E}/vacantes/{self.vacante}/interes", json={"super_like": super_like}, headers=con_sesion(self.est))
        assert r.status_code == 201, r.text
        self.pid = r.json()["id"]
        return r

    def invitar(self, quien=ADMIN_A, **extra):
        r = self.c.post(f"{R}/vacantes/{self.vacante}/invitar", json={"estudiante_id": str(self.est), **extra},
                        headers=con_sesion(quien))
        if r.status_code == 201:
            self.pid = r.json()["id"]
        return r

    def aplicar(self, **cuerpo):
        datos = {"documentos": {"kardex": self.kardex}, "respuestas": [{"pregunta_id": self.p_oblig, "si_no": True}],
                 **cuerpo}
        return self.c.post(f"{E}/postulaciones/{self.pid}/aplicar", json=datos, headers=con_sesion(self.est))

    def entrevista(self, quien=ADMIN_A):
        return self.c.post(f"{R}/postulaciones/{self.pid}/entrevista",
                           json={"enlace_agenda": "https://calendly.com/a/30min"}, headers=con_sesion(quien))

    def oferta(self, quien=ADMIN_A, **extra):
        datos = {"sueldo_mensual": 18000, "fecha_inicio": "2027-01-11", "duracion_meses": 6,
                 "responder_antes_de": str(date.today() + timedelta(days=5)), **extra}
        return self.c.post(f"{R}/postulaciones/{self.pid}/oferta", json=datos, headers=con_sesion(quien))

    def hasta(self, estado):
        """Lleva la postulación por el camino normal hasta `estado`."""
        pasos = ["interesado", "invitado", "aplico", "entrevista", "oferta"]
        for paso in pasos[: pasos.index(estado) + 1]:
            r = {"interesado": self.interes, "invitado": self.invitar, "aplico": self.aplicar,
                 "entrevista": self.entrevista, "oferta": self.oferta}[paso]()
            assert r.status_code in (200, 201), (paso, r.text)
        return self.pid

    def estado(self):
        return self.cx.execute(text("SELECT estado::text FROM postulacion WHERE id = :p"), {"p": self.pid}).scalar_one()

    def avisos(self):
        """(usuario, tipo) de las notificaciones de esta postulación, en orden."""
        return [tuple(f) for f in self.cx.execute(text(
            "SELECT usuario_id, tipo::text FROM notificacion WHERE postulacion_id = :p ORDER BY id, usuario_id"),
            {"p": self.pid}).all()]


@pytest.fixture
def esc(cliente, conexion, ids):
    return Escenario(cliente, conexion, ids)


def _reclutadores_a(tipo):
    return sorted([(ADMIN_A, tipo), (MIEMBRO_A, tipo)], key=lambda x: str(x[0]))


# --- El camino completo ----------------------------------------------------------------------

def test_camino_completo_hasta_contratado(cliente, conexion, almacen, esc):
    esc.interes()
    r = esc.invitar(quien=MIEMBRO_A)
    assert r.status_code == 201 and r.json()["estado"] == "invitado" and r.json()["etiqueta_estudiante"] == "Invitación"
    assert cliente.get(f"{R}/panel", headers=con_sesion(ADMIN_A)).json()["invitaciones"]["usadas"] == 0   # no gasta cupo
    r = esc.aplicar(nota_empresa="Puedo en enero")
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "aplico" and r.json()["etiqueta_estudiante"] == "En revisión"
    assert r.json()["match_al_postular"] is not None
    copias = [k[1] for k in almacen.archivos if k[1].startswith(f"postulaciones/{esc.pid}/")]
    assert sorted(c.split("/")[-1].split("-")[0] for c in copias) == ["cv", "kardex"]
    r = esc.entrevista()
    assert r.status_code == 201 and r.json()["estado"] == "entrevista"
    assert r.json()["entrevistas"][0]["estado"] == "por_agendar"
    cuando = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/entrevista/agendar", json={"inicia_en": cuando}, headers=con_sesion(esc.est))
    assert r.status_code == 200 and r.json()["entrevistas"][0]["estado"] == "agendada"
    r = esc.oferta()
    assert r.status_code == 201 and r.json()["estado"] == "oferta" and r.json()["oferta"]["estado"] == "pendiente"
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/oferta/aceptar", headers=con_sesion(esc.est))
    assert r.status_code == 200, r.text
    assert r.json()["estado"] == "contratado" and r.json()["oferta"]["estado"] == "aceptada"
    assert r.json()["oferta"]["respondida_en"] is not None
    # Historial con quién hizo cada cambio.
    historial = conexion.execute(text("SELECT estado::text, cambiado_por FROM postulacion_historial "
                                      "WHERE postulacion_id = :p ORDER BY id"), {"p": esc.pid}).all()
    assert [tuple(h) for h in historial] == [("interesado", esc.est), ("invitado", MIEMBRO_A), ("aplico", esc.est),
                                             ("entrevista", ADMIN_A), ("oferta", ADMIN_A), ("contratado", esc.est)]
    # Notificaciones: cada una a quien debe y a nadie más.
    est = esc.est
    assert esc.avisos() == [(est, "invitacion"), *_reclutadores_a("nueva_aplicacion"), (est, "entrevista_agendada"),
                            (est, "entrevista_agendada"), *_reclutadores_a("sistema"), (est, "oferta"),
                            *_reclutadores_a("oferta_aceptada")]
    # La empresa B, el otro estudiante y el estudiante de siempre no recibieron nada.
    for nadie in (RECLUTADOR_B, ESTUDIANTE):
        assert conexion.execute(text("SELECT count(*) FROM notificacion WHERE usuario_id = :u"), {"u": nadie}).scalar_one() == 0


def test_lo_que_ve_cada_quien(cliente, conexion, esc):
    esc.hasta("aplico")
    cliente.post(f"{R}/postulaciones/{esc.pid}/notas", json={"texto": "Secreto", "compartida_con_equipo": True},
                 headers=con_sesion(ADMIN_A))
    cliente.post(f"{R}/postulaciones/{esc.pid}/rechazar", json={"motivo": "Interno", "mensaje": "Gracias"},
                 headers=con_sesion(ADMIN_A))
    # El estudiante: sin notas, sin motivo, sin quién.
    d = cliente.get(f"{E}/postulaciones/{esc.pid}", headers=con_sesion(esc.est)).json()
    texto = str(d)
    assert "Secreto" not in texto and "Interno" not in texto and "notas" not in d and "motivo_rechazo" not in d
    assert all("cambiado_por" not in h for h in d["historial"]) and "invitado_por" not in d
    assert d["mensaje_rechazo"] == "Gracias" and d["etiqueta_estudiante"] == "No seleccionado"
    assert all("revisado_por" not in doc for doc in d["documentos"])
    assert {r["pregunta_id"] for r in d["respuestas"]} == {esc.p_oblig}
    # El reclutador: todo.
    d = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(MIEMBRO_A)).json()
    assert d["motivo_rechazo"] == "Interno" and d["notas"][0]["texto"] == "Secreto" and d["etiqueta_reclutador"] == "Rechazado"
    assert all(doc["liga"]["url"].startswith("https://falso/documentos/postulaciones/") for doc in d["documentos"])
    assert d["historial"][-1]["cambiado_por"] == str(ADMIN_A) and d["historial"][-1]["mensaje"] == "Gracias"


def test_las_privadas_se_pueden_contestar_y_el_reclutador_las_ve(cliente, esc):
    esc.hasta("invitado")
    r = esc.aplicar(respuestas=[{"pregunta_id": esc.p_oblig, "si_no": False}, {"pregunta_id": esc.p_priv, "texto": "15 mil"}])
    assert r.status_code == 200, r.text
    d = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()
    assert {(x["pregunta_id"], x["privada"]) for x in d["respuestas"]} == {(esc.p_oblig, False), (esc.p_priv, True)}


# --- Rechazado, declinado y retirado desde cada estado -----------------------------------------

@pytest.mark.parametrize("estado", ["interesado", "invitado", "aplico", "entrevista"])
def test_rechazado_desde_cada_estado(cliente, conexion, ids, estado):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta(estado)
    r = cliente.post(f"{R}/postulaciones/{esc.pid}/rechazar", json={"motivo": "Perfil", "mensaje": "Gracias por tu interés"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200, r.text
    assert esc.estado() == "rechazado"
    rechazo = conexion.execute(text("SELECT usuario_id, cuerpo FROM notificacion WHERE postulacion_id = :p AND tipo = 'rechazo'"),
                               {"p": esc.pid}).all()
    assert [f[0] for f in rechazo] == [esc.est] and rechazo[0][1] == "Gracias por tu interés"


@pytest.mark.parametrize("estado", ["oferta"])
def test_no_se_rechaza_desde_oferta(cliente, conexion, ids, estado):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta(estado)
    r = cliente.post(f"{R}/postulaciones/{esc.pid}/rechazar", json={"motivo": "Perfil", "mensaje": "Gracias por tu interés"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _msg(r) == (
        "No se puede rechazar a alguien con una oferta pendiente: primero retira la oferta.")
    assert esc.estado() == "oferta"


def test_declinar_invitacion_y_oferta(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("interesado")
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/declinar", headers=con_sesion(esc.est))
    assert r.status_code == 422 and _msg(r) == "Esta postulación ya no se puede mover a Declinada."
    esc.invitar()
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/declinar", headers=con_sesion(esc.est))
    assert r.status_code == 200 and r.json()["estado"] == "declinado"
    assert esc.avisos()[-2:] == _reclutadores_a("sistema")
    # Oferta rechazada: declinado y oferta rechazada.
    otro = Escenario(cliente, conexion, ids, nombre="Beto")
    otro.hasta("oferta")
    r = cliente.post(f"{E}/postulaciones/{otro.pid}/declinar", headers=con_sesion(otro.est))
    assert r.status_code == 422 and "Rechazar oferta" in _msg(r)
    r = cliente.post(f"{E}/postulaciones/{otro.pid}/oferta/rechazar", headers=con_sesion(otro.est))
    assert r.status_code == 200 and r.json()["estado"] == "declinado" and r.json()["oferta"]["estado"] == "rechazada"
    assert otro.avisos()[-2:] == _reclutadores_a("sistema")


@pytest.mark.parametrize("estado,se_puede", [("interesado", True), ("invitado", False), ("aplico", True),
                                              ("entrevista", True), ("oferta", False)])
def test_retirarse_desde_cada_estado(cliente, conexion, ids, estado, se_puede):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta(estado)
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/retirarse", headers=con_sesion(esc.est))
    if se_puede:
        assert r.status_code == 200 and esc.estado() == "retirado"
        assert esc.avisos()[-2:] == _reclutadores_a("sistema")
    else:
        assert r.status_code == 422 and _msg(r) == "Esta postulación ya no se puede mover a Retirada."
        assert esc.estado() == estado


def test_cambios_no_permitidos_dan_el_mensaje_propio(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("interesado")
    # F29: saltarse un paso dice cuál falta (nunca «ya no», porque nunca se pudo)
    r = esc.entrevista()
    assert r.status_code == 422 and _msg(r) == (
        "Esta postulación todavía no puede pasar a Entrevista: primero tiene que pasar por Invitado a aplicar.")
    r = esc.oferta()
    assert r.status_code == 422 and _msg(r) == (
        "Esta postulación todavía no puede pasar a Oferta: primero tiene que pasar por Invitado a aplicar.")
    esc.invitar()
    esc.aplicar()
    r = esc.oferta()
    assert r.status_code == 422 and _msg(r) == (
        "Esta postulación todavía no puede pasar a Oferta: primero tiene que pasar por Entrevista.")
    assert "→" not in _msg(r)
    esc.entrevista()
    esc.oferta()
    cliente.post(f"{E}/postulaciones/{esc.pid}/oferta/aceptar", headers=con_sesion(esc.est))
    for llamada in (lambda: esc.entrevista(), lambda: esc.oferta(),
                    lambda: cliente.post(f"{R}/postulaciones/{esc.pid}/rechazar", json={"motivo": "x", "mensaje": "Gracias"}, headers=con_sesion(ADMIN_A)),
                    lambda: cliente.post(f"{E}/postulaciones/{esc.pid}/retirarse", headers=con_sesion(esc.est))):
        r = llamada()
        assert r.status_code == 422 and "ya no se puede mover a" in _msg(r)
    r = esc.aplicar()
    assert r.status_code == 422 and _msg(r) == "Esta postulación ya no se puede mover a En revisión."


# --- Cupo de invitaciones ----------------------------------------------------------------------

def test_la_invitacion_11_del_mes_da_422_y_un_interesado_no_gasta_cupo(cliente, conexion, ids):
    v = vacante_publicada(conexion, ids["empresa_a"], "Cupo")
    for n in range(10):
        est = estudiante_nuevo(conexion, nombre=f"E{n}")
        r = cliente.post(f"{R}/vacantes/{v}/invitar", json={"estudiante_id": str(est)}, headers=con_sesion(ADMIN_A))
        assert r.status_code == 201, (n, r.text)
    est = estudiante_nuevo(conexion, nombre="Once")
    r = cliente.post(f"{R}/vacantes/{v}/invitar", json={"estudiante_id": str(est)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "regla_de_negocio"
    assert _msg(r) == "Ya usaron sus 10 invitaciones directas de este mes."
    assert cliente.get(f"{R}/panel", headers=con_sesion(ADMIN_A)).json()["invitaciones"] == {"usadas": 10, "cupo": 10}
    # Uno que ya mostró interés sí se puede invitar.
    interesado = estudiante_nuevo(conexion, nombre="Interesado")
    cliente.put(f"{E}/vacantes/{v}/interes", json={}, headers=con_sesion(interesado))
    r = cliente.post(f"{R}/vacantes/{v}/invitar", json={"estudiante_id": str(interesado)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 201 and r.json()["origen"] == "estudiante"


def test_invitar_errores(cliente, conexion, ids, esc):
    oculto = estudiante_nuevo(conexion, visible=False)
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/invitar", json={"estudiante_id": str(oculto)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 404                                         # perfil no visible: como si no existiera
    sin_terminar = estudiante_nuevo(conexion, terminado=False)
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/invitar", json={"estudiante_id": str(sin_terminar)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 404
    assert esc.invitar().status_code == 201
    r = esc.invitar()
    assert r.status_code == 409 and r.json()["error"]["campos"] == [{"campo": "estado", "mensaje": "invitado"}]
    assert esc.invitar(quien=RECLUTADOR_B).status_code == 404           # vacante de otra empresa
    r = cliente.post(f"{R}/vacantes/{ids['vacante_a']}/invitar", json={"estudiante_id": str(esc.est)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422                                         # borrador
    tarde = estudiante_nuevo(conexion)
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/invitar", headers=con_sesion(ADMIN_A),
                     json={"estudiante_id": str(tarde), "invitacion_vence": str(date.today() - timedelta(days=2))})
    assert r.status_code == 422 and r.json()["error"]["campos"][0]["campo"] == "invitacion_vence"
    # Empresa en revisión: 403.
    conexion.execute(text("UPDATE empresa SET estado_verificacion = 'en_revision', metodo_verificacion = NULL, "
                          "verificada_en = NULL WHERE id = :a"), {"a": ids["empresa_a"]})
    otro = estudiante_nuevo(conexion)
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/invitar", json={"estudiante_id": str(otro)}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 403 and _tipo(r) == "empresa_en_revision"


def test_vence_en_7_dias_si_no_se_dice(esc):
    r = esc.invitar()
    assert r.json()["invitacion_vence"] == str(date.today() + timedelta(days=7)) or r.json()["invitacion_vence"] == str(
        datetime.now(timezone(timedelta(hours=-6))).date() + timedelta(days=7))


# --- Aplicar -----------------------------------------------------------------------------------

def test_aplicar_sin_nada_dice_todo_lo_que_falta(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids, documentos=False)
    esc.hasta("invitado")
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/aplicar", json={}, headers=con_sesion(esc.est))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    assert {c["campo"] for c in r.json()["error"]["campos"]} == {"cv_id", "documentos.kardex", f"respuestas.{esc.p_oblig}"}
    assert esc.estado() == "invitado"


def test_aplicar_respuestas_y_documentos_que_no_son(cliente, conexion, ids, esc):
    esc.hasta("invitado")
    ajeno = Escenario(cliente, conexion, ids, nombre="Otro").cv
    r = esc.aplicar(cv_id=ajeno, documentos={"kardex": esc.cv, "portafolio": esc.kardex},
                    respuestas=[{"pregunta_id": esc.p_oblig, "texto": "sí"}, {"pregunta_id": 999999, "texto": "x"}])
    campos = {c["campo"] for c in r.json()["error"]["campos"]}
    assert r.status_code == 422 and campos == {"cv_id", "documentos.kardex", "documentos.portafolio",
                                               f"respuestas.{esc.p_oblig}", "respuestas.999999"}


def test_aplicar_con_la_invitacion_vencida(cliente, conexion, esc):
    esc.hasta("invitado")
    conexion.execute(text("UPDATE postulacion SET invitacion_vence = CURRENT_DATE - 2 WHERE id = :p"), {"p": esc.pid})
    r = esc.aplicar()
    assert r.status_code == 422 and _msg(r) == "Tu invitación ya venció."
    q = cliente.get(f"{E}/postulaciones/{esc.pid}/aplicar", headers=con_sesion(esc.est)).json()
    assert q["puede_aplicar"] is False


def test_que_piden_para_aplicar(cliente, esc):
    esc.hasta("invitado")
    r = cliente.get(f"{E}/postulaciones/{esc.pid}/aplicar", headers=con_sesion(esc.est))
    assert r.status_code == 200 and r.json()["puede_aplicar"] is True
    assert [(d["tipo"], d["predeterminado_id"]) for d in r.json()["documentos_requeridos"]] == [("cv", esc.cv), ("kardex", esc.kardex)]
    assert {(q["id"], q["obligatoria"]) for q in r.json()["preguntas"]} == {(esc.p_oblig, True), (esc.p_priv, False)}


def test_si_falla_la_copia_no_queda_nada(cliente, conexion, almacen, esc):
    esc.hasta("invitado")
    almacen.fallar_copia_numero = almacen.copias + 2           # la segunda copia de esta aplicación falla
    r = esc.aplicar()
    assert r.status_code == 503 and _tipo(r) == "almacenamiento_no_disponible"
    assert esc.estado() == "invitado"
    assert conexion.execute(text("SELECT count(*) FROM postulacion_documento WHERE postulacion_id = :p"), {"p": esc.pid}).scalar_one() == 0
    assert conexion.execute(text("SELECT count(*) FROM respuesta_pregunta WHERE postulacion_id = :p"), {"p": esc.pid}).scalar_one() == 0
    assert not [k for k in almacen.archivos if k[1].startswith(f"postulaciones/{esc.pid}/")]
    assert esc.avisos() == [(esc.est, "invitacion")]
    almacen.fallar_copia_numero = None
    assert esc.aplicar().status_code == 200                    # y después sí se puede


def test_borrar_el_cv_original_despues_de_aplicar(cliente, conexion, almacen, esc):
    esc.hasta("aplico")
    assert cliente.delete(f"{E}/documentos/{esc.cv}", headers=con_sesion(esc.est)).status_code == 204
    d = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()
    cv = next(doc for doc in d["documentos"] if doc["tipo"] == "cv")
    ruta = cv["liga"]["url"].removeprefix("https://falso/documentos/").split("?")[0]
    assert ("documentos", ruta) in almacen.archivos                       # la copia sigue y su liga abre
    assert conexion.execute(text("SELECT documento_id FROM postulacion_documento WHERE postulacion_id = :p AND tipo = 'cv'"),
                            {"p": esc.pid}).scalar_one() is None


# --- Revisión de documentos, entrevistas y ofertas ----------------------------------------

def test_revision_de_documentos(cliente, conexion, esc):
    esc.hasta("aplico")
    r = cliente.put(f"{R}/postulaciones/{esc.pid}/documentos/kardex/revision", json={"estado": "requiere_cambios"},
                    headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200
    k = next(d for d in r.json()["documentos"] if d["tipo"] == "kardex")
    assert k["estado_revision"] == "requiere_cambios" and k["revisado_por"] == str(MIEMBRO_A)
    assert esc.avisos()[-1] == (esc.est, "cambio_de_estado")
    r = cliente.put(f"{R}/postulaciones/{esc.pid}/documentos/kardex/revision", json={"estado": "pendiente"},
                    headers=con_sesion(MIEMBRO_A))
    assert next(d for d in r.json()["documentos"] if d["tipo"] == "kardex")["revisado_en"] is None
    assert cliente.put(f"{R}/postulaciones/{esc.pid}/documentos/portafolio/revision", json={"estado": "aprobado"},
                       headers=con_sesion(ADMIN_A)).status_code == 404
    assert cliente.put(f"{R}/postulaciones/{esc.pid}/documentos/kardex/revision", json={"estado": "aprobado"},
                       headers=con_sesion(RECLUTADOR_B)).status_code == 404
    r = cliente.get(f"{E}/postulaciones/{esc.pid}", headers=con_sesion(esc.est))
    assert next(d for d in r.json()["documentos"] if d["tipo"] == "kardex")["estado_revision"] == "pendiente"


def test_entrevista_hora_cambios_y_cancelar(cliente, conexion, esc):
    esc.hasta("entrevista")
    eid = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()["entrevistas"][0]["id"]
    cuando = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    r = cliente.patch(f"{R}/entrevistas/{eid}", json={"inicia_en": cuando, "duracion_min": 45}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200 and r.json()["entrevistas"][0]["estado"] == "agendada"
    assert esc.avisos()[-1] == (esc.est, "entrevista_agendada")
    r = cliente.patch(f"{R}/entrevistas/{eid}", json={"estado": "realizada"}, headers=con_sesion(ADMIN_A))
    assert r.json()["entrevistas"][0]["estado"] == "realizada"
    assert cliente.patch(f"{R}/entrevistas/{eid}", json={"estado": "cancelada"}, headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.patch(f"{R}/entrevistas/{eid}", json={"duracion_min": 30}, headers=con_sesion(RECLUTADOR_B)).status_code == 404
    assert cliente.patch(f"{R}/entrevistas/999999", json={}, headers=con_sesion(ADMIN_A)).status_code == 404
    # Otra ronda: sigue en entrevista.
    r = esc.entrevista()
    assert r.status_code == 201 and len(r.json()["entrevistas"]) == 2 and r.json()["estado"] == "entrevista"
    # Agendar con hora pasada: 422.
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/entrevista/agendar",
                     json={"inicia_en": "2020-01-01T10:00:00-06:00"}, headers=con_sesion(esc.est))
    assert r.status_code == 422


def test_cambiar_y_retirar_la_oferta(cliente, conexion, esc):
    esc.hasta("oferta")
    oid = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()["oferta"]["id"]
    r = cliente.patch(f"{R}/ofertas/{oid}", json={"sueldo_mensual": 20000}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200 and r.json()["oferta"]["sueldo_mensual"] == 20000
    assert cliente.patch(f"{R}/ofertas/{oid}", json={"sueldo_mensual": 1}, headers=con_sesion(RECLUTADOR_B)).status_code == 404
    r = cliente.delete(f"{R}/ofertas/{oid}", headers=con_sesion(ADMIN_A))                          # R15
    assert r.status_code == 200 and r.json()["estado"] == "entrevista" and r.json()["oferta"] is None
    assert esc.oferta().status_code == 201                                                         # una nueva
    oid = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()["oferta"]["id"]
    cliente.post(f"{E}/postulaciones/{esc.pid}/oferta/aceptar", headers=con_sesion(esc.est))
    assert cliente.patch(f"{R}/ofertas/{oid}", json={"sueldo_mensual": 1}, headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.delete(f"{R}/ofertas/{oid}", headers=con_sesion(ADMIN_A)).status_code == 422


def test_oferta_vencida_no_se_acepta(cliente, conexion, esc):
    esc.hasta("oferta")
    conexion.execute(text("UPDATE oferta SET responder_antes_de = CURRENT_DATE - 2 WHERE postulacion_id = :p"), {"p": esc.pid})
    r = cliente.post(f"{E}/postulaciones/{esc.pid}/oferta/aceptar", headers=con_sesion(esc.est))
    assert r.status_code == 422 and _msg(r) == "La oferta venció."
    r = esc.oferta(responder_antes_de=str(date.today() - timedelta(days=1)))
    assert r.status_code == 422


# --- Notas ------------------------------------------------------------------------------------

def test_notas(cliente, conexion, esc):
    esc.hasta("aplico")
    N = f"{R}/postulaciones/{esc.pid}/notas"
    privada = cliente.post(N, json={"texto": "Sólo yo"}, headers=con_sesion(ADMIN_A)).json()
    compartida = cliente.post(N, json={"texto": "Para el equipo", "compartida_con_equipo": True},
                              headers=con_sesion(ADMIN_A)).json()
    assert [n["texto"] for n in cliente.get(N, headers=con_sesion(MIEMBRO_A)).json()] == ["Para el equipo"]
    assert [n["texto"] for n in cliente.get(N, headers=con_sesion(ADMIN_A)).json()] == ["Sólo yo", "Para el equipo"]
    # Respuesta: se ve igual que la nota a la que responde.
    r = cliente.post(N, json={"texto": "De acuerdo", "respuesta_a": compartida["id"]}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 201 and r.json()["compartida_con_equipo"] is True
    respuesta = r.json()
    assert cliente.post(N, json={"texto": "x", "respuesta_a": privada["id"]}, headers=con_sesion(MIEMBRO_A)).status_code == 404
    # Sólo el autor cambia o borra.
    r = cliente.patch(f"{R}/notas/{compartida['id']}", json={"texto": "otra"}, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 403 and _tipo(r) == "solo_el_autor"
    assert cliente.patch(f"{R}/notas/{privada['id']}", json={"texto": "x"}, headers=con_sesion(MIEMBRO_A)).status_code == 404
    assert cliente.delete(f"{R}/notas/{compartida['id']}", headers=con_sesion(MIEMBRO_A)).status_code == 403
    # Dejar de compartir la nota esconde también su respuesta.
    r = cliente.patch(f"{R}/notas/{compartida['id']}", json={"compartida_con_equipo": False}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200
    vistas = cliente.get(N, headers=con_sesion(MIEMBRO_A)).json()
    assert [(n["id"], n["compartida_con_equipo"]) for n in vistas] == [(respuesta["id"], False)]   # sólo la suya
    assert cliente.patch(f"{R}/notas/{respuesta['id']}", json={"compartida_con_equipo": True},
                         headers=con_sesion(MIEMBRO_A)).status_code == 422
    assert cliente.delete(f"{R}/notas/{compartida['id']}", headers=con_sesion(ADMIN_A)).status_code == 204
    assert conexion.execute(text("SELECT count(*) FROM nota_candidato WHERE id = :n"), {"n": respuesta["id"]}).scalar_one() == 0
    # Otra empresa: 404.
    assert cliente.get(N, headers=con_sesion(RECLUTADOR_B)).status_code == 404
    assert cliente.patch(f"{R}/notas/{privada['id']}", json={"texto": "x"}, headers=con_sesion(RECLUTADOR_B)).status_code == 404


# --- Listas del reclutador ---------------------------------------------------------------------

def test_candidatos_de_una_vacante_y_panel(cliente, conexion, ids, esc):
    esc.hasta("aplico")
    otro = Escenario(cliente, conexion, ids, nombre="Beto")
    otro.vacante = esc.vacante
    otro.interes(super_like=True)
    conexion.execute(text("UPDATE postulacion SET interes_en = now() - INTERVAL '8 days' WHERE id = :p"), {"p": otro.pid})
    # La espera cuenta desde que entró a su estado (historial)
    conexion.execute(text("UPDATE postulacion_historial SET cambiado_en = now() - INTERVAL '8 days' WHERE postulacion_id = :p"),
                     {"p": otro.pid})
    L = f"{R}/vacantes/{esc.vacante}/postulaciones"
    r = cliente.get(L, headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and {p["id"] for p in r.json()["elementos"]} == {esc.pid, otro.pid}
    assert all("estudiante" in p and "etiqueta_reclutador" in p for p in r.json()["elementos"])
    assert [p["id"] for p in cliente.get(L, params={"estado": "aplico"}, headers=con_sesion(ADMIN_A)).json()["elementos"]] == [esc.pid]
    assert [p["id"] for p in cliente.get(L, params={"super_like": True}, headers=con_sesion(ADMIN_A)).json()["elementos"]] == [otro.pid]
    r = cliente.get(L, params={"orden": "reciente", "limite": 1}, headers=con_sesion(ADMIN_A))
    assert len(r.json()["elementos"]) == 1 and r.json()["siguiente"]
    r2 = cliente.get(L, params={"orden": "reciente", "limite": 1, "despues": r.json()["siguiente"]}, headers=con_sesion(ADMIN_A))
    assert r2.json()["elementos"][0]["id"] != r.json()["elementos"][0]["id"]
    assert cliente.get(L, headers=con_sesion(RECLUTADOR_B)).status_code == 404
    assert cliente.get(L, params={"estado": "otro"}, headers=con_sesion(ADMIN_A)).status_code == 422
    panel = cliente.get(f"{R}/panel", headers=con_sesion(MIEMBRO_A)).json()
    assert [x["postulacion_id"] for x in panel["esperan_mas_de_7_dias"]] == [otro.pid]
    assert panel["resumen"]["candidatos_activos"] >= 2
    # Marcar revisada
    r = cliente.post(f"{R}/postulaciones/{otro.pid}/revisada", headers=con_sesion(ADMIN_A))
    assert r.json()["revisada_en"] is not None
    # Versión 8: revisar no es responder; sigue esperando hasta que la empresa lo mueva de estado.
    assert [x["postulacion_id"] for x in cliente.get(f"{R}/panel", headers=con_sesion(MIEMBRO_A)).json()["esperan_mas_de_7_dias"]] == [otro.pid]


def test_sugeridos_buscar_perfil_cv_y_guardados(cliente, conexion, ids, esc):
    py = conexion.execute(text("SELECT id FROM habilidad WHERE nombre = 'Python'")).scalar_one()
    conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, 'necesaria', 1)"), {"v": esc.vacante, "h": py})
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'domina')"), {"e": esc.est, "h": py})
    # Versión 10: su única preferencia (el área de interés) se cumple, para que el match dependa de Python
    conexion.execute(text("UPDATE vacante SET area_interes_id = (SELECT min(id) FROM area_interes) WHERE id = :v"),
                     {"v": esc.vacante})
    sin_python = estudiante_nuevo(conexion, nombre="Sin Python")
    oculto = estudiante_nuevo(conexion, nombre="Oculto", visible=False)
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'domina')"), {"e": oculto, "h": py})
    r = cliente.get(f"{R}/vacantes/{esc.vacante}/sugeridos", headers=con_sesion(ADMIN_A))
    sugeridos = [s["id"] for s in r.json()["elementos"]]
    assert str(esc.est) in sugeridos and str(sin_python) not in sugeridos and str(oculto) not in sugeridos
    assert all(s["porcentaje_match"] >= 70 for s in r.json()["elementos"])
    esc.interes()
    sugeridos = [s["id"] for s in cliente.get(f"{R}/vacantes/{esc.vacante}/sugeridos", headers=con_sesion(ADMIN_A)).json()["elementos"]]
    assert str(esc.est) not in sugeridos                                  # ya tiene postulación
    # Buscar (R14)
    r = cliente.get(f"{R}/candidatos", params={"habilidad_id": py}, headers=con_sesion(ADMIN_A))
    assert [s["id"] for s in r.json()["elementos"]] == [str(esc.est)]
    r = cliente.get(f"{R}/candidatos", params={"buscar": "garcia"}, headers=con_sesion(ADMIN_A))
    assert [s["nombre_completo"] for s in r.json()["elementos"]] == ["Ana García"]
    assert cliente.get(f"{R}/candidatos", headers=con_sesion(RECLUTADOR_B)).status_code == 403       # en revisión
    # Perfil: guarda la vista una vez por hora; no trae lo privado.
    for _ in range(2):
        r = cliente.get(f"{R}/candidatos/{esc.est}", params={"vacante_id": esc.vacante}, headers=con_sesion(ADMIN_A))
        assert r.status_code == 200
    assert "sueldo_minimo_deseado" not in r.json() and "perfil_visible" not in r.json()
    assert r.json()["match"]["porcentaje_match"] >= 70 and r.json()["postulaciones"][0]["id"] == esc.pid
    assert conexion.execute(text("SELECT count(*) FROM vista_perfil WHERE estudiante_id = :e"), {"e": esc.est}).scalar_one() == 1
    assert cliente.get(f"{R}/candidatos/{oculto}", headers=con_sesion(ADMIN_A)).status_code == 404
    assert cliente.get(f"{R}/candidatos/{esc.est}", params={"vacante_id": ids["vacante_b"]},
                       headers=con_sesion(ADMIN_A)).status_code == 404
    # Antes de aplicar (sólo mostró interés): vista previa del perfil y sin CV
    assert r.json()["perfil_completo_visible"] is False
    assert r.json()["proyectos"] == [] and r.json()["idiomas"] == [] and r.json()["linkedin_url"] is None
    assert "experiencias" in r.json() and "habilidades" in r.json()
    r = cliente.get(f"{R}/candidatos/{esc.est}/cv", headers=con_sesion(ADMIN_A))
    assert r.status_code == 403 and r.json()["error"]["tipo"] == "sin_aplicar"
    conexion.execute(text("UPDATE postulacion SET aplico_en = now() WHERE id = :p"), {"p": esc.pid})
    assert cliente.get(f"{R}/candidatos/{esc.est}", headers=con_sesion(ADMIN_A)).json()["perfil_completo_visible"] is True
    # CV predeterminado (ya aplicó y tiene el perfil visible)
    r = cliente.get(f"{R}/candidatos/{esc.est}/cv", headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and r.json()["liga"]["url"].startswith("https://falso/documentos/estudiantes/")
    conexion.execute(text("UPDATE estudiante SET perfil_visible = false WHERE usuario_id = :e"), {"e": esc.est})
    assert cliente.get(f"{R}/candidatos/{esc.est}/cv", headers=con_sesion(ADMIN_A)).status_code == 404
    # Con perfil oculto, la empresa con su postulación todavía ve su perfil; otra empresa no.
    assert cliente.get(f"{R}/candidatos/{esc.est}", headers=con_sesion(ADMIN_A)).status_code == 200
    # Guardados
    assert cliente.put(f"{R}/candidatos/{esc.est}/guardado", headers=con_sesion(MIEMBRO_A)).status_code == 204
    r = cliente.get(f"{R}/candidatos/guardados", headers=con_sesion(ADMIN_A))
    assert [s["id"] for s in r.json()["elementos"]] == [str(esc.est)]
    assert cliente.put(f"{R}/candidatos/{oculto}/guardado", headers=con_sesion(ADMIN_A)).status_code == 404
    assert cliente.delete(f"{R}/candidatos/{esc.est}/guardado", headers=con_sesion(ADMIN_A)).status_code == 204
    assert cliente.get(f"{R}/candidatos/guardados", headers=con_sesion(ADMIN_A)).json()["elementos"] == []


# --- Lo del estudiante ----------------------------------------------------------------------

def test_inicio_y_mis_postulaciones(cliente, conexion, ids, esc):
    esc.hasta("entrevista")
    otro = Escenario(cliente, conexion, ids, nombre="Beto")
    otro.est = esc.est
    otro.hasta("invitado")
    r = cliente.get(f"{E}/inicio", headers=con_sesion(esc.est))
    assert r.status_code == 200
    d = r.json()
    assert [x["postulacion_id"] for x in d["proximas_entrevistas"]] == [esc.pid]
    assert [x["id"] for x in d["invitaciones"]] == [otro.pid] and d["ofertas"] == []
    assert d["notificaciones_no_leidas"] >= 2 and d["resumen"]["postulaciones_activas"] == 2
    r = cliente.get(f"{E}/postulaciones", headers=con_sesion(esc.est))
    assert [p["id"] for p in r.json()["elementos"]] == [otro.pid, esc.pid]
    assert r.json()["elementos"][0]["empresa"]["nombre"] == "Empresa A"
    r = cliente.get(f"{E}/postulaciones", params={"estado": "entrevista"}, headers=con_sesion(esc.est))
    assert [p["id"] for p in r.json()["elementos"]] == [esc.pid]


def test_postulacion_de_otro_estudiante_da_404(cliente, conexion, esc):
    esc.hasta("oferta")
    otro = estudiante_nuevo(conexion)
    for metodo, ruta in (("get", f"{E}/postulaciones/{esc.pid}"), ("get", f"{E}/postulaciones/{esc.pid}/aplicar"),
                         ("post", f"{E}/postulaciones/{esc.pid}/aplicar"), ("post", f"{E}/postulaciones/{esc.pid}/declinar"),
                         ("post", f"{E}/postulaciones/{esc.pid}/retirarse"),
                         ("post", f"{E}/postulaciones/{esc.pid}/entrevista/agendar"),
                         ("post", f"{E}/postulaciones/{esc.pid}/oferta/aceptar")):
        cuerpo = {"json": {"inicia_en": "2030-01-01T10:00:00-06:00"}} if "agendar" in ruta else (
            {"json": {}} if ruta.endswith("/aplicar") and metodo == "post" else {})
        r = cliente.request(metodo.upper(), ruta, headers=con_sesion(otro), **cuerpo)
        assert r.status_code == 404, ruta
    assert esc.estado() == "oferta"


def test_postulacion_de_otra_empresa_da_404(cliente, esc):
    esc.hasta("oferta")
    oid = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()["oferta"]["id"]
    nada = cliente.get(f"{R}/postulaciones/999999", headers=con_sesion(RECLUTADOR_B))
    for metodo, ruta, cuerpo in (
        ("get", f"{R}/postulaciones/{esc.pid}", None), ("post", f"{R}/postulaciones/{esc.pid}/revisada", None),
        ("post", f"{R}/postulaciones/{esc.pid}/entrevista", {"enlace_agenda": "https://x.mx/a"}),
        ("post", f"{R}/postulaciones/{esc.pid}/oferta", {"sueldo_mensual": 1, "fecha_inicio": "2027-01-01",
                                                          "duracion_meses": 1, "responder_antes_de": "2030-01-01"}),
        ("post", f"{R}/postulaciones/{esc.pid}/rechazar", {"motivo": "x", "mensaje": "Gracias"}), ("delete", f"{R}/ofertas/{oid}", None),
        ("patch", f"{R}/ofertas/{oid}", {"sueldo_mensual": 1}), ("get", f"{R}/postulaciones/{esc.pid}/notas", None),
        ("post", f"{R}/postulaciones/{esc.pid}/notas", {"texto": "x"}),
    ):
        kwargs = {"headers": con_sesion(RECLUTADOR_B)} | ({"json": cuerpo} if cuerpo is not None else {})
        r = cliente.request(metodo.upper(), ruta, **kwargs)
        assert r.status_code == 404 and _msg(r) == _msg(nada), ruta
    assert esc.estado() == "oferta"


def test_cerrar_vacante_con_candidatos_en_proceso(cliente, conexion, ids):
    """Versión 8: cerrar pide un mensaje si hay gente en proceso, los pasa a «cerrado» y les avisa."""
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("entrevista")
    previo = cliente.get(f"{R}/vacantes/{esc.vacante}/cierre", headers=con_sesion(ADMIN_A)).json()
    assert previo["en_proceso"] == {"entrevista": 1}
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/cerrar", headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and r.json()["error"]["campos"][0]["campo"] == "mensaje"
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/cerrar", json={"mensaje": "Gracias, ya cubrimos la vacante."},
                     headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and r.json()["estado"] == "cerrada", r.text
    p = cliente.get(f"{E}/postulaciones/{esc.pid}", headers=con_sesion(esc.est)).json()
    assert p["estado"] == "cerrado" and p["cierre"] == "vacante" and p["mensaje_rechazo"] == "Gracias, ya cubrimos la vacante."
    assert all(e["estado"] == "cancelada" for e in p["entrevistas"])


def test_no_se_cierra_con_oferta_pendiente(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("oferta")
    r = cliente.post(f"{R}/vacantes/{esc.vacante}/cerrar", json={"mensaje": "Gracias"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and "oferta" in r.json()["error"]["mensaje"]
