"""Corre a mano las tareas automáticas (las mismas que corre el backend cada hora con TAREAS_AUTOMATICAS=true).

    cd backend
    python -m scripts.tareas

- Cierra las vacantes vencidas, vence las ofertas sin respuesta y manda los
  recordatorios y resúmenes que tocan a esta hora (ver app/tareas.py), y une con
  IA lo escrito distinto en habilidades y carreras (si hay ANTHROPIC_API_KEY).
- Correrlo dos veces no duplica nada. Si otro backend las está corriendo en ese
  momento, avisa y no hace nada.
- La base sale de DATABASE_URL (terminal o backend/.env). Nunca se imprime.
"""
import sys
from pathlib import Path

from sqlalchemy import create_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.config import database_url_sola, url_para_psycopg2   # noqa: E402
from app.ia import IA, ConfiguracionIA                        # noqa: E402
from app.tareas import correr_con_motor                       # noqa: E402


def main(argumentos: list[str]) -> int:
    if argumentos:
        print("Uso: python -m scripts.tareas")
        return 2
    motor = create_engine(url_para_psycopg2(database_url_sola()))
    try:
        resultado = correr_con_motor(motor, IA(ConfiguracionIA()))
    finally:
        motor.dispose()
    if resultado is None:
        print("Otro backend está corriendo las tareas en este momento. No se hizo nada.")
        return 0
    print("Listo: " + ", ".join(f"{k}: {v}" for k, v in resultado.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
