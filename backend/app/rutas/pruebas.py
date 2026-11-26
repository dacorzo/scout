"""Rutas que SÓLO existen con ENTORNO=pruebas, para provocar cada error.

No salen en /docs y no se montan en local ni en producción.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile
from sqlalchemy import Connection

from app import archivos
from app.base_de_datos import DependenciaDeConexion, DependenciaDeTransaccion, Transaccion
from app.consultas import pruebas as consultas
from app.modelos import largos
from app.modelos.base import Entrada
from app.modelos.tipos import Texto
from app.paginas import PedidoDePagina, armar_pagina, pedido_de_pagina
from app.permisos import (EstudianteActual, ReclutadorActual, UsuarioActual, estudiante_actual,
                          reclutador_actual, reclutador_administrador, usuario_registrado,
                          vacante_de_mi_empresa)

router = APIRouter(prefix="/v1/_pruebas", include_in_schema=False)


class NuevaCarrera(Entrada):
    nombre: Texto(largos.CARRERA_NOMBRE)


class ValoresDeEmpresa(Entrada):
    valores: list[int]


@router.get("/vacantes/{vacante_id}")
def ver_vacante(vacante_id: int, reclutador: ReclutadorActual = Depends(reclutador_actual),
                conexion: Connection = DependenciaDeConexion):
    return {"id": vacante_de_mi_empresa(conexion, reclutador, vacante_id)}


@router.post("/solo-administrador")
def solo_administrador(reclutador: ReclutadorActual = Depends(reclutador_administrador)):
    return {"ok": True}


@router.post("/empresa/valores")
def valores(datos: ValoresDeEmpresa, reclutador: ReclutadorActual = Depends(reclutador_actual),
            conexion: Connection = DependenciaDeConexion):
    for valor_id in datos.valores:
        consultas.agregar_valor_a_empresa(conexion, reclutador.empresa_id, valor_id)
    return {"ok": True}


@router.post("/empresa/carrera-que-no-existe")
def referencia_invalida(reclutador: ReclutadorActual = Depends(reclutador_actual),
                        conexion: Connection = DependenciaDeConexion):
    consultas.agregar_carrera_a_empresa(conexion, reclutador.empresa_id, 999_999)
    return {"ok": True}


@router.post("/carreras")
def crear_carrera(datos: NuevaCarrera, usuario: UsuarioActual = Depends(usuario_registrado),
                  conexion: Connection = DependenciaDeConexion):
    return {"id": consultas.crear_carrera(conexion, datos.nombre)}


@router.post("/carreras/guarda-y-falla")
def guarda_y_falla(datos: NuevaCarrera, usuario: UsuarioActual = Depends(usuario_registrado),
                   conexion: Connection = DependenciaDeConexion):
    consultas.crear_carrera(conexion, datos.nombre)
    raise RuntimeError("falla a propósito después de guardar")


@router.get("/lento")
def lento(segundos: float = 3, usuario: UsuarioActual = Depends(usuario_registrado),
          conexion: Connection = DependenciaDeConexion):
    consultas.dormir(conexion, segundos)
    return {"ok": True}


@router.get("/falla")
def falla():
    raise RuntimeError("detalle interno que no debe salir: /ruta/secreta.py línea 42")


@router.get("/notificaciones")
def notificaciones(pedido: PedidoDePagina = Depends(pedido_de_pagina),
                   usuario: UsuarioActual = Depends(usuario_registrado),
                   conexion: Connection = DependenciaDeConexion):
    filas = consultas.notificaciones(conexion, usuario.id, **pedido.parametros())
    return armar_pagina(filas, pedido, lambda f: f["creada_en"], lambda f: f["id"])


@router.post("/documentos")
def subir_documento(request: Request, archivo: UploadFile = File(...),
                    fallar_la_base: bool = Query(False),
                    estudiante: EstudianteActual = Depends(estudiante_actual),
                    t: Transaccion = DependenciaDeTransaccion,
                    almacen: archivos.Almacen = Depends(archivos.almacen)):
    limite = request.app.state.config.limite_archivo_bytes
    contenido = archivo.file.read(limite + 1)
    tipo, _ = archivos.revisar_archivo("documentos", contenido, limite)
    ruta = archivos.ruta_documento_estudiante(estudiante.usuario_id)
    archivos.subir_en_transaccion(t, almacen, "documentos", ruta, contenido, tipo)
    dueno = UUID(int=0) if fallar_la_base else estudiante.usuario_id   # UUID(0) no existe → falla la base
    documento_id = consultas.guardar_documento(t.conexion, dueno, "cv.pdf", ruta, len(contenido))
    return {"id": documento_id, "ruta": ruta}
