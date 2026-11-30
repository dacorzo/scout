"""La empresa del reclutador: paso 3 del registro y perfil de empresa (/v1/reclutador/empresa...).

Cualquier reclutador de la empresa la ve; sólo su administrador la cambia (R7).
Nada de esto exige que la empresa esté verificada. Todo filtra por la
empresa_id del reclutador dentro del SQL: nunca se recibe un id de empresa.
"""
from typing import Literal

from fastapi import APIRouter, Depends, File, Request, UploadFile
from sqlalchemy import Connection

from app import archivos, dominios
from app.base_de_datos import DependenciaDeConexion, DependenciaDeTransaccion, Transaccion
from app.consultas import empresas as consultas
from app.consultas import registro as consultas_registro
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos.empresa import VALORES_MAXIMO, Beneficios, CambiosDeEmpresa, Cultura, EmpresaCompleta
from app.modelos.errores import respuestas
from app.permisos import ReclutadorActual, reclutador_actual, reclutador_administrador
from app.rutas.registro import nombre_ya_existe

router = APIRouter(prefix="/v1/reclutador/empresa", tags=["perfil de empresa"])

_CONTESTA = "Contesta con lo mismo que `GET /v1/reclutador/empresa`."


def ligas_publicas(request: Request):
    """La liga pública de una foto (espacio `fotos`). No necesita la llave de servicio."""
    almacen = request.app.state.almacen
    if almacen is not None:
        return almacen.liga_publica
    supabase_url = request.app.state.config.supabase_url
    return lambda ruta: archivos.liga_publica_de_foto(supabase_url, ruta)


def datos_de_empresa(conexion: Connection, request: Request, empresa_id: int) -> dict:
    """Lo que contestan todas las llamadas de este archivo."""
    fila = consultas.empresa(conexion, empresa_id)
    if fila is None:
        raise no_encontrado()
    liga = ligas_publicas(request)
    datos = dict(fila)
    datos["logo_url"] = liga(fila["logo_ruta"]) if fila["logo_ruta"] else None
    datos["portada_url"] = liga(fila["portada_ruta"]) if fila["portada_ruta"] else None
    datos["ciudad"] = ({"id": fila["ciudad_id"], "nombre": fila["ciudad_nombre"], "estado": fila["ciudad_estado"]}
                       if fila["ciudad_id"] is not None else None)
    datos["valores"] = consultas.valores(conexion, empresa_id)
    datos["carreras"] = consultas.carreras(conexion, empresa_id)
    datos["beneficios"] = consultas.beneficios(conexion, empresa_id)
    return datos


@router.get(
    "",
    response_model=EmpresaCompleta,
    summary="Mi empresa",
    description=(
        "Todos los datos de la empresa del reclutador que llama: los del registro y del perfil, las ligas "
        "públicas del logo y la portada, sus valores (con `aprobado: false` los que agregó con «Otro»), "
        "carreras, beneficios en orden, `estado_verificacion` y cuántos reclutadores tiene. "
        "Cualquier reclutador de la empresa la puede ver, esté o no verificada."
    ),
    responses=respuestas(401, 403, 409),
)
def ver(request: Request, reclutador: ReclutadorActual = Depends(reclutador_actual),
        conexion: Connection = DependenciaDeConexion):
    return datos_de_empresa(conexion, request, reclutador.empresa_id)


@router.patch(
    "",
    response_model=EmpresaCompleta,
    summary="Cambiar datos de mi empresa",
    description=(
        "Sólo para el administrador de la empresa. Cambia sólo los campos que lleguen (`null` borra el dato, "
        "salvo `nombre`). No se pueden cambiar `estado_verificacion`, `dominio_correo` ni "
        "`cupo_invitaciones_mes` (422 `validacion`, «Este campo no existe.»).\n\n"
        "Si cambia `sitio_web` y la empresa está `en_revision`, se vuelve a revisar: si ahora coincide con el "
        "dominio del correo, se verifica sola. Si ya estaba `verificada` o `rechazada`, no cambia de estado.\n\n"
        + _CONTESTA
    ),
    responses=respuestas(401, 403, 409, 422),
)
def cambiar(datos: CambiosDeEmpresa, request: Request,
            reclutador: ReclutadorActual = Depends(reclutador_administrador),
            conexion: Connection = DependenciaDeConexion):
    cambios = datos.model_dump(exclude_unset=True)
    if "nombre" in cambios and cambios["nombre"] is None:
        raise error_de_validacion([CampoConError("nombre", "No puede ir vacío.")])
    actual = consultas.bloquear_empresa(conexion, reclutador.empresa_id)
    if actual is None:
        raise no_encontrado()
    if "nombre" in cambios:
        consultas_registro.bloquear(conexion, consultas_registro.CANDADO_NOMBRE, cambios["nombre"].lower())
        if consultas_registro.nombre_ocupado(conexion, cambios["nombre"], salvo_empresa_id=reclutador.empresa_id):
            raise nombre_ya_existe()
    consultas.cambiar(conexion, reclutador.empresa_id, cambios)
    if ("sitio_web" in cambios and actual["estado_verificacion"] == "en_revision"
            and dominios.coincide_con_el_sitio(actual["dominio_correo"], cambios["sitio_web"])):
        consultas.verificar(conexion, reclutador.empresa_id, "dominio")
    return datos_de_empresa(conexion, request, reclutador.empresa_id)


@router.put(
    "/cultura",
    response_model=EmpresaCompleta,
    summary="Valores y carreras de mi empresa (paso 3)",
    description=(
        "Sólo para el administrador de la empresa. **Reemplaza** los valores y las carreras por los que "
        "lleguen (listas vacías los quitan).\n\n"
        "- Máximo 3 entre `valores` y `valor_nuevo`, sin repetir (422 `validacion`).\n"
        "- `valor_nuevo` es «Otro»: si ya existe un valor con ese nombre (sin importar mayúsculas) se usa ese; "
        "si no, se crea sin aprobar. Sólo lo ve esta empresa hasta que se apruebe.\n"
        "- Los ids tienen que existir (422 `referencia_invalida`). Un valor sin aprobar sólo se acepta si ya "
        "era de esta empresa.\n\n" + _CONTESTA
    ),
    responses=respuestas(401, 403, 409, 422),
)
def cultura(datos: Cultura, request: Request,
            reclutador: ReclutadorActual = Depends(reclutador_administrador),
            conexion: Connection = DependenciaDeConexion):
    campos: list[CampoConError] = []
    valores = list(datos.valores)
    if len(set(valores)) != len(valores):
        campos.append(CampoConError("valores", "No repitas valores."))
    if len(valores) + (1 if datos.valor_nuevo else 0) > VALORES_MAXIMO:
        campos.append(CampoConError("valores", "Elige máximo 3 valores, contando el nuevo."))
    if len(set(datos.carreras)) != len(datos.carreras):
        campos.append(CampoConError("carreras", "No repitas carreras."))
    if campos:
        raise error_de_validacion(campos)
    if consultas.bloquear_empresa(conexion, reclutador.empresa_id) is None:
        raise no_encontrado()
    if set(valores) - consultas.valores_elegibles(conexion, reclutador.empresa_id, valores):
        raise ErrorDeAPI(422, "referencia_invalida", "Uno de los valores no existe. Recarga la lista y vuelve a intentar.")
    if datos.valor_nuevo:
        nuevo_id = consultas.valor_por_nombre_o_nuevo(conexion, datos.valor_nuevo, reclutador.usuario_id)
        if nuevo_id in valores:
            raise error_de_validacion([CampoConError("valor_nuevo", "Ese valor ya está en tu lista.")])
        valores.append(nuevo_id)
    consultas.reemplazar_valores(conexion, reclutador.empresa_id, valores)
    consultas.reemplazar_carreras(conexion, reclutador.empresa_id, list(datos.carreras))
    return datos_de_empresa(conexion, request, reclutador.empresa_id)


@router.put(
    "/beneficios",
    response_model=EmpresaCompleta,
    summary="Beneficios de mi empresa",
    description=(
        "Sólo para el administrador de la empresa. **Reemplaza** la lista de beneficios y guarda el orden en "
        "que llegan (máximo 20; la lista vacía los quita).\n\n" + _CONTESTA
    ),
    responses=respuestas(401, 403, 409, 422),
)
def beneficios(datos: Beneficios, request: Request,
               reclutador: ReclutadorActual = Depends(reclutador_administrador),
               conexion: Connection = DependenciaDeConexion):
    if consultas.bloquear_empresa(conexion, reclutador.empresa_id) is None:
        raise no_encontrado()
    consultas.reemplazar_beneficios(conexion, reclutador.empresa_id, list(datos.beneficios))
    return datos_de_empresa(conexion, request, reclutador.empresa_id)


@router.put(
    "/imagen/{cual}",
    response_model=EmpresaCompleta,
    summary="Subir el logo o la portada",
    description=(
        "Sólo para el administrador de la empresa. `cual` es `logo` o `portada`. Se manda como "
        "`multipart/form-data` con el campo `archivo`: JPG, PNG o WebP de hasta 5 MB, por su contenido real "
        "(422 `archivo_invalido`). La imagen anterior se borra sólo después de guardar la nueva.\n\n" + _CONTESTA
    ),
    responses=respuestas(401, 403, 409, 413, 422, 503),
)
def imagen(cual: Literal["logo", "portada"], request: Request, archivo: UploadFile = File(...),
           reclutador: ReclutadorActual = Depends(reclutador_administrador),
           t: Transaccion = DependenciaDeTransaccion,
           almacen: archivos.Almacen = Depends(archivos.almacen)):
    limite = request.app.state.config.limite_archivo_bytes
    contenido = archivo.file.read(limite + 1)
    tipo, extension = archivos.revisar_archivo("fotos", contenido, limite)
    actual = consultas.bloquear_empresa(t.conexion, reclutador.empresa_id)
    if actual is None:
        raise no_encontrado()
    anterior = actual[f"{cual}_ruta"]
    ruta = archivos.ruta_imagen_empresa(reclutador.empresa_id, cual, extension)
    archivos.subir_en_transaccion(t, almacen, "fotos", ruta, contenido, tipo)
    consultas.poner_imagen(t.conexion, reclutador.empresa_id, cual, ruta)
    if anterior:
        archivos.borrar_despues_de_confirmar(t, almacen, "fotos", anterior)
    return datos_de_empresa(t.conexion, request, reclutador.empresa_id)
