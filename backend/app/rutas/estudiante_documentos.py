"""Documentos del estudiante (/v1/estudiante/documentos...): CV, cartas, kárdex… (E7).

Sólo PDF de hasta 5 MB, con el número de páginas leído del archivo. Viven en el
espacio privado `documentos`; las ligas siempre son temporales (G8).
"""
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from sqlalchemy import Connection

from app import archivos
from app.base_de_datos import DependenciaDeConexion, DependenciaDeTransaccion, Transaccion
from app.consultas import estudiantes as consultas
from app.errores import ErrorDeAPI, no_encontrado
from app.modelos import largos
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.estudiante import CambioDeDocumento, TipoDeDocumento
from app.permisos import EstudianteActual, estudiante_actual

router = APIRouter(prefix="/v1/estudiante/documentos", tags=["estudiante: documentos"])

EJEMPLO_DOCUMENTO = {"id": 7, "tipo": "cv", "nombre_archivo": "CV Ana García.pdf", "tamano_bytes": 182344,
                     "paginas": 1, "es_predeterminado": True, "subido_en": "2026-11-30T16:10:00Z"}


def _sin_ruta(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k != "ruta"}


def nombre_de_archivo(nombre: str | None) -> str:
    """El nombre que se muestra (nunca se usa para la ruta en Storage)."""
    nombre = re.sub(r"[\x00-\x1f\\/]", "", (nombre or "").strip()) or "documento.pdf"
    if not nombre.lower().endswith(".pdf"):
        nombre += ".pdf"
    return nombre[-largos.DOCUMENTO_NOMBRE_ARCHIVO:]


def liga(almacen: archivos.Almacen, ruta: str) -> dict:
    return {"url": almacen.liga_temporal(ruta),
            "caduca_en": datetime.now(timezone.utc) + timedelta(minutes=archivos.MINUTOS_LIGA_TEMPORAL)}


@router.get(
    "",
    summary="Mis documentos",
    description="Todos sus documentos (por tipo y del más nuevo al más viejo). No trae ligas: se piden con `/{id}/liga`.",
    responses=con_ejemplo([EJEMPLO_DOCUMENTO], 401, 403, 409),
)
def listar(estudiante: EstudianteActual = Depends(estudiante_actual), conexion: Connection = DependenciaDeConexion):
    return consultas.documentos(conexion, estudiante.usuario_id)


@router.post(
    "",
    status_code=201,
    summary="Subir un documento",
    description=(
        "`multipart/form-data` con `archivo` (PDF de hasta 5 MB, revisado por su contenido) y `tipo` (`cv`, "
        "`carta_recomendacion`, `carta_motivacion`, `kardex`, `portafolio`, `comprobante_inscripcion`). Se lee el "
        "número de páginas; si el PDF no se puede leer: 422 `archivo_invalido`. El primer CV queda como "
        "predeterminado. Contesta 201 con el documento."
    ),
    responses=con_ejemplo(EJEMPLO_DOCUMENTO, 401, 403, 409, 413, 422, 503, codigo=201),
)
def subir(request: Request, archivo: UploadFile = File(...), tipo: TipoDeDocumento = Form(...),
          estudiante: EstudianteActual = Depends(estudiante_actual),
          t: Transaccion = DependenciaDeTransaccion, almacen: archivos.Almacen = Depends(archivos.almacen)):
    limite = request.app.state.config.limite_archivo_bytes
    contenido = archivo.file.read(limite + 1)
    tipo_mime, _ = archivos.revisar_archivo("documentos", contenido, limite)
    paginas = archivos.paginas_del_pdf(contenido)
    consultas.bloquear(t.conexion, estudiante.usuario_id)       # dos subidas a la vez van una tras otra
    predeterminado = tipo == "cv" and not consultas.tiene_cv(t.conexion, estudiante.usuario_id)
    ruta = archivos.ruta_documento_estudiante(estudiante.usuario_id)
    archivos.subir_en_transaccion(t, almacen, "documentos", ruta, contenido, tipo_mime)
    nuevo = consultas.agregar_documento(t.conexion, estudiante.usuario_id, tipo, nombre_de_archivo(archivo.filename),
                                        ruta, len(contenido), min(paginas, 32767), predeterminado)
    return _sin_ruta(consultas.documento(t.conexion, estudiante.usuario_id, nuevo))


@router.patch(
    "/{documento_id}",
    summary="Hacer predeterminado un CV",
    description=(
        "`{\"es_predeterminado\": true}`: este CV pasa a ser el predeterminado y el anterior deja de serlo. Sólo "
        "CVs (422 `regla_de_negocio`). Si no es suyo: 404. Contesta con la lista de documentos."
    ),
    responses=con_ejemplo([EJEMPLO_DOCUMENTO], 401, 403, 404, 409, 422),
)
def predeterminar(documento_id: int, datos: CambioDeDocumento,
                  estudiante: EstudianteActual = Depends(estudiante_actual),
                  conexion: Connection = DependenciaDeConexion):
    consultas.bloquear(conexion, estudiante.usuario_id)
    doc = consultas.documento(conexion, estudiante.usuario_id, documento_id, bloquear_=True)
    if doc is None:
        raise no_encontrado()
    if doc["tipo"] != "cv":
        raise ErrorDeAPI(422, "regla_de_negocio", "Sólo un CV puede ser el predeterminado.")
    consultas.hacer_predeterminado(conexion, estudiante.usuario_id, documento_id)
    return consultas.documentos(conexion, estudiante.usuario_id)


@router.delete(
    "/{documento_id}",
    status_code=204,
    summary="Borrar un documento",
    description=(
        "Lo borra de su biblioteca y de Storage. Si era el CV predeterminado, el CV más reciente que quede pasa a "
        "serlo (E7). Las copias enviadas con sus postulaciones **no** se borran (G7). Si no es suyo: 404. 204 sin cuerpo."
    ),
    responses=respuestas(401, 403, 404, 409),
)
def borrar(documento_id: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
           t: Transaccion = DependenciaDeTransaccion):
    consultas.bloquear(t.conexion, estudiante.usuario_id)
    doc = consultas.documento(t.conexion, estudiante.usuario_id, documento_id, bloquear_=True)
    if doc is None:
        raise no_encontrado()
    consultas.borrar_documento(t.conexion, estudiante.usuario_id, documento_id)
    if doc["es_predeterminado"]:
        consultas.predeterminar_el_mas_reciente(t.conexion, estudiante.usuario_id)
    if request.app.state.almacen is not None:
        archivos.borrar_despues_de_confirmar(t, request.app.state.almacen, "documentos", doc["ruta"])
    return Response(status_code=204)


@router.get(
    "/{documento_id}/liga",
    summary="Liga para abrir un documento",
    description="Una liga temporal (10 minutos) para abrir o bajar el PDF. Si no es suyo: 404.",
    responses=con_ejemplo({"url": "https://<proyecto>.supabase.co/storage/v1/object/sign/documentos/…?token=…",
                           "caduca_en": "2026-11-30T16:20:00Z"}, 401, 403, 404, 409, 503),
)
def liga_de_documento(documento_id: int, estudiante: EstudianteActual = Depends(estudiante_actual),
                      conexion: Connection = DependenciaDeConexion,
                      almacen: archivos.Almacen = Depends(archivos.almacen)):
    doc = consultas.documento(conexion, estudiante.usuario_id, documento_id)
    if doc is None:
        raise no_encontrado()
    return liga(almacen, doc["ruta"])
