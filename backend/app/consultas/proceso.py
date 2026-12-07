"""SQL del camino de una postulación: lo que ve el reclutador, invitar, documentos enviados,
respuestas, entrevistas, ofertas, y las listas del estudiante (Postulaciones e Inicio).

Todo filtra por el dueño dentro del SQL: el reclutador por la empresa de la vacante,
el estudiante por su id.
"""
from datetime import datetime

from sqlalchemy import Connection, text

from app.consultas.postulaciones import COLUMNAS_PARA_ESTUDIANTE
from app.consultas.vacantes import HOY_MX

COLUMNAS_PARA_RECLUTADOR = COLUMNAS_PARA_ESTUDIANTE + """,
    p.estudiante_id, p.revisada_en, p.invitado_por, p.motivo_rechazo
"""

_ESTUDIANTE_EN_LISTA = """
    es.nombre_completo AS estudiante_nombre, es.foto_ruta AS estudiante_foto_ruta, es.semestre AS estudiante_semestre,
    u.nombre AS universidad_nombre, u.siglas AS universidad_siglas, ca.nombre AS carrera_nombre
"""
_JOIN_ESTUDIANTE = """
      JOIN estudiante es ON es.usuario_id = p.estudiante_id
      LEFT JOIN universidad u ON u.id = es.universidad_id
      LEFT JOIN carrera ca ON ca.id = es.carrera_id
"""


def de_vacante(conexion: Connection, vacante_id: int, empresa_id: int, filtros: dict, orden: str,
               despues_match: int | None, despues_fecha: datetime | None, despues_id: int | None,
               limite_mas_uno: int) -> list[dict]:
    """Los candidatos de una vacante (columnas del Panel), por match o los más recientes primero."""
    if orden == "match":
        cursor = """AND (CAST(:despues_fecha AS timestamptz) IS NULL
                         OR (COALESCE(m.porcentaje_match, 0), p.creada_en, p.id)
                            < (CAST(:despues_match AS integer), CAST(:despues_fecha AS timestamptz),
                               CAST(:despues_id AS integer)))"""
        ordenar = "COALESCE(m.porcentaje_match, 0) DESC, p.creada_en DESC, p.id DESC"
    else:
        cursor = """AND (CAST(:despues_fecha AS timestamptz) IS NULL
                         OR (p.creada_en, p.id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer)))"""
        ordenar = "p.creada_en DESC, p.id DESC"
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT estudiante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE vacante_id = :v)
            SELECT {COLUMNAS_PARA_RECLUTADOR}, {_ESTUDIANTE_EN_LISTA}, ep.dias_en_espera,
                   COALESCE(m.porcentaje_match, 0) AS porcentaje_match,
                   COALESCE(m.compatibilidad, 'baja') AS compatibilidad
              FROM postulacion p
              JOIN vacante v ON v.id = p.vacante_id
              {_JOIN_ESTUDIANTE}
              LEFT JOIN m ON m.estudiante_id = p.estudiante_id
              LEFT JOIN espera_postulacion ep ON ep.postulacion_id = p.id
             WHERE p.vacante_id = :v AND v.empresa_id = :e
               AND (CAST(:estado AS text) IS NULL OR p.estado = CAST(:estado AS estado_postulacion))
               AND (CAST(:compatibilidad AS text) IS NULL OR COALESCE(m.compatibilidad, 'baja') = :compatibilidad)
               AND (CAST(:super_like AS boolean) IS NULL OR p.es_super_like = :super_like)
               {cursor}
             ORDER BY {ordenar}
             LIMIT :limite_mas_uno
        """),
        {"v": vacante_id, "e": empresa_id, **filtros, "despues_match": despues_match, "despues_fecha": despues_fecha,
         "despues_id": despues_id, "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]


def para_reclutador(conexion: Connection, postulacion_id: int, empresa_id: int) -> dict | None:
    fila = conexion.execute(
        text(f"""
            SELECT {COLUMNAS_PARA_RECLUTADOR}, {_ESTUDIANTE_EN_LISTA}, v.titulo AS vacante_titulo,
                   v.estado::text AS vacante_estado, ri.nombre_completo AS invitado_por_nombre, ep.dias_en_espera
              FROM postulacion p
              JOIN vacante v ON v.id = p.vacante_id
              {_JOIN_ESTUDIANTE}
              LEFT JOIN reclutador ri ON ri.usuario_id = p.invitado_por
              LEFT JOIN espera_postulacion ep ON ep.postulacion_id = p.id
             WHERE p.id = :p AND v.empresa_id = :e
        """), {"p": postulacion_id, "e": empresa_id}).mappings().one_or_none()
    if fila is None:
        return None
    # El match se pide con el estudiante y la vacante ya conocidos: así la vista se filtra antes (rápido).
    m = conexion.execute(
        text("SELECT porcentaje_match, compatibilidad FROM match_estudiante_vacante "
             "WHERE estudiante_id = :e AND vacante_id = :v"),
        {"e": fila["estudiante_id"], "v": fila["vacante_id"]}).mappings().one_or_none()
    return {**fila, "porcentaje_match": m["porcentaje_match"] if m else 0,
            "compatibilidad": m["compatibilidad"] if m else "baja"}


def marcar_revisada(conexion: Connection, postulacion_id: int) -> None:
    conexion.execute(text("UPDATE postulacion SET revisada_en = COALESCE(revisada_en, now()) WHERE id = :p"),
                     {"p": postulacion_id})


# --- Invitar ---------------------------------------------------------------------------

def invitar_nuevo(conexion: Connection, estudiante_id, vacante_id: int, reclutador_id, vence) -> int:
    """Invitación directa: cuenta para el cupo mensual (lo revisa la regla de la base)."""
    return conexion.execute(
        text("""INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, invitado_por, invitado_en,
                                         invitacion_vence, revisada_en)
                VALUES (:e, :v, 'empresa', 'invitado', :r, now(), :vence, now()) RETURNING id"""),
        {"e": estudiante_id, "v": vacante_id, "r": reclutador_id, "vence": vence}).scalar_one()


def estudiante_invitable(conexion: Connection, estudiante_id) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM estudiante WHERE usuario_id = :e AND perfil_visible "
             "AND registro_terminado_en IS NOT NULL)"), {"e": estudiante_id}).scalar_one()


def invitaciones_del_mes(conexion: Connection, empresa_id: int) -> dict:
    return dict(conexion.execute(
        text("""SELECT (SELECT count(*) FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                         WHERE v.empresa_id = :e AND p.origen = 'empresa'
                           AND p.invitado_en >= date_trunc('month', now())) AS usadas,
                       cupo_invitaciones_mes AS cupo
                  FROM empresa WHERE id = :e"""), {"e": empresa_id}).mappings().one())


# --- Documentos enviados -----------------------------------------------------------------

def documentos_enviados(conexion: Connection, postulacion_id: int, con_quien: bool) -> list[dict]:
    extra = ", pd.revisado_por, r.nombre_completo AS revisado_por_nombre" if con_quien else ""
    return [dict(f) for f in conexion.execute(
        text(f"""SELECT pd.tipo::text AS tipo, pd.nombre_archivo, pd.ruta,
                        pd.estado_revision::text AS estado_revision, pd.revisado_en {extra}
                   FROM postulacion_documento pd LEFT JOIN reclutador r ON r.usuario_id = pd.revisado_por
                  WHERE pd.postulacion_id = :p ORDER BY pd.tipo"""), {"p": postulacion_id}).mappings()]


def revisar_documento(conexion: Connection, postulacion_id: int, tipo: str, estado: str, reclutador_id) -> int:
    return conexion.execute(
        text("""UPDATE postulacion_documento
                   SET estado_revision = CAST(:estado AS estado_revision_documento),
                       revisado_por = CASE WHEN :estado = 'pendiente' THEN NULL ELSE CAST(:r AS uuid) END,
                       revisado_en = CASE WHEN :estado = 'pendiente' THEN NULL ELSE now() END
                 WHERE postulacion_id = :p AND tipo = CAST(:tipo AS tipo_documento)"""),
        {"p": postulacion_id, "tipo": tipo, "estado": estado, "r": str(reclutador_id)}).rowcount


def agregar_documento_enviado(conexion: Connection, postulacion_id: int, tipo: str, documento_id: int, ruta: str,
                              nombre_archivo: str) -> None:
    conexion.execute(
        text("""INSERT INTO postulacion_documento (postulacion_id, tipo, documento_id, ruta, nombre_archivo)
                VALUES (:p, CAST(:t AS tipo_documento), :d, :r, :n)"""),
        {"p": postulacion_id, "t": tipo, "d": documento_id, "r": ruta, "n": nombre_archivo})


# --- Respuestas -------------------------------------------------------------------------

def respuestas(conexion: Connection, postulacion_id: int, con_privadas: bool) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("""SELECT q.id AS pregunta_id, q.orden, q.texto AS pregunta, q.tipo::text AS tipo, q.privada,
                       r.texto, r.si_no, r.opcion_id, o.texto AS opcion
                  FROM respuesta_pregunta r
                  JOIN vacante_pregunta q ON q.id = r.pregunta_id
                  LEFT JOIN vacante_pregunta_opcion o ON o.id = r.opcion_id
                 WHERE r.postulacion_id = :p AND (:privadas OR NOT q.privada)
                 ORDER BY q.orden"""), {"p": postulacion_id, "privadas": con_privadas}).mappings()]


def guardar_respuesta(conexion: Connection, postulacion_id: int, pregunta_id: int, texto, si_no, opcion_id) -> None:
    conexion.execute(
        text("""INSERT INTO respuesta_pregunta (postulacion_id, pregunta_id, texto, si_no, opcion_id)
                VALUES (:p, :q, :t, :s, :o)
                ON CONFLICT (postulacion_id, pregunta_id)
                DO UPDATE SET texto = EXCLUDED.texto, si_no = EXCLUDED.si_no, opcion_id = EXCLUDED.opcion_id"""),
        {"p": postulacion_id, "q": pregunta_id, "t": texto, "s": si_no, "o": opcion_id})


def match_actual(conexion: Connection, estudiante_id, vacante_id: int) -> int | None:
    return conexion.execute(
        text("SELECT porcentaje_match FROM match_estudiante_vacante WHERE estudiante_id = :e AND vacante_id = :v"),
        {"e": estudiante_id, "v": vacante_id}).scalar_one_or_none()


# --- Entrevistas ---------------------------------------------------------------------------

_ENTREVISTA = """en.id, en.postulacion_id, en.enlace_agenda, en.inicia_en, en.duracion_min,
                 en.modalidad::text AS modalidad, en.enlace, en.mensaje, en.preparacion, en.estudiante_agendo_en,
                 en.estado::text AS estado, en.creada_en"""


def entrevistas(conexion: Connection, postulacion_id: int, con_quien: bool) -> list[dict]:
    extra = ", en.agendada_por, r.nombre_completo AS agendada_por_nombre" if con_quien else ""
    return [dict(f) for f in conexion.execute(
        text(f"""SELECT {_ENTREVISTA} {extra} FROM entrevista en
                   LEFT JOIN reclutador r ON r.usuario_id = en.agendada_por
                  WHERE en.postulacion_id = :p ORDER BY en.creada_en, en.id"""), {"p": postulacion_id}).mappings()]


def entrevista(conexion: Connection, entrevista_id: int, bloquear_: bool = False) -> dict | None:
    fila = conexion.execute(
        text(f"SELECT {_ENTREVISTA} FROM entrevista en WHERE en.id = :id" + (" FOR UPDATE" if bloquear_ else "")),
        {"id": entrevista_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def crear_entrevista(conexion: Connection, postulacion_id: int, reclutador_id, datos: dict) -> int:
    return conexion.execute(
        text("""INSERT INTO entrevista (postulacion_id, agendada_por, enlace_agenda, inicia_en, duracion_min, modalidad,
                                        enlace, mensaje, preparacion, estado)
                VALUES (:p, :r, :enlace_agenda, :inicia_en, :duracion_min, CAST(:modalidad AS modalidad_entrevista),
                        :enlace, :mensaje, :preparacion, CAST(CASE WHEN CAST(:inicia_en AS timestamptz) IS NULL THEN 'por_agendar'
                                           ELSE 'agendada' END AS estado_entrevista))
                RETURNING id"""),
        {"p": postulacion_id, "r": reclutador_id, **datos}).scalar_one()


def cambiar_entrevista(conexion: Connection, entrevista_id: int, cambios: dict) -> None:
    tipos = {"modalidad": "modalidad_entrevista", "estado": "estado_entrevista"}
    columnas = [c for c in ("enlace_agenda", "inicia_en", "duracion_min", "modalidad", "enlace", "mensaje", "preparacion", "estudiante_agendo_en", "estado") if c in cambios]
    if columnas:
        asignaciones = ", ".join(f"{c} = CAST(:{c} AS {tipos[c]})" if c in tipos else f"{c} = :{c}" for c in columnas)
        conexion.execute(text(f"UPDATE entrevista SET {asignaciones} WHERE id = :id"),
                         {"id": entrevista_id, **{c: cambios[c] for c in columnas}})


def mensajes_de_entrevista(conexion: Connection, empresa_id: int, limite: int = 10) -> list[dict]:
    """Los mensajes de entrevista que ya mandó la empresa (para reusarlos), del más reciente al más viejo, sin repetir."""
    return [dict(f) for f in conexion.execute(
        text("""SELECT en.mensaje, en.preparacion, max(en.creada_en) AS usado_en
                  FROM entrevista en
                  JOIN postulacion p ON p.id = en.postulacion_id
                  JOIN vacante v ON v.id = p.vacante_id
                 WHERE v.empresa_id = :e AND (en.mensaje IS NOT NULL OR en.preparacion IS NOT NULL)
                 GROUP BY en.mensaje, en.preparacion
                 ORDER BY usado_en DESC LIMIT :n"""),
        {"e": empresa_id, "n": limite}).mappings()]


def entrevista_por_agendar(conexion: Connection, postulacion_id: int, entrevista_id: int | None) -> dict | None:
    fila = conexion.execute(
        text(f"""SELECT {_ENTREVISTA} FROM entrevista en
                  WHERE en.postulacion_id = :p AND en.estado IN ('por_agendar', 'agendada')
                    AND (CAST(:id AS integer) IS NULL OR en.id = :id)
                  ORDER BY en.estado = 'por_agendar' DESC, en.creada_en DESC, en.id DESC LIMIT 1 FOR UPDATE"""),
        {"p": postulacion_id, "id": entrevista_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def hay_entrevista_vigente(conexion: Connection, postulacion_id: int) -> bool:
    return conexion.execute(
        text("SELECT EXISTS (SELECT 1 FROM entrevista WHERE postulacion_id = :p AND estado <> 'cancelada')"),
        {"p": postulacion_id}).scalar_one()


# --- Ofertas ---------------------------------------------------------------------------

_OFERTA = """o.id, o.postulacion_id, o.sueldo_mensual, o.frecuencia_pago, o.fecha_inicio, o.duracion_meses,
             o.horas_por_semana, o.modalidad::text AS modalidad, o.mensaje, o.responder_antes_de,
             o.estado::text AS estado, o.respondida_en, o.creada_en"""

COLUMNAS_DE_OFERTA = ("sueldo_mensual", "frecuencia_pago", "fecha_inicio", "duracion_meses", "horas_por_semana",
                      "modalidad", "mensaje", "responder_antes_de")


def oferta_de_postulacion(conexion: Connection, postulacion_id: int, con_quien: bool,
                          bloquear_: bool = False) -> dict | None:
    extra = ", o.creada_por" if con_quien else ""
    fila = conexion.execute(
        text(f"SELECT {_OFERTA} {extra} FROM oferta o WHERE o.postulacion_id = :p" + (" FOR UPDATE" if bloquear_ else "")),
        {"p": postulacion_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def oferta(conexion: Connection, oferta_id: int, bloquear_: bool = False) -> dict | None:
    fila = conexion.execute(
        text(f"SELECT {_OFERTA}, o.creada_por FROM oferta o WHERE o.id = :id" + (" FOR UPDATE" if bloquear_ else "")),
        {"id": oferta_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def crear_oferta(conexion: Connection, postulacion_id: int, reclutador_id, datos: dict) -> int:
    columnas = [c for c in COLUMNAS_DE_OFERTA if datos.get(c) is not None]
    valores = ", ".join("CAST(:modalidad AS modalidad_trabajo)" if c == "modalidad" else f":{c}" for c in columnas)
    return conexion.execute(
        text(f"INSERT INTO oferta (postulacion_id, creada_por, {', '.join(columnas)}) "
             f"VALUES (:p, :r, {valores}) RETURNING id"),
        {"p": postulacion_id, "r": reclutador_id, **{c: datos[c] for c in columnas}}).scalar_one()


def cambiar_oferta(conexion: Connection, oferta_id: int, cambios: dict) -> None:
    columnas = [c for c in COLUMNAS_DE_OFERTA if c in cambios]
    if columnas:
        asignaciones = ", ".join("modalidad = CAST(:modalidad AS modalidad_trabajo)" if c == "modalidad"
                                 else f"{c} = :{c}" for c in columnas)
        conexion.execute(text(f"UPDATE oferta SET {asignaciones} WHERE id = :id"),
                         {"id": oferta_id, **{c: cambios[c] for c in columnas}})


def responder_oferta(conexion: Connection, oferta_id: int, estado: str) -> None:
    conexion.execute(
        text("UPDATE oferta SET estado = CAST(:e AS estado_oferta), "
             "respondida_en = CASE WHEN :e IN ('aceptada', 'rechazada') THEN now() END WHERE id = :id"),
        {"id": oferta_id, "e": estado})


def borrar_oferta(conexion: Connection, oferta_id: int) -> None:
    conexion.execute(text("DELETE FROM oferta WHERE id = :id AND estado = 'pendiente'"), {"id": oferta_id})


# --- Del estudiante -----------------------------------------------------------------------

def del_estudiante_lista(conexion: Connection, estudiante_id, estado: str | None, despues_fecha: datetime | None,
                         despues_id: int | None, limite_mas_uno: int) -> list[dict]:
    filas = conexion.execute(
        text(f"""
            SELECT {COLUMNAS_PARA_ESTUDIANTE}, v.titulo AS vacante_titulo, v.estado::text AS vacante_estado,
                   e.id AS empresa_id, e.nombre AS empresa_nombre, e.logo_ruta AS empresa_logo_ruta
              FROM postulacion p JOIN vacante v ON v.id = p.vacante_id JOIN empresa e ON e.id = v.empresa_id
             WHERE p.estudiante_id = :est
               AND (CAST(:estado AS text) IS NULL OR p.estado = CAST(:estado AS estado_postulacion))
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (p.actualizada_en, p.id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer)))
             ORDER BY p.actualizada_en DESC, p.id DESC
             LIMIT :limite_mas_uno
        """), {"est": estudiante_id, "estado": estado, "despues_fecha": despues_fecha, "despues_id": despues_id,
               "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]


def documentos_para_aplicar(conexion: Connection, estudiante_id) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("""SELECT id, tipo::text AS tipo, nombre_archivo, ruta, paginas, es_predeterminado, subido_en
                  FROM documento WHERE estudiante_id = :e ORDER BY tipo, es_predeterminado DESC, subido_en DESC"""),
        {"e": estudiante_id}).mappings()]


def proximas_entrevistas(conexion: Connection, estudiante_id) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text(f"""SELECT {_ENTREVISTA}, v.titulo AS vacante_titulo, e.nombre AS empresa_nombre
                   FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
                   JOIN vacante v ON v.id = p.vacante_id JOIN empresa e ON e.id = v.empresa_id
                  WHERE p.estudiante_id = :est AND p.estado = 'entrevista'
                    AND (en.estado = 'por_agendar' OR (en.estado = 'agendada' AND en.inicia_en >= now()))
                  ORDER BY en.inicia_en NULLS FIRST, en.id"""), {"est": estudiante_id}).mappings()]


def pendientes_del_estudiante(conexion: Connection, estudiante_id, estado: str) -> list[dict]:
    """Invitaciones (estado invitado, sin vencer) u ofertas (estado oferta) que esperan su respuesta."""
    filas = conexion.execute(
        text(f"""SELECT {COLUMNAS_PARA_ESTUDIANTE}, v.titulo AS vacante_titulo, e.nombre AS empresa_nombre,
                        o.responder_antes_de
                   FROM postulacion p JOIN vacante v ON v.id = p.vacante_id JOIN empresa e ON e.id = v.empresa_id
                   LEFT JOIN oferta o ON o.postulacion_id = p.id AND o.estado = 'pendiente'
                  WHERE p.estudiante_id = :est AND p.estado = CAST(:estado AS estado_postulacion)
                    AND (:estado <> 'invitado' OR p.invitacion_vence IS NULL OR p.invitacion_vence >= {HOY_MX})
                  ORDER BY p.actualizada_en DESC, p.id DESC"""),
        {"est": estudiante_id, "estado": estado}).mappings().all()
    return [dict(f) for f in filas]
