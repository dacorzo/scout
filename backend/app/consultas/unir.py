"""Unir dos habilidades o dos carreras que son lo mismo escrito distinto, y deshacerlo.

Una sola pieza que usan la tarea de cada hora, la revisión inicial y las pruebas. Une **B dentro de A**:
- lo que apuntaba a B pasa a A sin dejar repetidos;
- B se borra y queda la equivalencia de su nombre (normalizado) hacia A;
- todo lo que se movió se anota en `union_catalogo.movido`, para poder deshacerlo tal cual.

Cuál queda (A) lo decide `elegir_cual_queda`, no quien llama. El nombre de una aprobada nunca se cambia.
`postulacion.match_al_postular` no se toca; el match es una vista y se recalcula solo.
"""
import json

from sqlalchemy import Connection, text

from app.normalizar import normalizar

NIVELES = {"basico": 1, "conoce": 2, "domina": 3}          # «domina» gana a «conoce», que gana a «básico»
PESOS = {"suma_puntos": 1, "necesaria": 2}                  # «necesaria» gana a «suma_puntos»


class NoSePuedeDeshacer(Exception):
    """Algo cambió desde la unión y no se puede regresar limpio. El mensaje dice qué."""


# --- Habilidades -----------------------------------------------------------------------------

def _habilidad(conexion: Connection, hid: int) -> dict | None:
    fila = conexion.execute(
        text("""SELECT h.id, h.nombre, h.tipo::text AS tipo, h.aprobada, h.propuesta_por,
                       h.revisada_por_ia_en,
                       (SELECT count(*) FROM estudiante_habilidad x WHERE x.habilidad_id = h.id)
                     + (SELECT count(*) FROM vacante_habilidad x WHERE x.habilidad_id = h.id) AS usos
                  FROM habilidad h WHERE h.id = :id FOR UPDATE OF h"""), {"id": hid}).mappings().one_or_none()
    return dict(fila) if fila else None


def _carrera(conexion: Connection, cid: int) -> dict | None:
    fila = conexion.execute(
        text("""SELECT c.id, c.nombre, c.revisada_por_ia_en,
                       (SELECT count(*) FROM estudiante x WHERE x.carrera_id = c.id)
                     + (SELECT count(*) FROM vacante_carrera x WHERE x.carrera_id = c.id)
                     + (SELECT count(*) FROM empresa_carrera x WHERE x.carrera_id = c.id) AS usos
                  FROM carrera c WHERE c.id = :id FOR UPDATE OF c"""), {"id": cid}).mappings().one_or_none()
    return dict(fila) if fila else None


def elegir_cual_queda(x: dict, y: dict) -> tuple[dict, dict]:
    """(A, B): aprobada gana a propuesta; dos aprobadas → la más usada y, si empatan, la de número menor;
    dos propuestas → la más antigua (número menor). Las carreras cuentan como aprobadas."""
    def llave(h):
        aprobada = h.get("aprobada", True)
        return (0 if aprobada else 1, -h["usos"] if aprobada else 0, h["id"])
    a, b = sorted([x, y], key=llave)
    return a, b


def _filas_vacante(conexion: Connection, vacante_id: int) -> list[dict]:
    filas = [dict(f) for f in conexion.execute(
        text("SELECT habilidad_id, peso::text AS peso, orden, nivel_requerido::text AS nivel_requerido "
             "FROM vacante_habilidad WHERE vacante_id = :v"),
        {"v": vacante_id}).mappings()]
    return sorted(filas, key=lambda f: (f["peso"], f["orden"], f["habilidad_id"]))


def _poner_filas_vacante(conexion: Connection, vacante_id: int, filas: list[dict]) -> None:
    conexion.execute(text("DELETE FROM vacante_habilidad WHERE vacante_id = :v"), {"v": vacante_id})
    for f in filas:
        conexion.execute(
            text("INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden, nivel_requerido) "
                 "VALUES (:v, :h, CAST(:p AS peso_habilidad), :o, CAST(:n AS nivel_habilidad))"),
            # Las uniones de antes de la versión 10 no guardaron el nivel pedido: Básico
            {"v": vacante_id, "h": f["habilidad_id"], "p": f["peso"], "o": f["orden"],
             "n": f.get("nivel_requerido") or "basico"})


def _ordenar(filas: list[dict]) -> list[dict]:
    """Igual que al guardar: por peso, en su orden, renumerado 1, 2, 3… sin huecos ni repetidos."""
    filas = sorted(filas, key=lambda f: (f["peso"], f["orden"], f["habilidad_id"]))
    cuenta: dict[str, int] = {}
    for f in filas:
        cuenta[f["peso"]] = cuenta.get(f["peso"], 0) + 1
        f["orden"] = cuenta[f["peso"]]
    return filas


def _vacante_unida(filas: list[dict], a_id: int, b_id: int) -> list[dict]:
    fa = next((f for f in filas if f["habilidad_id"] == a_id), None)
    fb = next((f for f in filas if f["habilidad_id"] == b_id), None)
    resto = [dict(f) for f in filas if f["habilidad_id"] not in (a_id, b_id)]
    if fa and fb:
        if PESOS[fa["peso"]] != PESOS[fb["peso"]]:
            fuerte = fa if PESOS[fa["peso"]] > PESOS[fb["peso"]] else fb
            peso, orden = fuerte["peso"], fuerte["orden"]
        else:
            peso, orden = fa["peso"], min(fa["orden"], fb["orden"])
        # Va justo antes de la que tenía ese lugar (el lugar más alto de las dos); pide el nivel más alto.
        nivel = max(fa.get("nivel_requerido") or "basico", fb.get("nivel_requerido") or "basico", key=NIVELES.get)
        resto.append({"habilidad_id": a_id, "peso": peso, "orden": orden - 0.5, "nivel_requerido": nivel})
    else:
        f = fa or fb
        resto.append({"habilidad_id": a_id, "peso": f["peso"], "orden": f["orden"],
                      "nivel_requerido": f.get("nivel_requerido") or "basico"})
    return _ordenar(resto)


def _anotar_union(conexion: Connection, catalogo: str, b: dict, a_id: int, capa: str, movido: dict,
                  uso_ia_id: int | None) -> int:
    return conexion.execute(
        text("""INSERT INTO union_catalogo (catalogo, b_nombre, b_id, a_id, capa, movido, uso_ia_id)
                VALUES (:c, :n, :b, :a, :capa, CAST(:m AS jsonb), :u) RETURNING id"""),
        {"c": catalogo, "n": b["nombre"][:150], "b": b["id"], "a": a_id, "capa": capa,
         "m": json.dumps(movido, default=str), "u": uso_ia_id}).scalar_one()


def _equivalencias(conexion: Connection, tabla: str, columna: str, b: dict, a_id: int, union_id: int) -> dict:
    """Las equivalencias de B pasan a A, y la escritura de B queda apuntando a A."""
    movidas = list(conexion.execute(
        text(f"UPDATE {tabla} SET {columna} = :a WHERE {columna} = :b RETURNING texto_normalizado"),
        {"a": a_id, "b": b["id"]}).scalars())
    nueva = normalizar(b["nombre"])
    creada = conexion.execute(
        text(f"""INSERT INTO {tabla} (texto_normalizado, {columna}, union_id) VALUES (:t, :a, :u)
                 ON CONFLICT (texto_normalizado) DO NOTHING RETURNING texto_normalizado"""),
        {"t": nueva, "a": a_id, "u": union_id}).scalar_one_or_none()
    return {"movidas": movidas, "creada": creada}


def unir_habilidades(conexion: Connection, x_id: int, y_id: int, capa: str, uso_ia_id: int | None = None,
                     nombre_corregido: str | None = None) -> int | None:
    """Une las dos (la que queda la decide `elegir_cual_queda`). Devuelve el id de la unión, o None si alguna
    ya no existe o son la misma."""
    if x_id == y_id:
        return None
    x, y = _habilidad(conexion, x_id), _habilidad(conexion, y_id)
    if x is None or y is None:
        return None
    a, b = elegir_cual_queda(x, y)
    movido: dict = {"b": {k: b[k] for k in ("id", "nombre", "tipo", "aprobada", "propuesta_por",
                                            "revisada_por_ia_en")},
                    "a_nombre_antes": a["nombre"], "estudiantes": [], "vacantes": []}

    # estudiante_habilidad: queda una sola, con el nivel más alto
    for e in conexion.execute(
            text("""SELECT b.estudiante_id, b.nivel::text AS nivel_b, a.nivel::text AS nivel_a
                      FROM estudiante_habilidad b
                      LEFT JOIN estudiante_habilidad a ON a.estudiante_id = b.estudiante_id AND a.habilidad_id = :a
                     WHERE b.habilidad_id = :b"""), {"a": a["id"], "b": b["id"]}).mappings().all():
        nivel = max([e["nivel_b"], e["nivel_a"]] if e["nivel_a"] else [e["nivel_b"]], key=NIVELES.get)
        conexion.execute(text("DELETE FROM estudiante_habilidad WHERE estudiante_id = :e AND habilidad_id = :b"),
                         {"e": e["estudiante_id"], "b": b["id"]})
        conexion.execute(
            text("""INSERT INTO estudiante_habilidad (estudiante_id, habilidad_id, nivel)
                    VALUES (:e, :a, CAST(:n AS nivel_habilidad))
                    ON CONFLICT (estudiante_id, habilidad_id) DO UPDATE SET nivel = EXCLUDED.nivel"""),
            {"e": e["estudiante_id"], "a": a["id"], "n": nivel})
        movido["estudiantes"].append({"estudiante_id": str(e["estudiante_id"]), "nivel_b": e["nivel_b"],
                                      "nivel_a_antes": e["nivel_a"], "nivel_despues": nivel})

    # vacante_habilidad: queda una sola, con el peso más fuerte y el lugar más alto; se renumera `orden`
    for v in conexion.execute(text("SELECT vacante_id FROM vacante_habilidad WHERE habilidad_id = :b ORDER BY 1"),
                              {"b": b["id"]}).scalars().all():
        antes = _filas_vacante(conexion, v)
        despues = _vacante_unida(antes, a["id"], b["id"])
        _poner_filas_vacante(conexion, v, despues)
        movido["vacantes"].append({"vacante_id": v, "antes": antes, "despues": despues})

    if nombre_corregido and not a["aprobada"]:
        nombre_corregido = nombre_corregido.strip()[:100]
        choca = conexion.execute(
            text("SELECT 1 FROM habilidad WHERE lower(nombre) = lower(:n) AND tipo = CAST(:t AS tipo_habilidad) "
                 "AND id NOT IN (:a, :b)"), {"n": nombre_corregido, "t": a["tipo"], "a": a["id"], "b": b["id"]}).first()
        if nombre_corregido and not choca and nombre_corregido != a["nombre"]:
            movido["a_nombre_despues"] = nombre_corregido
    union_id = _anotar_union(conexion, "habilidad", b, a["id"], capa, movido, uso_ia_id)
    conexion.execute(text("DELETE FROM habilidad WHERE id = :b"), {"b": b["id"]})
    if "a_nombre_despues" in movido:
        conexion.execute(text("UPDATE habilidad SET nombre = :n WHERE id = :a"),
                         {"n": movido["a_nombre_despues"], "a": a["id"]})
    movido["equivalencias"] = _equivalencias(conexion, "habilidad_equivalencia", "habilidad_id", b, a["id"], union_id)
    conexion.execute(text("UPDATE union_catalogo SET movido = CAST(:m AS jsonb) WHERE id = :u"),
                     {"m": json.dumps(movido, default=str), "u": union_id})
    return union_id


def corregir_nombre_habilidad(conexion: Connection, hid: int, nombre: str) -> bool:
    """I5: a una propuesta (sin aprobar) sólo se le corrige la escritura, si no choca con otra."""
    nombre = (nombre or "").strip()[:100]
    if not nombre:
        return False
    h = _habilidad(conexion, hid)
    if h is None or h["aprobada"] or h["nombre"] == nombre or normalizar(nombre) != _casi(h["nombre"], nombre):
        return False
    choca = conexion.execute(
        text("SELECT 1 FROM habilidad WHERE lower(nombre) = lower(:n) AND tipo = CAST(:t AS tipo_habilidad) "
             "AND id <> :h"), {"n": nombre, "t": h["tipo"], "h": hid}).first()
    if choca:
        return False
    conexion.execute(text("UPDATE habilidad SET nombre = :n WHERE id = :h"), {"n": nombre, "h": hid})
    conexion.execute(
        text("""INSERT INTO habilidad_equivalencia (texto_normalizado, habilidad_id) VALUES (:t, :h)
                ON CONFLICT (texto_normalizado) DO NOTHING"""), {"t": normalizar(h["nombre"]), "h": hid})
    return True


def _casi(original: str, corregido: str) -> str:
    """Una corrección de escritura sólo puede cambiar letras, no la palabra: si se parecen poco, no se acepta
    (devuelve algo distinto de lo normalizado para que la comparación falle)."""
    import difflib
    a, b = normalizar(original), normalizar(corregido)
    return b if difflib.SequenceMatcher(None, a, b).ratio() >= 0.6 else "\x00"


# --- Carreras --------------------------------------------------------------------------------

def unir_carreras(conexion: Connection, b_id: int, a_id: int, capa: str, uso_ia_id: int | None = None) -> int | None:
    """Une la carrera `b_id` dentro de `a_id`. Aquí sí decide quien llama: todas las carreras están aprobadas y la
    que queda es a la que la IA dijo «unir con» (así «Actuaria» no le gana a «Actuaría» por tener más gente)."""
    if b_id == a_id:
        return None
    b, a = _carrera(conexion, b_id), _carrera(conexion, a_id)
    if a is None or b is None:
        return None
    movido: dict = {"b": {k: b[k] for k in ("id", "nombre", "revisada_por_ia_en")}}
    movido["estudiantes"] = [str(u) for u in conexion.execute(
        text("UPDATE estudiante SET carrera_id = :a WHERE carrera_id = :b RETURNING usuario_id"),
        {"a": a["id"], "b": b["id"]}).scalars()]
    for tabla, columna in (("vacante_carrera", "vacante_id"), ("empresa_carrera", "empresa_id")):
        filas = conexion.execute(
            text(f"""SELECT b.{columna} AS dueno, (a.{columna} IS NOT NULL) AS tenia_a
                       FROM {tabla} b LEFT JOIN {tabla} a ON a.{columna} = b.{columna} AND a.carrera_id = :a
                      WHERE b.carrera_id = :b ORDER BY 1"""), {"a": a["id"], "b": b["id"]}).mappings().all()
        conexion.execute(text(f"DELETE FROM {tabla} WHERE carrera_id = :b"), {"b": b["id"]})
        for f in filas:
            if not f["tenia_a"]:
                conexion.execute(text(f"INSERT INTO {tabla} ({columna}, carrera_id) VALUES (:d, :a)"),
                                 {"d": f["dueno"], "a": a["id"]})
        movido[tabla] = [{"id": f["dueno"], "tenia_a": f["tenia_a"]} for f in filas]
    union_id = _anotar_union(conexion, "carrera", b, a["id"], capa, movido, uso_ia_id)
    conexion.execute(text("DELETE FROM carrera WHERE id = :b"), {"b": b["id"]})
    movido["equivalencias"] = _equivalencias(conexion, "carrera_equivalencia", "carrera_id", b, a["id"], union_id)
    conexion.execute(text("UPDATE union_catalogo SET movido = CAST(:m AS jsonb) WHERE id = :u"),
                     {"m": json.dumps(movido, default=str), "u": union_id})
    return union_id


# --- Deshacer --------------------------------------------------------------------------------

def deshacer(conexion: Connection, union_id: int, quien) -> dict:
    """Regresa todo como estaba. Lanza NoSePuedeDeshacer (con el motivo) si algo cambió desde la unión.
    Lanza LookupError si no existe."""
    u = conexion.execute(text("SELECT * FROM union_catalogo WHERE id = :u FOR UPDATE"), {"u": union_id}
                         ).mappings().one_or_none()
    if u is None:
        raise LookupError
    if u["deshecha_en"] is not None:
        raise NoSePuedeDeshacer("Esa unión ya se deshizo.")
    if u["b_id"] is None:
        raise NoSePuedeDeshacer("Esa unión se resolvió al proponer: no se movió nada que regresar.")
    m = u["movido"]
    if u["catalogo"] == "habilidad":
        _deshacer_habilidad(conexion, u, m)
    else:
        _deshacer_carrera(conexion, u, m)
    conexion.execute(text("UPDATE union_catalogo SET deshecha_en = now(), deshecha_por = :q WHERE id = :u"),
                     {"q": quien, "u": union_id})
    return {"id": union_id, "catalogo": u["catalogo"], "b_id": u["b_id"], "a_id": u["a_id"]}


def _deshacer_habilidad(conexion: Connection, u, m: dict) -> None:
    b, a_id = m["b"], u["a_id"]
    a = conexion.execute(text("SELECT nombre, tipo::text AS tipo FROM habilidad WHERE id = :a FOR UPDATE"),
                         {"a": a_id}).mappings().one_or_none()
    if a is None:
        raise NoSePuedeDeshacer("La habilidad que quedó ya no existe.")
    if conexion.execute(text("SELECT 1 FROM habilidad WHERE id = :b OR (lower(nombre) = lower(:n) "
                             "AND tipo = CAST(:t AS tipo_habilidad))"),
                        {"b": b["id"], "n": b["nombre"], "t": b["tipo"]}).first():
        raise NoSePuedeDeshacer(f"Ya hay otra habilidad «{b['nombre']}».")
    for e in m["estudiantes"]:
        nivel = conexion.execute(
            text("SELECT nivel::text FROM estudiante_habilidad WHERE estudiante_id = :e AND habilidad_id = :a"),
            {"e": e["estudiante_id"], "a": a_id}).scalar_one_or_none()
        if nivel != e["nivel_despues"]:
            raise NoSePuedeDeshacer("Un estudiante cambió sus habilidades desde la unión.")
    for v in m["vacantes"]:
        if _filas_vacante(conexion, v["vacante_id"]) != v["despues"]:
            raise NoSePuedeDeshacer(f"La vacante {v['vacante_id']} cambió sus habilidades desde la unión.")
    if m.get("a_nombre_despues") and a["nombre"] != m["a_nombre_despues"]:
        raise NoSePuedeDeshacer("El nombre de la habilidad que quedó cambió desde la unión.")
    # Todo en orden: se regresa.
    if m.get("a_nombre_despues"):
        conexion.execute(text("UPDATE habilidad SET nombre = :n WHERE id = :a"), {"n": m["a_nombre_antes"], "a": a_id})
    conexion.execute(
        text("""INSERT INTO habilidad (id, nombre, tipo, aprobada, propuesta_por, revisada_por_ia_en)
                OVERRIDING SYSTEM VALUE
                VALUES (:id, :n, CAST(:t AS tipo_habilidad), :ap,
                        (SELECT id FROM usuario WHERE id = CAST(:p AS uuid)), now())"""),
        {"id": b["id"], "n": b["nombre"], "t": b["tipo"], "ap": b["aprobada"], "p": b["propuesta_por"]})
    for e in m["estudiantes"]:
        if e["nivel_a_antes"] is None:
            conexion.execute(text("UPDATE estudiante_habilidad SET habilidad_id = :b, nivel = CAST(:n AS nivel_habilidad) "
                                  "WHERE estudiante_id = :e AND habilidad_id = :a"),
                             {"b": b["id"], "n": e["nivel_b"], "e": e["estudiante_id"], "a": a_id})
        else:
            conexion.execute(text("UPDATE estudiante_habilidad SET nivel = CAST(:n AS nivel_habilidad) "
                                  "WHERE estudiante_id = :e AND habilidad_id = :a"),
                             {"n": e["nivel_a_antes"], "e": e["estudiante_id"], "a": a_id})
            conexion.execute(text("INSERT INTO estudiante_habilidad VALUES (:e, :b, CAST(:n AS nivel_habilidad))"),
                             {"e": e["estudiante_id"], "b": b["id"], "n": e["nivel_b"]})
    for v in m["vacantes"]:
        _poner_filas_vacante(conexion, v["vacante_id"], v["antes"])
    _deshacer_equivalencias(conexion, "habilidad_equivalencia", "habilidad_id", m, b["id"])


def _deshacer_carrera(conexion: Connection, u, m: dict) -> None:
    b, a_id = m["b"], u["a_id"]
    if conexion.execute(text("SELECT 1 FROM carrera WHERE id = :a"), {"a": a_id}).first() is None:
        raise NoSePuedeDeshacer("La carrera que quedó ya no existe.")
    if conexion.execute(text("SELECT 1 FROM carrera WHERE id = :b OR lower(nombre) = lower(:n)"),
                        {"b": b["id"], "n": b["nombre"]}).first():
        raise NoSePuedeDeshacer(f"Ya hay otra carrera «{b['nombre']}».")
    for uid in m["estudiantes"]:
        if conexion.execute(text("SELECT carrera_id FROM estudiante WHERE usuario_id = :u"),
                            {"u": uid}).scalar_one_or_none() != a_id:
            raise NoSePuedeDeshacer("Un estudiante cambió de carrera desde la unión.")
    for tabla, columna in (("vacante_carrera", "vacante_id"), ("empresa_carrera", "empresa_id")):
        for f in m[tabla]:
            if conexion.execute(text(f"SELECT 1 FROM {tabla} WHERE {columna} = :d AND carrera_id = :a"),
                                {"d": f["id"], "a": a_id}).first() is None:
                raise NoSePuedeDeshacer(f"{'Una vacante' if tabla == 'vacante_carrera' else 'Una empresa'} "
                                        "cambió sus carreras desde la unión.")
    conexion.execute(text("INSERT INTO carrera (id, nombre, revisada_por_ia_en) OVERRIDING SYSTEM VALUE "
                          "VALUES (:id, :n, now())"), {"id": b["id"], "n": b["nombre"]})
    if m["estudiantes"]:
        conexion.execute(text("UPDATE estudiante SET carrera_id = :b WHERE usuario_id = ANY(CAST(:us AS uuid[]))"),
                         {"b": b["id"], "us": m["estudiantes"]})
    for tabla, columna in (("vacante_carrera", "vacante_id"), ("empresa_carrera", "empresa_id")):
        for f in m[tabla]:
            if not f["tenia_a"]:
                conexion.execute(text(f"DELETE FROM {tabla} WHERE {columna} = :d AND carrera_id = :a"),
                                 {"d": f["id"], "a": a_id})
            conexion.execute(text(f"INSERT INTO {tabla} ({columna}, carrera_id) VALUES (:d, :b)"),
                             {"d": f["id"], "b": b["id"]})
    _deshacer_equivalencias(conexion, "carrera_equivalencia", "carrera_id", m, b["id"])


def _deshacer_equivalencias(conexion: Connection, tabla: str, columna: str, m: dict, b_id: int) -> None:
    eq = m.get("equivalencias") or {}
    if eq.get("creada"):
        conexion.execute(text(f"DELETE FROM {tabla} WHERE texto_normalizado = :t"), {"t": eq["creada"]})
    if eq.get("movidas"):
        conexion.execute(text(f"UPDATE {tabla} SET {columna} = :b WHERE texto_normalizado = ANY(:ts)"),
                         {"b": b_id, "ts": eq["movidas"]})


def pares_deshechos(conexion: Connection, catalogo: str) -> set[frozenset]:
    """Las parejas (por número) que alguien deshizo: no se vuelven a unir solas."""
    return {frozenset((b, a)) for b, a in conexion.execute(
        text("SELECT b_id, a_id FROM union_catalogo WHERE catalogo = :c AND deshecha_en IS NOT NULL "
             "AND b_id IS NOT NULL"), {"c": catalogo}).all()}
