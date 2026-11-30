"""Qué puede ver cada quien.

El backend entra a la base con el usuario dueño de las tablas: la seguridad
por filas NO lo frena. Estas piezas son lo único que impide que alguien vea o
cambie lo ajeno.

Piezas: usuario_registrado, reclutador_actual, reclutador_administrador,
empresa_verificada, estudiante_actual, administrador_de_scout, y las de
pertenencia (vacante_de_mi_empresa, postulacion_de_mi_empresa).

Regla para todas las llamadas: toda consulta del reclutador filtra por su
empresa_id DENTRO del SQL (no después en Python), y toda consulta del
estudiante filtra por su id.
"""
from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends
from sqlalchemy import Connection

from app.base_de_datos import DependenciaDeConexion
from app.consultas import estudiantes as consultas_estudiantes
from app.consultas import pertenencia as consultas_pertenencia
from app.consultas import reclutadores as consultas_reclutadores
from app.errores import ErrorDeAPI, no_encontrado, registro_incompleto
from app.sesion import UsuarioActual, UsuarioSinRegistro, quien_llama


@dataclass(frozen=True)
class ReclutadorActual:
    usuario_id: UUID
    empresa_id: int
    papel: str
    estado_verificacion: str


@dataclass(frozen=True)
class EstudianteActual:
    usuario_id: UUID


def usuario_registrado(usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama)) -> UsuarioActual:
    if isinstance(usuario, UsuarioSinRegistro):
        raise registro_incompleto()
    return usuario


def reclutador_actual(
    usuario: UsuarioActual = Depends(usuario_registrado),
    conexion: Connection = DependenciaDeConexion,
) -> ReclutadorActual:
    if usuario.rol != "reclutador":
        raise ErrorDeAPI(403, "solo_reclutadores", "Esta sección es sólo para reclutadores.")
    fila = consultas_reclutadores.para_permisos(conexion, usuario.id)
    if fila is None:
        raise registro_incompleto()
    return ReclutadorActual(fila["usuario_id"], fila["empresa_id"], fila["papel"], fila["estado_verificacion"])


def reclutador_administrador(reclutador: ReclutadorActual = Depends(reclutador_actual)) -> ReclutadorActual:
    if reclutador.papel != "administrador":
        raise ErrorDeAPI(403, "solo_administrador", "Sólo el administrador de la empresa puede hacer esto.")
    return reclutador


def empresa_verificada(reclutador: ReclutadorActual = Depends(reclutador_actual)) -> ReclutadorActual:
    if reclutador.estado_verificacion != "verificada":
        raise ErrorDeAPI(403, "empresa_en_revision", "Tu empresa todavía está en revisión.")
    return reclutador


def estudiante_actual(
    usuario: UsuarioActual = Depends(usuario_registrado),
    conexion: Connection = DependenciaDeConexion,
) -> EstudianteActual:
    if usuario.rol != "estudiante":
        raise ErrorDeAPI(403, "solo_estudiantes", "Esta sección es sólo para estudiantes.")
    if not consultas_estudiantes.existe(conexion, usuario.id):
        raise registro_incompleto()
    return EstudianteActual(usuario.id)


# ---------------------------------------------------------------------------
# Pertenencia: si no existe o es de otra empresa, la respuesta es la misma.
# ---------------------------------------------------------------------------
def vacante_de_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, vacante_id: int) -> int:
    if consultas_pertenencia.vacante_de_empresa(conexion, vacante_id, reclutador.empresa_id) is None:
        raise no_encontrado()
    return vacante_id


def postulacion_de_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, postulacion_id: int) -> int:
    if consultas_pertenencia.postulacion_de_empresa(conexion, postulacion_id, reclutador.empresa_id) is None:
        raise no_encontrado()
    return postulacion_id


# ---------------------------------------------------------------------------
# Administradores de Scout (usuario.rol = 'administrador'). No es lo mismo que
# el administrador de una empresa (reclutador.papel = 'administrador').
# ---------------------------------------------------------------------------
def administrador_de_scout(usuario: UsuarioActual = Depends(usuario_registrado)) -> UsuarioActual:
    if usuario.rol != "administrador":
        raise ErrorDeAPI(403, "solo_administradores_de_scout", "Esta sección es sólo para administradores de Scout.")
    return usuario


def estudiante_con_registro_terminado(
    estudiante: EstudianteActual = Depends(estudiante_actual),
    conexion: Connection = DependenciaDeConexion,
) -> EstudianteActual:
    """E2: Descubrir, la Ficha y mostrar interés piden el registro terminado."""
    if not consultas_estudiantes.registro_terminado(conexion, estudiante.usuario_id):
        raise ErrorDeAPI(409, "registro_incompleto", "Termina tu registro para ver vacantes.")
    return estudiante


def entrevista_de_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, entrevista_id: int) -> int:
    """Devuelve la postulación de la entrevista; si no es de su empresa, 404."""
    postulacion = consultas_pertenencia.entrevista_de_empresa(conexion, entrevista_id, reclutador.empresa_id)
    if postulacion is None:
        raise no_encontrado()
    return postulacion


def oferta_de_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, oferta_id: int) -> int:
    postulacion = consultas_pertenencia.oferta_de_empresa(conexion, oferta_id, reclutador.empresa_id)
    if postulacion is None:
        raise no_encontrado()
    return postulacion


def nota_de_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, nota_id: int) -> int:
    """Sólo las notas que puede ver (suyas o compartidas); las demás, 404."""
    postulacion = consultas_pertenencia.nota_visible(conexion, nota_id, reclutador.empresa_id, reclutador.usuario_id)
    if postulacion is None:
        raise no_encontrado()
    return postulacion


def estudiante_para_mi_empresa(conexion: Connection, reclutador: ReclutadorActual, estudiante_id) -> None:
    if not consultas_pertenencia.estudiante_para_empresa(conexion, estudiante_id, reclutador.empresa_id,
                                                         reclutador.estado_verificacion == "verificada"):
        raise no_encontrado()
