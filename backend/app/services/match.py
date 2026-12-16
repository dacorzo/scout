"""El match de Scout (fuente de verdad). Sin base de datos: sólo cuentas.

    match        = ∏ BM_i · √(habilidades · preferencias)
    habilidades  = 0.8·M + 0.2·G
    M            = Σ_k min(nivel_k / nivel pedido_k, 1) / |indispensables|      (G igual, con las deseables)
    preferencias = Σ_j SP_j·α_j / Σ_j α_j,   α_j = 1 − (lugar_j − 1)/n

La vista `match_estudiante_vacante` (db/migraciones/0011_imprescindibles_y_sueldo.sql) hace la misma cuenta en SQL para poder
ordenar y paginar; `tests/test_match_vista.py` revisa que den lo mismo. Si cambias algo aquí, cámbialo allá.

Todo se cuenta con fracciones exactas y el redondeo (floor(100·x + 0.5)) es exacto, también con la raíz:
así Python y PostgreSQL nunca difieren por un decimal.

Los pesos (0.8 / 0.2) y los créditos por nivel son hipótesis: están en constantes con nombre, la fórmula lleva
fecha (FORMULA) y se guarda el porcentaje (no sólo la banda) para ajustarlos contra resultados reales.
"""
from fractions import Fraction
from math import floor, isqrt

FORMULA = "2026-12-15"          # cambia la fecha si cambia la cuenta (se guarda en postulacion.match_formula)

PESO_INDISPENSABLES = Fraction(4, 5)     # 0.8
PESO_DESEABLES = Fraction(1, 5)          # 0.2

# Crédito por nivel. En la base: basico = Básico, conoce = Intermedio, domina = Avanzado (versión 6).
NIVELES = {"basico": 1, "conoce": 2, "domina": 3, "intermedio": 2, "avanzado": 3}
NIVEL_SI_NO_DICE = "basico"              # una habilidad sin nivel pedido se toma como Básico

# TODO(decisión 1): hoy las deseables pueden tapar indispensables que faltan (T6 da 45).
# "aditiva":        habilidades = 0.8·M + 0.2·G
# "multiplicativa": habilidades = M·(0.8 + 0.2·G)   (sin indispensables cumplidas, 0)
# Si se cambia, cambiar también la vista (busca «decisión 1» en la migración 0011) y la fecha de FORMULA.
COMBINAR_HABILIDADES = "aditiva"

# TODO(decisión 5): las preferencias de la empresa como tercer término (después del MVP).

ALTA = 70                                # alta ≥ 70, media 50–69, baja ≤ 49 (sobre el entero ya redondeado)
MEDIA = 50


def banda(porcentaje: int | None) -> str | None:
    if porcentaje is None:
        return None
    return "alta" if porcentaje >= ALTA else "media" if porcentaje >= MEDIA else "baja"


def _credito(tiene: str | None, pide: str | None) -> Fraction:
    if tiene is None:
        return Fraction(0)
    return min(Fraction(NIVELES[tiene], NIVELES[pide or NIVEL_SI_NO_DICE]), Fraction(1))


def _promedio(lista: list[tuple[int, str]], del_estudiante: dict[int, str]) -> Fraction:
    return sum((_credito(del_estudiante.get(h), nivel) for h, nivel in lista), Fraction(0)) / len(lista)


def puntaje_habilidades(must: list[tuple[int, str]], good: list[tuple[int, str]],
                        student_skills: dict[int, str]) -> Fraction | None:
    """None si la vacante no pide habilidades."""
    if not must and not good:
        return None
    if not good:
        return _promedio(must, student_skills)
    if not must:
        return _promedio(good, student_skills)
    m, g = _promedio(must, student_skills), _promedio(good, student_skills)
    if COMBINAR_HABILIDADES == "multiplicativa":
        return m * (PESO_INDISPENSABLES + PESO_DESEABLES * g)
    return PESO_INDISPENSABLES * m + PESO_DESEABLES * g


def puntaje_preferencias(prefs: list[dict]) -> Fraction | None:
    """`prefs`: las preferencias activas del estudiante, `{"key", "ok", "rank"}` (rank 1 = la más importante,
    None = sin ordenar). Los lugares se compactan (1, 3, 4 = 1, 2, 3); las que no ordenó van después de las
    ordenadas, empatadas; si no ordenó ninguna, todas pesan igual. None si no tiene preferencias activas."""
    if not prefs:
        return None
    n = len(prefs)
    ordenadas = sorted((p for p in prefs if p.get("rank") is not None), key=lambda p: p["rank"])
    lugar = {id(p): i + 1 for i, p in enumerate(ordenadas)}
    sin_orden = len(ordenadas) + 1
    pesos = [(p, 1 - Fraction(lugar.get(id(p), sin_orden) - 1, n)) for p in prefs]
    return sum((a for p, a in pesos if p["ok"]), Fraction(0)) / sum(a for _, a in pesos)


def redondear(x: Fraction) -> int:
    """floor(100·x + 0.5), exacto."""
    return floor(100 * x + Fraction(1, 2))


def redondear_raiz(q: Fraction) -> int:
    """floor(100·√q + 0.5), exacto: el mayor k con (2k − 1)² ≤ 40000·q, o sea k = (⌊√⌊40000·q⌋⌋ + 1) // 2."""
    return (isqrt(floor(40000 * q)) + 1) // 2


def _tres_decimales(x: Fraction | None) -> float | None:
    return None if x is None else floor(1000 * x + Fraction(1, 2)) / 1000


def match(bm: list[bool], must: list[tuple[int, str]], good: list[tuple[int, str]],
          student_skills: dict[int, str], prefs: list[dict]) -> dict:
    """El match de un estudiante con una vacante.

    bm: un booleano por requisito mínimo de la vacante (vacía = sin requisitos).
    must / good: (habilidad, nivel pedido) indispensables / deseables. student_skills: habilidad → nivel.
    prefs: las preferencias activas del estudiante, [{"key": str, "ok": bool, "rank": int | None}].
    Contesta {"eligible", "percent", "band", "skills", "prefs"} (skills y prefs con tres decimales, o None).
    El super like no suma: es una insignia y un criterio para ordenar.
    """
    habilidades = puntaje_habilidades(must, good, student_skills)
    preferencias = puntaje_preferencias(prefs)
    elegible = all(bm)
    if not elegible:
        porcentaje = 0
    elif habilidades is None and preferencias is None:
        porcentaje = None
    elif preferencias is None:
        porcentaje = redondear(habilidades)
    elif habilidades is None:
        porcentaje = redondear(preferencias)
    else:
        porcentaje = redondear_raiz(habilidades * preferencias)
    return {"eligible": elegible, "percent": porcentaje, "band": banda(porcentaje),
            "skills": _tres_decimales(habilidades), "prefs": _tres_decimales(preferencias)}
