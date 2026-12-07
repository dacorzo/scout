"""Prueba de calidad con la IA de verdad. NO toca la base.

    cd backend
    python -m scripts.prueba_ia

Manda a la IA (IA_MODELO, con ANTHROPIC_API_KEY de backend/.env) el catálogo real de db/datos/catalogos.sql y
los casos de tests/datos/casos_ia.json, con las mismas instrucciones y la misma revisión que la tarea de cada
hora. Dice cuántos acertó, cuántas uniones equivocadas hizo (lo peor), cuántas le faltaron, y cuántos tokens y
dólares costó. Una llamada por catálogo. Con --salida guarda el resultado en JSON.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.ia import ClienteAnthropic, ConfiguracionIA, ErrorDeIA, revisar_decisiones, texto_catalogo, texto_pendientes  # noqa: E402
from app.normalizar import normalizar  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent
CATALOGOS = BACKEND.parent / "db" / "datos" / "catalogos.sql"
CASOS = BACKEND / "tests" / "datos" / "casos_ia.json"
PRIMER_PENDIENTE = 10_000


def leer_catalogo(sql: str, tabla: str) -> list[dict]:
    """Los valores de los INSERT INTO <tabla> de catalogos.sql, numerados en orden (como los dejaría la base)."""
    filas: list[dict] = []
    for bloque in re.findall(rf"INSERT INTO {tabla} \(([^)]*)\) VALUES(.*?);", sql, flags=re.S):
        columnas = [c.strip() for c in bloque[0].split(",")]
        for tupla in re.findall(r"\(([^()]*)\)", bloque[1]):
            valores = [v.replace("''", "'") for v in re.findall(r"'((?:[^']|'')*)'", tupla)]
            fila = dict(zip(columnas, valores))
            if all(normalizar(fila["nombre"]) != normalizar(f["nombre"]) for f in filas):
                filas.append({"id": len(filas) + 1, **fila})
    return filas


def preparar(catalogo: str, casos: list[dict], base: list[dict]):
    quitar = {normalizar(q) for c in casos for q in c.get("quitar", [])}
    base = [f for f in base if normalizar(f["nombre"]) not in quitar]
    pendientes = [{"id": PRIMER_PENDIENTE + i, "nombre": c["texto"], **({"tipo": "tecnica"} if catalogo == "habilidad" else {})}
                  for i, c in enumerate(casos)]
    return base, pendientes


def calificar(casos, base, pendientes, destino, nombres) -> list[dict]:
    nombre_de = {f["id"]: f["nombre"] for f in base + pendientes}
    por_texto = {p["nombre"]: p["id"] for p in pendientes}
    id_de = {normalizar(f["nombre"]): f["id"] for f in base}
    salida = []
    for caso, p in zip(casos, pendientes):
        obtenido = destino.get(p["id"], "sin_respuesta")
        esperado = caso["esperado"]
        esperado_id = None if esperado is None else (por_texto.get(esperado) or id_de.get(normalizar(esperado)))
        if caso["grupo"] == "pendientes_iguales":
            # Basta con que uno de los dos apunte al otro (o los dos al mismo).
            otro = por_texto[esperado]
            ok = obtenido == otro or destino.get(otro) == p["id"]
            resultado = "acierto" if ok else ("equivocada" if obtenido not in (None, "sin_respuesta") else "falto")
        elif obtenido == "sin_respuesta":
            resultado = "sin_respuesta"
        elif obtenido == esperado_id:
            resultado = "acierto"
            if esperado is None and caso.get("nombre") and nombres.get(p["id"], p["nombre"]) != caso["nombre"]:
                resultado = "acierto_sin_corregir_nombre"
        elif obtenido is None:
            resultado = "falto"
        else:
            resultado = "equivocada"
        salida.append({"grupo": caso["grupo"], "texto": caso["texto"], "esperado": esperado,
                       "obtenido": None if obtenido in (None, "sin_respuesta") else nombre_de.get(obtenido, obtenido),
                       "nombre_corregido": nombres.get(p["id"]), "resultado": resultado,
                       "prohibido": (nombre_de.get(obtenido) in caso.get("prohibidos", []))
                       if obtenido not in (None, "sin_respuesta") else False})
    return salida


def main(argumentos: list[str]) -> int:
    lector = argparse.ArgumentParser(prog="python -m scripts.prueba_ia")
    lector.add_argument("--salida", help="archivo JSON donde guardar el resultado")
    args = lector.parse_args(argumentos)
    config = ConfiguracionIA()
    if config.anthropic_api_key is None:
        print("Falta ANTHROPIC_API_KEY en backend/.env: no se puede correr la prueba.")
        return 2
    cliente = ClienteAnthropic(config)
    sql = CATALOGOS.read_text(encoding="utf-8")
    todo = json.loads(CASOS.read_text(encoding="utf-8"))
    resultado = {"modelo": config.ia_modelo, "catalogos": {}}
    total_costo = 0
    for catalogo, tabla in (("habilidad", "habilidad"), ("carrera", "carrera")):
        casos = todo[catalogo]
        base, pendientes = preparar(catalogo, casos, leer_catalogo(sql, tabla))
        try:
            r = cliente.decidir(catalogo, texto_catalogo(catalogo, base), texto_pendientes(pendientes))
        except ErrorDeIA as e:
            print(f"{catalogo}: la llamada falló: {e}")
            return 1
        destino, nombres, ignorado = revisar_decisiones(r.decisiones, {p["id"] for p in pendientes},
                                                        {f["id"] for f in base}, set(),
                                                        {f["id"]: f["nombre"] for f in base + pendientes})
        filas = calificar(casos, base, pendientes, destino, nombres)
        costo = config.costo(r.uso)
        total_costo += costo
        cuenta = {k: sum(f["resultado"] == k for f in filas) for k in
                  ("acierto", "acierto_sin_corregir_nombre", "equivocada", "falto", "sin_respuesta")}
        resultado["catalogos"][catalogo] = {"casos": filas, "cuenta": cuenta, "ignorado": ignorado,
                                            "uso": r.uso, "costo_usd": str(costo), "error": r.error}
        print(f"\n== {catalogo}: {len(filas)} casos, catálogo de {len(base)} ==")
        for f in filas:
            marca = {"acierto": "ok", "acierto_sin_corregir_nombre": "ok*", "equivocada": "MAL",
                     "falto": "faltó", "sin_respuesta": "??"}[f["resultado"]]
            print(f"  {marca:6} {f['grupo']:18} {f['texto']!r:50} → {f['obtenido']!r}"
                  + (f"  (nombre: {f['nombre_corregido']!r})" if f["nombre_corregido"] else ""))
        print(f"  Aciertos {cuenta['acierto'] + cuenta['acierto_sin_corregir_nombre']}, uniones equivocadas "
              f"{cuenta['equivocada']}, faltaron {cuenta['falto']}, sin respuesta {cuenta['sin_respuesta']}")
        print(f"  Tokens: entrada {r.uso['entrada']}, salida {r.uso['salida']}, caché leída {r.uso['cache_lectura']}, "
              f"caché escrita {r.uso['cache_escritura']} → US$ {costo}")
        if ignorado:
            print("  Ignorado por la revisión: " + "; ".join(ignorado))
    resultado["costo_total_usd"] = str(total_costo)
    print(f"\nCosto total: US$ {total_costo}")
    if args.salida:
        Path(args.salida).write_text(json.dumps(resultado, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
