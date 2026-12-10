"""Revisión inicial: pasa por la IA TODO el catálogo de habilidades y carreras (aprobadas incluidas) para
encontrar repetidos que ya estén ahí («Actuaría» y «Actuaria»).

    cd backend
    python -m scripts.unir_catalogos --todo --solo-ver     # dice qué uniría, sin cambiar nada
    python -m scripts.unir_catalogos --todo                # lo aplica (capa «revision_inicial»)
    python -m scripts.unir_catalogos                       # lo mismo que la tarea de cada hora (sólo pendientes)

Usa ANTHROPIC_API_KEY, IA_MODELO e IA_TOPE_DIARIO_USD de backend/.env y la base de DATABASE_URL; nunca imprime
valores. Toma el mismo candado que las tareas automáticas: si están corriendo, no hace nada. Con --solo-ver
todo se deshace al final (tampoco queda anotado en uso_ia, pero el costo se imprime).
"""
import argparse
import sys
from pathlib import Path

from sqlalchemy import create_engine, text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.config import database_url_sola, url_para_psycopg2   # noqa: E402
from app.ia import IA, ConfiguracionIA, unir_catalogos         # noqa: E402
from app.tareas import CANDADO_DE_TAREAS                       # noqa: E402


def main(argumentos: list[str], motor=None, ia: IA | None = None) -> int:
    lector = argparse.ArgumentParser(prog="python -m scripts.unir_catalogos")
    lector.add_argument("--todo", action="store_true", help="también las aprobadas (revisión inicial)")
    lector.add_argument("--solo-ver", action="store_true", help="dice qué uniría, sin cambiar nada")
    args = lector.parse_args(argumentos)
    ia = ia or IA(ConfiguracionIA())
    if ia.cliente is None and ia.config.anthropic_api_key is None:
        print("Falta ANTHROPIC_API_KEY en backend/.env.")
        return 2
    propio = motor is None
    motor = motor or create_engine(url_para_psycopg2(database_url_sola()))
    try:
        with motor.connect() as conexion:
            t = conexion.begin()
            try:
                if not conexion.execute(text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": CANDADO_DE_TAREAS}).scalar_one():
                    print("Las tareas automáticas están corriendo en este momento. Intenta en un rato.")
                    t.rollback()
                    return 1
                r = unir_catalogos(conexion, ia, tarea="revision_inicial" if args.todo else "unir_catalogos",
                                   todo=args.todo, solo_ver=args.solo_ver)
            except BaseException:
                t.rollback()
                raise
            if args.solo_ver:
                t.rollback()
            else:
                t.commit()
    finally:
        if propio:
            motor.dispose()
    verbo = "Uniría" if args.solo_ver else "Unió"
    print(f"{verbo} {len(r['propuestas'])}:" if r["propuestas"] else f"{verbo} nada.")
    for p in r["propuestas"]:
        print(f"  [{p['catalogo']}] {p['b_nombre']!r} ({p['b']}) → {p['a_nombre']!r} ({p['a']})")
    print(f"Llamadas: {r['llamadas']}, términos revisados: {r['revisados']}, costo: US$ {r['costo_usd']}")
    if r["ignorado"]:
        print("Ignorado por la revisión: " + "; ".join(r["ignorado"]))
    if r["motivo"]:
        print(f"Se detuvo: {r['motivo']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
