"""SQL del reclutador sobre estudiantes (buscar, sugeridos, perfil, CV, guardados) y del Panel.

Todo filtra por la empresa del reclutador dentro del SQL.
"""
from datetime import datetime

from sqlalchemy import Connection, text

from app.consultas.catalogos import SIN_ACENTOS, patron_de_busqueda
from app.consultas.vacantes import HOY_MX

TARJETA_DE_ESTUDIANTE = """
    es.usuario_id AS id, es.nombre_completo, es.foto_ruta, es.semestre, es.bio,
    u.id AS universidad_id, u.nombre AS universidad_nombre, u.siglas AS universidad_siglas,
    ca.id AS carrera_id, ca.nombre AS carrera_nombre, c.id AS ciudad_id, c.nombre AS ciudad_nombre,
    c.estado AS ciudad_estado, es.registro_terminado_en
"""
_DE_ESTUDIANTE = """
      FROM estudiante es
      LEFT JOIN universidad u ON u.id = es.universidad_id
      LEFT JOIN carrera ca ON ca.id = es.carrera_id
      LEFT JOIN ciudad c ON c.id = es.ciudad_id
"""
_BUSCABLE = "es.perfil_visible AND es.registro_terminado_en IS NOT NULL"


def buscar(conexion: Connection, filtros: dict, despues_fecha: datetime | None, despues_id, limite_mas_uno: int) -> list[dict]:
    """R14: sólo perfil visible y registro terminado. Los más recientes en terminar su registro primero."""
    filas = conexion.execute(
        text(f"""
            SELECT {TARJETA_DE_ESTUDIANTE} {_DE_ESTUDIANTE}
             WHERE {_BUSCABLE}
               AND (CAST(:carrera_id AS integer) IS NULL OR es.carrera_id = :carrera_id)
               AND (CAST(:universidad_id AS integer) IS NULL OR es.universidad_id = :universidad_id)
               AND (CAST(:ciudad_id AS integer) IS NULL OR es.ciudad_id = :ciudad_id)
               AND (CAST(:semestre_minimo AS integer) IS NULL OR es.semestre >= :semestre_minimo)
               AND (CAST(:habilidad_id AS integer) IS NULL OR EXISTS (
                        SELECT 1 FROM estudiante_habilidad eh WHERE eh.estudiante_id = es.usuario_id
                           AND eh.habilidad_id = :habilidad_id))
               AND (CAST(:modalidad AS text) IS NULL OR EXISTS (
                        SELECT 1 FROM estudiante_modalidad em WHERE em.estudiante_id = es.usuario_id
                           AND em.modalidad = CAST(:modalidad AS modalidad_trabajo)))
               AND (CAST(:patron AS text) IS NULL
                    OR {SIN_ACENTOS.format('es.nombre_completo')} LIKE {SIN_ACENTOS.format(':patron')})
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (es.registro_terminado_en, es.usuario_id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS uuid)))
             ORDER BY es.registro_terminado_en DESC, es.usuario_id DESC
             LIMIT :limite_mas_uno
        """),
        {**{k: v for k, v in filtros.items() if k != "buscar"}, "patron": patron_de_busqueda(filtros.get("buscar")),
         "despues_fecha": despues_fecha, "despues_id": despues_id, "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]


def sugeridos(conexion: Connection, vacante_id: int, despues_match: int | None, despues_fecha: datetime | None,
              despues_id, limite_mas_uno: int) -> list[dict]:
    """R13: perfil visible, registro terminado, sin postulación en la vacante y match de 70 o más; por match."""
    filas = conexion.execute(
        text(f"""
            WITH m AS (SELECT estudiante_id, porcentaje_match, compatibilidad
                         FROM match_estudiante_vacante WHERE vacante_id = :v)
            SELECT {TARJETA_DE_ESTUDIANTE}, m.porcentaje_match, m.compatibilidad
              {_DE_ESTUDIANTE}
              JOIN m ON m.estudiante_id = es.usuario_id
             WHERE {_BUSCABLE} AND m.porcentaje_match >= 70
               AND NOT EXISTS (SELECT 1 FROM postulacion p WHERE p.vacante_id = :v AND p.estudiante_id = es.usuario_id)
               AND (CAST(:despues_match AS integer) IS NULL
                    OR (m.porcentaje_match, es.registro_terminado_en, es.usuario_id)
                       < (CAST(:despues_match AS integer), CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS uuid)))
             ORDER BY m.porcentaje_match DESC, es.registro_terminado_en DESC, es.usuario_id DESC
             LIMIT :limite_mas_uno
        """), {"v": vacante_id, "despues_match": despues_match, "despues_fecha": despues_fecha,
               "despues_id": despues_id, "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]


def perfil_visible(conexion: Connection, estudiante_id) -> bool:
    return bool(conexion.execute(text("SELECT perfil_visible FROM estudiante WHERE usuario_id = :e"),
                                 {"e": estudiante_id}).scalar_one_or_none())


def cv_predeterminado(conexion: Connection, estudiante_id) -> dict | None:
    fila = conexion.execute(
        text("SELECT id, nombre_archivo, ruta, paginas, subido_en FROM documento "
             "WHERE estudiante_id = :e AND tipo = 'cv' AND es_predeterminado"), {"e": estudiante_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def postulaciones_en_empresa(conexion: Connection, estudiante_id, empresa_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("""SELECT p.id, p.vacante_id, v.titulo AS vacante_titulo, p.estado::text AS estado, p.es_super_like,
                       p.creada_en
                  FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                 WHERE p.estudiante_id = :est AND v.empresa_id = :e ORDER BY p.creada_en DESC, p.id DESC"""),
        {"est": estudiante_id, "e": empresa_id}).mappings()]


def aplico_en_empresa(conexion: Connection, estudiante_id, empresa_id: int, vacante_id: int | None = None) -> bool:
    """Si ya mandó su aplicación (aunque después lo hayan rechazado): a esa vacante si llega `vacante_id`;
    si no, a cualquier vacante de la empresa."""
    return conexion.execute(
        text("""SELECT EXISTS (SELECT 1 FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                                WHERE p.estudiante_id = :est AND v.empresa_id = :e AND p.aplico_en IS NOT NULL
                                  AND (CAST(:v AS integer) IS NULL OR p.vacante_id = :v))"""),
        {"est": estudiante_id, "e": empresa_id, "v": vacante_id}).scalar_one()


def anotar_vista_de_perfil(conexion: Connection, estudiante_id, empresa_id: int, reclutador_id) -> bool:
    """G5: la misma vista del mismo reclutador al mismo estudiante dentro de 1 hora no se vuelve a guardar."""
    return conexion.execute(
        text("""INSERT INTO vista_perfil (estudiante_id, empresa_id, reclutador_id)
                SELECT :est, :e, :r WHERE NOT EXISTS (
                    SELECT 1 FROM vista_perfil WHERE estudiante_id = :est AND reclutador_id = :r
                       AND vista_en > now() - INTERVAL '1 hour')"""),
        {"est": estudiante_id, "e": empresa_id, "r": reclutador_id}).rowcount == 1


def guardar(conexion: Connection, empresa_id: int, estudiante_id, reclutador_id) -> None:
    conexion.execute(text("INSERT INTO candidato_guardado (empresa_id, estudiante_id, guardado_por) VALUES (:e, :est, :r) "
                          "ON CONFLICT DO NOTHING"), {"e": empresa_id, "est": estudiante_id, "r": reclutador_id})


def quitar_guardado(conexion: Connection, empresa_id: int, estudiante_id) -> None:
    conexion.execute(text("DELETE FROM candidato_guardado WHERE empresa_id = :e AND estudiante_id = :est"),
                     {"e": empresa_id, "est": estudiante_id})


def esta_guardado(conexion: Connection, empresa_id: int, estudiante_id) -> bool:
    return conexion.execute(text("SELECT EXISTS (SELECT 1 FROM candidato_guardado WHERE empresa_id = :e "
                                 "AND estudiante_id = :est)"), {"e": empresa_id, "est": estudiante_id}).scalar_one()


def guardados(conexion: Connection, empresa_id: int, despues_fecha: datetime | None, despues_id,
              limite_mas_uno: int) -> list[dict]:
    """Los candidatos guardados por la empresa que todavía puede ver."""
    filas = conexion.execute(
        text(f"""
            SELECT {TARJETA_DE_ESTUDIANTE}, g.guardado_en, g.guardado_por {_DE_ESTUDIANTE}
              JOIN candidato_guardado g ON g.estudiante_id = es.usuario_id AND g.empresa_id = :e
             WHERE ({_BUSCABLE} OR EXISTS (SELECT 1 FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                                            WHERE p.estudiante_id = es.usuario_id AND v.empresa_id = :e))
               AND (CAST(:despues_fecha AS timestamptz) IS NULL
                    OR (g.guardado_en, es.usuario_id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS uuid)))
             ORDER BY g.guardado_en DESC, es.usuario_id DESC
             LIMIT :limite_mas_uno
        """), {"e": empresa_id, "despues_fecha": despues_fecha, "despues_id": despues_id,
               "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]


# --- Panel ---------------------------------------------------------------------------------

def resumen_empresa(conexion: Connection, empresa_id: int) -> dict:
    fila = conexion.execute(
        text("""SELECT r.candidatos_activos, r.candidatos_nuevos_semana, r.sin_revisar, r.esperan_mas_de_7_dias,
                       r.vacantes_activas, r.entrevistas_semana, r.visitas_perfil_semana, r.estudiantes_que_la_guardaron,
                       r.vistas_vacantes_semana, r.estudiantes_contratados, re.tasa_respuesta, re.dias_tipicos_respuesta
                  FROM resumen_empresa r JOIN respuesta_empresa re ON re.empresa_id = r.empresa_id
                 WHERE r.empresa_id = :e"""), {"e": empresa_id}).mappings().one()
    return dict(fila)


def esperan_mas_de_7_dias(conexion: Connection, empresa_id: int, limite: int = 60) -> list[dict]:
    """Quienes esperan a la empresa 7 días o más (Mostró interés, Aplicó o Entrevista ya hecha): los que más
    llevan primero. El Panel los agrupa por vacante con su nivel de urgencia."""
    return [dict(f) for f in conexion.execute(
        text("""SELECT p.id AS postulacion_id, p.vacante_id, v.titulo AS vacante_titulo, p.estudiante_id,
                       es.nombre_completo AS estudiante_nombre, p.es_super_like, p.interes_en,
                       p.estado::text AS estado, ep.espera_desde, ep.dias_en_espera
                  FROM espera_postulacion ep
                  JOIN postulacion p ON p.id = ep.postulacion_id
                  JOIN vacante v ON v.id = p.vacante_id
                  JOIN estudiante es ON es.usuario_id = p.estudiante_id
                 WHERE v.empresa_id = :e AND ep.dias_en_espera >= 7
                 ORDER BY ep.dias_en_espera DESC, p.es_super_like DESC, p.id LIMIT :l"""),
        {"e": empresa_id, "l": limite}).mappings()]


def entrevistas_de_la_semana(conexion: Connection, empresa_id: int) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text("""SELECT en.id, en.postulacion_id, en.inicia_en, en.duracion_min, en.modalidad::text AS modalidad,
                       en.enlace, v.id AS vacante_id, v.titulo AS vacante_titulo, es.nombre_completo AS estudiante_nombre
                  FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
                  JOIN vacante v ON v.id = p.vacante_id JOIN estudiante es ON es.usuario_id = p.estudiante_id
                 WHERE v.empresa_id = :e AND en.estado = 'agendada'
                   AND en.inicia_en >= date_trunc('week', now()) AND en.inicia_en < date_trunc('week', now()) + INTERVAL '7 days'
                 ORDER BY en.inicia_en, en.id"""), {"e": empresa_id}).mappings()]


def cierran_pronto(conexion: Connection, empresa_id: int, dias: int = 7) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text(f"""SELECT v.id, v.titulo, v.fecha_limite, v.fecha_limite - {HOY_MX} AS dias_restantes
                   FROM vacante v
                  WHERE v.empresa_id = :e AND v.estado = 'activa'
                    AND v.fecha_limite BETWEEN {HOY_MX} AND {HOY_MX} + :dias
                  ORDER BY v.fecha_limite, v.id"""), {"e": empresa_id, "dias": dias}).mappings()]
