"""Número de petición y registro (lo que se anota de cada petición).

Una línea por petición: hora, método, ruta, estado, duración, usuario y número
de petición. Nunca se anota el comprobante, llaves, el cuerpo, correos ni
documentos; además, un filtro tacha lo que parezca comprobante, llave o correo
por si algo se cuela en un mensaje.
"""
import contextvars
import logging
import re
import sys
import uuid

peticion_actual: contextvars.ContextVar[str] = contextvars.ContextVar("peticion_actual", default="-")

registro = logging.getLogger("scout")
registro_peticiones = logging.getLogger("scout.peticiones")

_PETICION_VALIDA = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


def numero_de_peticion(propuesto: str | None) -> str:
    """Usa el que mandó el frontend si es válido; si no, inventa uno."""
    if propuesto and _PETICION_VALIDA.fullmatch(propuesto):
        return propuesto
    return uuid.uuid4().hex


class FiltroDeSecretos(logging.Filter):
    """Tacha comprobantes, llaves y correos antes de escribir la línea."""

    _PATRONES = [
        re.compile(r"Bearer\s+\S+", re.IGNORECASE),
        re.compile(r"eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*"),   # comprobantes (JWT)
        re.compile(r"sb_(secret|publishable)_[A-Za-z0-9_-]+"),                   # llaves nuevas de Supabase
        re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),          # correos
        re.compile(r"postgres(ql)?(\+\w+)?://\S+"),                              # direcciones de la base
    ]

    def __init__(self, secretos: list[str] | None = None):
        super().__init__()
        self.secretos = [s for s in (secretos or []) if s and len(s) >= 6]

    def tachar(self, texto: str) -> str:
        for s in self.secretos:
            texto = texto.replace(s, "[tachado]")
        for patron in self._PATRONES:
            texto = patron.sub("[tachado]", texto)
        return texto

    def filter(self, record: logging.LogRecord) -> bool:
        mensaje = record.getMessage()
        if record.exc_info:
            mensaje += "\n" + logging.Formatter().formatException(record.exc_info)
            record.exc_info = None
            record.exc_text = None
        record.msg = self.tachar(mensaje)
        record.args = None
        return True


class _ConPeticion(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.peticion = peticion_actual.get()
        return True


def configurar_registro(secretos: list[str]) -> None:
    """Prepara el registro del backend. Se puede llamar varias veces."""
    filtro = FiltroDeSecretos(secretos)
    # El filtro va en los dos registros (no sólo en la salida) para que nada sin
    # tachar llegue a ningún destino.
    for r in (registro, registro_peticiones):
        for f in [f for f in r.filters if isinstance(f, FiltroDeSecretos)]:
            r.removeFilter(f)
        r.addFilter(filtro)
    registro.setLevel(logging.INFO)
    if not any(getattr(h, "_de_scout", False) for h in registro.handlers):
        salida = logging.StreamHandler(sys.stdout)
        salida._de_scout = True
        salida.setFormatter(logging.Formatter(
            "%(asctime)s %(levelname)s peticion=%(peticion)s %(message)s", "%Y-%m-%dT%H:%M:%S%z"))
        salida.addFilter(_ConPeticion())
        registro.addHandler(salida)


def anotar_peticion(metodo: str, ruta: str, estado: int, duracion_ms: float, usuario_id: str | None) -> None:
    registro_peticiones.info(
        "%s %s %s %.0fms usuario=%s", metodo, ruta, estado, duracion_ms, usuario_id or "-"
    )
