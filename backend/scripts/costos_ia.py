"""Imprime en la terminal lo que costó la IA que une catálogos, día por día (hora de México).

    cd backend
    python -m scripts.costos_ia --dias 7

Es la misma tabla que GET /v1/admin/ia/costos. La base sale de DATABASE_URL (terminal o backend/.env);
nunca se imprime.
"""
import argparse
import sys
from datetime import timedelta
from pathlib import Path

from sqlalchemy import create_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.config import database_url_sola, url_para_psycopg2   # noqa: E402
from app.consultas import costos_ia                            # noqa: E402

COLUMNAS = [("dia", "Día", 10), ("llamadas", "Llamadas", 8), ("tokens_entrada", "Entrada", 9),
            ("tokens_salida", "Salida", 8), ("tokens_cache_lectura", "Caché leída", 11),
            ("tokens_cache_escritura", "Caché escrita", 13), ("costo_usd", "Dólares", 10),
            ("terminos_revisados", "Revisados", 9), ("uniones", "Uniones", 7), ("errores", "Errores", 7)]


def tabla(dias: list[dict], total: dict) -> str:
    def fila(d):
        return "  ".join(f"{str(d.get(k, '')):>{w}}" if k != "costo_usd" else f"{d[k]:>{w}.6f}" for k, _, w in COLUMNAS)
    lineas = ["  ".join(f"{t:>{w}}" for _, t, w in COLUMNAS)]
    lineas += [fila(d) for d in dias]
    lineas.append(fila({**total, "dia": "Total"}))
    return "\n".join(lineas)


def main(argumentos: list[str], motor=None) -> int:
    lector = argparse.ArgumentParser(prog="python -m scripts.costos_ia")
    lector.add_argument("--dias", type=int, default=7, help="cuántos días hacia atrás, contando hoy (1 a 92)")
    args = lector.parse_args(argumentos)
    if not 1 <= args.dias <= 92:
        print("--dias tiene que ser de 1 a 92.")
        return 2
    propio = motor is None
    motor = motor or create_engine(url_para_psycopg2(database_url_sola()))
    try:
        with motor.connect() as conexion:
            hasta = costos_ia.hoy_en_mexico(conexion)
            dias = costos_ia.costos_por_dia(conexion, hasta - timedelta(days=args.dias - 1), hasta)
    finally:
        if propio:
            motor.dispose()
    print(tabla(dias, costos_ia.total(dias)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
