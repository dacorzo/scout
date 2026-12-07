"""Etapa 4: registro, perfil y documentos del estudiante."""
from sqlalchemy import text

from conftest import (ADMIN_A, ESTUDIANTE, PNG_VALIDO, con_sesion, cuenta_nueva, estudiante_nuevo, pdf_valido)

E = "/v1/estudiante"


def _tipo(r):
    return r.json()["error"]["tipo"]


def _id(conexion, tabla, nombre):
    return conexion.execute(text(f"SELECT id FROM {tabla} WHERE nombre = :n"), {"n": nombre}).scalar_one()


# --- Registro ---------------------------------------------------------------------------

def test_registro_completo(cliente, conexion):
    uid = cuenta_nueva(conexion, "ana@alumnos.mx")
    assert cliente.get(f"{E}/yo", headers=con_sesion(uid)).status_code == 409
    r = cliente.post(f"{E}/registro", json={"nombre_completo": "Ana García", "es_mayor_de_edad": True,
                                            "acepto_terminos": True}, headers=con_sesion(uid))
    assert r.status_code == 201, r.text
    assert r.json()["nombre_completo"] == "Ana García" and r.json()["registro_terminado_en"] is None
    assert conexion.execute(text("SELECT rol::text FROM usuario WHERE id = :u"), {"u": uid}).scalar_one() == "estudiante"
    # Terminar sin datos: dice todo lo que falta.
    r = cliente.post(f"{E}/registro/terminar", headers=con_sesion(uid))
    assert r.status_code == 422
    assert {c["campo"] for c in r.json()["error"]["campos"]} == {"universidad_id", "carrera_id", "semestre", "areas_interes"}
    cliente.patch(f"{E}/perfil", json={"universidad_id": _id(conexion, "universidad", "Instituto Tecnológico Autónomo de México"),
                                       "carrera_id": _id(conexion, "carrera", "Actuaría"), "semestre": 7},
                  headers=con_sesion(uid))
    cliente.put(f"{E}/perfil/areas-interes", json={"ids": [_id(conexion, "area_interes", "Datos")]}, headers=con_sesion(uid))
    r = cliente.post(f"{E}/registro/terminar", headers=con_sesion(uid))
    assert r.status_code == 200 and r.json()["registro_terminado_en"] is not None
    assert r.json()["universidad"]["siglas"] == "ITAM" and r.json()["areas_interes"][0]["nombre"] == "Datos"
    antes = r.json()["registro_terminado_en"]
    assert cliente.post(f"{E}/registro/terminar", headers=con_sesion(uid)).json()["registro_terminado_en"] == antes


def test_registro_errores(cliente, conexion):
    uid = cuenta_nueva(conexion, "beto@alumnos.mx")
    base = {"nombre_completo": "Beto", "es_mayor_de_edad": True, "acepto_terminos": True}
    for cambio in ({"es_mayor_de_edad": False}, {"acepto_terminos": False}, {"nombre_completo": ""}, {"rol": "reclutador"}):
        r = cliente.post(f"{E}/registro", json={**base, **cambio}, headers=con_sesion(uid))
        assert r.status_code == 422 and _tipo(r) == "validacion", cambio
    # Ya registrado (como estudiante o como reclutador).
    for quien in (ESTUDIANTE, ADMIN_A):
        r = cliente.post(f"{E}/registro", json=base, headers=con_sesion(quien))
        assert r.status_code == 409 and _tipo(r) == "ya_registrado"
    assert cliente.post(f"{E}/registro", json=base).status_code == 401
    # El rol no se toma del comprobante.
    r = cliente.post(f"{E}/registro", json=base, headers=con_sesion(uid, user_metadata={"rol": "administrador"}))
    assert r.status_code == 201
    assert conexion.execute(text("SELECT rol::text FROM usuario WHERE id = :u"), {"u": uid}).scalar_one() == "estudiante"


def test_yo_y_rol_equivocado(cliente):
    r = cliente.get(f"{E}/yo", headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["nombre_completo"] == "Esteban Estudiante"
    assert {"perfil_completo", "resumen", "experiencias", "habilidades"} <= set(r.json())
    assert r.json()["resumen"]["prioridades_disponibles"] == 5
    assert cliente.get(f"{E}/yo", headers=con_sesion(ADMIN_A)).status_code == 403
    assert cliente.get(f"{E}/yo").status_code == 401


# --- Perfil ----------------------------------------------------------------------------

def test_cambiar_perfil(cliente, conexion):
    r = cliente.patch(f"{E}/perfil", json={"bio": "Datos y café", "fecha_graduacion": "2027-06-18",
                                           "linkedin_url": "https://linkedin.com/in/esteban", "promedio": 8.7,
                                           "perfil_visible": False}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200
    assert r.json()["fecha_graduacion"] == "2027-06-01" and r.json()["perfil_visible"] is False
    assert r.json()["bio"] == "Datos y café"
    r = cliente.patch(f"{E}/perfil", json={"bio": None}, headers=con_sesion(ESTUDIANTE))
    assert r.json()["bio"] is None


def test_cambiar_perfil_errores(cliente):
    for cuerpo in ({"semestre": 15}, {"promedio": 11}, {"linkedin_url": "no es liga"}, {"bio": "x" * 101},
                   {"nombre_completo": None}, {"perfil_visible": None}, {"registro_terminado_en": "2026-01-01"}):
        r = cliente.patch(f"{E}/perfil", json=cuerpo, headers=con_sesion(ESTUDIANTE))
        assert r.status_code == 422 and _tipo(r) == "validacion", cuerpo
    r = cliente.patch(f"{E}/perfil", json={"carrera_id": 999999}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 422 and _tipo(r) == "referencia_invalida"


def test_listas_del_perfil(cliente, conexion):
    py, sql = _id(conexion, "habilidad", "Python"), _id(conexion, "habilidad", "SQL")
    ingles = _id(conexion, "idioma", "Inglés")
    h = con_sesion(ESTUDIANTE)
    areas = conexion.execute(text("SELECT id FROM area_interes ORDER BY id LIMIT 4")).scalars().all()
    assert cliente.put(f"{E}/perfil/areas-interes", json={"ids": areas[:3]}, headers=h).status_code == 200
    assert cliente.put(f"{E}/perfil/areas-interes", json={"ids": areas}, headers=h).status_code == 422   # máximo 3
    assert cliente.put(f"{E}/perfil/tipos-puesto", json={"tipos": ["practicas_profesionales"]}, headers=h).status_code == 200
    assert cliente.put(f"{E}/perfil/modalidades", json={"modalidades": ["hibrido", "remoto"]}, headers=h).status_code == 200
    ciudad = conexion.execute(text("SELECT min(id) FROM ciudad")).scalar_one()
    assert cliente.put(f"{E}/perfil/ciudades-deseadas", json={"ids": [ciudad]}, headers=h).status_code == 200
    r = cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": py, "nivel": "domina"},
                                                                     {"habilidad_id": sql}]}, headers=h)
    assert {(x["nombre"], x["nivel"]) for x in r.json()["habilidades"]} == {("Python", "domina"), ("SQL", "conoce")}
    # Tres niveles (versión 6): básico también, y van de avanzado a básico
    r = cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": sql, "nivel": "basico"},
                                                                     {"habilidad_id": py, "nivel": "domina"}]}, headers=h)
    assert [(x["nombre"], x["nivel"]) for x in r.json()["habilidades"]] == [("Python", "domina"), ("SQL", "basico")]
    assert cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": py, "nivel": "experto"}]},
                       headers=h).status_code == 422
    r = cliente.put(f"{E}/perfil/idiomas", json={"idiomas": [{"idioma_id": ingles, "nivel": "C1",
                                                              "certificacion": "TOEFL 108"}]}, headers=h)
    assert r.json()["idiomas"] == [{"id": ingles, "nombre": "Inglés", "nivel": "C1", "certificacion": "TOEFL 108"}]
    assert r.json()["modalidades"] == ["hibrido", "remoto"] and len(r.json()["areas_interes"]) == 3
    # Errores
    assert cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": py}, {"habilidad_id": py}]},
                       headers=h).status_code == 422
    r = cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": 999999}]}, headers=h)
    assert _tipo(r) == "referencia_invalida"
    assert cliente.put(f"{E}/perfil/idiomas", json={"idiomas": [{"idioma_id": ingles, "nivel": "D1"}]}, headers=h).status_code == 422
    assert cliente.put(f"{E}/perfil/modalidades", json={"modalidades": ["oficina"]}, headers=h).status_code == 422
    r = cliente.put(f"{E}/perfil/ciudades-deseadas", json={"ids": [999999]}, headers=h)
    assert _tipo(r) == "referencia_invalida"
    # Una habilidad que propuso él sí; la de otro sin aprobar también (versión 8: es la misma habilidad).
    mia = cliente.post("/v1/catalogos/habilidades", json={"nombre": "Polars", "tipo": "tecnica"}, headers=h).json()["id"]
    assert cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": mia}]}, headers=h).status_code == 200
    otro = estudiante_nuevo(conexion)
    assert cliente.put(f"{E}/perfil/habilidades", json={"habilidades": [{"habilidad_id": mia}]},
                       headers=con_sesion(otro)).status_code == 200


def test_foto_y_portada(cliente, almacen):
    r = cliente.put(f"{E}/perfil/imagen/foto", files={"archivo": ("yo.png", PNG_VALIDO, "image/png")},
                    headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["foto_url"].startswith("https://falso/fotos/estudiantes/")
    primera = [k for k in almacen.archivos if k[0] == "fotos"]
    r = cliente.put(f"{E}/perfil/imagen/foto", files={"archivo": ("yo.png", PNG_VALIDO, "image/png")},
                    headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and primera[0] not in almacen.archivos           # la anterior se borró
    r = cliente.put(f"{E}/perfil/imagen/portada", files={"archivo": ("x.pdf", pdf_valido(), "application/pdf")},
                    headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 422 and _tipo(r) == "archivo_invalido"
    assert cliente.put(f"{E}/perfil/imagen/otra", files={"archivo": ("yo.png", PNG_VALIDO, "image/png")},
                       headers=con_sesion(ESTUDIANTE)).status_code == 422


def test_experiencias_actividades_y_proyectos(cliente, conexion, almacen):
    h = con_sesion(ESTUDIANTE)
    r = cliente.post(f"{E}/experiencias", json={"organizacion": "Banxico", "puesto": "Becario",
                                                "fecha_inicio": "2025-06-01"}, headers=h)
    assert r.status_code == 201 and r.json()["fecha_fin"] is None
    xid = r.json()["id"]
    r = cliente.patch(f"{E}/experiencias/{xid}", json={"fecha_fin": "2025-12-01"}, headers=h)
    assert r.status_code == 200 and r.json()["fecha_fin"] == "2025-12-01"
    r = cliente.post(f"{E}/experiencias", json={"organizacion": "X", "puesto": "Y", "fecha_inicio": "2025-06-01",
                                                "fecha_fin": "2024-01-01"}, headers=h)
    assert r.status_code == 422
    assert cliente.patch(f"{E}/experiencias/{xid}", json={"puesto": None}, headers=h).status_code == 422
    r = cliente.post(f"{E}/actividades", json={"titulo": "Club de Datos", "organizacion": "ITAM"}, headers=h)
    aid = r.json()["id"]
    r = cliente.post(f"{E}/proyectos", json={"titulo": "Modelo", "anio": 2026, "enlace": "https://github.com/x"}, headers=h)
    pid = r.json()["id"]
    assert r.json()["imagen_url"] is None
    r = cliente.put(f"{E}/proyectos/{pid}/imagen", files={"archivo": ("p.png", PNG_VALIDO, "image/png")}, headers=h)
    assert r.status_code == 200 and r.json()["imagen_url"].startswith("https://falso/fotos/estudiantes/")
    yo = cliente.get(f"{E}/yo", headers=h).json()
    assert [len(yo[c]) for c in ("experiencias", "actividades", "proyectos")] == [1, 1, 1]
    assert cliente.get(f"{E}/proyectos", headers=h).json()[0]["titulo"] == "Modelo"
    # De otro estudiante: 404 en todo.
    otro = con_sesion(estudiante_nuevo(conexion))
    for metodo, ruta in (("patch", f"{E}/experiencias/{xid}"), ("delete", f"{E}/experiencias/{xid}"),
                         ("patch", f"{E}/actividades/{aid}"), ("delete", f"{E}/proyectos/{pid}")):
        kwargs = {"headers": otro} | ({"json": {}} if metodo == "patch" else {})
        assert cliente.request(metodo.upper(), ruta, **kwargs).status_code == 404, ruta
    assert cliente.put(f"{E}/proyectos/{pid}/imagen", files={"archivo": ("p.png", PNG_VALIDO, "image/png")},
                       headers=otro).status_code == 404
    assert cliente.get(f"{E}/experiencias", headers=otro).json() == []
    # Borrar
    assert cliente.delete(f"{E}/proyectos/{pid}", headers=h).status_code == 204
    assert not any(k[1].startswith(f"estudiantes/{ESTUDIANTE}/proyectos/") for k in almacen.archivos)
    assert cliente.delete(f"{E}/experiencias/{xid}", headers=h).status_code == 204
    assert cliente.delete(f"{E}/experiencias/{xid}", headers=h).status_code == 404


# --- Documentos ------------------------------------------------------------------------

def _subir(cliente, quien, tipo="cv", contenido=None, nombre="CV Esteban.pdf"):
    return cliente.post(f"{E}/documentos", data={"tipo": tipo},
                        files={"archivo": (nombre, contenido or pdf_valido(2), "application/pdf")},
                        headers=con_sesion(quien))


def test_documentos(cliente, almacen):
    r = _subir(cliente, ESTUDIANTE)
    assert r.status_code == 201, r.text
    primero = r.json()
    assert primero["es_predeterminado"] is True and primero["paginas"] == 2 and "ruta" not in primero
    segundo = _subir(cliente, ESTUDIANTE, nombre="CV nuevo.pdf").json()
    assert segundo["es_predeterminado"] is False
    kardex = _subir(cliente, ESTUDIANTE, tipo="kardex", nombre="kardex").json()
    assert kardex["nombre_archivo"] == "kardex.pdf" and kardex["es_predeterminado"] is False
    # Cambiar el predeterminado
    r = cliente.patch(f"{E}/documentos/{segundo['id']}", json={"es_predeterminado": True}, headers=con_sesion(ESTUDIANTE))
    assert {d["id"]: d["es_predeterminado"] for d in r.json()}[segundo["id"]] is True
    assert sum(d["es_predeterminado"] for d in r.json()) == 1
    r = cliente.patch(f"{E}/documentos/{kardex['id']}", json={"es_predeterminado": True}, headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 422
    # Liga
    r = cliente.get(f"{E}/documentos/{primero['id']}/liga", headers=con_sesion(ESTUDIANTE))
    assert r.status_code == 200 and r.json()["url"].startswith("https://falso/documentos/estudiantes/")
    # Borrar el predeterminado: el CV más reciente que queda pasa a serlo.
    tercero = _subir(cliente, ESTUDIANTE, nombre="CV 3.pdf").json()
    assert cliente.delete(f"{E}/documentos/{segundo['id']}", headers=con_sesion(ESTUDIANTE)).status_code == 204
    docs = {d["id"]: d for d in cliente.get(f"{E}/documentos", headers=con_sesion(ESTUDIANTE)).json()}
    assert docs[tercero["id"]]["es_predeterminado"] and not docs[primero["id"]]["es_predeterminado"]
    assert len([k for k in almacen.archivos if k[0] == "documentos"]) == 3


def test_documentos_errores(cliente, conexion, almacen):
    assert _tipo(_subir(cliente, ESTUDIANTE, contenido=PNG_VALIDO)) == "archivo_invalido"
    roto = b"%PDF-1.7\n esto no es un pdf de verdad"
    r = _subir(cliente, ESTUDIANTE, contenido=roto)
    assert r.status_code == 422 and "No pudimos leer el PDF" in r.json()["error"]["mensaje"]
    assert _tipo(_subir(cliente, ESTUDIANTE, contenido=pdf_valido() + b"0" * (5 * 1024 * 1024))) == "archivo_invalido"
    assert _subir(cliente, ESTUDIANTE, tipo="pasaporte").status_code == 422
    assert almacen.archivos == {}
    doc = _subir(cliente, ESTUDIANTE).json()
    otro = estudiante_nuevo(conexion)
    for metodo, ruta, extra in (("get", f"{E}/documentos/{doc['id']}/liga", {}),
                                ("patch", f"{E}/documentos/{doc['id']}", {"json": {"es_predeterminado": True}}),
                                ("delete", f"{E}/documentos/{doc['id']}", {})):
        assert cliente.request(metodo.upper(), ruta, headers=con_sesion(otro), **extra).status_code == 404
    assert cliente.get(f"{E}/documentos", headers=con_sesion(otro)).json() == []
    assert _subir(cliente, ADMIN_A).status_code == 403
