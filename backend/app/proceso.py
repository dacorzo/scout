"""Lo que comparten las dos apps en el camino de una postulación: mover de estado,
avisar (tabla de notificaciones del encargo) y armar lo que ve cada quien.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import Connection

from app import archivos, estados
from app.consultas import notificaciones
from app.consultas import postulaciones as consultas
from app.consultas import proceso as consultas_proceso
from app.registro import registro

NOMBRE_DE_DOCUMENTO = {
    "cv": "CV", "carta_recomendacion": "Carta de recomendación", "carta_motivacion": "Carta de motivación",
    "kardex": "Kárdex", "portafolio": "Portafolio", "comprobante_inscripcion": "Comprobante de inscripción",
}


def mover(conexion: Connection, postulacion, nuevo: str, para: str = "reclutador", mensaje: str | None = None,
          **columnas) -> None:
    """Revisa el cambio con la tabla de la base (mensaje propio) y lo hace con las columnas que lo acompañan."""
    estados.revisar_cambio(postulacion["estado"], nuevo, para)
    if mensaje is not None:
        consultas.mensaje_de_historial(conexion, mensaje)
    consultas.cambiar_estado(conexion, postulacion["id"], nuevo, **columnas)
    if mensaje is not None:
        consultas.mensaje_de_historial(conexion, None)


# --- Notificaciones (a quién le llega cada cosa) ------------------------------------------

def al_estudiante(conexion: Connection, p, tipo: str, titulo: str, cuerpo: str | None = None,
                  entrevista_id: int | None = None) -> None:
    notificaciones.crear(conexion, [p["estudiante_id"]], tipo, titulo, cuerpo, vacante_id=p["vacante_id"],
                         postulacion_id=p["id"], entrevista_id=entrevista_id)


def a_la_empresa(conexion: Connection, p, tipo: str, titulo: str, cuerpo: str | None = None) -> None:
    notificaciones.a_reclutadores(conexion, p["empresa_id"], tipo, titulo, cuerpo, vacante_id=p["vacante_id"],
                                  postulacion_id=p["id"])


# --- Ligas a documentos (G8: siempre temporales) -------------------------------------------

def liga_temporal(almacen, ruta: str) -> dict | None:
    """La liga de 10 minutos, o None si Storage no está disponible (no tumba la pantalla entera)."""
    if almacen is None:
        return None
    try:
        return {"url": almacen.liga_temporal(ruta),
                "caduca_en": datetime.now(timezone.utc) + timedelta(minutes=archivos.MINUTOS_LIGA_TEMPORAL)}
    except Exception:
        registro.error("no se pudo pedir una liga temporal a Storage")
        return None


def documentos_con_liga(conexion: Connection, almacen, postulacion_id: int, con_quien: bool) -> list[dict]:
    docs = consultas_proceso.documentos_enviados(conexion, postulacion_id, con_quien)
    for d in docs:
        d["liga"] = liga_temporal(almacen, d.pop("ruta"))
        d["nombre"] = NOMBRE_DE_DOCUMENTO[d["tipo"]]
    return docs
