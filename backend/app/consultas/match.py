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


def entradas(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> dict | None:
    """{"bm", "faltantes", "must", "good", "student_skills", "prefs"}, o None si no existe alguno de los dos."""
    v = conexion.execute(text(
        """SELECT semestre_minimo, promedio_minimo, solo_carreras_preferidas, solo_universidades_preferidas,
                  area_interes_id, tipo::text AS tipo, modalidad::text AS modalidad, ciudad_id, sueldo_visible,
                  sueldo_minimo, sueldo_maximo, fecha_inicio, horas_por_semana
             FROM vacante WHERE id = :v"""), {"v": vacante_id}).mappings().one_or_none()
    e = conexion.execute(text(
        """SELECT semestre, promedio, carrera_id, universidad_id, sueldo_minimo_deseado, disponible_desde,
                  horas_por_semana
             FROM estudiante WHERE usuario_id = :e"""), {"e": estudiante_id}).mappings().one_or_none()
    if v is None or e is None:
        return None

    # Requisitos mínimos (BM)
    carreras = _lista(conexion, "SELECT carrera_id FROM vacante_carrera WHERE vacante_id = :v", v=vacante_id)
    universidades = _lista(conexion, "SELECT universidad_id FROM vacante_universidad WHERE vacante_id = :v", v=vacante_id)
    cumple = {
        "semestre": v["semestre_minimo"] is None or (e["semestre"] is not None and e["semestre"] >= v["semestre_minimo"]),
        "promedio": v["promedio_minimo"] is None or (e["promedio"] is not None and e["promedio"] >= v["promedio_minimo"]),
        # Con la casilla puesta pero sin carreras (o universidades) en la lista, no hay requisito
        "carrera": not (v["solo_carreras_preferidas"] and carreras) or e["carrera_id"] in carreras,
        "universidad": not (v["solo_universidades_preferidas"] and universidades) or e["universidad_id"] in universidades,
    }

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
        # TODO(decisión 2): sueldo no visible = no cumplida (alternativa: neutral, o pedir el rango al publicar).
        "sueldo": (e["sueldo_minimo_deseado"] is not None,
                   bool(v["sueldo_visible"]) and sueldo_vacante is not None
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
        "prefs": [{"key": k, "ok": ok, "rank": lugar.get(k)} for k, (activa, ok) in activas.items() if activa],
    }


def calcular(conexion: Connection, estudiante_id: UUID, vacante_id: int) -> dict | None:
    """El match con la fuente de verdad (Python), más `faltantes`. None si no existe alguno de los dos."""
    x = entradas(conexion, estudiante_id, vacante_id)
    if x is None:
        return None
    return {**formula.match(x["bm"], x["must"], x["good"], x["student_skills"], x["prefs"]),
            "faltantes": x["faltantes"]}
