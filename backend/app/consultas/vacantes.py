"""SQL de las vacantes. Las del reclutador filtran por empresa_id dentro del SQL.

Las listas de la vacante (carreras, habilidades, preguntas…) las usa también la
Ficha de vacante del estudiante (rutas/estudiante_vacantes.py).
"""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

from app.modelos.vacante import Columnas

# «Hoy» para las fechas límite y las tareas: la fecha de la Ciudad de México (G9).
HOY_MX = "(now() AT TIME ZONE 'America/Mexico_City')::date"

COLUMNAS_DE_VACANTE = """
    v.id, v.empresa_id, v.estado::text AS estado, v.titulo, v.departamento, v.area_interes_id,
    ai.nombre AS area_interes_nombre, v.modalidad::text AS modalidad, v.ciudad_id, c.nombre AS ciudad_nombre,
    c.estado AS ciudad_estado, v.colonia, v.tipo::text AS tipo, v.horas_por_semana, v.sueldo_minimo,
    v.sueldo_maximo, v.sueldo_visible, v.moneda, v.fecha_limite, v.candidato_ideal, v.semestre_minimo,
    v.descripcion, v.cultura, v.duracion_meses, v.fecha_inicio, v.creada_por, v.creada_en, v.publicada_en,
    v.cerrada_en, v.promedio_minimo, v.solo_carreras_preferidas, v.solo_universidades_preferidas,
    v.semestre_minimo_imprescindible, v.promedio_minimo_imprescindible
"""
_DE_VACANTE = """
      FROM vacante v
      LEFT JOIN ciudad c ON c.id = v.ciudad_id
      LEFT JOIN area_interes ai ON ai.id = v.area_interes_id
"""


def hoy(conexion: Connection):
    return conexion.execute(text(f"SELECT {HOY_MX}")).scalar_one()


def crear(conexion: Connection, empresa_id: int, creada_por: UUID, datos: dict) -> int:
    columnas = [c for c in Columnas if c in datos]
    nombres = ", ".join(["empresa_id", "creada_por", *columnas])
    valores = ", ".join([":empresa_id", ":creada_por", *(f":{c}" for c in columnas)])
    return conexion.execute(
        text(f"INSERT INTO vacante ({nombres}) VALUES ({valores}) RETURNING id"),
        {**{c: datos[c] for c in columnas}, "empresa_id": empresa_id, "creada_por": creada_por},
    ).scalar_one()


def _con_tipos(columna: str) -> str:
    """Las columnas de tipo fijo necesitan su CAST."""
    tipos = {"modalidad": "modalidad_trabajo", "tipo": "tipo_puesto"}
    return f"CAST(:{columna} AS {tipos[columna]})" if columna in tipos else f":{columna}"


def cambiar(conexion: Connection, vacante_id: int, empresa_id: int, cambios: dict) -> None:
    columnas = [c for c in Columnas if c in cambios]          # nombres de una lista fija
    if not columnas:
        return
    asignaciones = ", ".join(f"{c} = {_con_tipos(c)}" for c in columnas)
    conexion.execute(
        text(f"UPDATE vacante SET {asignaciones} WHERE id = :id AND empresa_id = :empresa_id"),
        {**{c: cambios[c] for c in columnas}, "id": vacante_id, "empresa_id": empresa_id},
    )


def bloquear(conexion: Connection, vacante_id: int, empresa_id: int) -> RowMapping | None:
    return conexion.execute(
        text(f"SELECT {COLUMNAS_DE_VACANTE} {_DE_VACANTE} WHERE v.id = :id AND v.empresa_id = :e FOR UPDATE OF v"),
        {"id": vacante_id, "e": empresa_id},
    ).mappings().one_or_none()


def detalle(conexion: Connection, vacante_id: int) -> RowMapping | None:
    return conexion.execute(
        text(f"SELECT {COLUMNAS_DE_VACANTE} {_DE_VACANTE} WHERE v.id = :id"), {"id": vacante_id}
    ).mappings().one_or_none()


# --- Listas de la vacante ----------------------------------------------------------

def carreras(conexion: Connection, vacante_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT c.id, c.nombre FROM vacante_carrera vc JOIN carrera c ON c.id = vc.carrera_id "
             "WHERE vc.vacante_id = :v ORDER BY c.nombre, c.id"), {"v": vacante_id}).mappings()]


def universidades(conexion: Connection, vacante_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT u.id, u.nombre, u.siglas FROM vacante_universidad vu JOIN universidad u ON u.id = vu.universidad_id "
             "WHERE vu.vacante_id = :v ORDER BY u.nombre, u.id"), {"v": vacante_id}).mappings()]


def habilidades(conexion: Connection, vacante_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT h.id, h.nombre, h.tipo::text AS tipo, vh.peso::text AS peso, vh.orden, "
             "vh.nivel_requerido::text AS nivel_requerido "
             "FROM vacante_habilidad vh JOIN habilidad h ON h.id = vh.habilidad_id "
             "WHERE vh.vacante_id = :v ORDER BY vh.peso, vh.orden"), {"v": vacante_id}).mappings()]


def textos(conexion: Connection, tabla: str, vacante_id: int) -> list[str]:
    tabla = {"responsabilidades": "vacante_responsabilidad", "beneficios": "vacante_beneficio"}[tabla]   # lista fija
    return list(conexion.execute(
        text(f"SELECT texto FROM {tabla} WHERE vacante_id = :v ORDER BY orden"), {"v": vacante_id}).scalars())


def preguntas(conexion: Connection, vacante_id: int, con_privadas: bool = True) -> list[dict]:
    filas = conexion.execute(
        text("""SELECT id, orden, texto, tipo::text AS tipo, privada, obligatoria
                  FROM vacante_pregunta WHERE vacante_id = :v AND (:privadas OR NOT privada) ORDER BY orden"""),
        {"v": vacante_id, "privadas": con_privadas},
    ).mappings().all()
    lista = [dict(f, opciones=[]) for f in filas]
    if lista:
        por_id = {p["id"]: p for p in lista}
        for o in conexion.execute(
                text("SELECT id, pregunta_id, orden, texto FROM vacante_pregunta_opcion "
                     "WHERE pregunta_id = ANY(:ids) ORDER BY pregunta_id, orden"),
                {"ids": list(por_id)}).mappings():
            por_id[o["pregunta_id"]]["opciones"].append({"id": o["id"], "orden": o["orden"], "texto": o["texto"]})
    return lista


def documentos_requeridos(conexion: Connection, vacante_id: int) -> list[str]:
    """El CV siempre va primero; luego los que pide la vacante."""
    otros = list(conexion.execute(
        text("SELECT tipo::text FROM vacante_documento_requerido WHERE vacante_id = :v AND tipo <> 'cv' ORDER BY tipo"),
        {"v": vacante_id}).scalars())
    return ["cv", *otros]


def resumen(conexion: Connection, vacante_ids: list[int]) -> dict[int, dict]:
    """Los números de la vista `resumen_vacante`, calculados sólo para estas vacantes.

    La vista calcula el match de TODOS los estudiantes contra todas las vacantes
    antes de filtrar (2 s con 2,000 estudiantes y 300 vacantes). Aquí se cuentan
    las mismas cosas, y el match promedio se pide a `match_estudiante_vacante`
    filtrada antes por vacante y por estudiante (no se cambia la vista). Una prueba
    revisa que dé lo mismo que `resumen_vacante`.
    """
    if not vacante_ids:
        return {}
    filas = conexion.execute(
        text(f"""
            SELECT v.id AS vacante_id,
                   (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id AND p.interes_en IS NOT NULL) AS interesados,
                   (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id AND p.aplico_en IS NOT NULL) AS aplicaron,
                   (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id AND p.estado = 'interesado'
                       AND p.revisada_en IS NULL) AS por_revisar,
                   (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id) AS postulaciones,
                   (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id AND p.es_super_like) AS super_likes,
                   (SELECT count(*) FROM vacante_vista vv WHERE vv.vacante_id = v.id) AS visualizaciones,
                   (SELECT count(*) FROM vacante_vista vv WHERE vv.vacante_id = v.id
                       AND vv.vista_en > now() - INTERVAL '7 days') AS visualizaciones_semana,
                   round(100.0 * (SELECT count(*) FROM postulacion p WHERE p.vacante_id = v.id AND p.interes_en IS NOT NULL)
                         / NULLIF((SELECT count(DISTINCT vv.estudiante_id) FROM vacante_vista vv WHERE vv.vacante_id = v.id), 0))
                       AS tasa_interes,
                   CASE WHEN v.fecha_limite IS NOT NULL THEN GREATEST(v.fecha_limite - CURRENT_DATE, 0) END AS dias_restantes
              FROM vacante v WHERE v.id = ANY(:ids)
        """), {"ids": vacante_ids}).mappings().all()
    resultado = {f["vacante_id"]: {**{k: v for k, v in f.items() if k != "vacante_id"}, "match_promedio": None}
                 for f in filas}
    pares = conexion.execute(text("SELECT vacante_id, estudiante_id FROM postulacion WHERE vacante_id = ANY(:ids)"),
                             {"ids": vacante_ids}).all()
    if pares:
        promedios = conexion.execute(
            text("""
                SELECT m.vacante_id, round(avg(m.porcentaje_match)) AS match_promedio
                  FROM match_estudiante_vacante m
                 WHERE m.vacante_id = ANY(:ids) AND m.estudiante_id = ANY(CAST(:estudiantes AS uuid[]))
                   AND EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = m.vacante_id
                                  AND p.estudiante_id = m.estudiante_id)
                 GROUP BY m.vacante_id
            """), {"ids": sorted({p[0] for p in pares}), "estudiantes": sorted({str(p[1]) for p in pares})}).all()
        for vacante_id, promedio in promedios:
            resultado[vacante_id]["match_promedio"] = promedio
    return resultado


def ya_aplicaron(conexion: Connection, vacante_id: int) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM postulacion WHERE vacante_id = :v AND aplico_en IS NOT NULL)"),
        {"v": vacante_id}).scalar_one()


# --- Reemplazar listas (PUT) ----------------------------------------------------------

def reemplazar_ids(conexion: Connection, cual: str, vacante_id: int, ids: list[int]) -> None:
    tabla, columna = {"carreras": ("vacante_carrera", "carrera_id"),
                      "universidades": ("vacante_universidad", "universidad_id")}[cual]       # lista fija
    conexion.execute(text(f"DELETE FROM {tabla} WHERE vacante_id = :v"), {"v": vacante_id})
    if ids:
        conexion.execute(text(f"INSERT INTO {tabla} (vacante_id, {columna}) SELECT :v, unnest(CAST(:ids AS int[]))"),
                         {"v": vacante_id, "ids": ids})


def reemplazar_habilidades(conexion: Connection, vacante_id: int, habilidades_: list[dict]) -> None:
    conexion.execute(text("DELETE FROM vacante_habilidad WHERE vacante_id = :v"), {"v": vacante_id})
    orden = {"necesaria": 0, "suma_puntos": 0}
    for h in habilidades_:
        orden[h["peso"]] += 1
        conexion.execute(
            text("INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden, nivel_requerido) "
                 "VALUES (:v, :h, CAST(:p AS peso_habilidad), :o, CAST(:n AS nivel_habilidad))"),
            {"v": vacante_id, "h": h["habilidad_id"], "p": h["peso"], "o": orden[h["peso"]],
             "n": h.get("nivel_requerido") or "basico"})


def reemplazar_textos(conexion: Connection, cual: str, vacante_id: int, lista: list[str]) -> None:
    tabla = {"responsabilidades": "vacante_responsabilidad", "beneficios": "vacante_beneficio"}[cual]
    conexion.execute(text(f"DELETE FROM {tabla} WHERE vacante_id = :v"), {"v": vacante_id})
    for orden, texto in enumerate(lista, start=1):
        conexion.execute(text(f"INSERT INTO {tabla} (vacante_id, orden, texto) VALUES (:v, :o, :t)"),
                         {"v": vacante_id, "o": orden, "t": texto})


def reemplazar_preguntas(conexion: Connection, vacante_id: int, lista: list[dict]) -> None:
    conexion.execute(text("DELETE FROM vacante_pregunta WHERE vacante_id = :v"), {"v": vacante_id})
    for orden, p in enumerate(lista, start=1):
        pid = conexion.execute(
            text("INSERT INTO vacante_pregunta (vacante_id, orden, texto, tipo, privada, obligatoria) "
                 "VALUES (:v, :o, :t, CAST(:tipo AS tipo_pregunta), :privada, :obligatoria) RETURNING id"),
            {"v": vacante_id, "o": orden, "t": p["texto"], "tipo": p["tipo"], "privada": p["privada"],
             "obligatoria": p["obligatoria"]}).scalar_one()
        for n, opcion in enumerate(p["opciones"], start=1):
            conexion.execute(text("INSERT INTO vacante_pregunta_opcion (pregunta_id, orden, texto) VALUES (:p, :o, :t)"),
                             {"p": pid, "o": n, "t": opcion})


def reemplazar_documentos(conexion: Connection, vacante_id: int, tipos: list[str]) -> None:
    conexion.execute(text("DELETE FROM vacante_documento_requerido WHERE vacante_id = :v"), {"v": vacante_id})
    for tipo in sorted(set(tipos) - {"cv"}):
        conexion.execute(text("INSERT INTO vacante_documento_requerido (vacante_id, tipo) "
                              "VALUES (:v, CAST(:t AS tipo_documento))"), {"v": vacante_id, "t": tipo})


# --- Estado, duplicar y borrar -----------------------------------------------------------

def publicar(conexion: Connection, vacante_id: int) -> None:
    conexion.execute(text("UPDATE vacante SET estado = 'activa', publicada_en = now() WHERE id = :v"), {"v": vacante_id})


def poner_estado(conexion: Connection, vacante_id: int, estado: str) -> None:
    conexion.execute(
        text("""UPDATE vacante SET estado = CAST(:e AS estado_vacante),
                       cerrada_en = CASE WHEN :e = 'cerrada' THEN now() ELSE cerrada_en END
                 WHERE id = :v"""),
        {"v": vacante_id, "e": estado})


def duplicar(conexion: Connection, vacante_id: int, empresa_id: int, creada_por: UUID) -> int:
    columnas = ", ".join(Columnas)
    nueva = conexion.execute(
        text(f"""INSERT INTO vacante (empresa_id, creada_por, {columnas})
                 SELECT empresa_id, :creada_por, {columnas} FROM vacante WHERE id = :v AND empresa_id = :e
                 RETURNING id"""),
        {"v": vacante_id, "e": empresa_id, "creada_por": creada_por}).scalar_one()
    for sql in (
        "INSERT INTO vacante_carrera SELECT :n, carrera_id FROM vacante_carrera WHERE vacante_id = :v",
        "INSERT INTO vacante_universidad SELECT :n, universidad_id FROM vacante_universidad WHERE vacante_id = :v",
        "INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden, nivel_requerido) "
        "SELECT :n, habilidad_id, peso, orden, nivel_requerido FROM vacante_habilidad WHERE vacante_id = :v",
        "INSERT INTO vacante_responsabilidad (vacante_id, orden, texto) "
        "SELECT :n, orden, texto FROM vacante_responsabilidad WHERE vacante_id = :v",
        "INSERT INTO vacante_beneficio (vacante_id, orden, texto) SELECT :n, orden, texto FROM vacante_beneficio WHERE vacante_id = :v",
        "INSERT INTO vacante_documento_requerido SELECT :n, tipo FROM vacante_documento_requerido WHERE vacante_id = :v",
    ):
        conexion.execute(text(sql), {"n": nueva, "v": vacante_id})
    for p in preguntas(conexion, vacante_id):
        pid = conexion.execute(
            text("INSERT INTO vacante_pregunta (vacante_id, orden, texto, tipo, privada, obligatoria) "
                 "SELECT :n, orden, texto, tipo, privada, obligatoria FROM vacante_pregunta WHERE id = :p RETURNING id"),
            {"n": nueva, "p": p["id"]}).scalar_one()
        conexion.execute(text("INSERT INTO vacante_pregunta_opcion (pregunta_id, orden, texto) "
                              "SELECT :nuevo, orden, texto FROM vacante_pregunta_opcion WHERE pregunta_id = :p"),
                         {"nuevo": pid, "p": p["id"]})
    return nueva


def borrar(conexion: Connection, vacante_id: int, empresa_id: int) -> None:
    conexion.execute(text("DELETE FROM vacante WHERE id = :v AND empresa_id = :e AND estado = 'borrador'"),
                     {"v": vacante_id, "e": empresa_id})


# --- Mis vacantes ------------------------------------------------------------------------

def de_empresa(conexion: Connection, empresa_id: int, estado: str | None, despues_fecha: datetime | None,
               despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT {COLUMNAS_DE_VACANTE} {_DE_VACANTE}
             WHERE v.empresa_id = :e
               AND (CAST(:estado AS text) IS NULL OR v.estado = CAST(:estado AS estado_vacante))
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (v.creada_en, v.id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer)))
             ORDER BY v.creada_en DESC, v.id DESC
             LIMIT :limite_mas_uno
        """),
        {"e": empresa_id, "estado": estado, "despues_fecha": despues_fecha, "despues_id": despues_id,
         "limite_mas_uno": limite_mas_uno},
    ).mappings().all()
    return [dict(f) for f in filas]
