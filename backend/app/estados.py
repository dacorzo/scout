"""Estados de una postulación: qué cambio se permite, etiquetas y mensajes propios.

La tabla de cambios es la misma de la regla `revisar_cambio_de_estado` de
db/schema.sql. El backend la revisa ANTES de cambiar el estado, para dar un
mensaje claro («Esta postulación ya no se puede mover a Oferta.») en lugar del
mensaje crudo de la base (`aplico → oferta`). Una prueba compara las dos tablas.
"""
from app.errores import ErrorDeAPI

ESTADOS = ("interesado", "invitado", "aplico", "entrevista", "oferta",
           "contratado", "rechazado", "declinado", "retirado", "cerrado")
ACTIVOS = ("interesado", "invitado", "aplico", "entrevista", "oferta")

# (de, a) que permite la base
CAMBIOS_PERMITIDOS: frozenset[tuple[str, str]] = frozenset({
    ("interesado", "invitado"), ("interesado", "rechazado"), ("interesado", "retirado"),
    ("invitado", "aplico"), ("invitado", "declinado"), ("invitado", "rechazado"),
    ("aplico", "entrevista"), ("aplico", "rechazado"), ("aplico", "retirado"),
    ("entrevista", "oferta"), ("entrevista", "rechazado"), ("entrevista", "aplico"), ("entrevista", "retirado"),
    ("oferta", "contratado"), ("oferta", "declinado"), ("oferta", "entrevista"),
    # versión 8: se cierra sola (vacante cerrada o 30 días sin respuesta de la empresa)
    ("interesado", "cerrado"), ("invitado", "cerrado"), ("aplico", "cerrado"), ("entrevista", "cerrado"),
})

# G2
ETIQUETA_RECLUTADOR = {
    "interesado": "Mostró interés", "invitado": "Invitado a aplicar", "aplico": "Aplicó",
    "entrevista": "Entrevista", "oferta": "Oferta", "contratado": "Contratado",
    "rechazado": "Rechazado", "declinado": "Declinó", "retirado": "Se retiró", "cerrado": "Cerrada",
}
ETIQUETA_ESTUDIANTE = {
    "interesado": "Enviada", "invitado": "Invitación", "aplico": "En revisión",
    "entrevista": "Entrevista", "oferta": "Oferta", "contratado": "Contratado",
    "rechazado": "No seleccionado", "declinado": "Declinada", "retirado": "Retirada", "cerrado": "Cerrada",
}


def etiquetas(estado: str) -> dict:
    return {"etiqueta_reclutador": ETIQUETA_RECLUTADOR[estado], "etiqueta_estudiante": ETIQUETA_ESTUDIANTE[estado]}


def se_puede(actual: str, nuevo: str) -> bool:
    return (actual, nuevo) in CAMBIOS_PERMITIDOS


# El camino hacia adelante, en orden: saltarse un paso da «primero tiene que pasar por…».
CAMINO = ("interesado", "invitado", "aplico", "entrevista", "oferta", "contratado")


def mensaje_de_cambio(actual: str, nuevo: str, para: str = "reclutador") -> str:
    """El mensaje propio de un cambio que no se permite (F29):

    - saltarse un paso hacia adelante: «… todavía no puede pasar a Oferta: primero tiene que pasar por Entrevista.»;
    - rechazar con una oferta pendiente: «… primero retira la oferta.»;
    - lo demás (regresar, o desde un estado final): «Esta postulación ya no se puede mover a …».
    """
    etiquetas_ = ETIQUETA_RECLUTADOR if para == "reclutador" else ETIQUETA_ESTUDIANTE
    if actual == "oferta" and nuevo == "rechazado":
        return "No se puede rechazar a alguien con una oferta pendiente: primero retira la oferta."
    if actual in CAMINO and nuevo in CAMINO and CAMINO.index(nuevo) > CAMINO.index(actual) + 1             and actual != "contratado":
        falta = CAMINO[CAMINO.index(actual) + 1]
        return (f"Esta postulación todavía no puede pasar a {etiquetas_[nuevo]}: "
                f"primero tiene que pasar por {etiquetas_[falta]}.")
    return f"Esta postulación ya no se puede mover a {etiquetas_[nuevo]}."


def revisar_cambio(actual: str, nuevo: str, para: str = "reclutador") -> None:
    """422 `regla_de_negocio` con el mensaje propio si el cambio no se permite."""
    if not se_puede(actual, nuevo):
        raise ErrorDeAPI(422, "regla_de_negocio", mensaje_de_cambio(actual, nuevo, para))


# --- Espera (versión 8) ---------------------------------------------------------------------
# Cuántos días lleva un candidato esperando a la empresa: a los 7 pide atención, a los 14 es urgente,
# a los 21 está por cerrarse y a los 30 se cierra solo (tareas.cerrar_sin_respuesta).
DIAS_PARA_CERRAR_SIN_RESPUESTA = 30
NIVELES_DE_ESPERA = ((21, "por_cerrar"), (14, "urgente"), (7, "atencion"))


def espera(dias: int | None) -> dict | None:
    """`{dias, nivel, cierra_en_dias}` o None si no espera a la empresa. `nivel` es None antes de 7 días."""
    if dias is None:
        return None
    nivel = next((n for minimo, n in NIVELES_DE_ESPERA if dias >= minimo), None)
    return {"dias": dias, "nivel": nivel, "cierra_en_dias": max(DIAS_PARA_CERRAR_SIN_RESPUESTA - dias, 0)}
