"""El match (app/services/match.py): los casos del encargo, con los números exactos.

El estudiante tiene la habilidad 1 en Intermedio, la 2 en Avanzado y la 3 y la 10 en Básico.
"""
import random
from decimal import Decimal, getcontext
from fractions import Fraction

import pytest

from app.consultas.match import REQUISITOS, armar_preferencias, requisitos
from app.services.match import banda, match, redondear, redondear_raiz

ESTUDIANTE = {1: "conoce", 2: "domina", 3: "basico", 10: "basico"}   # conoce = Intermedio, domina = Avanzado

# 4 indispensables con crédito 1, 1, 0.5 y 0 (M = 0.625); 2 deseables, una cumplida (G = 0.5)
MUST_T2 = [(1, "conoce"), (2, "domina"), (3, "conoce"), (99, "basico")]
GOOD_T2 = [(10, "basico"), (98, "basico")]


def prefs(*oks, ranks=None):
    ranks = ranks or [None] * len(oks)
    return [{"key": f"p{i}", "ok": ok, "rank": r} for i, (ok, r) in enumerate(zip(oks, ranks))]


def test_t1_todo_cumplido():
    r = match([True, True], [(1, "conoce"), (2, "domina")], [(3, "basico")], ESTUDIANTE, prefs(True, True, True))
    assert r == {"eligible": True, "percent": 100, "band": "alta", "skills": 1.0, "prefs": 1.0}


def test_t2_creditos_parciales_y_preferencias_ordenadas():
    r = match([True], MUST_T2, GOOD_T2, ESTUDIANTE, prefs(True, False, True, ranks=[1, 2, 3]))
    assert r == {"eligible": True, "percent": 63, "band": "media", "skills": 0.6, "prefs": 0.667}


def test_t3_un_requisito_minimo_sin_cumplir():
    r = match([True, False], MUST_T2, GOOD_T2, ESTUDIANTE, prefs(True, True, True))
    assert (r["eligible"], r["percent"], r["band"]) == (False, 0, "baja")


def test_t4_sin_deseables_y_preferencias_sin_orden():
    must = [(1, "conoce"), (2, "domina"), (3, "conoce"), (10, "conoce")]          # 1, 1, 0.5, 0.5
    r = match([], must, [], ESTUDIANTE, prefs(True, True, False))
    assert r == {"eligible": True, "percent": 71, "band": "alta", "skills": 0.75, "prefs": 0.667}


def test_t5_sin_preferencias_activas():
    r = match([True], MUST_T2, GOOD_T2, ESTUDIANTE, [])
    assert r == {"eligible": True, "percent": 60, "band": "media", "skills": 0.6, "prefs": None}


def test_t6_ninguna_indispensable_pero_la_deseable_si():
    r = match([True], [(99, "basico")], [(10, "basico")], ESTUDIANTE, prefs(True, True, True))
    assert r == {"eligible": True, "percent": 45, "band": "baja", "skills": 0.2, "prefs": 1.0}


def test_t7_habilidades_en_cero():
    r = match([True], [(99, "basico")], [], ESTUDIANTE, prefs(True, True, True))
    assert r == {"eligible": True, "percent": 0, "band": "baja", "skills": 0.0, "prefs": 1.0}


def test_t8_sin_habilidades_ni_preferencias():
    r = match([True], [], [], ESTUDIANTE, [])
    assert r == {"eligible": True, "percent": None, "band": None, "skills": None, "prefs": None}


# --- Bandas y redondeo ------------------------------------------------------------------------

@pytest.mark.parametrize("porcentaje, esperada", [(100, "alta"), (70, "alta"), (69, "media"), (50, "media"),
                                                  (49, "baja"), (0, "baja"), (None, None)])
def test_bandas_70_y_50_van_a_la_de_arriba(porcentaje, esperada):
    assert banda(porcentaje) == esperada


def test_0_625_redondea_a_63():
    assert redondear(Fraction(5, 8)) == 63
    # Sólo habilidades (sin preferencias): M = 0.625
    assert match([], [(1, "conoce"), (2, "domina"), (3, "conoce"), (99, "basico")], [], ESTUDIANTE, [])["percent"] == 63


def test_lugares_1_3_4_igual_que_1_2_3():
    a = match([], MUST_T2, GOOD_T2, ESTUDIANTE, prefs(True, False, True, ranks=[1, 3, 4]))
    b = match([], MUST_T2, GOOD_T2, ESTUDIANTE, prefs(True, False, True, ranks=[1, 2, 3]))
    assert a == b


def test_la_raiz_redondea_la_mitad_hacia_arriba():
    # √(0.625 · 0.625) = 0.625 exacto → 62.5 → 63 (con flotantes podría dar 62)
    assert redondear_raiz(Fraction(5, 8) ** 2) == 63
    assert redondear_raiz(Fraction(0)) == 0 and redondear_raiz(Fraction(1)) == 100


def test_redondeo_exacto_igual_que_con_muchos_decimales():
    getcontext().prec = 60
    azar = random.Random(7)
    for _ in range(5000):
        q = Fraction(azar.randint(0, 10_000), azar.randint(1, 10_000)) % 1
        esperado = int((100 * (Decimal(q.numerator) / Decimal(q.denominator)).sqrt() + Decimal("0.5")).to_integral_value(
            rounding="ROUND_FLOOR"))
        assert redondear_raiz(q) == esperado, q


# --- Casos de borde ---------------------------------------------------------------------------

def test_sin_indispensables_cuentan_las_deseables():
    r = match([], [], [(10, "basico"), (98, "basico")], ESTUDIANTE, [])
    assert (r["skills"], r["percent"]) == (0.5, 50)


def test_sin_nivel_pedido_es_basico():
    assert match([], [(3, None)], [], ESTUDIANTE, [])["percent"] == 100
    assert match([], [(3, "conoce")], [], ESTUDIANTE, [])["percent"] == 50


def test_el_credito_no_pasa_de_1():
    assert match([], [(2, "basico")], [], ESTUDIANTE, [])["skills"] == 1.0          # Avanzado contra Básico


def test_sin_habilidades_cuenta_solo_preferencias():
    r = match([], [], [], ESTUDIANTE, prefs(True, False, ranks=[1, 2]))           # α = 1 y 1/2 → 2/3
    assert (r["skills"], r["prefs"], r["percent"]) == (None, 0.667, 67)


def test_las_que_no_ordeno_van_despues_empatadas():
    # n = 3; la ordenada pesa 1 y las otras dos 2/3 cada una → (2/3) / (1 + 4/3) = 2/7
    r = match([], [], [], ESTUDIANTE, prefs(False, True, False, ranks=[1, None, None]))
    assert r["prefs"] == 0.286 and r["percent"] == 29


def test_requisito_sin_cumplir_aunque_no_haya_nada_que_medir():
    r = match([False], [], [], ESTUDIANTE, [])
    assert (r["eligible"], r["percent"], r["band"]) == (False, 0, "baja")


# --- Parte 2 (versión 11): sueldo no divulgado y requisitos imprescindibles -----------------------------
# Las preferencias las arma quien llama (armar_preferencias); match() sólo recibe las que debe contar.

MUST_P2 = [(1, "conoce"), (2, "basico")]       # Intermedio contra Intermedio, Avanzado contra Básico: 1 y 1
GOOD_P2 = [(10, "basico")]                     # habilidades = 1.000 en los tres casos
LUGARES = {"sueldo": 1, "ciudad": 2, "modalidad": 3}
CUMPLE = {"sueldo": True, "ciudad": True, "modalidad": True}   # el sueldo «cumpliría», pero no se ve


def test_t9_sueldo_oculto_y_le_importa_cuenta_como_no_cumplido():
    p = armar_preferencias(CUMPLE, LUGARES, sueldo_visible=False, ignora_sueldo_no_divulgado=False)
    assert {x["key"]: x["ok"] for x in p} == {"sueldo": False, "ciudad": True, "modalidad": True}
    r = match([True], MUST_P2, GOOD_P2, ESTUDIANTE, p)       # α = 1, 2/3, 1/3 → (2/3 + 1/3) / 2
    assert r == {"eligible": True, "percent": 71, "band": "alta", "skills": 1.0, "prefs": 0.5}


def test_t10_sueldo_oculto_e_ignorado_sale_de_la_cuenta_y_se_recompacta():
    p = armar_preferencias(CUMPLE, LUGARES, sueldo_visible=False, ignora_sueldo_no_divulgado=True)
    assert [x["key"] for x in p] == ["ciudad", "modalidad"]  # lugares 2 y 3 → 1 y 2 dentro de match()
    r = match([True], MUST_P2, GOOD_P2, ESTUDIANTE, p)
    assert r == {"eligible": True, "percent": 100, "band": "alta", "skills": 1.0, "prefs": 1.0}


def test_t11_el_sueldo_era_su_unica_preferencia():
    p = armar_preferencias({"sueldo": True}, {"sueldo": 1}, sueldo_visible=False, ignora_sueldo_no_divulgado=True)
    assert p == []
    r = match([True], MUST_P2, GOOD_P2, ESTUDIANTE, p)
    assert r == {"eligible": True, "percent": 100, "band": "alta", "skills": 1.0, "prefs": None}


def test_sueldo_visible_no_cambia_aunque_lo_ignore():
    p = armar_preferencias(CUMPLE, LUGARES, sueldo_visible=True, ignora_sueldo_no_divulgado=True)
    assert all(x["ok"] for x in p) and len(p) == 3


VACANTE_SIN_REQUISITOS = {"semestre_minimo": None, "semestre_minimo_imprescindible": False, "promedio_minimo": None,
                          "promedio_minimo_imprescindible": False, "solo_carreras_preferidas": False,
                          "solo_universidades_preferidas": False}
ALUMNO = {"semestre": 5, "promedio": 8.0, "carrera_id": 1, "universidad_id": 1}


def _bm(**vacante):
    cumple = requisitos({**VACANTE_SIN_REQUISITOS, **vacante}, ALUMNO, carreras=[2], universidades=[2])
    return [cumple[r] for r in REQUISITOS], [r for r in REQUISITOS if not cumple[r]]


@pytest.mark.parametrize("vacante, falta", [
    ({}, []),
    ({"semestre_minimo": 7}, []),                                              # informativo: no cuenta
    ({"semestre_minimo": 7, "semestre_minimo_imprescindible": True}, ["semestre"]),
    ({"semestre_minimo": 5, "semestre_minimo_imprescindible": True}, []),
    ({"promedio_minimo": 9}, []),
    ({"promedio_minimo": 9, "promedio_minimo_imprescindible": True}, ["promedio"]),
    ({"solo_carreras_preferidas": True}, ["carrera"]),
    ({"solo_universidades_preferidas": True}, ["universidad"]),
])
def test_tabla_de_requisitos_imprescindibles(vacante, falta):
    bm, faltantes = _bm(**vacante)
    assert faltantes == falta


def test_semestre_imprescindible_sin_cumplir_da_0_y_sin_marcar_no_cambia_nada():
    bm, _ = _bm(semestre_minimo=7, semestre_minimo_imprescindible=True)
    r = match(bm, MUST_P2, GOOD_P2, ESTUDIANTE, prefs(True))
    assert (r["eligible"], r["percent"], r["band"]) == (False, 0, "baja")
    bm, _ = _bm(semestre_minimo=7)
    assert match(bm, MUST_P2, GOOD_P2, ESTUDIANTE, prefs(True)) == match([], MUST_P2, GOOD_P2, ESTUDIANTE, prefs(True))
