"""SQL de las postulaciones.

Lo que ve el estudiante de una postulación (`COLUMNAS_PARA_ESTUDIANTE`) nunca
lleva notas, `motivo_rechazo`, quién de la empresa hizo cada cosa ni
`revisada_en`. Todo filtra por el dueño dentro del SQL: el estudiante por su
id, el reclutador por la empresa de la vacante.
"""
from datetime import datetime
from uuid import UUID

from sqlalchemy import Connection, RowMapping, text

COLUMNAS_PARA_ESTUDIANTE = """
    p.id, p.vacante_id, p.estado::text AS estado, p.origen::text AS origen, p.es_super_like, p.motivo,
    p.interes_en, p.invitado_en, p.invitacion_vence, p.nota_empresa, p.aplico_en, p.match_al_postular,
    p.mensaje_rechazo, p.cierre, p.creada_en, p.actualizada_en
"""


def del_estudiante(conexion: Connection, estudiante_id: UUID, postulacion_id: int | None = None,
                   vacante_id: int | None = None) -> dict | None:
    fila = conexion.execute(
        text(f"""SELECT {COLUMNAS_PARA_ESTUDIANTE} FROM postulacion p
                  WHERE p.estudiante_id = :e
                    AND (CAST(:p AS integer) IS NULL OR p.id = :p)
                    AND (CAST(:v AS integer) IS NULL OR p.vacante_id = :v)"""),
        {"e": estudiante_id, "p": postulacion_id, "v": vacante_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def bloquear(conexion: Connection, postulacion_id: int) -> RowMapping | None:
    """La postulación con lo que hace falta para cambiarla. Toma la fila (dos cambios a la vez van en fila)."""
    return conexion.execute(
        text("""SELECT p.id, p.estudiante_id, p.vacante_id, p.estado::text AS estado, p.origen::text AS origen,
                       p.es_super_like, p.interes_en, p.invitado_en, p.invitacion_vence, p.aplico_en,
                       v.empresa_id, v.titulo AS vacante_titulo, v.estado::text AS vacante_estado,
                       e.nombre AS empresa_nombre, es.nombre_completo AS estudiante_nombre
                  FROM postulacion p
                  JOIN vacante v ON v.id = p.vacante_id
                  JOIN empresa e ON e.id = v.empresa_id
                  JOIN estudiante es ON es.usuario_id = p.estudiante_id
                 WHERE p.id = :p
                 FOR UPDATE OF p"""),
        {"p": postulacion_id}).mappings().one_or_none()


def cambiar_estado(conexion: Connection, postulacion_id: int, estado: str, **columnas) -> None:
    """Cambia el estado y, en la misma sentencia, las columnas que acompañan el cambio (lista fija)."""
    permitidas = ("invitado_por", "invitado_en", "invitacion_vence", "aplico_en", "nota_empresa",
                  "match_al_postular", "match_formula", "motivo_rechazo", "mensaje_rechazo", "revisada_en",
                  "cierre")
    extra = [c for c in permitidas if c in columnas]
    asignaciones = ", ".join(["estado = CAST(:estado AS estado_postulacion)", *(f"{c} = :{c}" for c in extra)])
    conexion.execute(text(f"UPDATE postulacion SET {asignaciones} WHERE id = :p"),
                     {"p": postulacion_id, "estado": estado, **{c: columnas[c] for c in extra}})


def mensaje_de_historial(conexion: Connection, mensaje: str | None) -> None:
    """El mensaje que la regla del historial guarda con el próximo cambio de estado (versión 5)."""
    conexion.execute(text("SELECT set_config('scout.mensaje_historial', :m, true)"), {"m": mensaje or ""})


def historial(conexion: Connection, postulacion_id: int, con_quien: bool) -> list[dict]:
    quien = (", ph.cambiado_por, COALESCE(r.nombre_completo, es.nombre_completo) AS cambiado_por_nombre"
             if con_quien else "")
    filas = conexion.execute(
        text(f"""SELECT ph.estado_anterior::text AS estado_anterior, ph.estado::text AS estado, ph.mensaje,
                        ph.cambiado_en {quien}
                   FROM postulacion_historial ph
                   LEFT JOIN reclutador r ON r.usuario_id = ph.cambiado_por
                   LEFT JOIN estudiante es ON es.usuario_id = ph.cambiado_por
                  WHERE ph.postulacion_id = :p ORDER BY ph.cambiado_en, ph.id"""),
        {"p": postulacion_id}).mappings().all()
    return [dict(f) for f in filas]
