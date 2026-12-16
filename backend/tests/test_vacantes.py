"""Etapa 3: vacantes del reclutador (Publicar vacante en 5 pasos y Mis vacantes)."""
from datetime import date, timedelta

from sqlalchemy import text

from conftest import ADMIN_A, ESTUDIANTE, MIEMBRO_A, RECLUTADOR_B, con_sesion

V = "/v1/reclutador/vacantes"
COMPLETA = {"titulo": "Analista de Datos", "descripcion": "Tableros y modelos.", "modalidad": "hibrido",
            "tipo": "practicas_profesionales", "sueldo_minimo": 12000, "sueldo_maximo": 15000}


def _tipo(r):
    return r.json()["error"]["tipo"]


def _ciudad(conexion):
    return conexion.execute(text("SELECT id FROM ciudad WHERE nombre = 'Ciudad de México'")).scalar_one()


def _crear(cliente, quien=ADMIN_A, **datos):
    r = cliente.post(V, json={"titulo": "Pasante", **datos}, headers=con_sesion(quien))
    assert r.status_code == 201, r.text
    return r.json()


def _publicable(cliente, conexion, quien=ADMIN_A):
    return _crear(cliente, quien, **COMPLETA, ciudad_id=_ciudad(conexion))


def test_crear_borrador_y_verlo(cliente, conexion):
    conexion.execute(text("UPDATE empresa SET como_es_trabajar = 'Buen ambiente' WHERE nombre = 'Empresa A'"))
    v = _crear(cliente, MIEMBRO_A, departamento="Datos")
    assert v["estado"] == "borrador" and v["cultura"] == "Buen ambiente"       # toma la de la empresa
    assert v["documentos_requeridos"] == ["cv"]
    assert set(v["faltan_para_publicar"]) == {"descripcion", "modalidad", "tipo", "ciudad_id", "sueldo_minimo", "sueldo_maximo"}
    assert v["creada_por"] == str(MIEMBRO_A) and v["resumen"]["postulaciones"] == 0
    r = cliente.get(f"{V}/{v['id']}", headers=con_sesion(ADMIN_A))     # cualquiera de la empresa la ve (R8)
    assert r.status_code == 200 and r.json()["departamento"] == "Datos"


def test_crear_errores(cliente):
    assert cliente.post(V, json={}, headers=con_sesion(ADMIN_A)).status_code == 422
    r = cliente.post(V, json={"titulo": "x", "sueldo_minimo": 10, "sueldo_maximo": 5}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    r = cliente.post(V, json={"titulo": "x", "estado": "activa"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422                                          # el estado no se manda
    r = cliente.post(V, json={"titulo": "x", "ciudad_id": 999999}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"
    assert cliente.post(V, json={"titulo": "x"}, headers=con_sesion(ESTUDIANTE)).status_code == 403
    assert cliente.post(V, json={"titulo": "x"}).status_code == 401


def test_borrador_con_empresa_en_revision_pero_no_publicar(cliente, conexion):
    v = _crear(cliente, RECLUTADOR_B, **COMPLETA, ciudad_id=_ciudad(conexion))
    r = cliente.post(f"{V}/{v['id']}/publicar", headers=con_sesion(RECLUTADOR_B))
    assert r.status_code == 403 and _tipo(r) == "empresa_en_revision"


def test_publicar_con_datos_faltantes_da_todos(cliente):
    v = _crear(cliente, fecha_limite=str(date.today() - timedelta(days=3)))
    r = cliente.post(f"{V}/{v['id']}/publicar", headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and _tipo(r) == "validacion"
    assert {c["campo"] for c in r.json()["error"]["campos"]} == {"descripcion", "modalidad", "tipo", "ciudad_id",
                                                                 "fecha_limite", "sueldo_minimo", "sueldo_maximo"}


def test_publicar_pausar_reanudar_cerrar_duplicar(cliente, conexion):
    v = _publicable(cliente, conexion)
    r = cliente.post(f"{V}/{v['id']}/publicar", headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200 and r.json()["estado"] == "activa" and r.json()["publicada_en"]
    assert cliente.post(f"{V}/{v['id']}/publicar", headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.post(f"{V}/{v['id']}/reanudar", headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.post(f"{V}/{v['id']}/pausar", headers=con_sesion(ADMIN_A)).json()["estado"] == "pausada"
    assert cliente.post(f"{V}/{v['id']}/pausar", headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.post(f"{V}/{v['id']}/reanudar", headers=con_sesion(ADMIN_A)).json()["estado"] == "activa"
    r = cliente.post(f"{V}/{v['id']}/cerrar", headers=con_sesion(ADMIN_A))
    assert r.json()["estado"] == "cerrada" and r.json()["cerrada_en"]
    assert cliente.post(f"{V}/{v['id']}/cerrar", headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.post(f"{V}/{v['id']}/reanudar", headers=con_sesion(ADMIN_A)).status_code == 422
    r = cliente.patch(f"{V}/{v['id']}", json={"titulo": "Otro"}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and "Duplícala" in r.json()["error"]["mensaje"]
    # Duplicar: borrador nuevo con todo.
    assert cliente.put(f"{V}/{v['id']}/beneficios", json={"textos": ["x"]}, headers=con_sesion(ADMIN_A)).status_code == 422
    r = cliente.post(f"{V}/{v['id']}/duplicar", headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 201 and r.json()["estado"] == "borrador" and r.json()["id"] != v["id"]
    assert r.json()["titulo"] == "Analista de Datos" and r.json()["creada_por"] == str(MIEMBRO_A)
    # Borrar: sólo borradores.
    assert cliente.delete(f"{V}/{v['id']}", headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.delete(f"{V}/{r.json()['id']}", headers=con_sesion(ADMIN_A)).status_code == 204
    assert cliente.get(f"{V}/{r.json()['id']}", headers=con_sesion(ADMIN_A)).status_code == 404


def test_listas_de_los_pasos(cliente, conexion):
    v = _publicable(cliente, conexion)
    vid = v["id"]
    carreras = conexion.execute(text("SELECT id FROM carrera ORDER BY id LIMIT 2")).scalars().all()
    unis = conexion.execute(text("SELECT id FROM universidad WHERE siglas = 'ITAM'")).scalars().all()
    habs = conexion.execute(text("SELECT id FROM habilidad WHERE nombre IN ('Python', 'SQL', 'Excel') ORDER BY nombre")).scalars().all()
    assert cliente.put(f"{V}/{vid}/carreras", json={"ids": carreras}, headers=con_sesion(ADMIN_A)).status_code == 200
    assert cliente.put(f"{V}/{vid}/universidades", json={"ids": unis}, headers=con_sesion(ADMIN_A)).status_code == 200
    r = cliente.put(f"{V}/{vid}/habilidades", headers=con_sesion(ADMIN_A), json={"habilidades": [
        {"habilidad_id": habs[1], "peso": "necesaria"}, {"habilidad_id": habs[2], "peso": "necesaria"},
        {"habilidad_id": habs[0], "peso": "suma_puntos"}]})
    assert r.status_code == 200
    assert [(x["nombre"], x["peso"], x["orden"]) for x in r.json()["habilidades"]] == [
        ("Python", "necesaria", 1), ("SQL", "necesaria", 2), ("Excel", "suma_puntos", 1)]
    cliente.put(f"{V}/{vid}/responsabilidades", json={"textos": ["Uno", "Dos"]}, headers=con_sesion(ADMIN_A))
    r = cliente.put(f"{V}/{vid}/beneficios", json={"textos": ["Mentora"]}, headers=con_sesion(ADMIN_A))
    assert r.json()["responsabilidades"] == ["Uno", "Dos"] and r.json()["beneficios"] == ["Mentora"]
    r = cliente.put(f"{V}/{vid}/preguntas", headers=con_sesion(ADMIN_A), json={"preguntas": [
        {"texto": "¿Herramienta?", "tipo": "opcion_multiple", "opciones": ["Power BI", "Tableau"]},
        {"texto": "¿Presencial?", "tipo": "si_no", "privada": True, "obligatoria": False}]})
    assert r.status_code == 200
    assert [(p["texto"], p["privada"], len(p["opciones"])) for p in r.json()["preguntas"]] == [
        ("¿Herramienta?", False, 2), ("¿Presencial?", True, 0)]
    r = cliente.put(f"{V}/{vid}/documentos-requeridos", json={"documentos": ["kardex", "cv", "kardex"]},
                    headers=con_sesion(ADMIN_A))
    assert r.json()["documentos_requeridos"] == ["cv", "kardex"]
    # Reemplazar con vacío
    r = cliente.put(f"{V}/{vid}/carreras", json={"ids": []}, headers=con_sesion(ADMIN_A))
    assert r.json()["carreras"] == []
    # Duplicar copia todas las listas
    d = cliente.post(f"{V}/{vid}/duplicar", headers=con_sesion(ADMIN_A)).json()
    for k in ("universidades", "habilidades", "responsabilidades", "beneficios", "documentos_requeridos"):
        assert d[k] == r.json()[k], k
    assert [(p["texto"], [o["texto"] for o in p["opciones"]]) for p in d["preguntas"]] == [
        ("¿Herramienta?", ["Power BI", "Tableau"]), ("¿Presencial?", [])]


def test_listas_errores(cliente, conexion):
    vid = _crear(cliente)["id"]
    put = lambda cual, cuerpo: cliente.put(f"{V}/{vid}/{cual}", json=cuerpo, headers=con_sesion(ADMIN_A))
    assert _tipo(put("carreras", {"ids": [999999]})) == "referencia_invalida"
    assert put("carreras", {"ids": [1, 1]}).status_code == 422
    assert _tipo(put("habilidades", {"habilidades": [{"habilidad_id": 999999, "peso": "necesaria"}]})) == "referencia_invalida"
    assert put("habilidades", {"habilidades": [{"habilidad_id": 1, "peso": "mucha"}]}).status_code == 422
    seis = {"preguntas": [{"texto": f"P{n}"} for n in range(6)]}
    assert put("preguntas", seis).status_code == 422
    assert put("preguntas", {"preguntas": [{"texto": "x", "tipo": "opcion_multiple", "opciones": ["uno"]}]}).status_code == 422
    assert put("preguntas", {"preguntas": [{"texto": "x", "tipo": "si_no", "opciones": ["a", "b"]}]}).status_code == 422
    assert put("documentos-requeridos", {"documentos": ["pasaporte"]}).status_code == 422
    assert cliente.put(f"{V}/{vid}/otra-cosa", json={}, headers=con_sesion(ADMIN_A)).status_code in (404, 405)
    # Versión 8: una habilidad que propuso otro y sigue en revisión sí se puede usar (para que haya match).
    hid = conexion.execute(text("INSERT INTO habilidad (nombre, tipo, aprobada, propuesta_por) "
                                "VALUES ('Secreta', 'tecnica', false, :u) RETURNING id"), {"u": ESTUDIANTE}).scalar_one()
    assert put("habilidades", {"habilidades": [{"habilidad_id": hid, "peso": "necesaria"}]}).status_code == 200


def test_no_se_cambian_preguntas_si_ya_aplicaron(cliente, conexion):
    v = _publicable(cliente, conexion)
    cliente.post(f"{V}/{v['id']}/publicar", headers=con_sesion(ADMIN_A))
    conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, invitado_en) "
                          "VALUES (:e, :v, 'empresa', 'invitado', now())"), {"e": ESTUDIANTE, "v": v["id"]})
    assert cliente.put(f"{V}/{v['id']}/preguntas", json={"preguntas": []}, headers=con_sesion(ADMIN_A)).status_code == 200
    conexion.execute(text("INSERT INTO documento (estudiante_id, tipo, nombre_archivo, ruta, tamano_bytes, es_predeterminado) "
                          "VALUES (:e, 'cv', 'cv.pdf', 'x', 10, true)"), {"e": ESTUDIANTE})
    conexion.execute(text("INSERT INTO postulacion_documento (postulacion_id, tipo, ruta, nombre_archivo) "
                          "SELECT id, 'cv', 'y', 'cv.pdf' FROM postulacion WHERE vacante_id = :v"), {"v": v["id"]})
    conexion.execute(text("UPDATE postulacion SET estado = 'aplico', aplico_en = now() WHERE vacante_id = :v"), {"v": v["id"]})
    for cual, cuerpo in (("preguntas", {"preguntas": []}), ("documentos-requeridos", {"documentos": []})):
        r = cliente.put(f"{V}/{v['id']}/{cual}", json=cuerpo, headers=con_sesion(ADMIN_A))
        assert r.status_code == 422 and _tipo(r) == "regla_de_negocio", cual
    # Los datos sí se pueden cambiar (R11), pero no quitar lo obligatorio.
    assert cliente.patch(f"{V}/{v['id']}", json={"titulo": "Nuevo"}, headers=con_sesion(ADMIN_A)).status_code == 200
    r = cliente.patch(f"{V}/{v['id']}", json={"descripcion": None, "modalidad": "presencial", "ciudad_id": None},
                      headers=con_sesion(ADMIN_A))
    assert r.status_code == 422 and {c["campo"] for c in r.json()["error"]["campos"]} == {"descripcion", "ciudad_id"}
    assert cliente.get(f"{V}/{v['id']}", headers=con_sesion(ADMIN_A)).json()["ya_aplicaron"] is True


def test_mis_vacantes_con_resumen_y_filtro(cliente, conexion):
    a = _publicable(cliente, conexion)
    cliente.post(f"{V}/{a['id']}/publicar", headers=con_sesion(ADMIN_A))
    _crear(cliente, titulo="Borrador 2")
    _crear(cliente, RECLUTADOR_B, titulo="De B")
    r = cliente.get(V, headers=con_sesion(MIEMBRO_A))
    assert r.status_code == 200
    titulos = [v["titulo"] for v in r.json()["elementos"]]
    assert "De B" not in titulos and "Vacante de B" not in titulos and titulos[0] == "Borrador 2"
    assert all("resumen" in v and "interesados" in v["resumen"] for v in r.json()["elementos"])
    r = cliente.get(V, params={"estado": "activa"}, headers=con_sesion(ADMIN_A))
    assert [v["id"] for v in r.json()["elementos"]] == [a["id"]]
    assert cliente.get(V, params={"estado": "otra"}, headers=con_sesion(ADMIN_A)).status_code == 422
    assert cliente.get(V, headers=con_sesion(ESTUDIANTE)).status_code == 403


def test_vacante_de_otra_empresa_da_404(cliente, ids):
    vb = ids["vacante_b"]
    nada = cliente.get(f"{V}/999999", headers=con_sesion(ADMIN_A))
    for metodo, ruta, cuerpo in (
        ("get", f"{V}/{vb}", None), ("patch", f"{V}/{vb}", {"titulo": "x"}),
        ("put", f"{V}/{vb}/beneficios", {"textos": []}), ("put", f"{V}/{vb}/preguntas", {"preguntas": []}),
        ("post", f"{V}/{vb}/publicar", None), ("post", f"{V}/{vb}/pausar", None), ("post", f"{V}/{vb}/cerrar", None),
        ("post", f"{V}/{vb}/duplicar", None), ("delete", f"{V}/{vb}", None),
    ):
        kwargs = {"headers": con_sesion(ADMIN_A)} | ({"json": cuerpo} if cuerpo is not None else {})
        r = cliente.request(metodo.upper(), ruta, **kwargs)
        assert r.status_code == 404 and r.json()["error"]["mensaje"] == nada.json()["error"]["mensaje"], ruta
