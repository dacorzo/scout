"""Etapa 8: una prueba que recorre TODAS las rutas de la app (sacadas de la app misma).

- Sin comprobante, cada una da 401.
- Con el rol equivocado, 403.
- Con ids de otra empresa o de otro estudiante, 404 (el mismo que si no existiera).

Si mañana alguien agrega una ruta sin permisos, esta prueba falla. Si la ruta
nueva recibe un cuerpo, hay que agregarle un ejemplo en CUERPOS para que la
revisión de pertenencia llegue a correr.
"""
import re
import uuid

import pytest
from fastapi.routing import iter_route_contexts
from sqlalchemy import text

from conftest import (ADMIN_A, ADMIN_SCOUT, ESTUDIANTE, PNG_VALIDO, RECLUTADOR_B, con_sesion, estudiante_nuevo,
                      pdf_valido, vacante_publicada)

PUBLICAS = {"/health", "/health/listo", "/docs", "/docs/oauth2-redirect", "/openapi.json", "/redoc"}

# Rutas pensadas para cualquiera con sesión (el registro), con lo que contestan a un usuario ya registrado.
REGISTRO = {("GET", "/v1/reclutador/registro/mi-dominio"): 200, ("POST", "/v1/reclutador/registro"): 409,
            ("POST", "/v1/estudiante/registro"): 409}

UNO = "00000000-0000-4000-8000-000000000001"


def todas_las_rutas(app) -> list[tuple[str, str]]:
    rutas = set()
    for contexto in iter_route_contexts(app.routes):
        if contexto.path in PUBLICAS or contexto.path.startswith("/v1/_pruebas"):
            continue
        for metodo in contexto.methods - {"HEAD", "OPTIONS"}:
            rutas.add((metodo, contexto.path))
    return sorted(rutas)


def _llenar(ruta: str, valores: dict | None = None) -> str:
    valores = valores or {}
    return re.sub(r"\{(\w+)\}", lambda m: str(valores.get(m.group(1), UNO if "estudiante_id" in m.group(1)
                                                         or "usuario_id" in m.group(1) else "1")), ruta)


def _quien_debe(metodo: str, ruta: str) -> str:
    """Qué rol pide la ruta (por dónde vive)."""
    if ruta.startswith("/v1/admin"):
        return "administrador"
    if ruta.startswith("/v1/reclutador") or (metodo, ruta) == ("POST", "/v1/catalogos/valores"):
        return "reclutador"
    if ruta.startswith("/v1/estudiante"):
        return "estudiante"
    if ruta.startswith(("/v1/catalogos", "/v1/notificaciones")):
        return "cualquiera"
    raise AssertionError(f"Ruta nueva sin regla de permisos en esta prueba: {metodo} {ruta}")


def test_hay_rutas_de_todo(app):
    rutas = todas_las_rutas(app)
    assert len(rutas) > 100
    assert {_quien_debe(m, r) for m, r in rutas} == {"administrador", "reclutador", "estudiante", "cualquiera"}


def test_sin_comprobante_todas_dan_401(app, cliente):
    for metodo, ruta in todas_las_rutas(app):
        r = cliente.request(metodo, _llenar(ruta))
        assert r.status_code == 401 and r.json()["error"]["tipo"] == "sin_sesion", (metodo, ruta, r.status_code)


def test_con_el_rol_equivocado_da_403(app, cliente):
    usuarios = {"reclutador": ADMIN_A, "estudiante": ESTUDIANTE, "administrador": ADMIN_SCOUT}
    revisadas = 0
    for metodo, ruta in todas_las_rutas(app):
        pide = _quien_debe(metodo, ruta)
        if pide == "cualquiera":
            continue
        for rol, usuario in usuarios.items():
            if rol == pide:
                continue
            if (metodo, ruta) in REGISTRO:
                r = _pedir(cliente, metodo, ruta, {}, usuario)
                assert r.status_code == REGISTRO[(metodo, ruta)], (metodo, ruta, rol, r.status_code)
                continue
            r = cliente.request(metodo, _llenar(ruta), headers=con_sesion(usuario))
            assert r.status_code == 403, (metodo, ruta, rol, r.status_code, r.text[:200])
            revisadas += 1
    assert revisadas > 150


# --- 404 con ids ajenos ------------------------------------------------------------------

CUERPOS = {
    ("POST", "/v1/estudiante/registro"): {"nombre_completo": "X", "es_mayor_de_edad": True, "acepto_terminos": True},
    ("POST", "/v1/reclutador/registro"): {"cuenta": {"nombre_completo": "X", "es_mayor_de_edad": True,
                                                     "acepto_terminos": True}},
    ("PATCH", "/v1/reclutador/equipo/{usuario_id}"): {"papel": "miembro"},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/carreras"): {"ids": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/universidades"): {"ids": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/habilidades"): {"habilidades": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/responsabilidades"): {"textos": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/beneficios"): {"textos": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/preguntas"): {"preguntas": []},
    ("PUT", "/v1/reclutador/vacantes/{vacante_id}/documentos-requeridos"): {"documentos": []},
    ("POST", "/v1/reclutador/vacantes/{vacante_id}/invitar"): {"estudiante_id": str(ESTUDIANTE)},
    ("POST", "/v1/reclutador/postulaciones/{postulacion_id}/entrevista"): {"enlace_agenda": "https://agenda.mx/x"},
    ("POST", "/v1/reclutador/postulaciones/{postulacion_id}/oferta"): {
        "sueldo_mensual": 1, "fecha_inicio": "2030-01-01", "duracion_meses": 1, "responder_antes_de": "2030-01-01"},
    ("POST", "/v1/reclutador/postulaciones/{postulacion_id}/rechazar"): {"motivo": "x", "mensaje": "Gracias"},
    ("POST", "/v1/reclutador/postulaciones/{postulacion_id}/notas"): {"texto": "x"},
    ("PUT", "/v1/reclutador/postulaciones/{postulacion_id}/documentos/{tipo}/revision"): {"estado": "aprobado"},
    ("POST", "/v1/estudiante/postulaciones/{postulacion_id}/entrevista/agendar"): {"inicia_en": "2030-01-01T10:00:00-06:00"},
    ("PATCH", "/v1/estudiante/documentos/{documento_id}"): {"es_predeterminado": True},
}
ARCHIVOS = {
    ("PUT", "/v1/estudiante/proyectos/{id_}/imagen"): {"archivo": ("p.png", PNG_VALIDO, "image/png")},
}
# Sólo quitan lo propio (filtran por quien llama en el SQL): con un id ajeno contestan 204 y no tocan nada.
QUITAN_LO_PROPIO = {
    ("DELETE", "/v1/reclutador/candidatos/{estudiante_id}/guardado"),
    ("DELETE", "/v1/estudiante/vacantes/{vacante_id}/guardada"),
    ("DELETE", "/v1/estudiante/empresas/{empresa_id}/guardada"),
}


def _con_ids(ruta: str) -> bool:
    return any(p.endswith("_id") or p == "id_" for p in re.findall(r"\{(\w+)\}", ruta))


@pytest.fixture
def ajenos(cliente, conexion, ids):
    """Lo de otra empresa (B) y lo de otro estudiante, para probar con el reclutador de A y con un estudiante nuevo."""
    b = ids["empresa_b"]
    vb = vacante_publicada(conexion, b, "De B", creada_por=RECLUTADOR_B)
    dueno = estudiante_nuevo(conexion, nombre="Dueño")
    p = conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, invitado_en, invitado_por) "
                              "VALUES (:e, :v, 'empresa', 'invitado', now(), :r) RETURNING id"),
                         {"e": dueno, "v": vb, "r": RECLUTADOR_B}).scalar_one()
    entrevista = conexion.execute(text("INSERT INTO entrevista (postulacion_id, enlace_agenda) VALUES (:p, 'https://a.mx') "
                                       "RETURNING id"), {"p": p}).scalar_one()
    oferta = conexion.execute(text("INSERT INTO oferta (postulacion_id, sueldo_mensual, fecha_inicio, duracion_meses, "
                                   "responder_antes_de) VALUES (:p, 1, '2030-01-01', 1, '2030-01-01') RETURNING id"),
                              {"p": p}).scalar_one()
    nota = conexion.execute(text("INSERT INTO nota_candidato (postulacion_id, autor_id, texto, compartida_con_equipo) "
                                 "VALUES (:p, :r, 'x', true) RETURNING id"), {"p": p, "r": RECLUTADOR_B}).scalar_one()
    oculto = estudiante_nuevo(conexion, nombre="Oculto", visible=False)
    r = cliente.post("/v1/estudiante/documentos", data={"tipo": "cv"},
                     files={"archivo": ("cv.pdf", pdf_valido(), "application/pdf")}, headers=con_sesion(dueno))
    documento = r.json()["id"]
    def agregar(cual, cuerpo):
        return cliente.post(f"/v1/estudiante/{cual}", json=cuerpo, headers=con_sesion(dueno)).json()["id"]
    experiencia = agregar("experiencias", {"organizacion": "x", "puesto": "y", "fecha_inicio": "2025-01-01"})
    actividad = agregar("actividades", {"titulo": "x"})
    proyecto = agregar("proyectos", {"titulo": "x"})
    noti_ajena = conexion.execute(text("INSERT INTO notificacion (usuario_id, tipo, titulo) VALUES (:u, 'sistema', 'x') "
                                       "RETURNING id"), {"u": dueno}).scalar_one()
    para_reclutador = {"vacante_id": vb, "postulacion_id": p, "entrevista_id": entrevista, "oferta_id": oferta,
                       "nota_id": nota, "estudiante_id": oculto, "usuario_id": RECLUTADOR_B,
                       "notificacion_id": noti_ajena, "tipo": "cv"}
    id_de_lista = {"experiencias": experiencia, "actividades": actividad, "proyectos": proyecto}
    para_estudiante = {"vacante_id": ids["vacante_b"], "postulacion_id": p, "documento_id": documento,
                       "empresa_id": b, "notificacion_id": noti_ajena, "id_": id_de_lista, "respuesta": "aceptar"}
    return para_reclutador, para_estudiante


def _pedir(cliente, metodo, ruta, valores, usuario):
    if isinstance(valores.get("id_"), dict) and "{id_}" in ruta:
        lista = ruta.split("/")[3]
        valores = {**valores, "id_": valores["id_"][lista]}
    kwargs = {"headers": con_sesion(usuario)}
    if (metodo, ruta) in ARCHIVOS:
        kwargs["files"] = ARCHIVOS[(metodo, ruta)]
    elif metodo in ("POST", "PUT", "PATCH"):
        kwargs["json"] = CUERPOS.get((metodo, ruta), {})
    return cliente.request(metodo, _llenar(ruta, valores), **kwargs)


def test_ids_ajenos_dan_404(app, cliente, conexion, ajenos):
    para_reclutador, para_estudiante = ajenos
    nada = cliente.get("/v1/reclutador/vacantes/999999", headers=con_sesion(ADMIN_A)).json()["error"]
    otro_estudiante = estudiante_nuevo(conexion, nombre="Curioso")
    revisadas = 0
    for metodo, ruta in todas_las_rutas(app):
        if not _con_ids(ruta) or ruta.startswith("/v1/admin") or ruta.startswith("/v1/catalogos"):
            continue
        pide = _quien_debe(metodo, ruta)
        if pide == "reclutador" or ruta.startswith("/v1/notificaciones"):
            r = _pedir(cliente, metodo, ruta, para_reclutador, ADMIN_A)
        else:
            r = _pedir(cliente, metodo, ruta, para_estudiante, otro_estudiante)
        if (metodo, ruta) in QUITAN_LO_PROPIO:
            assert r.status_code == 204, (metodo, ruta, r.status_code)
            continue
        assert r.status_code == 404, (metodo, ruta, r.status_code, r.text[:300])
        assert r.json()["error"]["mensaje"] == nada["mensaje"]
        revisadas += 1
    assert revisadas >= 45
    # Y nada de lo ajeno cambió.
    assert conexion.execute(text("SELECT estado::text FROM postulacion WHERE id = :p"),
                            {"p": para_reclutador["postulacion_id"]}).scalar_one() == "invitado"
    assert conexion.execute(text("SELECT count(*) FROM nota_candidato WHERE id = :n"),
                            {"n": para_reclutador["nota_id"]}).scalar_one() == 1
    assert conexion.execute(text("SELECT count(*) FROM documento WHERE id = :d"),
                            {"d": para_estudiante["documento_id"]}).scalar_one() == 1
    assert conexion.execute(text("SELECT papel::text FROM reclutador WHERE usuario_id = :u"),
                            {"u": RECLUTADOR_B}).scalar_one() == "administrador"
