"""Lo que necesita app/services/match.py de un estudiante y una vacante, leído de la base.

Arma las entradas en Python (requisitos mínimos y preferencias), aparte de la vista
`match_estudiante_vacante`: así la prueba que compara las dos revisa también cómo se
traduce la fórmula al esquema. Se usa para la foto del match al aplicar.
"""
from uuid import UUID

from sqlalchemy import Connection, text

from app.services import match as formula

# El nombre de cada requisito mínimo (lo que la vista pone en `faltantes`)
REQUISITOS = ("semestre", "promedio", "carrera", "universidad")


def _lista(conexion: Connection, sql: str, **params) -> list:
    return list(conexion.execute(text(sql), params).scalars())


def requisitos(v: dict, e: dict, carreras: list[int], universidades: list[int]) -> dict[str, bool]:
    """Qué requisitos mínimos (BM) cumple el estudiante, uno por nombre de REQUISITOS (True = cumple o no aplica).

    Semestre y promedio mínimos sólo son requisito si la vacante los marcó imprescindibles (versión 11); si no, se
    muestran en la vacante pero no cuentan. Carrera y universidad, con `solo_…_preferidas` y alguna en la lista.
    TODO(decisión 2.1): ¿semestre y promedio imprescindibles por omisión? Hoy no (DEFAULT FALSE).
    """
    def minimo(campo):
        pide = v[f"{campo}_minimo"]
        if pide is None or not v.get(f"{campo}_minimo_imprescindible"):
            return True
        return e[campo] is not None and e[campo] >= pide
    return {
        "semestre": minimo("semestre"),
        "promedio": minimo("promedio"),
        # Con la casilla puesta pero sin carreras (o universidades) en la lista, no hay requisito
        "carrera": not (v["solo_carreras_preferidas"] and carreras) or e["carrera_id"] in carreras,
        "universidad": not (v["solo_universidades_preferidas"] and universidades) or e["universidad_id"] in universidades,
    }


def armar_preferencias(activas: dict[str, bool], lugar: dict[str, int], sueldo_visible: bool,
                       ignora_sueldo_no_divulgado: bool) -> list[dict]:
    """Las preferencias que recibe `services.match.match()`: `activas` = {preferencia que el estudiante llenó: si
    la vacante la cumple}; `lugar` = su orden (estudiante_prioridad).

    Sueldo no divulgado (`sueldo_visible` falso): no cumplido; o, si el estudiante puso `ignora_sueldo_no_divulgado`,
    se quita de esta vacante (no cuenta como cumplido: eso inflaría el match). Los lugares de las que quedan se
    recompactan solos en match() (1, 3 = 1, 2). Si no queda ninguna, el match sale sólo de las habilidades.
    """
    prefs = []
    for k, ok in activas.items():
        if k == "sueldo" and not sueldo_visible:
            if ignora_sueldo_no_divulgado:
                continue
            ok = False
        prefs.append({"key": k, "ok": ok, "rank": lugar.get(k)})
    return prefs


def entradas(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> dict | None:
    """{"bm", "faltantes", "must", "good", "student_skills", "prefs"}, o None si no existe alguno de los dos."""
    v = conexion.execute(text(
        """SELECT semestre_minimo, semestre_minimo_imprescindible, promedio_minimo, promedio_minimo_imprescindible,
                  solo_carreras_preferidas, solo_universidades_preferidas,
                  area_interes_id, tipo::text AS tipo, modalidad::text AS modalidad, ciudad_id, sueldo_visible,
                  sueldo_minimo, sueldo_maximo, fecha_inicio, horas_por_semana
             FROM vacante WHERE id = :v"""), {"v": vacante_id}).mappings().one_or_none()
    e = conexion.execute(text(
        """SELECT semestre, promedio, carrera_id, universidad_id, sueldo_minimo_deseado, disponible_desde,
                  horas_por_semana, ignora_sueldo_no_divulgado
             FROM estudiante WHERE usuario_id = :e"""), {"e": estudiante_id}).mappings().one_or_none()
    if v is None or e is None:
        return None

    # Requisitos mínimos (BM)
    carreras = _lista(conexion, "SELECT carrera_id FROM vacante_carrera WHERE vacante_id = :v", v=vacante_id)
    universidades = _lista(conexion, "SELECT universidad_id FROM vacante_universidad WHERE vacante_id = :v", v=vacante_id)
    cumple = requisitos(v, e, carreras, universidades)

    # Habilidades
    pedidas = conexion.execute(text(
        "SELECT habilidad_id, peso::text AS peso, nivel_requerido::text AS nivel FROM vacante_habilidad "
        "WHERE vacante_id = :v ORDER BY peso, orden"), {"v": vacante_id}).mappings().all()
    tiene = dict(conexion.execute(text(
        "SELECT habilidad_id, nivel::text FROM estudiante_habilidad WHERE estudiante_id = :e"),
        {"e": estudiante_id}).all())

    # Preferencias activas (las que el estudiante llenó) y si la vacante las cumple
    areas = _lista(conexion, "SELECT area_interes_id FROM estudiante_area_interes WHERE estudiante_id = :e", e=estudiante_id)
    tipos = _lista(conexion, "SELECT tipo::text FROM estudiante_tipo_puesto WHERE estudiante_id = :e", e=estudiante_id)
    modalidades = _lista(conexion, "SELECT modalidad::text FROM estudiante_modalidad WHERE estudiante_id = :e",
                         e=estudiante_id)
    ciudades = _lista(conexion, "SELECT ciudad_id FROM estudiante_ciudad_deseada WHERE estudiante_id = :e", e=estudiante_id)
    lugar = dict(conexion.execute(text(
        "SELECT preferencia::text, posicion FROM estudiante_prioridad WHERE estudiante_id = :e"),
        {"e": estudiante_id}).all())
    sueldo_vacante = v["sueldo_maximo"] if v["sueldo_maximo"] is not None else v["sueldo_minimo"]
    activas = {
        "area_interes": (bool(areas), v["area_interes_id"] in areas),
        "tipo_puesto": (bool(tipos), v["tipo"] in tipos),
        "modalidad": (bool(modalidades), v["modalidad"] in modalidades),
        # TODO(decisión 3): ciudad y sueldo son preferencias, no requisitos. Una vacante remota cumple la ciudad.
        "ciudad": (bool(ciudades), v["modalidad"] == "remoto" or v["ciudad_id"] in ciudades),
        # Sueldo no visible: lo resuelve armar_preferencias (no cumplido, o fuera si el estudiante lo ignora)
        "sueldo": (e["sueldo_minimo_deseado"] is not None,
                   sueldo_vacante is not None
                   and e["sueldo_minimo_deseado"] is not None and sueldo_vacante >= e["sueldo_minimo_deseado"]),
        "disponibilidad": (
            e["disponible_desde"] is not None or e["horas_por_semana"] is not None,
            (e["disponible_desde"] is None or v["fecha_inicio"] is None or e["disponible_desde"] <= v["fecha_inicio"])
            and (e["horas_por_semana"] is None or v["horas_por_semana"] is None
                 or e["horas_por_semana"] >= v["horas_por_semana"])),
    }
    return {
        "bm": [cumple[r] for r in REQUISITOS],
        "faltantes": [r for r in REQUISITOS if not cumple[r]],
        "must": [(h["habilidad_id"], h["nivel"]) for h in pedidas if h["peso"] == "necesaria"],
        "good": [(h["habilidad_id"], h["nivel"]) for h in pedidas if h["peso"] == "suma_puntos"],
        "student_skills": tiene,
        "prefs": armar_preferencias({k: ok for k, (activa, ok) in activas.items() if activa}, lugar,
                                    bool(v["sueldo_visible"]), e["ignora_sueldo_no_divulgado"]),
    }


def calcular(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> dict | None:
    """El match con la fuente de verdad (Python), más `faltantes`. None si no existe alguno de los dos."""
    x = entradas(conexion, estudiante_id, vacante_id)
    if x is None:
        return None
    return {**formula.match(x["bm"], x["must"], x["good"], x["student_skills"], x["prefs"]),
            "faltantes": x["faltantes"]}


# --- El objeto `match` de las respuestas -------------------------------------------------------

# Lo que trae cada respuesta en `match` (sale de la vista match_estudiante_vacante)
CAMPOS = ("porcentaje_match", "compatibilidad", "elegible", "faltantes", "puntaje_habilidades",
          "puntaje_preferencias", "formula")
DE_LA_VISTA = ", ".join(CAMPOS)


def columnas(alias: str = "m", cuando: str | None = None) -> str:
    """Las columnas de la vista con prefijo `m_` (para `sacar`). Con `cuando`, sólo si se cumple (si no, NULL)."""
    def col(c):
        return f"CASE WHEN {cuando} THEN {alias}.{c} END" if cuando else f"{alias}.{c}"
    return ", ".join(f"{col(c)} AS m_{c}" for c in CAMPOS)


def sacar(d: dict) -> dict | None:
    """Quita las columnas `m_…` de la fila y arma `match` (None si no hay fila de la vista o no se califica)."""
    m = {c: d.pop(f"m_{c}") for c in CAMPOS}
    if m["formula"] is None:
        return None
    m["faltantes"] = list(m["faltantes"] or [])
    return m


def en_fila(d: dict) -> dict:
    """`match` y, como antes, `porcentaje_match` y `compatibilidad` sueltos (NULL si no hay match)."""
    m = sacar(d)
    d["match"] = m
    d["porcentaje_match"] = m["porcentaje_match"] if m else None
    d["compatibilidad"] = m["compatibilidad"] if m else None
    return d


def de_un_par(conexion: Connection, estudiante_id, vacante_id: int, con_conteos: bool = False) -> dict | None:
    extra = ", necesarias_tiene, necesarias, suman_tiene, suman" if con_conteos else ""
    fila = conexion.execute(
        text(f"SELECT {DE_LA_VISTA}{extra} FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"),
        {"e": estudiante_id, "v": vacante_id}).mappings().one_or_none()
    if fila is None:
        return None
    return {**fila, "faltantes": list(fila["faltantes"] or [])}
