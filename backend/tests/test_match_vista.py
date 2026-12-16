"""La vista `match_estudiante_vacante` da lo mismo que app/services/match.py (la fuente de verdad).

Estudiantes y vacantes al azar (con semilla fija) que cubren todos los casos: requisitos mínimos, niveles,
listas vacías, preferencias con y sin orden, sueldo no visible (ignorado o no), mínimos imprescindibles o no,
vacantes remotas.
"""
import random
from datetime import date, timedelta

from sqlalchemy import text

from app.consultas import match as consultas_match
from conftest import estudiante_nuevo

NIVELES = ["basico", "conoce", "domina"]
PREFERENCIAS = ["area_interes", "tipo_puesto", "modalidad", "ciudad", "sueldo", "disponibilidad"]
TIPOS = ["practicas_profesionales", "medio_tiempo", "tiempo_completo", "proyecto"]
MODALIDADES = ["hibrido", "remoto", "presencial"]


def _ids(conexion, tabla, n=4):
    return list(conexion.execute(text(f"SELECT id FROM {tabla} ORDER BY id LIMIT {n}")).scalars())


def _algunos(azar, opciones, maximo=None):
    return azar.sample(opciones, azar.randint(0, min(maximo or len(opciones), len(opciones))))


def _escenario(conexion, ids, azar, n_estudiantes=25, n_vacantes=20):
    areas, ciudades = _ids(conexion, "area_interes"), _ids(conexion, "ciudad")
    carreras, universidades = _ids(conexion, "carrera"), _ids(conexion, "universidad")
    habilidades = [conexion.execute(text("INSERT INTO habilidad (nombre, tipo) VALUES (:n, 'tecnica') RETURNING id"),
                                    {"n": f"Zzz match {i}"}).scalar_one() for i in range(8)]
    hoy = date(2027, 1, 1)
    estudiantes = []
    for i in range(n_estudiantes):
        est = estudiante_nuevo(conexion, nombre=f"Match {i}")
        conexion.execute(text("DELETE FROM estudiante_area_interes WHERE estudiante_id = :e"), {"e": est})
        conexion.execute(text(
            """UPDATE estudiante SET semestre = :s, promedio = :p, carrera_id = :c, universidad_id = :u,
                      sueldo_minimo_deseado = :sueldo, disponible_desde = :desde, horas_por_semana = :horas,
                      ignora_sueldo_no_divulgado = :ignora
                WHERE usuario_id = :e"""),
            {"e": est, "s": azar.choice([None, 2, 5, 9]), "p": azar.choice([None, 6.5, 8.0, 9.4]),
             "c": azar.choice([None, *carreras]), "u": azar.choice([None, *universidades]),
             "sueldo": azar.choice([None, 8000, 15000]), "desde": azar.choice([None, hoy, hoy + timedelta(days=60)]),
             "horas": azar.choice([None, 20, 40]), "ignora": azar.random() < 0.5})
        for a in _algunos(azar, areas, 3):
            conexion.execute(text("INSERT INTO estudiante_area_interes VALUES (:e, :a)"), {"e": est, "a": a})
        for t in _algunos(azar, TIPOS):
            conexion.execute(text("INSERT INTO estudiante_tipo_puesto VALUES (:e, CAST(:t AS tipo_puesto))"),
                             {"e": est, "t": t})
        for m in _algunos(azar, MODALIDADES):
            conexion.execute(text("INSERT INTO estudiante_modalidad VALUES (:e, CAST(:m AS modalidad_trabajo))"),
                             {"e": est, "m": m})
        for c in _algunos(azar, ciudades):
            conexion.execute(text("INSERT INTO estudiante_ciudad_deseada VALUES (:e, :c)"), {"e": est, "c": c})
        for h in _algunos(azar, habilidades):
            conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, CAST(:n AS nivel_habilidad))"),
                             {"e": est, "h": h, "n": azar.choice(NIVELES)})
        # Orden de preferencias: a veces ninguno, a veces parcial, con huecos (1, 3, 4…)
        ordenadas = _algunos(azar, PREFERENCIAS)
        lugares = sorted(azar.sample(range(1, 7), len(ordenadas)))
        for pref, lugar in zip(ordenadas, lugares):
            conexion.execute(text("INSERT INTO estudiante_prioridad VALUES (:e, CAST(:p AS preferencia_estudiante), :l)"),
                             {"e": est, "p": pref, "l": lugar})
        estudiantes.append(est)
    vacantes = []
    for i in range(n_vacantes):
        sueldo_min = azar.choice([None, 9000, 12000])
        v = conexion.execute(text(
            """INSERT INTO vacante (empresa_id, titulo, area_interes_id, tipo, modalidad, ciudad_id, sueldo_minimo,
                                    sueldo_maximo, sueldo_visible, fecha_inicio, horas_por_semana, semestre_minimo,
                                    promedio_minimo, solo_carreras_preferidas, solo_universidades_preferidas,
                                    semestre_minimo_imprescindible, promedio_minimo_imprescindible)
               VALUES (:emp, :t, :area, CAST(:tipo AS tipo_puesto), CAST(:mod AS modalidad_trabajo), :ciudad, :smin,
                       :smax, :vis, :inicio, :horas, :sem, :prom, :solo_c, :solo_u, :sem_i, :prom_i) RETURNING id"""),
            {"emp": ids["empresa_a"], "t": f"Match {i}", "area": azar.choice([None, *areas]),
             "tipo": azar.choice([None, *TIPOS]), "mod": azar.choice([None, *MODALIDADES]),
             "ciudad": azar.choice([None, *ciudades]), "smin": sueldo_min,
             "smax": azar.choice([None, 16000]) if sueldo_min else None, "vis": azar.random() < 0.7,
             "inicio": azar.choice([None, hoy + timedelta(days=30)]), "horas": azar.choice([None, 20, 30, 40]),
             "sem": azar.choice([None, None, 4, 8]), "prom": azar.choice([None, None, 8.0]),
             "solo_c": azar.random() < 0.3, "solo_u": azar.random() < 0.3,
             "sem_i": azar.random() < 0.6, "prom_i": azar.random() < 0.6}).scalar_one()
        for c in _algunos(azar, carreras, 2):
            conexion.execute(text("INSERT INTO vacante_carrera VALUES (:v, :c)"), {"v": v, "c": c})
        for u in _algunos(azar, universidades, 2):
            conexion.execute(text("INSERT INTO vacante_universidad VALUES (:v, :u)"), {"v": v, "u": u})
        orden = {"necesaria": 0, "suma_puntos": 0}
        for h in _algunos(azar, habilidades, 5):
            peso = azar.choice(["necesaria", "suma_puntos"])
            orden[peso] += 1
            conexion.execute(text(
                "INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden, nivel_requerido) "
                "VALUES (:v, :h, CAST(:p AS peso_habilidad), :o, CAST(:n AS nivel_habilidad))"),
                {"v": v, "h": h, "p": peso, "o": orden[peso], "n": azar.choice(NIVELES)})
        vacantes.append(v)
    # Siempre: un estudiante sin preferencias activas y una vacante sin habilidades (juntos: sin match)
    for tabla in ("estudiante_area_interes", "estudiante_tipo_puesto", "estudiante_modalidad",
                  "estudiante_ciudad_deseada", "estudiante_prioridad"):
        conexion.execute(text(f"DELETE FROM {tabla} WHERE estudiante_id = :e"), {"e": estudiantes[0]})
    conexion.execute(text("UPDATE estudiante SET sueldo_minimo_deseado = NULL, disponible_desde = NULL, "
                          "horas_por_semana = NULL WHERE usuario_id = :e"), {"e": estudiantes[0]})
    conexion.execute(text("DELETE FROM vacante_habilidad WHERE vacante_id = :v"), {"v": vacantes[0]})
    return estudiantes, vacantes


def test_la_vista_da_lo_mismo_que_python(conexion, ids):
    azar = random.Random(20261215)
    estudiantes, vacantes = _escenario(conexion, ids, azar)
    filas = conexion.execute(text(
        """SELECT estudiante_id, vacante_id, porcentaje_match, compatibilidad, elegible, faltantes,
                  puntaje_habilidades, puntaje_preferencias, formula
             FROM match_estudiante_vacante
            WHERE vacante_id = ANY(:v) AND estudiante_id = ANY(CAST(:e AS uuid[]))"""),
        {"v": vacantes, "e": [str(e) for e in estudiantes]}).mappings().all()
    assert len(filas) == len(estudiantes) * len(vacantes)
    vistos = {"elegible": set(), "banda": set(), "sin_habilidades": False, "sin_preferencias": False}
    for f in filas:
        p = consultas_match.calcular(conexion, f["estudiante_id"], f["vacante_id"])
        par = (f["estudiante_id"], f["vacante_id"])
        assert f["porcentaje_match"] == p["percent"], par
        assert f["compatibilidad"] == p["band"], par
        assert f["elegible"] == p["eligible"], par
        assert list(f["faltantes"]) == p["faltantes"], par
        assert f["puntaje_habilidades"] == p["skills"], par
        assert f["puntaje_preferencias"] == p["prefs"], par
        assert f["formula"] == "2026-12-15"
        vistos["elegible"].add(p["eligible"])
        vistos["banda"].add(p["band"])
        vistos["sin_habilidades"] |= p["skills"] is None
        vistos["sin_preferencias"] |= p["prefs"] is None
    # El azar sí cubrió todos los casos
    assert vistos["elegible"] == {True, False}
    assert vistos["banda"] == {"alta", "media", "baja", None}
    assert vistos["sin_habilidades"] and vistos["sin_preferencias"]


def test_vista_con_los_casos_del_encargo(conexion, ids):
    """T2 en la base: 4 indispensables (1, 1, 0.5, 0), 2 deseables (1 cumplida), 3 preferencias ordenadas
    con la 1 y la 3 cumplidas → 63, media."""
    est = estudiante_nuevo(conexion, nombre="T2")
    conexion.execute(text("DELETE FROM estudiante_area_interes WHERE estudiante_id = :e"), {"e": est})
    h = [conexion.execute(text("INSERT INTO habilidad (nombre, tipo) VALUES (:n, 'tecnica') RETURNING id"),
                          {"n": f"Zzz T2 {i}"}).scalar_one() for i in range(6)]
    for hid, nivel in [(h[0], "conoce"), (h[1], "domina"), (h[2], "basico"), (h[4], "basico")]:
        conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, CAST(:n AS nivel_habilidad))"),
                         {"e": est, "h": hid, "n": nivel})
    area = _ids(conexion, "area_interes", 1)[0]
    conexion.execute(text("INSERT INTO estudiante_area_interes VALUES (:e, :a)"), {"e": est, "a": area})
    conexion.execute(text("INSERT INTO estudiante_modalidad VALUES (:e, 'presencial')"), {"e": est})
    conexion.execute(text("UPDATE estudiante SET sueldo_minimo_deseado = 10000 WHERE usuario_id = :e"), {"e": est})
    for pref, lugar in [("area_interes", 1), ("modalidad", 2), ("sueldo", 3)]:
        conexion.execute(text("INSERT INTO estudiante_prioridad VALUES (:e, CAST(:p AS preferencia_estudiante), :l)"),
                         {"e": est, "p": pref, "l": lugar})
    v = conexion.execute(text(
        "INSERT INTO vacante (empresa_id, titulo, area_interes_id, modalidad, sueldo_maximo) "
        "VALUES (:e, 'T2', :a, 'remoto', 12000) RETURNING id"), {"e": ids["empresa_a"], "a": area}).scalar_one()
    for hid, peso, orden, nivel in [(h[0], "necesaria", 1, "conoce"), (h[1], "necesaria", 2, "domina"),
                                    (h[2], "necesaria", 3, "conoce"), (h[3], "necesaria", 4, "basico"),
                                    (h[4], "suma_puntos", 1, "basico"), (h[5], "suma_puntos", 2, "basico")]:
        conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, CAST(:p AS peso_habilidad), :o, "
                              "CAST(:n AS nivel_habilidad))"), {"v": v, "h": hid, "p": peso, "o": orden, "n": nivel})
    fila = conexion.execute(text(
        "SELECT porcentaje_match, compatibilidad, puntaje_habilidades, puntaje_preferencias, elegible "
        "FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"), {"e": est, "v": v}).one()
    assert tuple(fila) == (63, "media", 0.6, 0.667, True)
    # Con el sueldo oculto, la preferencia 3 ya no se cumple: (1)/(1 + 2/3 + 1/3) = 0.5 → √0.3 = 0.548 → 55
    conexion.execute(text("UPDATE vacante SET sueldo_visible = false WHERE id = :v"), {"v": v})
    assert conexion.execute(text(
        "SELECT porcentaje_match FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"),
        {"e": est, "v": v}).scalar_one() == 55
    # Si al estudiante no le importa el sueldo oculto, sale de la cuenta: área (1) sí, modalidad (2) no → 2/3;
    # √(0.6 · 2/3) = 0.632 → 63
    conexion.execute(text("UPDATE estudiante SET ignora_sueldo_no_divulgado = true WHERE usuario_id = :e"), {"e": est})
    def pct():
        return conexion.execute(text(
            "SELECT porcentaje_match FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"),
            {"e": est, "v": v}).scalar_one()
    assert pct() == 63
    # Un promedio mínimo que no es imprescindible se muestra pero no cuenta (versión 11)
    conexion.execute(text("UPDATE vacante SET promedio_minimo = 9 WHERE id = :v"), {"v": v})
    assert pct() == 63
    # Imprescindible y sin cumplir: 0, no elegible, y dice cuál
    conexion.execute(text("UPDATE vacante SET promedio_minimo_imprescindible = true WHERE id = :v"), {"v": v})
    fila = conexion.execute(text(
        "SELECT porcentaje_match, compatibilidad, elegible, faltantes FROM match_estudiante_vacante "
        "WHERE estudiante_id = :e AND vacante_id = :v"), {"e": est, "v": v}).one()
    assert (fila[0], fila[1], fila[2], list(fila[3])) == (0, "baja", False, ["promedio"])
