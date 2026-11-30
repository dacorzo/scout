"""Estados de una postulación: qué cambio se permite, etiquetas y mensajes propios.

La tabla de cambios es la misma de la regla `revisar_cambio_de_estado` de
db/schema.sql. El backend la revisa ANTES de cambiar el estado, para dar un
mensaje claro («Esta postulación ya no se puede mover a Oferta.») en lugar del
mensaje crudo de la base (`aplico → oferta`). Una prueba compara las dos tablas.
"""
from app.errores import ErrorDeAPI

ESTADOS = ("interesado", "invitado", "aplico", "entrevista", "oferta",
           "contratado", "rechazado", "declinado", "retirado")
ACTIVOS = ("interesado", "invitado", "aplico", "entrevista", "oferta")

# (de, a) que permite la base
CAMBIOS_PERMITIDOS: frozenset[tuple[str, str]] = frozenset({
    ("interesado", "invitado"), ("interesado", "rechazado"), ("interesado", "retirado"),
    ("invitado", "aplico"), ("invitado", "declinado"), ("invitado", "rechazado"),
    ("aplico", "entrevista"), ("aplico", "rechazado"), ("aplico", "retirado"),
    ("entrevista", "oferta"), ("entrevista", "rechazado"), ("entrevista", "aplico"), ("entrevista", "retirado"),
    ("oferta", "contratado"), ("oferta", "declinado"), ("oferta", "entrevista"),
})

# G2
ETIQUETA_RECLUTADOR = {
    "interesado": "Mostró interés", "invitado": "Invitado a aplicar", "aplico": "Aplicó",
    "entrevista": "Entrevista", "oferta": "Oferta", "contratado": "Contratado",
    "rechazado": "Rechazado", "declinado": "Declinó", "retirado": "Se retiró",
}
ETIQUETA_ESTUDIANTE = {
    "interesado": "Enviada", "invitado": "Invitación", "aplico": "En revisión",
    "entrevista": "Entrevista", "oferta": "Oferta", "contratado": "Contratado",
    "rechazado": "No seleccionado", "declinado": "Declinada", "retirado": "Retirada",
}


def etiquetas(estado: str) -> dict:
    return {"etiqueta_reclutador": ETIQUETA_RECLUTADOR[estado], "etiqueta_estudiante": ETIQUETA_ESTUDIANTE[estado]}


def se_puede(actual: str, nuevo: str) -> bool:
    return (actual, nuevo) in CAMBIOS_PERMITIDOS


def revisar_cambio(actual: str, nuevo: str, para: str = "reclutador") -> None:
    """422 `regla_de_negocio` con el mensaje propio si el cambio no se permite."""
    if not se_puede(actual, nuevo):
        etiqueta = (ETIQUETA_RECLUTADOR if para == "reclutador" else ETIQUETA_ESTUDIANTE)[nuevo]
        raise ErrorDeAPI(422, "regla_de_negocio", f"Esta postulación ya no se puede mover a {etiqueta}.")
