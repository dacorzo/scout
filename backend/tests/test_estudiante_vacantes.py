"""Etapa 5: Descubrir, Ficha, empresas, guardadas, interés, super likes y «Deshacer»."""
from datetime import date, timedelta

from sqlalchemy import text

from conftest import ADMIN_A, ESTUDIANTE, MIEMBRO_A, con_sesion, estudiante_nuevo, vacante_publicada

E = "/v1/estudiante"


def _tipo(r):
    return r.json()["error"]["tipo"]


def _ids(r):
    return [v["id"] for v in r.json()["elementos"]]


def _hab(conexion, nombre):
    return conexion.execute(text("SELECT id FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one()


def test_descubrir_filtra_y_ordena_por_match(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    a = ids["empresa_a"]
    py = _hab(conexion, "Python")
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'domina')"), {"e": est, "h": py})
    # Versión 10: sin preferencias activas el match sale sólo de las habilidades
    conexion.execute(text("DELETE FROM estudiante_area_interes WHERE estudiante_id = :e"), {"e": est})
    alta = vacante_publicada(conexion, a, "Con Python")
    conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, 'necesaria', 1)"), {"v": alta, "h": py})
    baja = vacante_publicada(conexion, a, "Con R")
    conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, 'necesaria', 1)"),
                     {"v": baja, "h": _hab(conexion, "R")})
    vencida = vacante_publicada(conexion, a, "Vencida", fecha_limite=date.today() - timedelta(days=2))
    hoy = vacante_publicada(conexion, a, "Vence hoy", fecha_limite=date.today())
    pausada = vacante_publicada(conexion, a, "Pausada")
    conexion.execute(text("UPDATE vacante SET estado = 'pausada' WHERE id = :v"), {"v": pausada})
    de_b = vacante_publicada(conexion, ids["empresa_b"], "De empresa en revisión")
    r = cliente.get(f"{E}/descubrir", headers=con_sesion(est))
    assert r.status_code == 200, r.text
    vistas = _ids(r)
    assert alta in vistas and baja in vistas and hoy in vistas and vistas.index(alta) < vistas.index(baja)
    matches = [v["porcentaje_match"] or 0 for v in r.json()["elementos"]]     # sin match (null) cuenta como 0
    assert matches == sorted(matches, reverse=True)
    assert vencida not in vistas and pausada not in vistas and de_b not in vistas and ids["vacante_a"] not in vistas
    assert r.json()["elementos"][0]["porcentaje_match"] > [v for v in r.json()["elementos"] if v["id"] == baja][0]["porcentaje_match"]
    # Con X o con postulación ya no sale.
    assert cliente.put(f"{E}/vacantes/{baja}/descartada", headers=con_sesion(est)).status_code == 204
    assert cliente.put(f"{E}/vacantes/{alta}/interes", json={}, headers=con_sesion(est)).status_code == 201
    vistas = _ids(cliente.get(f"{E}/descubrir", headers=con_sesion(est)))
    assert alta not in vistas and baja not in vistas and hoy in vistas
    # La X sale en Descartadas
    r = cliente.get(f"{E}/descartadas", headers=con_sesion(est))
    assert r.status_code == 200 and [v["id"] for v in r.json()] == [baja]
    # Filtros
    r = cliente.get(f"{E}/descubrir", params={"modalidad": "presencial"}, headers=con_sesion(est))
    assert _ids(r) == []
    assert cliente.get(f"{E}/descubrir", params={"modalidad": "nave"}, headers=con_sesion(est)).status_code == 422


def test_descubrir_por_paginas(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    creadas = {vacante_publicada(conexion, ids["empresa_a"], f"V{n}") for n in range(25)}
    vistos, marca = [], None
    while True:
        r = cliente.get(f"{E}/descubrir", params={"limite": 10} | ({"despues": marca} if marca else {}),
                        headers=con_sesion(est))
        vistos += _ids(r)
        marca = r.json()["siguiente"]
        if not marca:
            break
    assert set(vistos) >= creadas and len(vistos) == len(set(vistos))
    assert cliente.get(f"{E}/descubrir", params={"despues": "xx"}, headers=con_sesion(est)).status_code == 422


def test_descubrir_pide_registro_terminado(cliente, conexion):
    sin_terminar = estudiante_nuevo(conexion, terminado=False)
    r = cliente.get(f"{E}/descubrir", headers=con_sesion(sin_terminar))
    assert r.status_code == 409 and _tipo(r) == "registro_incompleto"
    assert cliente.get(f"{E}/descubrir", headers=con_sesion(ADMIN_A)).status_code == 403
    assert cliente.get(f"{E}/descubrir").status_code == 401


def test_ficha_de_vacante(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    v = vacante_publicada(conexion, ids["empresa_a"], "Ficha", sueldo_minimo=10000, sueldo_maximo=12000,
                          sueldo_visible=False)
    py, sql = _hab(conexion, "Python"), _hab(conexion, "SQL")
    conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :a, 'necesaria', 1), (:v, :b, 'suma_puntos', 1)"),
                     {"v": v, "a": py, "b": sql})
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'conoce')"), {"e": est, "h": py})
    conexion.execute(text("INSERT INTO vacante_pregunta (vacante_id, orden, texto, privada) VALUES "
                          "(:v, 1, 'Pública', false), (:v, 2, 'Privada', true)"), {"v": v})
    conexion.execute(text("INSERT INTO vacante_documento_requerido VALUES (:v, 'kardex')"), {"v": v})
    r = cliente.get(f"{E}/vacantes/{v}", headers=con_sesion(est))
    assert r.status_code == 200, r.text
    d = r.json()
    assert [p["texto"] for p in d["preguntas"]] == ["Pública"]                      # G3
    assert d["sueldo_minimo"] is None and d["sueldo_maximo"] is None               # sueldo no visible
    assert d["habilidades_que_tengo"] == [{"id": py, "nombre": "Python"}]
    assert d["habilidades_que_me_faltan"] == [{"id": sql, "nombre": "SQL"}]
    assert d["match"]["necesarias_tiene"] == 1 and d["documentos_requeridos"] == ["cv", "kardex"]
    assert d["empresa"]["nombre"] == "Empresa A" and d["guardada"] is False and d["postulacion"] is None
    assert "creada_por" not in d
    # Un borrador (sin postulación) o una vacante de empresa en revisión: 404.
    assert cliente.get(f"{E}/vacantes/{ids['vacante_a']}", headers=con_sesion(est)).status_code == 404
    assert cliente.get(f"{E}/vacantes/999999", headers=con_sesion(est)).status_code == 404
    # Cerrada pero con postulación suya: sí la ve.
    cliente.put(f"{E}/vacantes/{v}/interes", json={}, headers=con_sesion(est))
    conexion.execute(text("UPDATE vacante SET estado = 'cerrada' WHERE id = :v"), {"v": v})
    r = cliente.get(f"{E}/vacantes/{v}", headers=con_sesion(est))
    assert r.status_code == 200 and r.json()["postulacion"]["etiqueta_estudiante"] == "Enviada"
    assert cliente.get(f"{E}/vacantes/{v}", headers=con_sesion(estudiante_nuevo(conexion))).status_code == 404


def test_vistas_no_se_repiten_en_una_hora(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    v = vacante_publicada(conexion, ids["empresa_a"])
    for _ in range(3):
        assert cliente.post(f"{E}/vacantes/{v}/vista", headers=con_sesion(est)).status_code == 204
    cuenta = lambda: conexion.execute(text("SELECT count(*) FROM vacante_vista WHERE vacante_id = :v"), {"v": v}).scalar_one()
    assert cuenta() == 1
    conexion.execute(text("UPDATE vacante_vista SET vista_en = now() - INTERVAL '61 minutes' WHERE vacante_id = :v"), {"v": v})
    cliente.post(f"{E}/vacantes/{v}/vista", headers=con_sesion(est))
    assert cuenta() == 2
    assert cliente.post(f"{E}/vacantes/{ids['vacante_b']}/vista", headers=con_sesion(est)).status_code == 404
    # Empresa
    for _ in range(2):
        assert cliente.get(f"{E}/empresas/{ids['empresa_a']}", headers=con_sesion(est)).status_code == 200
    assert conexion.execute(text("SELECT count(*) FROM empresa_vista WHERE estudiante_id = :e"), {"e": est}).scalar_one() == 1


def test_deshacer_la_x_dentro_de_10_segundos(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    v = vacante_publicada(conexion, ids["empresa_a"])
    cliente.put(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est))
    assert cliente.delete(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est)).status_code == 204
    assert cliente.delete(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est)).status_code == 404
    cliente.put(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est))
    # Se mueve la hora: hace 11 segundos.
    conexion.execute(text("UPDATE vacante_descartada SET descartada_en = now() - INTERVAL '11 seconds' "
                          "WHERE estudiante_id = :e"), {"e": est})
    r = cliente.delete(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est))
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Ya no se puede deshacer."


def test_corazon_estrella_y_deshacer(cliente, conexion, ids):
    est = estudiante_nuevo(conexion, nombre="Ana García")
    v = vacante_publicada(conexion, ids["empresa_a"], "Analista")
    r = cliente.put(f"{E}/vacantes/{v}/interes", json={"motivo": "Me gusta"}, headers=con_sesion(est))
    assert r.status_code == 201 and r.json()["estado"] == "interesado" and r.json()["es_super_like"] is False
    assert r.json()["etiqueta_reclutador"] == "Mostró interés" and "motivo_rechazo" not in r.json()
    pid = r.json()["id"]
    supers = lambda: conexion.execute(text("SELECT usuario_id FROM notificacion WHERE tipo = 'super_like' "
                                           "AND postulacion_id = :p ORDER BY usuario_id"), {"p": pid}).scalars().all()
    assert supers() == []                                    # el corazón no avisa en el momento
    # Corazón → estrella: 200 y aviso a todos los reclutadores de A (G4), a nadie más.
    r = cliente.put(f"{E}/vacantes/{v}/interes", json={"super_like": True}, headers=con_sesion(est))
    assert r.status_code == 200 and r.json()["es_super_like"] is True and r.json()["motivo"] == "Me gusta"
    assert sorted(supers()) == sorted([ADMIN_A, MIEMBRO_A])
    # cambiado_por del historial: el estudiante.
    assert conexion.execute(text("SELECT cambiado_por FROM postulacion_historial WHERE postulacion_id = :p"),
                            {"p": pid}).scalar_one() == est
    # Deshacer dentro de 10 s: se borra (y su aviso).
    assert cliente.delete(f"{E}/vacantes/{v}/interes", headers=con_sesion(est)).status_code == 204
    assert supers() == []
    assert cliente.delete(f"{E}/vacantes/{v}/interes", headers=con_sesion(est)).status_code == 404
    # Después de 10 s: 422.
    pid = cliente.put(f"{E}/vacantes/{v}/interes", json={}, headers=con_sesion(est)).json()["id"]
    conexion.execute(text("UPDATE postulacion SET interes_en = now() - INTERVAL '11 seconds' WHERE id = :p"), {"p": pid})
    r = cliente.delete(f"{E}/vacantes/{v}/interes", headers=con_sesion(est))
    assert r.status_code == 422 and r.json()["error"]["mensaje"] == "Ya no se puede deshacer."


def test_interes_con_postulacion_avanzada_da_409(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    v = vacante_publicada(conexion, ids["empresa_a"])
    conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, invitado_en) "
                          "VALUES (:e, :v, 'empresa', 'invitado', now())"), {"e": est, "v": v})
    r = cliente.put(f"{E}/vacantes/{v}/interes", json={"super_like": True}, headers=con_sesion(est))
    assert r.status_code == 409 and _tipo(r) == "ya_existe"
    assert r.json()["error"]["campos"] == [{"campo": "estado", "mensaje": "invitado"}]
    assert cliente.put(f"{E}/vacantes/{v}/descartada", headers=con_sesion(est)).status_code == 409
    r = cliente.delete(f"{E}/vacantes/{v}/interes", headers=con_sesion(est))
    assert r.status_code == 422
    # Vacante que no puede ver: 404.
    assert cliente.put(f"{E}/vacantes/{ids['vacante_b']}/interes", json={}, headers=con_sesion(est)).status_code == 404


def test_sexta_prioridad_de_la_semana(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    vacantes = [vacante_publicada(conexion, ids["empresa_a"], f"P{n}") for n in range(7)]
    for v in vacantes[:5]:
        assert cliente.put(f"{E}/vacantes/{v}/interes", json={"super_like": True}, headers=con_sesion(est)).status_code == 201
    r = cliente.put(f"{E}/vacantes/{vacantes[5]}/interes", json={"super_like": True}, headers=con_sesion(est))
    assert r.status_code == 422 and _tipo(r) == "regla_de_negocio"
    assert r.json()["error"]["mensaje"] == "Ya usaste tus 5 prioridades de esta semana."
    # Un corazón sí, pero volverlo estrella tampoco.
    assert cliente.put(f"{E}/vacantes/{vacantes[6]}/interes", json={}, headers=con_sesion(est)).status_code == 201
    r = cliente.put(f"{E}/vacantes/{vacantes[6]}/interes", json={"super_like": True}, headers=con_sesion(est))
    assert r.status_code == 422
    # Pasados 7 días, la más vieja ya no cuenta.
    conexion.execute(text("UPDATE postulacion SET interes_en = now() - INTERVAL '8 days' WHERE vacante_id = :v"),
                     {"v": vacantes[0]})
    assert cliente.put(f"{E}/vacantes/{vacantes[5]}/interes", json={"super_like": True}, headers=con_sesion(est)).status_code == 201
    g = cliente.get(f"{E}/guardadas", headers=con_sesion(est)).json()
    assert g["prioridades_disponibles"] == 0 and len(g["prioridades"]) == 6


def test_guardadas(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    v = vacante_publicada(conexion, ids["empresa_a"])
    assert cliente.put(f"{E}/vacantes/{v}/guardada", headers=con_sesion(est)).status_code == 204
    assert cliente.put(f"{E}/vacantes/{v}/guardada", headers=con_sesion(est)).status_code == 204
    g = cliente.get(f"{E}/guardadas", headers=con_sesion(est)).json()
    assert [x["id"] for x in g["vacantes"]] == [v] and g["prioridades"] == [] and g["prioridades_disponibles"] == 5
    assert cliente.get(f"{E}/vacantes/{v}", headers=con_sesion(est)).json()["guardada"] is True
    assert cliente.put(f"{E}/vacantes/{ids['vacante_b']}/guardada", headers=con_sesion(est)).status_code == 404
    assert cliente.delete(f"{E}/vacantes/{v}/guardada", headers=con_sesion(est)).status_code == 204
    assert cliente.get(f"{E}/guardadas", headers=con_sesion(est)).json()["vacantes"] == []
    # Lo de otro estudiante no se ve.
    cliente.put(f"{E}/vacantes/{v}/guardada", headers=con_sesion(est))
    assert cliente.get(f"{E}/guardadas", headers=con_sesion(ESTUDIANTE)).json()["vacantes"] == []


def test_perfil_de_empresa(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    a = ids["empresa_a"]
    v = vacante_publicada(conexion, a, "Activa de A")
    conexion.execute(text("INSERT INTO valor (nombre, aprobado) VALUES ('Sin aprobar', false)"))
    conexion.execute(text("INSERT INTO empresa_valor SELECT :a, id FROM valor WHERE nombre IN ('Innovación', 'Sin aprobar')"),
                     {"a": a})
    r = cliente.get(f"{E}/empresas/{a}", headers=con_sesion(est))
    assert r.status_code == 200
    d = r.json()
    assert [x["id"] for x in d["vacantes"]] == [v] and [x["nombre"] for x in d["valores"]] == ["Innovación"]
    assert set(d["respuesta_empresa"]) == {"tasa_respuesta", "dias_tipicos_respuesta"}
    assert "dominio_correo" not in d and "cupo_invitaciones_mes" not in d and d["guardada"] is False
    assert cliente.get(f"{E}/empresas/{ids['empresa_b']}", headers=con_sesion(est)).status_code == 404   # en revisión
    assert cliente.put(f"{E}/empresas/{a}/guardada", headers=con_sesion(est)).status_code == 204
    assert cliente.get(f"{E}/empresas/{a}", headers=con_sesion(est)).json()["guardada"] is True
    assert cliente.put(f"{E}/empresas/{ids['empresa_b']}/guardada", headers=con_sesion(est)).status_code == 404
    assert cliente.delete(f"{E}/empresas/{a}/guardada", headers=con_sesion(est)).status_code == 204
    assert cliente.get(f"{E}/empresas/{a}", headers=con_sesion(ADMIN_A)).status_code == 403
