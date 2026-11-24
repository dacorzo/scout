"""Entorno de Alembic para Scout.

La dirección de la base sale SIEMPRE de la variable de entorno DATABASE_URL
(en local, de backend/.env; ver backend/.env.example). Nunca se escribe en
alembic.ini ni en ningún archivo que se suba.
"""
import os
from logging.config import fileConfig
from pathlib import Path

from sqlalchemy import create_engine, pool

from alembic import context

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Todavía no hay modelos de SQLAlchemy: las migraciones se escriben a mano.
target_metadata = None


ARCHIVO_ENV = Path(__file__).resolve().parent.parent / ".env"   # backend/.env


def leer_archivo_env() -> None:
    """Carga backend/.env si existe, sin pisar variables ya puestas."""
    if not ARCHIVO_ENV.exists():
        return
    for linea in ARCHIVO_ENV.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        nombre, valor = linea.split("=", 1)
        os.environ.setdefault(nombre.strip(), valor.strip().strip('"').strip("'"))


def obtener_database_url() -> str:
    leer_archivo_env()
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError(
            "Falta la variable de entorno DATABASE_URL. "
            "Ponla en backend/.env (ver backend/.env.example) o en la terminal."
        )
    # Supabase da la dirección como postgresql:// (a veces postgres://).
    # SQLAlchemy 2.1 usaría con eso el controlador psycopg 3, que no está en
    # requirements.txt; se le indica psycopg2, que sí está.
    for prefijo in ("postgres://", "postgresql://"):
        if url.startswith(prefijo):
            url = "postgresql+psycopg2://" + url[len(prefijo):]
            break
    return url


def run_migrations_offline() -> None:
    """Genera el SQL sin conectarse (alembic upgrade head --sql)."""
    context.configure(
        url=obtener_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Se conecta a la base y aplica las migraciones."""
    connectable = create_engine(obtener_database_url(), poolclass=pool.NullPool)

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
