"""SQL de las notas del reclutador (R16). Nunca las ve el estudiante.

Cada quien ve sus notas y las compartidas con el equipo. Una respuesta se ve
igual que la nota a la que responde (toma su `compartida_con_equipo`).
"""
from sqlalchemy import Connection, text

_NOTA = """n.id, n.postulacion_id, n.autor_id, r.nombre_completo AS autor_nombre, n.respuesta_a, n.texto,
           n.compartida_con_equipo, n.creada_en, n.actualizada_en"""


def visibles(conexion: Connection, postulacion_id: int, reclutador_id) -> list[dict]:
    return [dict(f) for f in conexion.execute(
        text(f"""SELECT {_NOTA} FROM nota_candidato n LEFT JOIN reclutador r ON r.usuario_id = n.autor_id
                  WHERE n.postulacion_id = :p AND (n.autor_id = :yo OR n.compartida_con_equipo)
                  ORDER BY n.creada_en, n.id"""), {"p": postulacion_id, "yo": reclutador_id}).mappings()]


def una(conexion: Connection, nota_id: int, bloquear_: bool = False) -> dict | None:
    fila = conexion.execute(
        text(f"SELECT {_NOTA} FROM nota_candidato n LEFT JOIN reclutador r ON r.usuario_id = n.autor_id "
             f"WHERE n.id = :id" + (" FOR UPDATE OF n" if bloquear_ else "")), {"id": nota_id}).mappings().one_or_none()
    return dict(fila) if fila else None


def crear(conexion: Connection, postulacion_id: int, autor_id, texto: str, compartida: bool,
          respuesta_a: int | None) -> int:
    return conexion.execute(
        text("""INSERT INTO nota_candidato (postulacion_id, autor_id, respuesta_a, texto, compartida_con_equipo)
                VALUES (:p, :a, :r, :t, :c) RETURNING id"""),
        {"p": postulacion_id, "a": autor_id, "r": respuesta_a, "t": texto, "c": compartida}).scalar_one()


def cambiar(conexion: Connection, nota_id: int, cambios: dict) -> None:
    if "texto" in cambios:
        conexion.execute(text("UPDATE nota_candidato SET texto = :t WHERE id = :id"), {"t": cambios["texto"], "id": nota_id})
    if "compartida_con_equipo" in cambios:
        # La nota y todas sus respuestas (a cualquier nivel) se ven igual.
        conexion.execute(
            text("""WITH RECURSIVE hilo AS (SELECT id FROM nota_candidato WHERE id = :id
                                            UNION ALL
                                            SELECT n.id FROM nota_candidato n JOIN hilo h ON n.respuesta_a = h.id)
                    UPDATE nota_candidato SET compartida_con_equipo = :c WHERE id IN (SELECT id FROM hilo)"""),
            {"c": cambios["compartida_con_equipo"], "id": nota_id})


def borrar(conexion: Connection, nota_id: int) -> None:
    conexion.execute(text("DELETE FROM nota_candidato WHERE id = :id"), {"id": nota_id})
