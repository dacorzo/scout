"""Entorno de Alembic para Scout.

La dirección de la base sale SIEMPRE de la variable de entorno DATABASE_URL
(en local, de backend/.env; ver backend/.env.example). Nunca se escribe en
alembic.ini ni en ningún archivo que se suba.
"""
import os
from logging.config import fileConfig
from pathlib import Path

from sqlalchemy import create_engine, pool

from app.config import url_para_psycopg2

from alembic import context

config = context.config

if config.config_file_name is not None:
    # disable_existing_loggers=False: que correr migraciones no apague el registro del backend.
    fileConfig(config.config_file_name, disable_existing_loggers=False)

# Todavía no hay modelos de SQLAlchemy: las migraciones se escriben a mano.
target_metadata = None


ARCHIVO_ENV = Path(__file__).resolve().parent.parent / ".env"   # backend/.env


def database_url_del_archivo_env() -> str:
    """Lee SÓLO DATABASE_URL de backend/.env (sin tocar las demás variables del proceso)."""
    if not ARCHIVO_ENV.exists():
        return ""
    for linea in ARCHIVO_ENV.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if linea.startswith("DATABASE_URL="):
            return linea.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def obtener_database_url() -> str:
    # La de la terminal gana sobre la del archivo.
    url = os.environ.get("DATABASE_URL", "").strip() or database_url_del_archivo_env()
    if not url:
        raise RuntimeError(
            "Falta la variable de entorno DATABASE_URL. "
            "Ponla en backend/.env (ver backend/.env.example) o en la terminal."
        )
    # Supabase da postgresql://; se le indica psycopg2 (ver app/config.py).
    return url_para_psycopg2(url)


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
