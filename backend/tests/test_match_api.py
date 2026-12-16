"""El match en la API (versión 10): Descubrir, Ficha, postulaciones, aplicar, prioridades y vacantes."""
from sqlalchemy import text

from conftest import ADMIN_A, con_sesion, estudiante_nuevo, vacante_publicada
from test_postulaciones import Escenario

E = "/v1/estudiante"
R = "/v1/reclutador"


def _hab(conexion, nombre):
    return conexion.execute(text("SELECT id FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one()


def _area(conexion):
    return conexion.execute(text("SELECT min(id) FROM area_interes")).scalar_one()


def test_descubrir_esconde_las_que_no_cumplen_un_requisito_minimo(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)                       # semestre 7, con un área de interés
    a = ids["empresa_a"]
    abierta = vacante_publicada(conexion, a, "Sin requisitos", area_interes_id=_area(conexion))
    semestre = vacante_publicada(conexion, a, "Semestre 9", semestre_minimo=9, semestre_minimo_imprescindible=True)
    promedio = vacante_publicada(conexion, a, "Promedio 9", promedio_minimo=9, promedio_minimo_imprescindible=True)
    # Sin «imprescindible», el mínimo sólo se muestra: no esconde la vacante ni baja el match (versión 11)
    informativo = vacante_publicada(conexion, a, "Semestre 9 informativo", semestre_minimo=9,
                                    area_interes_id=_area(conexion))
    r = cliente.get(f"{E}/descubrir", headers=con_sesion(est))
    vistas = {v["id"]: v for v in r.json()["elementos"]}
    assert abierta in vistas and semestre not in vistas and promedio not in vistas
    assert vistas[informativo]["match"]["elegible"] is True and vistas[informativo]["porcentaje_match"] == 100
    m = vistas[abierta]["match"]
    # Sin habilidades en la vacante: cuenta sólo su preferencia (el área), que se cumple
    assert m == {"porcentaje_match": 100, "compatibilidad": "alta", "elegible": True, "faltantes": [],
                 "puntaje_habilidades": None, "puntaje_preferencias": 1.0, "formula": "2026-12-15"}
    assert (vistas[abierta]["porcentaje_match"], vistas[abierta]["compatibilidad"]) == (100, "alta")
    # La Ficha sí abre (por enlace) y dice qué le falta
    r = cliente.get(f"{E}/vacantes/{semestre}", headers=con_sesion(est))
    assert r.status_code == 200
    assert (r.json()["match"]["porcentaje_match"], r.json()["match"]["elegible"], r.json()["match"]["faltantes"]) == (
        0, False, ["semestre"])


def test_sin_habilidades_ni_preferencias_no_hay_match(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    conexion.execute(text("DELETE FROM estudiante_area_interes WHERE estudiante_id = :e"), {"e": est})
    v = vacante_publicada(conexion, ids["empresa_a"], "Nada que medir")
    r = cliente.get(f"{E}/descubrir", headers=con_sesion(est))
    tarjeta = next(x for x in r.json()["elementos"] if x["id"] == v)
    assert tarjeta["porcentaje_match"] is None and tarjeta["compatibilidad"] is None
    assert tarjeta["match"]["porcentaje_match"] is None and tarjeta["match"]["elegible"] is True


def test_prioridades_del_estudiante_cambian_el_match(cliente, conexion, ids):
    est = estudiante_nuevo(conexion)
    conexion.execute(text("INSERT INTO estudiante_modalidad VALUES (:e, 'presencial')"), {"e": est})
    v = vacante_publicada(conexion, ids["empresa_a"], "Remota con área", area_interes_id=_area(conexion))
    def pct():
        return cliente.get(f"{E}/vacantes/{v}", headers=con_sesion(est)).json()["match"]["porcentaje_match"]
    assert pct() == 50                                     # área sí, modalidad no, sin orden: 1/2
    r = cliente.put(f"{E}/perfil/prioridades", json={"preferencias": ["area_interes", "modalidad"]},
                    headers=con_sesion(est))
    assert r.status_code == 200 and r.json()["prioridades"] == ["area_interes", "modalidad"]
    assert pct() == 67                                     # 1 / (1 + 1/2)
    r = cliente.put(f"{E}/perfil/prioridades", json={"preferencias": ["modalidad", "area_interes"]},
                    headers=con_sesion(est))
    assert pct() == 33                                     # (1/2) / (1 + 1/2)
    assert cliente.get(f"{E}/yo", headers=con_sesion(est)).json()["prioridades"] == ["modalidad", "area_interes"]
    # Repetidas o desconocidas: 422
    assert cliente.put(f"{E}/perfil/prioridades", json={"preferencias": ["ciudad", "ciudad"]},
                       headers=con_sesion(est)).status_code == 422
    assert cliente.put(f"{E}/perfil/prioridades", json={"preferencias": ["luna"]},
                       headers=con_sesion(est)).status_code == 422
    # El reclutador no ve las prioridades
    r = cliente.get(f"{R}/candidatos/{est}", headers=con_sesion(ADMIN_A))
    assert r.status_code == 200 and "prioridades" not in r.json()


def test_aplicar_guarda_el_porcentaje_y_la_formula(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    py = _hab(conexion, "Python")
    conexion.execute(text("INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden, nivel_requerido) "
                          "VALUES (:v, :h, 'necesaria', 1, 'domina')"), {"v": esc.vacante, "h": py})
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'conoce')"), {"e": esc.est, "h": py})
    conexion.execute(text("DELETE FROM estudiante_area_interes WHERE estudiante_id = :e"), {"e": esc.est})
    esc.hasta("invitado")
    r = esc.aplicar()
    assert r.status_code == 200, r.text
    assert r.json()["match_al_postular"] == 67                    # Intermedio contra Avanzado: 2/3
    assert conexion.execute(text("SELECT match_formula FROM postulacion WHERE id = :p"),
                            {"p": esc.pid}).scalar_one() == "2026-12-15"
    # La foto no cambia aunque cambie el perfil
    conexion.execute(text("UPDATE estudiante_habilidad SET nivel = 'domina' WHERE estudiante_id = :e"), {"e": esc.est})
    r = cliente.get(f"{E}/postulaciones/{esc.pid}", headers=con_sesion(esc.est))
    assert r.json()["match_al_postular"] == 67 and r.json()["match"]["porcentaje_match"] == 100
    # Vacante cerrada: ya no se califica para el estudiante (el reclutador sí lo ve)
    conexion.execute(text("UPDATE vacante SET estado = 'cerrada', cerrada_en = now() WHERE id = :v"), {"v": esc.vacante})
    assert cliente.get(f"{E}/postulaciones/{esc.pid}", headers=con_sesion(esc.est)).json()["match"] is None
    assert cliente.get(f"{E}/vacantes/{esc.vacante}", headers=con_sesion(esc.est)).json()["match"] is None
    lista = cliente.get(f"{E}/postulaciones", headers=con_sesion(esc.est)).json()["elementos"]
    assert next(x for x in lista if x["id"] == esc.pid)["match"] is None
    r = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A))
    assert r.json()["match"]["porcentaje_match"] == 100


def test_tablero_trae_match_con_requisito_que_falta(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.interes()
    conexion.execute(text("UPDATE vacante SET semestre_minimo = 10, semestre_minimo_imprescindible = true WHERE id = :v"), {"v": esc.vacante})
    r = cliente.get(f"{R}/vacantes/{esc.vacante}/postulaciones", headers=con_sesion(ADMIN_A))
    assert r.status_code == 200, r.text
    p = r.json()["elementos"][0]
    assert (p["porcentaje_match"], p["compatibilidad"]) == (0, "baja")
    assert p["match"]["elegible"] is False and p["match"]["faltantes"] == ["semestre"]
    r = cliente.get(f"{R}/vacantes/{esc.vacante}/postulaciones", params={"compatibilidad": "baja"},
                    headers=con_sesion(ADMIN_A))
    assert [x["id"] for x in r.json()["elementos"]] == [esc.pid]
    r = cliente.get(f"{R}/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A))
    assert r.json()["match"]["faltantes"] == ["semestre"]


def test_vacante_con_nivel_pedido_y_requisitos_minimos(cliente, conexion, ids):
    r = cliente.post(f"{R}/vacantes", json={"titulo": "Con requisitos", "promedio_minimo": 8.5,
                                            "solo_carreras_preferidas": True}, headers=con_sesion(ADMIN_A))
    assert r.status_code == 201, r.text
    v = r.json()
    assert (v["promedio_minimo"], v["solo_carreras_preferidas"], v["solo_universidades_preferidas"]) == (8.5, True, False)
    py, sql = _hab(conexion, "Python"), _hab(conexion, "SQL")
    r = cliente.put(f"{R}/vacantes/{v['id']}/habilidades", headers=con_sesion(ADMIN_A), json={"habilidades": [
        {"habilidad_id": py, "peso": "necesaria", "nivel_requerido": "domina"}, {"habilidad_id": sql, "peso": "suma_puntos"}]})
    assert r.status_code == 200
    assert [(h["nombre"], h["nivel_requerido"]) for h in r.json()["habilidades"]] == [("Python", "domina"), ("SQL", "basico")]
    assert cliente.put(f"{R}/vacantes/{v['id']}/habilidades", headers=con_sesion(ADMIN_A), json={"habilidades": [
        {"habilidad_id": py, "peso": "necesaria", "nivel_requerido": "experto"}]}).status_code == 422
    assert cliente.patch(f"{R}/vacantes/{v['id']}", json={"promedio_minimo": 11}, headers=con_sesion(ADMIN_A)).status_code == 422
    # Duplicar conserva el nivel pedido y los requisitos
    r = cliente.post(f"{R}/vacantes/{v['id']}/duplicar", headers=con_sesion(ADMIN_A))
    assert r.status_code == 201, r.text
    assert r.json()["promedio_minimo"] == 8.5 and r.json()["habilidades"][0]["nivel_requerido"] == "domina"

