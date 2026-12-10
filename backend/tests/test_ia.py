"""La IA que une catálogos, con un cliente falso: nunca se llama a la IA de verdad desde aquí."""
import json
import threading
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import text

from app import ia as modulo_ia
from app import tareas
from app.ia import IA, ConfiguracionIA, ErrorDeIA, Respuesta, revisar_decisiones, unir_catalogos
from conftest import CAPTURA, estudiante_nuevo, vacante_publicada

MX = timezone(timedelta(hours=-6))      # Ciudad de México (sin horario de verano desde 2022)
AHORA = datetime(2026, 12, 7, 12, 0, tzinfo=MX)
USO = {"entrada": 3000, "salida": 200, "cache_lectura": 1000, "cache_escritura": 500}


def config(**cambios):
    valores = dict(_env_file=None, anthropic_api_key=None)
    valores.update(cambios)
    return ConfiguracionIA(**valores)


class ClienteFalso:
    """Contesta con `decidir(pendientes) -> decisiones`. Guarda lo que se le mandó."""

    def __init__(self, decidir=None, error=None):
        self.llamadas: list[dict] = []
        self._decidir = decidir or (lambda pendientes, catalogo: [])
        self._error = error

    def decidir(self, catalogo, catalogo_texto, pendientes_texto):
        ids = [int(l.split("\t")[0]) for l in pendientes_texto.splitlines()[1:-1]]
        self.llamadas.append({"catalogo": catalogo, "ids": ids, "catalogo_texto": catalogo_texto,
                              "pendientes_texto": pendientes_texto})
        if self._error:
            raise ErrorDeIA(self._error)
        nombres = {}
        for linea in (catalogo_texto + "\n" + pendientes_texto).splitlines():
            if "\t" in linea:
                numero, resto = linea.split("\t", 1)
                nombres[int(numero)] = json.loads(resto.rsplit(" (", 1)[0] if resto.endswith(")") else resto)
        decisiones = self._decidir(ids, catalogo)
        for d in decisiones:     # como contesta la IA: el nombre de la línea del número (si la prueba no lo pone)
            d.setdefault("unir_con_nombre", nombres.get(d.get("unir_con"), ""))
        return Respuesta(decisiones, dict(USO))


def ia_falsa(cliente, **cambios):
    return IA(config(**cambios), cliente)


def _nueva(conexion, nombre, tipo="tecnica"):
    return conexion.execute(text("INSERT INTO habilidad (nombre, tipo, aprobada) VALUES (:n, CAST(:t AS tipo_habilidad), "
                                 "false) RETURNING id"), {"n": nombre, "t": tipo}).scalar_one()


def _hab(conexion, nombre):
    return conexion.execute(text("SELECT id FROM habilidad WHERE nombre = :n"), {"n": nombre}).scalar_one()


def _carreras_revisadas(conexion):
    conexion.execute(text("UPDATE carrera SET revisada_por_ia_en = now()"))


def test_costo_con_cada_tipo_de_token():
    c = config()
    assert c.costo({"entrada": 1_000_000}) == Decimal("0.100000")
    assert c.costo({"salida": 1_000_000}) == Decimal("0.500000")
    assert c.costo({"cache_lectura": 1_000_000}) == Decimal("0.010000")
    assert c.costo({"cache_escritura": 1_000_000}) == Decimal("0.125000")
    assert c.costo(USO) == Decimal("0.000473")      # (300 + 100 + 10 + 62.5) / 1e6, redondeado a 6 decimales


def test_sin_pendientes_no_llama(conexion):
    _carreras_revisadas(conexion)
    cliente = ClienteFalso()
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert cliente.llamadas == [] and r["llamadas"] == 0
    assert conexion.execute(text("SELECT count(*) FROM uso_ia")).scalar_one() == 0


def test_eccel_se_une_con_excel_y_el_estudiante_y_la_vacante_lo_usan(conexion, ids):
    _carreras_revisadas(conexion)
    excel = _hab(conexion, "Excel")
    eccel = _nueva(conexion, "Eccel")
    e = estudiante_nuevo(conexion)
    conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :h, 'conoce')"), {"e": e, "h": eccel})
    v = vacante_publicada(conexion, ids["empresa_a"])
    conexion.execute(text("INSERT INTO vacante_habilidad VALUES (:v, :h, 'necesaria', 1)"), {"v": v, "h": excel})
    cliente = ClienteFalso(lambda pend, cat: [{"id": eccel, "unir_con": excel, "nombre_corregido": ""}])
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert r["uniones"] == 1
    assert conexion.execute(text("SELECT habilidad_id FROM estudiante_habilidad WHERE estudiante_id = :e"),
                            {"e": e}).scalar_one() == excel
    assert conexion.execute(text("SELECT necesarias_tiene FROM match_estudiante_vacante WHERE estudiante_id = :e "
                                 "AND vacante_id = :v"), {"e": e, "v": v}).scalar_one() == 1
    uso = conexion.execute(text("SELECT tarea, catalogo, modelo, tokens_entrada, tokens_salida, tokens_cache_lectura, "
                                "tokens_cache_escritura, costo_usd, terminos_revisados, uniones, error FROM uso_ia")).one()
    assert tuple(uso) == ("unir_catalogos", "habilidad", "claude-haiku-5-5", 3000, 200, 1000, 500,
                          config().costo(USO), 1, 1, None)
    assert conexion.execute(text("SELECT capa, uso_ia_id IS NOT NULL FROM union_catalogo")).one() == ("ia", True)
    # Lo que se manda: instrucciones fijas aparte, catálogo marcado y los pendientes como datos al final.
    llamada = cliente.llamadas[0]
    assert '"Excel"' in llamada["catalogo_texto"] and '"Eccel"' not in llamada["catalogo_texto"]
    assert llamada["pendientes_texto"].startswith("<pendientes>")
    # La siguiente vez, «eccel» se resuelve gratis (capa 1) y la tarea no vuelve a llamar.
    cliente2 = ClienteFalso()
    assert unir_catalogos(conexion, ia_falsa(cliente2), AHORA)["llamadas"] == 0


def test_nueva_queda_para_el_administrador_y_se_corrige_si_no_choca(conexion):
    _carreras_revisadas(conexion)
    polras = _nueva(conexion, "polras")
    pithon = _nueva(conexion, "pithon zz")
    cliente = ClienteFalso(lambda pend, cat: [{"id": polras, "unir_con": 0, "nombre_corregido": "Polars"},
                                              {"id": pithon, "unir_con": 0, "nombre_corregido": "Python"}])
    unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    filas = dict(conexion.execute(text("SELECT id, nombre || '|' || aprobada::text || '|' || "
                                       "(revisada_por_ia_en IS NOT NULL)::text FROM habilidad "
                                       "WHERE id IN (:a, :b)"), {"a": polras, "b": pithon}).all())
    assert filas == {polras: "Polars|false|true", pithon: "pithon zz|false|true"}   # Python choca: no se cambia
    # No se le vuelve a preguntar.
    cliente2 = ClienteFalso()
    unir_catalogos(conexion, ia_falsa(cliente2), AHORA)
    assert cliente2.llamadas == []


def test_120_pendientes_hacen_3_llamadas_y_correrla_dos_veces_no_repite(conexion):
    _carreras_revisadas(conexion)
    for i in range(120):
        _nueva(conexion, f"Herramienta rara {i}")
    cliente = ClienteFalso(lambda pend, cat: [{"id": p, "unir_con": 0, "nombre_corregido": ""} for p in pend])
    r = unir_catalogos(conexion, ia_falsa(cliente, ia_tope_diario_usd=Decimal("5")), AHORA)
    assert [len(l["ids"]) for l in cliente.llamadas] == [50, 50, 20] and r["revisados"] == 120
    unir_catalogos(conexion, ia_falsa(cliente, ia_tope_diario_usd=Decimal("5")), AHORA)
    assert len(cliente.llamadas) == 3
    assert conexion.execute(text("SELECT count(*) FROM uso_ia")).scalar_one() == 3


def test_dos_pendientes_iguales_se_unen_entre_si(conexion):
    _carreras_revisadas(conexion)
    a = _nueva(conexion, "Qlik Sense")
    b = _nueva(conexion, "qlik sens")
    cliente = ClienteFalso(lambda pend, cat: [{"id": a, "unir_con": 0, "nombre_corregido": ""},
                                              {"id": b, "unir_con": a, "nombre_corregido": ""}])
    unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id IN (:a, :b)"), {"a": a, "b": b}).scalar_one() == 1
    assert conexion.execute(text("SELECT nombre FROM habilidad WHERE id = :a"), {"a": a}).scalar_one() == "Qlik Sense"


def test_respuestas_malas_se_ignoran_y_lo_bueno_se_aplica(conexion):
    _carreras_revisadas(conexion)
    excel, python = _hab(conexion, "Excel"), _hab(conexion, "Python")
    actuaria = conexion.execute(text("INSERT INTO carrera (id, nombre, revisada_por_ia_en) OVERRIDING SYSTEM VALUE "
                                     "VALUES (88888888, 'Carrera de prueba', now()) RETURNING id")).scalar_one()
    buena = _nueva(conexion, "Eccel")
    p1, p2, p3, p4, p5 = (_nueva(conexion, f"Mala {i}") for i in range(5))
    cliente = ClienteFalso(lambda pend, cat: [
        {"id": buena, "unir_con": excel, "nombre_corregido": ""},
        {"id": p1, "unir_con": 99999999, "nombre_corregido": ""},        # no existe
        {"id": p2, "unir_con": actuaria, "nombre_corregido": ""},        # de otro catálogo
        {"id": p3, "unir_con": p3, "nombre_corregido": ""},              # consigo misma
        {"id": excel, "unir_con": python, "nombre_corregido": ""},       # no venía en la llamada
        {"id": p4, "unir_con": p5, "nombre_corregido": ""},              # cadena p4 → p5 → Python
        {"id": p5, "unir_con": python, "nombre_corregido": ""},
    ])
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert len(r["ignorado"]) == 4
    vivas = set(conexion.execute(text("SELECT id FROM habilidad WHERE id = ANY(:i)"),
                                 {"i": [buena, p1, p2, p3, p4, p5, excel, python]}).scalars())
    assert vivas == {p1, p2, p3, excel, python}
    assert conexion.execute(text("SELECT a_id FROM union_catalogo WHERE b_id = :p"), {"p": p4}).scalar_one() == python
    # Las ignoradas no quedan revisadas: se vuelven a preguntar.
    assert conexion.execute(text("SELECT count(*) FROM habilidad WHERE id IN (:a, :b, :c) AND revisada_por_ia_en IS NULL"),
                            {"a": p1, "b": p2, "c": p3}).scalar_one() == 3


def test_revisar_decisiones_cadenas_en_circulo_y_deshechas():
    destino, _, ignorado = revisar_decisiones(
        [{"id": 1, "unir_con": 2}, {"id": 2, "unir_con": 1}, {"id": 3, "unir_con": 10}, {"id": True, "unir_con": 10}],
        {1, 2, 3}, {10}, {frozenset((3, 10))})
    assert destino == {1: None, 2: None, 3: None}
    assert len(ignorado) == 4


def test_lo_deshecho_no_se_vuelve_a_unir(conexion):
    from app.consultas import unir
    from conftest import ADMIN_SCOUT
    _carreras_revisadas(conexion)
    excel = _hab(conexion, "Excel")
    eccel = _nueva(conexion, "Eccel")
    cliente = ClienteFalso(lambda pend, cat: [{"id": p, "unir_con": excel, "nombre_corregido": ""} for p in pend])
    unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    uid = conexion.execute(text("SELECT id FROM union_catalogo WHERE b_id = :b"), {"b": eccel}).scalar_one()
    unir.deshacer(conexion, uid, ADMIN_SCOUT)
    unir_catalogos(conexion, ia_falsa(cliente), AHORA)          # ya revisada: ni se pregunta
    assert len(cliente.llamadas) == 1
    conexion.execute(text("UPDATE habilidad SET revisada_por_ia_en = NULL WHERE id = :b"), {"b": eccel})
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)      # y aunque la IA insista, no se une
    assert r["uniones"] == 0 and conexion.execute(text("SELECT count(*) FROM habilidad WHERE id = :b"),
                                                  {"b": eccel}).scalar_one() == 1


def test_carreras_se_revisan_una_vez(conexion):
    total = conexion.execute(text("SELECT count(*) FROM carrera")).scalar_one()
    cliente = ClienteFalso(lambda pend, cat: [{"id": p, "unir_con": 0, "nombre_corregido": ""} for p in pend])
    unir_catalogos(conexion, ia_falsa(cliente, ia_tope_diario_usd=Decimal("5")), AHORA)
    carreras = [l for l in cliente.llamadas if l["catalogo"] == "carrera"]
    assert sum(len(l["ids"]) for l in carreras) == total and all(len(l["ids"]) <= 50 for l in carreras)
    antes = len(cliente.llamadas)
    conexion.execute(text("INSERT INTO carrera (nombre) VALUES ('Economia')"))
    unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert len(cliente.llamadas) == antes + 1 and cliente.llamadas[-1]["ids"] != []


def test_tope_diario_alcanzado_no_llama(conexion):
    _carreras_revisadas(conexion)
    _nueva(conexion, "Algo nuevo")
    conexion.execute(text("INSERT INTO uso_ia (creada_en, tarea, catalogo, modelo, costo_usd) "
                          "VALUES (:a, 'unir_catalogos', 'habilidad', 'x', 0.10)"), {"a": AHORA})
    cliente = ClienteFalso()
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert cliente.llamadas == [] and r["motivo"] == "tope_diario"
    # Al día siguiente (hora de México) sí.
    mañana = datetime(2026, 12, 8, 0, 30, tzinfo=MX)
    unir_catalogos(conexion, ia_falsa(cliente), mañana)
    assert len(cliente.llamadas) == 1


def test_sin_llave_no_llama_ni_falla_y_lo_dice_una_vez_al_dia(conexion, monkeypatch):
    monkeypatch.setattr(modulo_ia, "_SIN_LLAVE_AVISADO", set())
    _nueva(conexion, "Algo nuevo")
    antes = len(CAPTURA.lineas)
    r1 = unir_catalogos(conexion, IA(config()), AHORA)
    r2 = unir_catalogos(conexion, IA(config()), AHORA)
    assert r1["motivo"] == r2["motivo"] == "sin_llave"
    assert sum("falta ANTHROPIC_API_KEY" in l for l in CAPTURA.lineas[antes:]) == 1
    assert unir_catalogos(conexion, IA(config(ia_unir_catalogos=False), ClienteFalso()), AHORA)["motivo"] == "apagada"


def test_error_de_api_no_deja_nada_a_medias(conexion):
    _carreras_revisadas(conexion)
    eccel = _nueva(conexion, "Eccel")
    cliente = ClienteFalso(error="La API contestó 529 (OverloadedError).")
    r = unir_catalogos(conexion, ia_falsa(cliente), AHORA)
    assert r["motivo"] == "error_de_api"
    assert conexion.execute(text("SELECT error FROM uso_ia")).scalar_one().startswith("La API contestó 529")
    assert conexion.execute(text("SELECT revisada_por_ia_en FROM habilidad WHERE id = :h"), {"h": eccel}).scalar_one() is None


def test_falla_al_aplicar_no_deja_nada_a_medias(conexion, monkeypatch):
    _carreras_revisadas(conexion)
    excel = _hab(conexion, "Excel")
    eccel = _nueva(conexion, "Eccel")
    from app.consultas import unir

    def falla(*a, **k):
        conexion.execute(text("DELETE FROM habilidad_equivalencia"))
        raise RuntimeError("falla a la mitad")
    monkeypatch.setattr(unir, "unir_habilidades", falla)
    conexion.execute(text("INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES ('xx', :h)"),
                     {"h": excel})
    unir_catalogos(conexion, ia_falsa(ClienteFalso(lambda p, c: [{"id": eccel, "unir_con": excel,
                                                                   "nombre_corregido": ""}])), AHORA)
    assert conexion.execute(text("SELECT count(*) FROM habilidad_equivalencia")).scalar_one() == 1
    assert conexion.execute(text("SELECT error FROM uso_ia")).scalar_one() == "No se pudo aplicar la respuesta."


def test_va_dentro_de_las_tareas_con_su_candado(conexion, motor):
    _carreras_revisadas(conexion)
    excel = _hab(conexion, "Excel")
    eccel = _nueva(conexion, "Eccel")
    cliente = ClienteFalso(lambda p, c: [{"id": eccel, "unir_con": excel, "nombre_corregido": ""}])
    r = tareas.correr_tareas(conexion, AHORA, ia=ia_falsa(cliente))
    assert r["unir_catalogos"] == 1
    assert "unir_catalogos" not in tareas.correr_tareas(conexion, AHORA)       # sin IA, como antes
    # El candado deja correr una sola a la vez: otra conexión no corre mientras ésta lo tiene.
    with motor.connect() as otra:
        with otra.begin():
            assert tareas.correr_tareas(otra, AHORA, ia=ia_falsa(ClienteFalso())) is None


def test_ningun_registro_contiene_la_llave(conexion, monkeypatch):
    llave = "sk-ant-api03-PRUEBA-de-mentiras-0123456789"
    monkeypatch.setenv("ANTHROPIC_BASE_URL", "http://127.0.0.1:1")     # nunca sale a internet
    _carreras_revisadas(conexion)
    _nueva(conexion, "Algo nuevo")
    antes = len(CAPTURA.lineas)
    r = unir_catalogos(conexion, IA(config(anthropic_api_key=llave)), AHORA)
    assert r["motivo"] == "error_de_api"
    assert conexion.execute(text("SELECT error FROM uso_ia")).scalar_one() == "No se pudo conectar con la API."
    texto = "\n".join(CAPTURA.lineas[antes:]) + repr(config(anthropic_api_key=llave))
    assert llave not in texto


def test_numero_que_no_corresponde_al_nombre_se_corrige_o_se_ignora():
    nombres = {1: "Python", 2: "SQL", 3: "Excel", 10: "exel", 11: "pithon", 12: "zzz"}
    destino, _, ignorado = revisar_decisiones(
        [{"id": 10, "unir_con": 2, "unir_con_nombre": "Excel"},       # número mal, nombre bien: se usa el nombre
         {"id": 11, "unir_con": 1, "unir_con_nombre": "Python"},      # todo bien
         {"id": 12, "unir_con": 2, "unir_con_nombre": "Kotlin"}],     # el nombre no existe: se ignora
        {10, 11, 12}, {1, 2, 3}, set(), nombres)
    assert destino == {10: 3, 11: 1} and len(ignorado) == 1


def test_revision_inicial_por_script(motor, capsys, monkeypatch):
    """--todo --solo-ver no cambia nada; une aprobadas repetidas sólo si se aplica (aquí con un cliente falso
    que no contesta nada: sólo se prueba que corre y no deja nada)."""
    from scripts import unir_catalogos as script
    cliente = ClienteFalso(lambda pend, cat: [{"id": p, "unir_con": 0, "nombre_corregido": ""} for p in pend])
    with motor.connect() as c:
        antes = c.execute(text("SELECT count(*) FROM uso_ia")).scalar_one()
    assert script.main(["--todo", "--solo-ver"], motor=motor, ia=ia_falsa(cliente, ia_tope_diario_usd=Decimal("5"))) == 0
    assert "Uniría nada." in capsys.readouterr().out
    assert {l["catalogo"] for l in cliente.llamadas} == {"habilidad", "carrera"}
    with motor.connect() as c:
        assert c.execute(text("SELECT count(*) FROM uso_ia")).scalar_one() == antes
        assert c.execute(text("SELECT count(*) FROM habilidad WHERE revisada_por_ia_en IS NOT NULL")).scalar_one() == 0
