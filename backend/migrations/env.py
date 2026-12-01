"""Entorno de Alembic para Scout.

La dirección de la base sale SIEMPRE de la variable de entorno DATABASE_URL
(en local, de backend/.env; ver backend/.env.example). Nunca se escribe en
alembic.ini ni en ningún archivo que se suba.
"""
from logging.config import fileConfig

from sqlalchemy import create_engine, pool

from app.config import database_url_sola, url_para_psycopg2

from alembic import context

config = context.config

if config.config_file_name is not None:
    # disable_existing_loggers=False: que correr migraciones no apague el registro del backend.
    fileConfig(config.config_file_name, disable_existing_loggers=False)

# Todavía no hay modelos de SQLAlchemy: las migraciones se escriben a mano.
target_metadata = None


def obtener_database_url() -> str:
    # La de la terminal gana sobre la del archivo (ver app/config.py).
    return url_para_psycopg2(database_url_sola())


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
