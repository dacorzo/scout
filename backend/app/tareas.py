"""Tareas automáticas: ofertas vencidas, candidatos sin respuesta en 30 días, recordatorios y resúmenes.

- Cada tarea es repetible: si corre dos veces, no duplica nada (revisa si ya hay
  una notificación igual ese día, con la fecha de la Ciudad de México, G9).
- Corren todas juntas en una transacción, con un candado de la base
  (`pg_try_advisory_xact_lock`): si otro backend ya las está corriendo, ésta no
  hace nada. El candado se suelta solo al terminar la transacción.
- Las resumidas por hora (8:00, 9:00, lunes 9:00) corren a partir de esa hora:
  si el backend arranca a las 10, igual salen ese día, una sola vez.
- Dentro del backend: cada hora si TAREAS_AUTOMATICAS=true (`iniciar_en_segundo_plano`).
  A mano: `python -m scripts.tareas`.
- `ahora` se puede pasar (las pruebas mueven la hora); si no, es la de la base.
"""
import threading
from datetime import datetime

from sqlalchemy import Connection, text

from app import estados
from app.registro import registro

CANDADO_DE_TAREAS = 727_100_001          # una llave fija para pg_try_advisory_xact_lock
ZONA = "America/Mexico_City"
MENSAJE_OFERTA_VENCIDA = "La oferta venció."


def _cuando(conexion: Connection, ahora: datetime | None) -> dict:
    return dict(conexion.execute(
        text(f"""SELECT a AS ahora, (a AT TIME ZONE '{ZONA}')::date AS hoy,
                        EXTRACT(HOUR FROM a AT TIME ZONE '{ZONA}')::int AS hora,
                        EXTRACT(ISODOW FROM a AT TIME ZONE '{ZONA}')::int AS dia_semana
                   FROM (SELECT COALESCE(CAST(:ahora AS timestamptz), now()) AS a) x"""),
        {"ahora": ahora}).mappings().one())


def _avisar(conexion: Connection, c: dict, consulta: str, parametros: dict | None = None) -> int:
    """Inserta las notificaciones que da `consulta` (usuario_id, tipo, titulo, cuerpo, vacante_id, entrevista_id),
    salvo las que ya existen ese día para el mismo usuario, tipo, vacante y entrevista."""
    return conexion.execute(
        text(f"""
            INSERT INTO notificacion (usuario_id, tipo, titulo, cuerpo, vacante_id, entrevista_id, creada_en)
            SELECT n.usuario_id, CAST(n.tipo AS tipo_notificacion), n.titulo, n.cuerpo, n.vacante_id, n.entrevista_id,
                   :ahora
              FROM ({consulta}) n
             WHERE NOT EXISTS (
                   SELECT 1 FROM notificacion x
                    WHERE x.usuario_id = n.usuario_id AND x.tipo = CAST(n.tipo AS tipo_notificacion)
                      AND x.vacante_id IS NOT DISTINCT FROM n.vacante_id
                      AND x.entrevista_id IS NOT DISTINCT FROM n.entrevista_id
                      AND (x.creada_en AT TIME ZONE '{ZONA}')::date = :hoy)
        """),
        {"ahora": c["ahora"], "hoy": c["hoy"], **(parametros or {})}).rowcount


# --- Las tareas ---------------------------------------------------------------------------

# La fecha límite ya no cierra la vacante (versión 8): sólo deja de recibir interesados e invitaciones nuevas
# (Descubrir ya no la muestra), y quien está en proceso sigue hasta que la empresa la cierre.

MENSAJE_SIN_RESPUESTA = ("{empresa} no movió tu postulación a «{vacante}» en 30 días, así que la cerramos para que no "
                         "te quedes esperando. No es un no: es que se tardaron. ¡Sigue buscando, hay más vacantes para ti!")


def cerrar_sin_respuesta(conexion: Connection, c: dict) -> int:
    """Quien lleva 30 días esperando a la empresa (espera_de_postulaciones) se cierra con un mensaje amable;
    sus entrevistas pendientes se cancelan y le llega `rechazo`. No cuenta como respuesta de la empresa."""
    filas = list(conexion.execute(
        text("""SELECT p.id, p.estudiante_id, p.vacante_id, v.titulo AS vacante_titulo, e.nombre AS empresa_nombre
                  FROM espera_de_postulaciones(CAST(:ahora AS timestamptz)) ep
                  JOIN postulacion p ON p.id = ep.postulacion_id
                  JOIN vacante v ON v.id = p.vacante_id
                  JOIN empresa e ON e.id = v.empresa_id
                 WHERE ep.dias_en_espera >= :dias
                 ORDER BY p.id
                   FOR UPDATE OF p"""),
        {"ahora": c["ahora"], "dias": estados.DIAS_PARA_CERRAR_SIN_RESPUESTA}).mappings())
    for f in filas:
        mensaje = MENSAJE_SIN_RESPUESTA.format(empresa=f["empresa_nombre"], vacante=f["vacante_titulo"])
        conexion.execute(
            text("""UPDATE postulacion SET estado = 'cerrado', cierre = 'sin_respuesta', mensaje_rechazo = :m
                     WHERE id = :p"""), {"p": f["id"], "m": mensaje[:500]})
        conexion.execute(text("UPDATE entrevista SET estado = 'cancelada' WHERE postulacion_id = :p "
                              "AND estado IN ('por_agendar', 'agendada')"), {"p": f["id"]})
        conexion.execute(
            text("""INSERT INTO notificacion (usuario_id, tipo, titulo, cuerpo, vacante_id, postulacion_id, creada_en)
                    VALUES (:u, 'rechazo', :t, :m, :v, :p, :ahora)"""),
            {"u": f["estudiante_id"], "t": f"Actualización de {f['empresa_nombre']}"[:200], "m": mensaje[:500],
             "v": f["vacante_id"], "p": f["id"], "ahora": c["ahora"]})
    return len(filas)


def resumen_de_espera(conexion: Connection, c: dict) -> int:
    """Lunes, 9:00: a cada reclutador, un solo aviso con los candidatos que esperan 7 días o más, por vacante,
    con cuántos son urgentes (14+) o están por cerrarse (21+). En vez de un aviso por candidato."""
    if c["dia_semana"] != 1 or c["hora"] < 9:
        return 0
    return _avisar(conexion, c, """
        WITH por_vacante AS (
            SELECT v.empresa_id, v.titulo, count(*) AS n,
                   count(*) FILTER (WHERE ep.dias_en_espera >= 14) AS urgentes,
                   count(*) FILTER (WHERE ep.dias_en_espera >= 21) AS por_cerrar,
                   max(ep.dias_en_espera) AS mas_largo
              FROM espera_de_postulaciones(CAST(:ahora AS timestamptz)) ep
              JOIN vacante v ON v.id = ep.vacante_id
             WHERE ep.dias_en_espera >= 7
             GROUP BY v.empresa_id, v.id, v.titulo
        ), por_empresa AS (
            SELECT empresa_id, sum(n) AS n, sum(por_cerrar) AS por_cerrar,
                   string_agg(titulo || ': ' || n
                              || CASE WHEN por_cerrar > 0 THEN ' (' || por_cerrar || ' por cerrarse)'
                                      WHEN urgentes > 0 THEN ' (' || urgentes || ' urgentes)' ELSE '' END,
                              ' · ' ORDER BY mas_largo DESC) AS detalle
              FROM por_vacante GROUP BY empresa_id
        )
        SELECT r.usuario_id, 'candidatos_en_espera' AS tipo,
               CASE WHEN pe.n = 1 THEN '1 candidato espera tu respuesta'
                    ELSE pe.n || ' candidatos esperan tu respuesta' END AS titulo,
               left(pe.detalle || CASE WHEN pe.por_cerrar > 0
                                       THEN '. Si no los mueves, se cierran solos a los 30 días.' ELSE '' END, 500) AS cuerpo,
               NULL::int AS vacante_id, NULL::int AS entrevista_id
          FROM por_empresa pe JOIN reclutador r ON r.empresa_id = pe.empresa_id""")


def vencer_ofertas(conexion: Connection, c: dict) -> int:
    """Las pendientes con `responder_antes_de` anterior a hoy: oferta `vencida` y postulación `declinado`."""
    vencidas = list(conexion.execute(
        text("UPDATE oferta SET estado = 'vencida' WHERE estado = 'pendiente' AND responder_antes_de < :hoy "
             "RETURNING postulacion_id"), {"hoy": c["hoy"]}).scalars())
    if vencidas:
        conexion.execute(text("SELECT set_config('scout.mensaje_historial', :m, true)"), {"m": MENSAJE_OFERTA_VENCIDA})
        conexion.execute(text("UPDATE postulacion SET estado = 'declinado' WHERE id = ANY(:ids) AND estado = 'oferta'"),
                         {"ids": vencidas})
        conexion.execute(text("SELECT set_config('scout.mensaje_historial', '', true)"))
    return len(vencidas)


def entrevistas_de_hoy(conexion: Connection, c: dict) -> int:
    """Diario, 8:00: a los reclutadores, cada entrevista agendada para hoy."""
    if c["hora"] < 8:
        return 0
    return _avisar(conexion, c, f"""
        SELECT r.usuario_id, 'entrevista_hoy' AS tipo, 'Hoy entrevistas a ' || es.nombre_completo AS titulo,
               v.titulo || ' · ' || to_char(en.inicia_en AT TIME ZONE '{ZONA}', 'HH24:MI') AS cuerpo,
               v.id AS vacante_id, en.id AS entrevista_id
          FROM entrevista en JOIN postulacion p ON p.id = en.postulacion_id
          JOIN vacante v ON v.id = p.vacante_id JOIN estudiante es ON es.usuario_id = p.estudiante_id
          JOIN reclutador r ON r.empresa_id = v.empresa_id
         WHERE en.estado = 'agendada' AND (en.inicia_en AT TIME ZONE '{ZONA}')::date = :hoy""")


def nuevos_interesados(conexion: Connection, c: dict) -> int:
    """Diario, 9:00: a los reclutadores, cuántos corazones nuevos tuvo ayer cada vacante."""
    if c["hora"] < 9:
        return 0
    return _avisar(conexion, c, f"""
        SELECT r.usuario_id, 'nuevos_interesados' AS tipo,
               CASE WHEN n.cuantos = 1 THEN '1 estudiante mostró interés ayer'
                    ELSE n.cuantos || ' estudiantes mostraron interés ayer' END AS titulo,
               v.titulo AS cuerpo, v.id AS vacante_id, NULL::int AS entrevista_id
          FROM (SELECT p.vacante_id, count(*) AS cuantos FROM postulacion p
                 WHERE p.interes_en IS NOT NULL AND (p.interes_en AT TIME ZONE '{ZONA}')::date = :hoy - 1
                 GROUP BY p.vacante_id) n
          JOIN vacante v ON v.id = n.vacante_id JOIN reclutador r ON r.empresa_id = v.empresa_id""")


def cierran_pronto(conexion: Connection, c: dict) -> int:
    """Diario, 9:00: a los reclutadores, las vacantes activas cuya fecha límite es en 3 días."""
    if c["hora"] < 9:
        return 0
    return _avisar(conexion, c, """
        SELECT r.usuario_id, 'cierra_pronto' AS tipo, v.titulo || ' deja de recibir aplicaciones en 3 días' AS titulo,
               'Fecha límite: ' || to_char(v.fecha_limite, 'YYYY-MM-DD')
                   || '. Quienes ya están en proceso siguen hasta que cierres la vacante.' AS cuerpo, v.id AS vacante_id,
               NULL::int AS entrevista_id
          FROM vacante v JOIN reclutador r ON r.empresa_id = v.empresa_id
         WHERE v.estado = 'activa' AND v.fecha_limite = :hoy + 3""")


def vistas_al_perfil(conexion: Connection, c: dict) -> int:
    """Lunes, 9:00: al estudiante, cuántas empresas vieron su perfil la semana pasada (si fue al menos una)."""
    if c["dia_semana"] != 1 or c["hora"] < 9:
        return 0
    return _avisar(conexion, c, f"""
        SELECT vp.estudiante_id AS usuario_id, 'vistas_al_perfil' AS tipo,
               CASE WHEN count(DISTINCT vp.empresa_id) = 1 THEN '1 empresa vio tu perfil la semana pasada'
                    ELSE count(DISTINCT vp.empresa_id) || ' empresas vieron tu perfil la semana pasada' END AS titulo,
               NULL::text AS cuerpo, NULL::int AS vacante_id, NULL::int AS entrevista_id
          FROM vista_perfil vp
         WHERE (vp.vista_en AT TIME ZONE '{ZONA}')::date BETWEEN :hoy - 7 AND :hoy - 1
         GROUP BY vp.estudiante_id""")


def recordatorio_de_borradores(conexion: Connection, c: dict) -> int:
    """A quien lo creó, una sola vez: el borrador sigue sin publicar 3 días después."""
    return conexion.execute(
        text("""
            INSERT INTO notificacion (usuario_id, tipo, titulo, cuerpo, vacante_id, creada_en)
            SELECT v.creada_por, 'recordatorio_borrador', 'Tienes un borrador sin publicar', v.titulo, v.id, :ahora
              FROM vacante v
             WHERE v.estado = 'borrador' AND v.creada_por IS NOT NULL AND v.creada_en <= CAST(:ahora AS timestamptz) - INTERVAL '3 days'
               AND NOT EXISTS (SELECT 1 FROM notificacion x WHERE x.vacante_id = v.id AND x.usuario_id = v.creada_por
                                  AND x.tipo = 'recordatorio_borrador')
        """), {"ahora": c["ahora"]}).rowcount


TAREAS = (
    ("ofertas_vencidas", vencer_ofertas),
    ("cerradas_sin_respuesta", cerrar_sin_respuesta),
    ("resumen_de_espera", resumen_de_espera),
    ("entrevista_hoy", entrevistas_de_hoy),
    ("nuevos_interesados", nuevos_interesados),
    ("cierra_pronto", cierran_pronto),
    ("vistas_al_perfil", vistas_al_perfil),
    ("recordatorio_borrador", recordatorio_de_borradores),
)


def correr_tareas(conexion: Connection, ahora: datetime | None = None, ia=None) -> dict | None:
    """Corre todas las tareas en la transacción de `conexion`. Si otro ya las corre (candado), devuelve None.

    `ia` (app.ia.IA): si se pasa, también `unir_catalogos` (une con IA lo escrito distinto en habilidades y
    carreras). Va en su propio punto de guardado: si falla, las demás tareas no se pierden."""
    if not conexion.execute(text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": CANDADO_DE_TAREAS}).scalar_one():
        return None
    conexion.execute(text("SELECT set_config('scout.usuario_id', '', true)"))       # lo hace el sistema, no un usuario
    c = _cuando(conexion, ahora)
    resultado = {nombre: tarea(conexion, c) for nombre, tarea in TAREAS}
    if ia is not None:
        from app.ia import unir_catalogos
        try:
            with conexion.begin_nested():
                resultado["unir_catalogos"] = unir_catalogos(conexion, ia, c["ahora"])["uniones"]
        except Exception:
            registro.exception("tareas: unir_catalogos falló; se vuelve a intentar en la próxima vuelta")
            resultado["unir_catalogos"] = 0
    return resultado


def correr_con_motor(motor, ia=None) -> dict | None:
    """Una corrida completa con su propia conexión y transacción (la usan el script y el hilo del backend)."""
    with motor.connect() as conexion:
        with conexion.begin():
            return correr_tareas(conexion, ia=ia)


class TareasEnSegundoPlano:
    """Cada hora, en un hilo aparte, mientras el backend esté prendido (TAREAS_AUTOMATICAS=true)."""

    def __init__(self, motor, cada_segundos: float = 3600, primera_en: float = 60, ia=None):
        self.motor = motor
        self.ia = ia
        self.cada = cada_segundos
        self.primera_en = primera_en
        self._alto = threading.Event()
        self._hilo = threading.Thread(target=self._vuelta, name="tareas-scout", daemon=True)

    def iniciar(self) -> None:
        self._hilo.start()

    def detener(self) -> None:
        self._alto.set()

    def _vuelta(self) -> None:
        espera = self.primera_en
        while not self._alto.wait(espera):
            try:
                resultado = correr_con_motor(self.motor, self.ia) if self.ia else correr_con_motor(self.motor)
                if resultado is None:
                    registro.info("tareas: otro backend ya las está corriendo")
                else:
                    registro.info("tareas: %s", " ".join(f"{k}={v}" for k, v in resultado.items()))
            except Exception:
                registro.exception("tareas: fallaron; se vuelve a intentar en la próxima vuelta")
            espera = self.cada
