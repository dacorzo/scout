"""Hace administrador de Scout a una cuenta que ya existe en Supabase.

    cd backend
    python -m scripts.hacer_administrador <correo>

- Le pone `usuario.rol = 'administrador'`. Si todavía no tiene fila en
  `usuario`, se la crea (con es_mayor_de_edad = true y acepto_terminos_en = now()).
- Si el correo no existe en auth.users, avisa y no cambia nada.
- La base sale de DATABASE_URL (terminal o backend/.env). Nunca se imprime.
- SÓLO se corre cuando Juan Pablo lo pide: escribe en la base.
"""
import sys
from pathlib import Path

from sqlalchemy import Connection, create_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.config import database_url_sola, url_para_psycopg2   # noqa: E402
from app.consultas import admin as consultas                  # noqa: E402


def hacer_administrador(conexion: Connection, correo: str) -> tuple[bool, str]:
    """Devuelve (¿cambió algo?, mensaje para la terminal)."""
    correo = correo.strip()
    usuario_id = consultas.cuenta_por_correo(conexion, correo)
    if usuario_id is None:
        return False, "No hay ninguna cuenta de Supabase con ese correo. No se cambió nada."
    antes = consultas.rol_actual(conexion, usuario_id)
    if antes == "administrador":
        return False, "Esa cuenta ya es administradora de Scout. No se cambió nada."
    consultas.poner_rol_administrador(conexion, usuario_id)
    if antes is None:
        return True, "Listo: se creó su registro como administrador de Scout."
    return True, (f"Listo: ahora es administrador de Scout (antes era {antes}). "
                  f"Ojo: con esta cuenta ya no entra a la app de {antes}.")


def main(argumentos: list[str]) -> int:
    if len(argumentos) != 1 or "@" not in argumentos[0]:
        print("Uso: python -m scripts.hacer_administrador <correo>")
        return 2
    motor = create_engine(url_para_psycopg2(database_url_sola()))
    try:
        with motor.begin() as conexion:
            _, mensaje = hacer_administrador(conexion, argumentos[0])
    finally:
        motor.dispose()
    print(mensaje)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
