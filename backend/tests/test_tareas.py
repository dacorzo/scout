"""Etapa 7: tareas automáticas y notificaciones programadas (moviendo la hora, sin esperar)."""
import threading
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import text

from app import tareas
from conftest import ADMIN_A, MIEMBRO_A, RECLUTADOR_B, con_sesion, estudiante_nuevo, vacante_publicada
from test_postulaciones import Escenario

MX = timezone(timedelta(hours=-6))         # la Ciudad de México ya no cambia de horario


def _a_las(dia: date, hora: int, minuto: int = 0) -> datetime:
    return datetime.combine(dia, time(hora, minuto), tzinfo=MX)


def _proximo_lunes(desde: date) -> date:
    return desde + timedelta(days=(7 - desde.weekday()) % 7 or 7)


def _avisos(conexion, tipo):
    return sorted((f[0], f[1]) for f in conexion.execute(
        text("SELECT usuario_id, vacante_id FROM notificacion WHERE tipo = CAST(:t AS tipo_notificacion)"), {"t": tipo}).all())


def test_vacantes_y_ofertas_vencidas(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("oferta")
    dia = date.today() + timedelta(days=30)
    ahora = _a_las(dia, 12)
    a = ids["empresa_a"]
    vencida = vacante_publicada(conexion, a, "Vencida", fecha_limite=dia - timedelta(days=1))
    pausada = vacante_publicada(conexion, a, "Pausada vencida", fecha_limite=dia - timedelta(days=9))
    conexion.execute(text("UPDATE vacante SET estado = 'pausada' WHERE id = :v"), {"v": pausada})
    de_hoy = vacante_publicada(conexion, a, "Cierra hoy", fecha_limite=dia)
    borrador = conexion.execute(text("INSERT INTO vacante (empresa_id, titulo, fecha_limite) VALUES (:a, 'B', :f) RETURNING id"),
                                {"a": a, "f": dia - timedelta(days=5)}).scalar_one()
    conexion.execute(text("UPDATE oferta SET responder_antes_de = :f WHERE postulacion_id = :p"),
                     {"f": dia - timedelta(days=1), "p": esc.pid})
    r = tareas.correr_tareas(conexion, ahora)
    assert r["ofertas_vencidas"] == 1 and "vacantes_cerradas" not in r
    # Versión 8: la fecha límite ya no cierra la vacante (sólo deja de recibir interesados nuevos).
    estado = lambda v: conexion.execute(text("SELECT estado::text FROM vacante WHERE id = :v"), {"v": v}).scalar_one()
    assert [estado(v) for v in (vencida, pausada, de_hoy, borrador)] == ["activa", "pausada", "activa", "borrador"]
    assert conexion.execute(text("SELECT estado::text FROM oferta WHERE postulacion_id = :p"), {"p": esc.pid}).scalar_one() == "vencida"
    ultimo = conexion.execute(text("SELECT estado_anterior::text, estado::text, mensaje, cambiado_por FROM postulacion_historial "
                                   "WHERE postulacion_id = :p ORDER BY id DESC LIMIT 1"), {"p": esc.pid}).one()
    assert tuple(ultimo) == ("oferta", "declinado", "La oferta venció.", None)
    # Dos veces no cambia nada más.
    segunda = tareas.correr_tareas(conexion, ahora)
    assert segunda["ofertas_vencidas"] == 0
    # El estudiante ve el mensaje en su historial.
    h = cliente.get(f"/v1/estudiante/postulaciones/{esc.pid}", headers=con_sesion(esc.est)).json()["historial"]
    assert h[-1]["mensaje"] == "La oferta venció."


def test_notificaciones_programadas(cliente, conexion, ids):
    a, b = ids["empresa_a"], ids["empresa_b"]
    lunes = _proximo_lunes(date.today() + timedelta(days=7))
    est = estudiante_nuevo(conexion, nombre="Ana")
    otro = estudiante_nuevo(conexion, nombre="Sin vistas")
    # Entrevista de hoy (lunes, 15:00) en una vacante de A.
    v = vacante_publicada(conexion, a, "Analista")
    pid = conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, invitado_en) "
                                "VALUES (:e, :v, 'empresa', 'invitado', now()) RETURNING id"), {"e": est, "v": v}).scalar_one()
    eid = conexion.execute(text("INSERT INTO entrevista (postulacion_id, inicia_en, estado) VALUES (:p, :i, 'agendada') "
                                "RETURNING id"), {"p": pid, "i": _a_las(lunes, 15)}).scalar_one()
    # Corazón de ayer (domingo) en otra vacante de A; uno de anteayer no cuenta.
    v2 = vacante_publicada(conexion, a, "Con interés")
    conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, interes_en) "
                          "VALUES (:e, :v, 'estudiante', 'interesado', :i)"), {"e": est, "v": v2, "i": _a_las(lunes - timedelta(days=1), 12)})
    v3 = vacante_publicada(conexion, a, "Interés viejo")
    conexion.execute(text("INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, interes_en) "
                          "VALUES (:e, :v, 'estudiante', 'interesado', :i)"), {"e": est, "v": v3, "i": _a_las(lunes - timedelta(days=2), 12)})
    # Vacante que cierra en 3 días, y una de B que cierra en 4.
    cierra = vacante_publicada(conexion, a, "Cierra pronto", fecha_limite=lunes + timedelta(days=3))
    vacante_publicada(conexion, b, "De B", fecha_limite=lunes + timedelta(days=4))
    # Vistas al perfil de la semana pasada: dos empresas (A dos veces), y una de hace dos semanas.
    for empresa, dias in ((a, 3), (a, 4), (b, 6), (b, 10)):
        conexion.execute(text("INSERT INTO vista_perfil (estudiante_id, empresa_id, vista_en) VALUES (:e, :em, :t)"),
                         {"e": est, "em": empresa, "t": _a_las(lunes - timedelta(days=dias), 11)})
    # Borrador de hace 4 días creado por Mario; otro de hace 1 día.
    viejo = conexion.execute(text("INSERT INTO vacante (empresa_id, titulo, creada_por, creada_en) VALUES (:a, 'Borrador viejo', :r, :c) "
                                  "RETURNING id"), {"a": a, "r": MIEMBRO_A, "c": _a_las(lunes, 9) - timedelta(days=4)}).scalar_one()
    conexion.execute(text("INSERT INTO vacante (empresa_id, titulo, creada_por, creada_en) VALUES (:a, 'Borrador nuevo', :r, :c)"),
                     {"a": a, "r": MIEMBRO_A, "c": _a_las(lunes, 9) - timedelta(days=1)})
    # A las 7:30 todavía no sale ninguna de las de hora.
    temprano = tareas.correr_tareas(conexion, _a_las(lunes, 7, 30))
    assert (temprano["entrevista_hoy"], temprano["nuevos_interesados"], temprano["cierra_pronto"],
            temprano["vistas_al_perfil"]) == (0, 0, 0, 0)
    assert temprano["recordatorio_borrador"] == 1
    # A las 8:10 sólo la de entrevistas.
    ocho = tareas.correr_tareas(conexion, _a_las(lunes, 8, 10))
    assert ocho["entrevista_hoy"] == 2 and ocho["nuevos_interesados"] == 0
    # A las 9:30, las demás.
    nueve = tareas.correr_tareas(conexion, _a_las(lunes, 9, 30))
    assert nueve["entrevista_hoy"] == 0                             # ya se mandó hoy
    a_reclutadores = lambda vac: sorted([(ADMIN_A, vac), (MIEMBRO_A, vac)], key=lambda x: str(x[0]))
    assert _avisos(conexion, "entrevista_hoy") == a_reclutadores(v)
    assert conexion.execute(text("SELECT count(*) FROM notificacion WHERE tipo = 'entrevista_hoy' AND entrevista_id = :e"),
                            {"e": eid}).scalar_one() == 2
    assert _avisos(conexion, "nuevos_interesados") == a_reclutadores(v2)
    assert conexion.execute(text("SELECT DISTINCT titulo FROM notificacion WHERE tipo = 'nuevos_interesados'")).scalar_one() == \
        "1 estudiante mostró interés ayer"
    assert _avisos(conexion, "cierra_pronto") == a_reclutadores(cierra)
    assert _avisos(conexion, "vistas_al_perfil") == [(est, None)]
    assert conexion.execute(text("SELECT titulo FROM notificacion WHERE tipo = 'vistas_al_perfil'")).scalar_one() == \
        "2 empresas vieron tu perfil la semana pasada"
    assert _avisos(conexion, "recordatorio_borrador") == [(MIEMBRO_A, viejo)]
    # Nadie de B ni el otro estudiante recibió nada.
    for nadie in (RECLUTADOR_B, otro):
        assert conexion.execute(text("SELECT count(*) FROM notificacion WHERE usuario_id = :u"), {"u": nadie}).scalar_one() == 0
    # Otra vez el mismo día, y al día siguiente el recordatorio no se repite.
    otra = tareas.correr_tareas(conexion, _a_las(lunes, 11))
    assert sum(otra.values()) == 0
    martes = tareas.correr_tareas(conexion, _a_las(lunes + timedelta(days=1), 10))
    assert martes["recordatorio_borrador"] == 0 and martes["vistas_al_perfil"] == 0     # sólo los lunes


def test_el_candado_deja_correr_una_sola_vez(conexion, motor):
    with motor.connect() as otra:
        with otra.begin():
            assert tareas.correr_tareas(otra) is not None           # la otra tiene el candado hasta terminar
            assert tareas.correr_tareas(conexion) is None             # ésta no corre
    assert tareas.correr_tareas(conexion) is not None                 # ya terminó la otra: ahora sí


def test_script_de_tareas(url_de_base, capsys, monkeypatch):
    from scripts.tareas import main
    monkeypatch.setenv("DATABASE_URL", url_de_base)
    assert main([]) == 0
    assert main(["otra-cosa"]) == 2
    salida = capsys.readouterr().out
    assert "Listo: ofertas_vencidas" in salida and url_de_base not in salida


def test_hilo_de_tareas(monkeypatch):
    corridas = threading.Event()
    monkeypatch.setattr(tareas, "correr_con_motor", lambda motor: corridas.set() or {"ofertas_vencidas": 0})
    hilo = tareas.TareasEnSegundoPlano(motor=None, cada_segundos=3600, primera_en=0.01)
    hilo.iniciar()
    try:
        assert corridas.wait(5)
    finally:
        hilo.detener()


def test_tareas_automaticas_en_la_configuracion():
    from conftest import config_de_pruebas
    assert config_de_pruebas().tareas_automaticas is False
    assert config_de_pruebas(tareas_automaticas=True).tareas_automaticas is True


def test_cierre_sin_respuesta_y_resumen_de_espera(cliente, conexion, ids):
    """Versión 8: a los 30 días esperando a la empresa se cierra sola; el lunes llega un solo resumen."""
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("aplico")
    lunes = _proximo_lunes(date.today() + timedelta(days=15))
    # A los 15+ días: sale en el resumen del lunes y en el Panel como urgente, pero no se cierra.
    r = tareas.correr_tareas(conexion, _a_las(lunes, 10))
    assert r["cerradas_sin_respuesta"] == 0 and r["resumen_de_espera"] >= 1
    aviso = conexion.execute(text("SELECT titulo, cuerpo FROM notificacion WHERE tipo = 'candidatos_en_espera' "
                                  "ORDER BY id DESC LIMIT 1")).one()
    assert "esperan tu respuesta" in aviso.titulo or "espera tu respuesta" in aviso.titulo
    # A los 30: se cierra con el mensaje del sistema y no cuenta como respuesta.
    r = tareas.correr_tareas(conexion, _a_las(date.today() + timedelta(days=31), 10))
    assert r["cerradas_sin_respuesta"] == 1
    fila = conexion.execute(text("SELECT estado::text, cierre, mensaje_rechazo FROM postulacion WHERE id = :p"),
                            {"p": esc.pid}).one()
    assert fila[0] == "cerrado" and fila[1] == "sin_respuesta" and "30 días" in fila[2]
