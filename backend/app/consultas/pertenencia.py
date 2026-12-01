"""¿Esto es de la empresa del reclutador? El filtro va dentro del SQL."""
from sqlalchemy import Connection, text


def vacante_de_empresa(conexion: Connection, vacante_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("SELECT id FROM vacante WHERE id = :vacante_id AND empresa_id = :empresa_id"),
        {"vacante_id": vacante_id, "empresa_id": empresa_id},
    ).scalar_one_or_none()


def postulacion_de_empresa(conexion: Connection, postulacion_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("""
            SELECT p.id
              FROM postulacion p
              JOIN vacante v ON v.id = p.vacante_id
             WHERE p.id = :postulacion_id
               AND v.empresa_id = :empresa_id
        """),
        {"postulacion_id": postulacion_id, "empresa_id": empresa_id},
    ).scalar_one_or_none()


def entrevista_de_empresa(conexion: Connection, entrevista_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("""SELECT en.postulacion_id FROM entrevista en
                  JOIN postulacion p ON p.id = en.postulacion_id JOIN vacante v ON v.id = p.vacante_id
                 WHERE en.id = :id AND v.empresa_id = :e"""),
        {"id": entrevista_id, "e": empresa_id}).scalar_one_or_none()


def oferta_de_empresa(conexion: Connection, oferta_id: int, empresa_id: int) -> int | None:
    return conexion.execute(
        text("""SELECT o.postulacion_id FROM oferta o
                  JOIN postulacion p ON p.id = o.postulacion_id JOIN vacante v ON v.id = p.vacante_id
                 WHERE o.id = :id AND v.empresa_id = :e"""),
        {"id": oferta_id, "e": empresa_id}).scalar_one_or_none()


def nota_visible(conexion: Connection, nota_id: int, empresa_id: int, reclutador_id) -> int | None:
    """La postulación de la nota si es de la empresa y el reclutador la puede ver (suya o compartida)."""
    return conexion.execute(
        text("""SELECT n.postulacion_id FROM nota_candidato n
                  JOIN postulacion p ON p.id = n.postulacion_id JOIN vacante v ON v.id = p.vacante_id
                 WHERE n.id = :id AND v.empresa_id = :e AND (n.autor_id = :r OR n.compartida_con_equipo)"""),
        {"id": nota_id, "e": empresa_id, "r": reclutador_id}).scalar_one_or_none()


def estudiante_para_empresa(conexion: Connection, estudiante_id, empresa_id: int, verificada: bool) -> bool:
    """¿El reclutador puede ver a este estudiante? Si tiene una postulación en una vacante de la empresa, o si
    tiene el perfil visible y el registro terminado y la empresa está verificada (R14)."""
    return conexion.execute(
        text("""SELECT EXISTS (
                    SELECT 1 FROM estudiante es WHERE es.usuario_id = :est
                       AND (EXISTS (SELECT 1 FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                                     WHERE p.estudiante_id = es.usuario_id AND v.empresa_id = :e)
                            OR (:verificada AND es.perfil_visible AND es.registro_terminado_en IS NOT NULL)))"""),
        {"est": estudiante_id, "e": empresa_id, "verificada": verificada}).scalar_one()
