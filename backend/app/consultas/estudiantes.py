"""SQL del estudiante: registro, perfil, listas del perfil y documentos.

Todo filtra por el id del estudiante dentro del SQL.
"""
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

from app.modelos.estudiante import LISTAS_DEL_PERFIL, ColumnasDePerfil


def existe(conexion: Connection, usuario_id: UUID) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM estudiante WHERE usuario_id = :id)"), {"id": usuario_id}
    ).scalar_one()


def crear(conexion: Connection, usuario_id: UUID, nombre_completo: str) -> None:
    conexion.execute(text("INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en) "
                          "VALUES (:id, 'estudiante', true, now())"), {"id": usuario_id})
    conexion.execute(text("INSERT INTO estudiante (usuario_id, nombre_completo) VALUES (:id, :n)"),
                     {"id": usuario_id, "n": nombre_completo})


def bloquear(conexion: Connection, estudiante_id: UUID) -> RowMapping | None:
    return conexion.execute(
        text("SELECT * FROM estudiante WHERE usuario_id = :id FOR UPDATE"), {"id": estudiante_id}
    ).mappings().one_or_none()


def perfil(conexion: Connection, estudiante_id: UUID) -> RowMapping | None:
    return conexion.execute(
        text("""
            SELECT e.usuario_id AS id, e.nombre_completo, e.foto_ruta, e.portada_ruta,
                   e.ciudad_id, c.nombre AS ciudad_nombre, c.estado AS ciudad_estado,
                   e.universidad_id, u.nombre AS universidad_nombre, u.siglas AS universidad_siglas,
                   e.carrera_id, ca.nombre AS carrera_nombre, e.semestre, e.promedio, e.fecha_graduacion,
                   e.bio, e.sobre_mi, e.linkedin_url, e.github_url, e.portafolio_url, e.horas_por_semana,
                   e.disponible_desde, e.sueldo_minimo_deseado, e.ignora_sueldo_no_divulgado, e.perfil_visible, e.registro_terminado_en
              FROM estudiante e
              LEFT JOIN ciudad c ON c.id = e.ciudad_id
              LEFT JOIN universidad u ON u.id = e.universidad_id
              LEFT JOIN carrera ca ON ca.id = e.carrera_id
             WHERE e.usuario_id = :id
        """),
        {"id": estudiante_id},
    ).mappings().one_or_none()


def cambiar(conexion: Connection, estudiante_id: UUID, cambios: dict) -> None:
    columnas = [c for c in ColumnasDePerfil if c in cambios]       # lista fija
    if not columnas:
        return
    conexion.execute(
        text(f"UPDATE estudiante SET {', '.join(f'{c} = :{c}' for c in columnas)} WHERE usuario_id = :id"),
        {**{c: cambios[c] for c in columnas}, "id": estudiante_id},
    )


def terminar_registro(conexion: Connection, estudiante_id: UUID) -> None:
    conexion.execute(text("UPDATE estudiante SET registro_terminado_en = COALESCE(registro_terminado_en, now()) "
                          "WHERE usuario_id = :id"), {"id": estudiante_id})


def poner_imagen(conexion: Connection, estudiante_id: UUID, cual: str, ruta: str) -> None:
    columna = {"foto": "foto_ruta", "portada": "portada_ruta"}[cual]           # lista fija
    conexion.execute(text(f"UPDATE estudiante SET {columna} = :r WHERE usuario_id = :id"),
                     {"r": ruta, "id": estudiante_id})


# --- Listas del perfil que se reemplazan completas (PUT) ----------------------------

def areas_interes(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT a.id, a.nombre FROM estudiante_area_interes ea JOIN area_interes a ON a.id = ea.area_interes_id "
             "WHERE ea.estudiante_id = :e ORDER BY a.nombre"), {"e": estudiante_id}).mappings()]


def tipos_puesto(conexion: Connection, estudiante_id: UUID) -> list[str]:
    return list(conexion.execute(text("SELECT tipo::text FROM estudiante_tipo_puesto WHERE estudiante_id = :e "
                                      "ORDER BY tipo"), {"e": estudiante_id}).scalars())


def modalidades(conexion: Connection, estudiante_id: UUID) -> list[str]:
    return list(conexion.execute(text("SELECT modalidad::text FROM estudiante_modalidad WHERE estudiante_id = :e "
                                      "ORDER BY modalidad"), {"e": estudiante_id}).scalars())


def preferencias_activas(conexion: Connection, estudiante_id: UUID) -> set[str]:
    """Las preferencias del match que el estudiante llenó en su perfil (las mismas que la vista llama activas)."""
    fila = conexion.execute(text(
        """SELECT EXISTS (SELECT 1 FROM estudiante_area_interes WHERE estudiante_id = e.usuario_id) AS area_interes,
                  EXISTS (SELECT 1 FROM estudiante_tipo_puesto WHERE estudiante_id = e.usuario_id) AS tipo_puesto,
                  EXISTS (SELECT 1 FROM estudiante_modalidad WHERE estudiante_id = e.usuario_id) AS modalidad,
                  EXISTS (SELECT 1 FROM estudiante_ciudad_deseada WHERE estudiante_id = e.usuario_id) AS ciudad,
                  e.sueldo_minimo_deseado IS NOT NULL AS sueldo,
                  e.disponible_desde IS NOT NULL OR e.horas_por_semana IS NOT NULL AS disponibilidad
             FROM estudiante e WHERE e.usuario_id = :e"""), {"e": estudiante_id}).mappings().one_or_none()
    return {k for k, activa in (fila or {}).items() if activa}


def prioridades(conexion: Connection, estudiante_id: UUID) -> list[str]:
    """Sus preferencias para el match en orden de importancia (versión 10), sólo las que siguen llenas en su
    perfil (si quitó una, deja de salir y las demás suben). Vacía = todas pesan igual."""
    activas = preferencias_activas(conexion, estudiante_id)
    return [p for p in conexion.execute(text("SELECT preferencia::text FROM estudiante_prioridad WHERE estudiante_id = :e "
                                             "ORDER BY posicion"), {"e": estudiante_id}).scalars() if p in activas]


def ciudades_deseadas(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT c.id, c.nombre, c.estado FROM estudiante_ciudad_deseada ec JOIN ciudad c ON c.id = ec.ciudad_id "
             "WHERE ec.estudiante_id = :e ORDER BY c.nombre"), {"e": estudiante_id}).mappings()]


def habilidades(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT h.id, h.nombre, h.tipo::text AS tipo, h.aprobada, eh.nivel::text AS nivel "
             "FROM estudiante_habilidad eh JOIN habilidad h ON h.id = eh.habilidad_id "
             "WHERE eh.estudiante_id = :e ORDER BY eh.nivel, h.nombre"), {"e": estudiante_id}).mappings()]


def idiomas(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("SELECT i.id, i.nombre, ei.nivel::text AS nivel, ei.certificacion "
             "FROM estudiante_idioma ei JOIN idioma i ON i.id = ei.idioma_id "
             "WHERE ei.estudiante_id = :e ORDER BY ei.nivel = 'nativo' DESC, i.nombre"), {"e": estudiante_id}).mappings()]


def cuantos_existen(conexion: Connection, tabla: str, ids: list[int]) -> int:
    tabla = {"area_interes": "area_interes", "ciudad": "ciudad", "idioma": "idioma"}[tabla]   # lista fija
    return conexion.execute(text(f"SELECT count(*) FROM {tabla} WHERE id = ANY(:ids)"), {"ids": ids}).scalar_one()


def reemplazar(conexion: Connection, cual: str, estudiante_id: UUID, filas: list[dict]) -> None:
    """Reemplaza una lista del perfil. Tablas y columnas de una lista fija."""
    tabla, columnas, tipos = {
        "areas-interes": ("estudiante_area_interes", ("area_interes_id",), {}),
        "tipos-puesto": ("estudiante_tipo_puesto", ("tipo",), {"tipo": "tipo_puesto"}),
        "modalidades": ("estudiante_modalidad", ("modalidad",), {"modalidad": "modalidad_trabajo"}),
        "ciudades-deseadas": ("estudiante_ciudad_deseada", ("ciudad_id",), {}),
        "habilidades": ("estudiante_habilidad", ("habilidad_id", "nivel"), {"nivel": "nivel_habilidad"}),
        "idiomas": ("estudiante_idioma", ("idioma_id", "nivel", "certificacion"), {"nivel": "nivel_idioma"}),
        "prioridades": ("estudiante_prioridad", ("preferencia", "posicion"), {"preferencia": "preferencia_estudiante"}),
    }[cual]
    conexion.execute(text(f"DELETE FROM {tabla} WHERE estudiante_id = :e"), {"e": estudiante_id})
    valores = ", ".join(f"CAST(:{c} AS {tipos[c]})" if c in tipos else f":{c}" for c in columnas)
    for fila in filas:
        conexion.execute(text(f"INSERT INTO {tabla} (estudiante_id, {', '.join(columnas)}) VALUES (:e, {valores})"),
                         {"e": estudiante_id, **{c: fila[c] for c in columnas}})


# --- Experiencias, actividades y proyectos -----------------------------------------

def lista(conexion: Connection, cual: str, estudiante_id: UUID) -> list[dict]:
    tabla, columnas, _, _, orden, _ = LISTAS_DEL_PERFIL[cual]
    extra = ", imagen_ruta" if cual == "proyectos" else ""
    return [dict(f) for f in conexion.execute(
        text(f"SELECT id, {', '.join(columnas)}{extra} FROM {tabla} WHERE estudiante_id = :e ORDER BY {orden}"),
        {"e": estudiante_id}).mappings()]


def uno(conexion: Connection, cual: str, estudiante_id: UUID, id_: int, bloquear_: bool = False) -> dict | None:
    tabla, columnas, _, _, _, _ = LISTAS_DEL_PERFIL[cual]
    extra = ", imagen_ruta" if cual == "proyectos" else ""
    fila = conexion.execute(
        text(f"SELECT id, {', '.join(columnas)}{extra} FROM {tabla} WHERE id = :id AND estudiante_id = :e"
             + (" FOR UPDATE" if bloquear_ else "")),
        {"id": id_, "e": estudiante_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def agregar(conexion: Connection, cual: str, estudiante_id: UUID, datos: dict) -> int:
    tabla, columnas, _, _, _, _ = LISTAS_DEL_PERFIL[cual]
    usadas = [c for c in columnas if c in datos]
    return conexion.execute(
        text(f"INSERT INTO {tabla} (estudiante_id, {', '.join(usadas)}) "
             f"VALUES (:e, {', '.join(':' + c for c in usadas)}) RETURNING id"),
        {"e": estudiante_id, **{c: datos[c] for c in usadas}}).scalar_one()


def cambiar_de_lista(conexion: Connection, cual: str, estudiante_id: UUID, id_: int, cambios: dict) -> None:
    tabla, columnas, _, _, _, _ = LISTAS_DEL_PERFIL[cual]
    usadas = [c for c in columnas if c in cambios]
    if usadas:
        conexion.execute(
            text(f"UPDATE {tabla} SET {', '.join(f'{c} = :{c}' for c in usadas)} WHERE id = :id AND estudiante_id = :e"),
            {"id": id_, "e": estudiante_id, **{c: cambios[c] for c in usadas}})


def borrar_de_lista(conexion: Connection, cual: str, estudiante_id: UUID, id_: int) -> None:
    tabla = LISTAS_DEL_PERFIL[cual][0]
    conexion.execute(text(f"DELETE FROM {tabla} WHERE id = :id AND estudiante_id = :e"), {"id": id_, "e": estudiante_id})


def poner_imagen_de_proyecto(conexion: Connection, estudiante_id: UUID, proyecto_id: int, ruta: str) -> None:
    conexion.execute(text("UPDATE proyecto SET imagen_ruta = :r WHERE id = :id AND estudiante_id = :e"),
                     {"r": ruta, "id": proyecto_id, "e": estudiante_id})


# --- Números del perfil -------------------------------------------------------------

def perfil_completo(conexion: Connection, estudiante_id: UUID) -> int:
    return conexion.execute(text("SELECT porcentaje FROM perfil_completo WHERE estudiante_id = :e"),
                            {"e": estudiante_id}).scalar_one()


def resumen(conexion: Connection, estudiante_id: UUID) -> dict:
    fila = conexion.execute(
        text("""SELECT vistas_semana, empresas_semana, postulaciones_activas, entrevistas, vacantes_guardadas,
                       prioridades_disponibles, horas_tipicas_respuesta
                  FROM resumen_estudiante WHERE estudiante_id = :e"""), {"e": estudiante_id}).mappings().one()
    return {**dict(fila), "vistas_por_dia": vistas_por_dia(conexion, estudiante_id)}


def vistas_por_dia(conexion: Connection, estudiante_id: UUID) -> list[int]:
    """Vistas al perfil de los últimos 7 días (hora de la Ciudad de México), del más viejo a hoy."""
    return list(conexion.execute(
        text("""SELECT count(vp.id) FROM generate_series(
                         (now() AT TIME ZONE 'America/Mexico_City')::date - 6,
                         (now() AT TIME ZONE 'America/Mexico_City')::date, INTERVAL '1 day') AS d
                  LEFT JOIN vista_perfil vp ON vp.estudiante_id = :e
                       AND (vp.vista_en AT TIME ZONE 'America/Mexico_City')::date = d::date
                 GROUP BY d ORDER BY d"""), {"e": estudiante_id}).scalars())


# --- Documentos ------------------------------------------------------------------------

_DOCUMENTO = "id, tipo::text AS tipo, nombre_archivo, tamano_bytes, paginas, es_predeterminado, subido_en"


def documentos(conexion: Connection, estudiante_id: UUID) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text(f"SELECT {_DOCUMENTO} FROM documento WHERE estudiante_id = :e ORDER BY tipo, subido_en DESC, id DESC"),
        {"e": estudiante_id}).mappings()]


def documento(conexion: Connection, estudiante_id: UUID, documento_id: int, bloquear_: bool = False) -> dict | None:
    fila = conexion.execute(
        text(f"SELECT {_DOCUMENTO}, ruta FROM documento WHERE id = :id AND estudiante_id = :e"
             + (" FOR UPDATE" if bloquear_ else "")),
        {"id": documento_id, "e": estudiante_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def tiene_cv(conexion: Connection, estudiante_id: UUID) -> bool:
    return conexion.execute(text("SELECT EXISTS (SELECT 1 FROM documento WHERE estudiante_id = :e AND tipo = 'cv')"),
                            {"e": estudiante_id}).scalar_one()


def agregar_documento(conexion: Connection, estudiante_id: UUID, tipo: str, nombre_archivo: str, ruta: str,
                      tamano: int, paginas: int | None, predeterminado: bool) -> int:
    return conexion.execute(
        text("""INSERT INTO documento (estudiante_id, tipo, nombre_archivo, ruta, tamano_bytes, paginas, es_predeterminado)
                VALUES (:e, CAST(:t AS tipo_documento), :n, :r, :tam, :p, :pred) RETURNING id"""),
        {"e": estudiante_id, "t": tipo, "n": nombre_archivo, "r": ruta, "tam": tamano, "p": paginas,
         "pred": predeterminado}).scalar_one()


def hacer_predeterminado(conexion: Connection, estudiante_id: UUID, documento_id: int) -> None:
    conexion.execute(text("UPDATE documento SET es_predeterminado = false WHERE estudiante_id = :e AND tipo = 'cv' "
                          "AND es_predeterminado"), {"e": estudiante_id})
    conexion.execute(text("UPDATE documento SET es_predeterminado = true WHERE id = :id AND estudiante_id = :e"),
                     {"id": documento_id, "e": estudiante_id})


def borrar_documento(conexion: Connection, estudiante_id: UUID, documento_id: int) -> None:
    conexion.execute(text("DELETE FROM documento WHERE id = :id AND estudiante_id = :e"),
                     {"id": documento_id, "e": estudiante_id})


def predeterminar_el_mas_reciente(conexion: Connection, estudiante_id: UUID) -> None:
    """E7: si borró el CV predeterminado, el CV más reciente que quede pasa a serlo."""
    conexion.execute(
        text("""UPDATE documento SET es_predeterminado = true
                 WHERE id = (SELECT id FROM documento WHERE estudiante_id = :e AND tipo = 'cv'
                              ORDER BY subido_en DESC, id DESC LIMIT 1)
                   AND NOT EXISTS (SELECT 1 FROM documento WHERE estudiante_id = :e AND tipo = 'cv' AND es_predeterminado)"""),
        {"e": estudiante_id})


def registro_terminado(conexion: Connection, estudiante_id: UUID) -> bool:
    return conexion.execute(
        text("SELECT registro_terminado_en IS NOT NULL FROM estudiante WHERE usuario_id = :e"), {"e": estudiante_id}
    ).scalar_one()
