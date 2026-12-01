"""Conexiones a la base y la transacción de cada petición.

- Un grupo pequeño de conexiones que se reusan (5 + 5 extra), revisadas antes
  de usarse y renovadas cada 30 minutos: Supabase deja abiertas pocas a la vez.
- Una sola transacción por petición: se confirma sólo si todo salió bien y se
  deshace con cualquier error. Las rutas la reciben como dependencia.
- Cada transacción pone su límite de tiempo (statement_timeout).
"""
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field

from fastapi import Depends, Request
from sqlalchemy import Connection, create_engine, text

from app.config import url_para_psycopg2
from app.registro import registro


def fijar_limite_de_tiempo(conexion: Connection, limite_ms: int) -> None:
    # set_config(..., true) es lo mismo que SET LOCAL, pero acepta parámetros.
    conexion.execute(text("SELECT set_config('statement_timeout', :ms, true)"), {"ms": str(int(limite_ms))})


class Base:
    """El grupo de conexiones de verdad."""

    def __init__(self, url: str, limite_ms: int):
        self.limite_ms = limite_ms
        self.motor = create_engine(
            url_para_psycopg2(url),
            pool_size=5,
            max_overflow=5,
            pool_pre_ping=True,
            pool_recycle=1800,
            pool_timeout=10,
            connect_args={"connect_timeout": 5, "application_name": "scout-backend"},
        )

    @contextmanager
    def transaccion(self) -> Iterator[Connection]:
        with self.motor.connect() as conexion:
            with conexion.begin():        # confirma al salir bien; deshace con cualquier error
                fijar_limite_de_tiempo(conexion, self.limite_ms)
                yield conexion

    def cerrar(self) -> None:
        self.motor.dispose()


@dataclass
class Transaccion:
    """La transacción de una petición, más lo que hay que deshacer fuera de la base si falla."""

    conexion: Connection
    al_deshacer: list[Callable[[], None]] = field(default_factory=list)
    # Lo de fuera de la base que se hace SÓLO después de confirmar (p. ej. borrar
    # la imagen anterior). Si falla, sólo se anota: lo de la base ya quedó.
    al_confirmar: list[Callable[[], None]] = field(default_factory=list)


def transaccion(request: Request) -> Iterator[Transaccion]:
    base = request.app.state.base
    t: Transaccion | None = None
    try:
        with base.transaccion() as conexion:
            t = Transaccion(conexion)
            yield t
    except BaseException:
        # La base ya se deshizo; ahora lo de fuera (p. ej. archivos ya subidos).
        if t is not None:
            for deshacer in reversed(t.al_deshacer):
                try:
                    deshacer()
                except Exception:
                    registro.exception("no se pudo deshacer algo fuera de la base")
        raise
    for despues in t.al_confirmar:
        try:
            despues()
        except Exception:
            registro.exception("no se pudo terminar algo fuera de la base después de confirmar")


# scope="function": la transacción se cierra (y se confirma) ANTES de mandar la
# respuesta. Así, si falla la confirmación, la app recibe el error y no un 200.
DependenciaDeTransaccion = Depends(transaccion, scope="function")


def conexion(t: Transaccion = DependenciaDeTransaccion) -> Connection:
    return t.conexion


DependenciaDeConexion = Depends(conexion)
