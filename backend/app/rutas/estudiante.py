"""App del estudiante: registro y perfil (/v1/estudiante/...).

Todo filtra por el id del estudiante que llama dentro del SQL: nunca se recibe el
id de un estudiante. Un id de algo de otro estudiante da el mismo 404 que uno
que no existe.
"""
from typing import Literal

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile
from sqlalchemy import Connection

from app import archivos
from app.base_de_datos import DependenciaDeConexion, DependenciaDeTransaccion, Transaccion
from app.consultas import catalogos as consultas_catalogos
from app.consultas import estudiantes as consultas
from app.consultas import registro as consultas_registro
from app.errores import CampoConError, ErrorDeAPI, error_de_validacion, no_encontrado
from app.modelos.errores import con_ejemplo, respuestas
from app.modelos.estudiante import (LISTAS_DEL_PERFIL, AreasDeInteres, CambiosDePerfil, HabilidadesDelEstudiante,
                                    Ids, IdiomasDelEstudiante, Modalidades, Prioridades, RegistroDeEstudiante,
                                    TiposDePuesto)
from app.permisos import EstudianteActual, estudiante_actual
from app.rutas.empresa import ligas_publicas
from app.rutas.registro import ya_registrado
from app.sesion import UsuarioActual, UsuarioSinRegistro, quien_llama

router = APIRouter(prefix="/v1/estudiante", tags=["estudiante: registro y perfil"])

_CONTESTA = "Contesta con el perfil completo, igual que `GET /v1/estudiante/yo`."

EJEMPLO_YO = {
    "id": "0b7c2a9e-1b2c-4d3e-8f90-123456789abc", "nombre_completo": "Ana García",
    "foto_url": "https://<proyecto>.supabase.co/storage/v1/object/public/fotos/estudiantes/…/foto/….jpg",
    "portada_url": None, "ciudad": {"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"},
    "universidad": {"id": 4, "nombre": "Instituto Tecnológico Autónomo de México", "siglas": "ITAM"},
    "carrera": {"id": 12, "nombre": "Ciencia de Datos"}, "semestre": 7, "promedio": "8.70",
    "fecha_graduacion": "2027-06-01", "bio": "Datos y café", "sobre_mi": None, "linkedin_url": None,
    "github_url": "https://github.com/ana", "portafolio_url": None, "horas_por_semana": 30,
    "disponible_desde": "2027-01-11", "sueldo_minimo_deseado": "10000.00", "ignora_sueldo_no_divulgado": False,
    "perfil_visible": True,
    "registro_terminado_en": "2026-11-30T16:00:00Z",
    "areas_interes": [{"id": 2, "nombre": "Datos"}], "tipos_puesto": ["practicas_profesionales"],
    "modalidades": ["hibrido", "remoto"], "ciudades_deseadas": [{"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"}],
    "habilidades": [{"id": 1, "nombre": "Python", "tipo": "tecnica", "aprobada": True, "nivel": "domina"}],
    "prioridades": ["ciudad", "sueldo", "modalidad"],
    "idiomas": [{"id": 5, "nombre": "Inglés", "nivel": "C1", "certificacion": "TOEFL 108"}],
    "experiencias": [{"id": 1, "organizacion": "Banxico", "puesto": "Becaria", "fecha_inicio": "2025-06-01",
                      "fecha_fin": None, "descripcion": None}],
    "actividades": [], "proyectos": [{"id": 3, "titulo": "Modelo de abandono", "categoria": "Aprendizaje de máquina",
                                      "anio": 2026, "descripcion": None, "herramientas": "Python · XGBoost",
                                      "enlace": None, "imagen_url": None}],
    "perfil_completo": 70,
    "resumen": {"vistas_semana": 12, "vistas_por_dia": [1, 0, 3, 2, 0, 4, 2], "empresas_semana": 4, "postulaciones_activas": 3, "entrevistas": 1,
                "vacantes_guardadas": 5, "prioridades_disponibles": 4, "horas_tipicas_respuesta": 20},
}


def datos_del_estudiante(conexion: Connection, request: Request, estudiante_id, con_privado: bool = True,
                         de_la_empresa: set[int] | None = None) -> dict:
    """El perfil completo. Con `con_privado=False` (lo que ve un reclutador) no van `perfil_visible`,
    `registro_terminado_en`, `sueldo_minimo_deseado`, `ignora_sueldo_no_divulgado`, `prioridades`, `perfil_completo`
    ni `resumen`."""
    fila = consultas.perfil(conexion, estudiante_id)
    if fila is None:
        raise no_encontrado()
    liga = ligas_publicas(request)
    d = dict(fila)
    d["foto_url"] = liga(d.pop("foto_ruta")) if fila["foto_ruta"] else d.pop("foto_ruta")
    d["portada_url"] = liga(d.pop("portada_ruta")) if fila["portada_ruta"] else d.pop("portada_ruta")
    d["ciudad"] = ({"id": d["ciudad_id"], "nombre": d["ciudad_nombre"], "estado": d["ciudad_estado"]}
                   if d["ciudad_id"] is not None else None)
    d["universidad"] = ({"id": d["universidad_id"], "nombre": d["universidad_nombre"], "siglas": d["universidad_siglas"]}
                        if d["universidad_id"] is not None else None)
    d["carrera"] = {"id": d["carrera_id"], "nombre": d["carrera_nombre"]} if d["carrera_id"] is not None else None
    for k in ("ciudad_id", "ciudad_nombre", "ciudad_estado", "universidad_id", "universidad_nombre",
              "universidad_siglas", "carrera_id", "carrera_nombre"):
        d.pop(k)
    d["areas_interes"] = consultas.areas_interes(conexion, estudiante_id)
    d["tipos_puesto"] = consultas.tipos_puesto(conexion, estudiante_id)
    d["modalidades"] = consultas.modalidades(conexion, estudiante_id)
    d["ciudades_deseadas"] = consultas.ciudades_deseadas(conexion, estudiante_id)
    d["habilidades"] = consultas.habilidades(conexion, estudiante_id)
    d["prioridades"] = consultas.prioridades(conexion, estudiante_id)
    d["idiomas"] = consultas.idiomas(conexion, estudiante_id)
    for cual in LISTAS_DEL_PERFIL:
        d[cual] = consultas.lista(conexion, cual, estudiante_id)
    for p in d["proyectos"]:
        ruta = p.pop("imagen_ruta")
        p["imagen_url"] = liga(ruta) if ruta else None
    if con_privado:
        d["perfil_completo"] = consultas.perfil_completo(conexion, estudiante_id)
        d["resumen"] = consultas.resumen(conexion, estudiante_id)
    else:
        for k in ("perfil_visible", "registro_terminado_en", "sueldo_minimo_deseado", "ignora_sueldo_no_divulgado",
                  "prioridades"):
            d.pop(k)
        # Las que siguen en revisión no salen, salvo las que la empresa ya usa en sus vacantes (las ve el reclutador)
        d["habilidades"] = [h for h in d["habilidades"] if h["aprobada"] or h["id"] in (de_la_empresa or ())]
    return d


# --- Registro ---------------------------------------------------------------------------

@router.post(
    "/registro",
    status_code=201,
    summary="Registrarme como estudiante",
    description=(
        "Primer paso del registro (E1): crea la cuenta de Scout (rol estudiante) y el perfil con el nombre. "
        "Las casillas «Tengo 18 años o más» y «Acepto el aviso de privacidad y los términos» tienen que ir en "
        "`true` (422 `validacion`). Lo demás se va guardando con las llamadas del perfil y se termina con "
        "`POST /v1/estudiante/registro/terminar`.\n\nErrores: 409 `ya_registrado` si la cuenta ya tiene registro "
        "(de estudiante o de reclutador). Contesta 201 con el perfil, igual que `GET /v1/estudiante/yo`."
    ),
    responses=con_ejemplo({**EJEMPLO_YO, "registro_terminado_en": None}, 401, 409, 422, codigo=201),
)
def registrar(datos: RegistroDeEstudiante, request: Request,
              usuario: UsuarioActual | UsuarioSinRegistro = Depends(quien_llama),
              conexion: Connection = DependenciaDeConexion):
    if isinstance(usuario, UsuarioActual):
        raise ya_registrado()
    consultas_registro.bloquear(conexion, consultas_registro.CANDADO_USUARIO, str(usuario.id))
    if consultas_registro.ya_tiene_usuario(conexion, usuario.id):
        raise ya_registrado()
    consultas.crear(conexion, usuario.id, datos.nombre_completo)
    from app.consultas.usuarios import anotar_quien
    anotar_quien(conexion, usuario.id)
    return datos_del_estudiante(conexion, request, usuario.id)


@router.post(
    "/registro/terminar",
    summary="Terminar mi registro",
    description=(
        "Pone `registro_terminado_en` (E1). Pide nombre, universidad, carrera, semestre y al menos un área de "
        "interés; si falta algo, 422 `validacion` con **todo** lo que falta en `campos`. Si ya estaba terminado, "
        "no cambia la fecha. Sin registro terminado no se puede usar Descubrir.\n\n" + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_YO, 401, 403, 409, 422),
)
def terminar(request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
             conexion: Connection = DependenciaDeConexion):
    fila = consultas.bloquear(conexion, estudiante.usuario_id)
    faltan = [CampoConError(c, m) for c, m in (
        ("universidad_id", "Falta tu universidad."), ("carrera_id", "Falta tu carrera."),
        ("semestre", "Falta tu semestre.")) if fila[c] is None]
    if not fila["nombre_completo"]:
        faltan.insert(0, CampoConError("nombre_completo", "Falta tu nombre."))
    if not consultas.areas_interes(conexion, estudiante.usuario_id):
        faltan.append(CampoConError("areas_interes", "Elige al menos un área de interés."))
    if faltan:
        raise ErrorDeAPI(422, "validacion", "Para terminar tu registro faltan datos.", faltan)
    consultas.terminar_registro(conexion, estudiante.usuario_id)
    return datos_del_estudiante(conexion, request, estudiante.usuario_id)


@router.get(
    "/yo",
    summary="Mi perfil",
    description=(
        "El perfil completo del estudiante que llama: sus datos, las ligas públicas de la foto y la portada, sus "
        "listas (áreas, tipos de puesto, modalidades, ciudades, habilidades, idiomas, experiencias, actividades y "
        "proyectos), `perfil_completo` (0 a 100) y `resumen` (los números de `resumen_estudiante`).\n\n"
        "La app la llama al iniciar sesión: con 409 `registro_incompleto` va al registro; si "
        "`registro_terminado_en` es `null`, a terminarlo."
    ),
    responses=con_ejemplo(EJEMPLO_YO, 401, 403, 409),
)
def yo(request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
       conexion: Connection = DependenciaDeConexion):
    return datos_del_estudiante(conexion, request, estudiante.usuario_id)


# --- Perfil ---------------------------------------------------------------------------

@router.patch(
    "/perfil",
    summary="Cambiar datos de mi perfil",
    description=(
        "Cambia sólo los campos que lleguen (`null` borra el dato, salvo `nombre_completo` y `perfil_visible`). "
        "`fecha_graduacion` se guarda como el día 1 de su mes. `perfil_visible: false` hace que las empresas no "
        "lo encuentren ni lo inviten directamente. Ids de catálogo que no existen: 422 `referencia_invalida`.\n\n"
        + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_YO, 401, 403, 409, 422),
)
def cambiar_perfil(datos: CambiosDePerfil, request: Request,
                   estudiante: EstudianteActual = Depends(estudiante_actual),
                   conexion: Connection = DependenciaDeConexion):
    cambios = datos.model_dump(exclude_unset=True)
    for campo in ("nombre_completo", "perfil_visible"):
        if campo in cambios and cambios[campo] is None:
            raise error_de_validacion([CampoConError(campo, "No puede ir vacío.")])
    if cambios.get("fecha_graduacion") is not None:
        cambios["fecha_graduacion"] = cambios["fecha_graduacion"].replace(day=1)
    consultas.cambiar(conexion, estudiante.usuario_id, cambios)
    return datos_del_estudiante(conexion, request, estudiante.usuario_id)


_LISTAS = {
    "areas-interes": (AreasDeInteres, "Áreas de interés", "`{\"ids\": [2, 5]}`. Máximo 3."),
    "tipos-puesto": (TiposDePuesto, "Tipos de puesto que busca", "`{\"tipos\": [\"practicas_profesionales\"]}`."),
    "modalidades": (Modalidades, "Modalidades que acepta", "`{\"modalidades\": [\"hibrido\", \"remoto\"]}`."),
    "ciudades-deseadas": (Ids, "Ciudades donde le gustaría trabajar", "`{\"ids\": [7, 15]}`."),
    "habilidades": (HabilidadesDelEstudiante, "Mis habilidades",
                    "`{\"habilidades\": [{\"habilidad_id\": 1, \"nivel\": \"domina\"}]}`. `nivel`: `domina` (avanzado), `conoce` (intermedio) o `basico` (básico). "
                    "Habilidades aprobadas o en revisión (propuestas por cualquiera)."),
    "idiomas": (IdiomasDelEstudiante, "Mis idiomas",
                "`{\"idiomas\": [{\"idioma_id\": 5, \"nivel\": \"C1\", \"certificacion\": \"TOEFL 108\"}]}`."),
    "prioridades": (Prioridades, "Orden de mis preferencias (match)",
                    "`{\"preferencias\": [\"ciudad\", \"sueldo\", \"modalidad\"]}`: en orden de importancia, la "
                    "primera la más importante. Valores: `area_interes`, `tipo_puesto`, `modalidad`, `ciudad`, `sueldo`, "
                    "`disponibilidad`. Reemplaza el orden completo (lugares 1..n, sin huecos). Sólo las que llenó en "
                    "su perfil (si no, 422 `validacion`); las que no estén van después, empatadas; vacía = todas pesan "
                    "igual."),
}


def _filas_de_lista(cual: str, datos, conexion: Connection, estudiante_id) -> list[dict]:
    def sin_repetir(ids, campo):
        if len(set(ids)) != len(ids):
            raise error_de_validacion([CampoConError(campo, "No repitas elementos.")])

    def existen(tabla, ids):
        if ids and consultas.cuantos_existen(conexion, tabla, ids) != len(ids):
            raise ErrorDeAPI(422, "referencia_invalida", "Uno de los elementos no existe. Recarga la lista y vuelve a intentar.")

    if cual == "areas-interes":
        sin_repetir(datos.ids, "ids"); existen("area_interes", datos.ids)
        return [{"area_interes_id": i} for i in datos.ids]
    if cual == "ciudades-deseadas":
        sin_repetir(datos.ids, "ids"); existen("ciudad", datos.ids)
        return [{"ciudad_id": i} for i in datos.ids]
    if cual == "tipos-puesto":
        sin_repetir(datos.tipos, "tipos")
        return [{"tipo": t} for t in datos.tipos]
    if cual == "modalidades":
        sin_repetir(datos.modalidades, "modalidades")
        return [{"modalidad": m} for m in datos.modalidades]
    if cual == "habilidades":
        ids = [h.habilidad_id for h in datos.habilidades]
        sin_repetir(ids, "habilidades")
        if set(ids) - consultas_catalogos.habilidades_usables(conexion, estudiante_id, ids):
            raise ErrorDeAPI(422, "referencia_invalida", "Una de las habilidades no existe. Recarga la lista y vuelve a intentar.")
        return [h.model_dump() for h in datos.habilidades]
    if cual == "prioridades":
        sin_repetir(datos.preferencias, "preferencias")
        sin_llenar = [p for p in datos.preferencias if p not in consultas.preferencias_activas(conexion, estudiante_id)]
        if sin_llenar:
            raise error_de_validacion([CampoConError(
                "preferencias", f"Sólo puedes ordenar lo que llenaste en tu perfil. Falta: {', '.join(sin_llenar)}.")])
        return [{"preferencia": p, "posicion": i} for i, p in enumerate(datos.preferencias, start=1)]
    ids = [i.idioma_id for i in datos.idiomas]
    sin_repetir(ids, "idiomas"); existen("idioma", ids)
    return [i.model_dump() for i in datos.idiomas]


def _poner_lista(cual: str, modelo):
    def poner(datos: modelo, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
              conexion: Connection = DependenciaDeConexion):
        filas = _filas_de_lista(cual, datos, conexion, estudiante.usuario_id)
        consultas.reemplazar(conexion, cual, estudiante.usuario_id, filas)
        return datos_del_estudiante(conexion, request, estudiante.usuario_id)
    return poner


for _cual, (_modelo, _resumen, _detalle) in _LISTAS.items():
    router.add_api_route(
        f"/perfil/{_cual}", _poner_lista(_cual, _modelo), methods=["PUT"], summary=_resumen,
        description=f"**Reemplaza** la lista completa (vacía la quita). {_detalle}\n\n" + _CONTESTA,
        responses=con_ejemplo(EJEMPLO_YO, 401, 403, 409, 422), name=f"poner_{_cual.replace('-', '_')}")


@router.put(
    "/perfil/imagen/{cual}",
    summary="Subir mi foto o mi portada",
    description=(
        "`cual`: `foto` o `portada`. `multipart/form-data` con el campo `archivo`: JPG, PNG o WebP de hasta 5 MB, "
        "por su contenido real (422 `archivo_invalido`). La anterior se borra después de guardar la nueva.\n\n" + _CONTESTA
    ),
    responses=con_ejemplo(EJEMPLO_YO, 401, 403, 409, 413, 422, 503),
)
def imagen(cual: Literal["foto", "portada"], request: Request, archivo: UploadFile = File(...),
           estudiante: EstudianteActual = Depends(estudiante_actual),
           t: Transaccion = DependenciaDeTransaccion, almacen: archivos.Almacen = Depends(archivos.almacen)):
    limite = request.app.state.config.limite_archivo_bytes
    contenido = archivo.file.read(limite + 1)
    tipo, extension = archivos.revisar_archivo("fotos", contenido, limite)
    actual = consultas.bloquear(t.conexion, estudiante.usuario_id)
    anterior = actual[f"{cual}_ruta"]
    ruta = archivos.ruta_foto_estudiante(estudiante.usuario_id, cual, extension)
    archivos.subir_en_transaccion(t, almacen, "fotos", ruta, contenido, tipo)
    consultas.poner_imagen(t.conexion, estudiante.usuario_id, cual, ruta)
    if anterior:
        archivos.borrar_despues_de_confirmar(t, almacen, "fotos", anterior)
    return datos_del_estudiante(t.conexion, request, estudiante.usuario_id)


# --- Experiencias, actividades y proyectos -------------------------------------------

def _con_imagen(request: Request, cual: str, fila: dict) -> dict:
    if cual == "proyectos":
        ruta = fila.pop("imagen_ruta")
        fila["imagen_url"] = ligas_publicas(request)(ruta) if ruta else None
    return fila


def _rutas_de_lista(cual: str):
    _, _, modelo, modelo_cambios, _, obligatorios = LISTAS_DEL_PERFIL[cual]
    singular = {"experiencias": "experiencia", "actividades": "actividad", "proyectos": "proyecto"}[cual]

    def listar(request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
               conexion: Connection = DependenciaDeConexion):
        return [_con_imagen(request, cual, f) for f in consultas.lista(conexion, cual, estudiante.usuario_id)]

    def agregar(datos: modelo, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
                conexion: Connection = DependenciaDeConexion):
        nuevo = consultas.agregar(conexion, cual, estudiante.usuario_id, datos.model_dump())
        return _con_imagen(request, cual, consultas.uno(conexion, cual, estudiante.usuario_id, nuevo))

    def cambiar(id_: int, datos: modelo_cambios, request: Request,
                estudiante: EstudianteActual = Depends(estudiante_actual),
                conexion: Connection = DependenciaDeConexion):
        cambios = datos.model_dump(exclude_unset=True)
        for campo in obligatorios:
            if campo in cambios and cambios[campo] is None:
                raise error_de_validacion([CampoConError(campo, "No puede ir vacío.")])
        actual = consultas.uno(conexion, cual, estudiante.usuario_id, id_, bloquear_=True)
        if actual is None:
            raise no_encontrado()
        consultas.cambiar_de_lista(conexion, cual, estudiante.usuario_id, id_, cambios)
        return _con_imagen(request, cual, consultas.uno(conexion, cual, estudiante.usuario_id, id_))

    def borrar(id_: int, request: Request, estudiante: EstudianteActual = Depends(estudiante_actual),
               t: Transaccion = DependenciaDeTransaccion):
        actual = consultas.uno(t.conexion, cual, estudiante.usuario_id, id_, bloquear_=True)
        if actual is None:
            raise no_encontrado()
        consultas.borrar_de_lista(t.conexion, cual, estudiante.usuario_id, id_)
        if actual.get("imagen_ruta") and request.app.state.almacen is not None:
            archivos.borrar_despues_de_confirmar(t, request.app.state.almacen, "fotos", actual["imagen_ruta"])
        return Response(status_code=204)

    ejemplo = EJEMPLO_YO[cual][0] if EJEMPLO_YO[cual] else {"id": 4, "titulo": "Club de Datos ITAM",
                                                             "organizacion": "ITAM", "descripcion": None,
                                                             "fecha_inicio": "2025-01-01", "fecha_fin": None}
    errores = (401, 403, 409, 422)
    router.add_api_route(f"/{cual}", listar, methods=["GET"], summary=f"Mis {cual}",
                         description=f"La lista de {cual} del estudiante que llama.",
                         responses=con_ejemplo([ejemplo], 401, 403, 409), name=f"listar_{cual}")
    router.add_api_route(f"/{cual}", agregar, methods=["POST"], status_code=201, summary=f"Agregar {singular}",
                         description=f"Agrega una {singular} y contesta 201 con ella." if singular != "proyecto"
                         else "Agrega un proyecto y contesta 201 con él. La imagen se sube aparte "
                              "(`PUT /proyectos/{id}/imagen`).",
                         responses=con_ejemplo(ejemplo, *errores, codigo=201), name=f"agregar_{singular}")
    router.add_api_route(f"/{cual}/{{id_}}", cambiar, methods=["PATCH"], summary=f"Cambiar {singular}",
                         description="Cambia sólo los campos que lleguen. Si no es suya: 404.",
                         responses=con_ejemplo(ejemplo, 401, 403, 404, 409, 422), name=f"cambiar_{singular}")
    router.add_api_route(f"/{cual}/{{id_}}", borrar, methods=["DELETE"], status_code=204, summary=f"Borrar {singular}",
                         description="La borra y contesta 204. Si no es suya: 404.",
                         responses=respuestas(401, 403, 404, 409), name=f"borrar_{singular}")


for _cual in LISTAS_DEL_PERFIL:
    _rutas_de_lista(_cual)


@router.put(
    "/proyectos/{id_}/imagen",
    summary="Imagen de un proyecto",
    description=(
        "`multipart/form-data` con `archivo`: JPG, PNG o WebP de hasta 5 MB (422 `archivo_invalido`). La anterior se "
        "borra después de guardar la nueva. Si el proyecto no es suyo: 404. Contesta con el proyecto."
    ),
    responses=con_ejemplo(EJEMPLO_YO["proyectos"][0], 401, 403, 404, 409, 413, 422, 503),
)
def imagen_de_proyecto(id_: int, request: Request, archivo: UploadFile = File(...),
                       estudiante: EstudianteActual = Depends(estudiante_actual),
                       t: Transaccion = DependenciaDeTransaccion,
                       almacen: archivos.Almacen = Depends(archivos.almacen)):
    actual = consultas.uno(t.conexion, "proyectos", estudiante.usuario_id, id_, bloquear_=True)
    if actual is None:
        raise no_encontrado()
    limite = request.app.state.config.limite_archivo_bytes
    contenido = archivo.file.read(limite + 1)
    tipo, extension = archivos.revisar_archivo("fotos", contenido, limite)
    ruta = archivos.ruta_foto_estudiante(estudiante.usuario_id, "proyectos", extension)
    archivos.subir_en_transaccion(t, almacen, "fotos", ruta, contenido, tipo)
    consultas.poner_imagen_de_proyecto(t.conexion, estudiante.usuario_id, id_, ruta)
    if actual["imagen_ruta"]:
        archivos.borrar_despues_de_confirmar(t, almacen, "fotos", actual["imagen_ruta"])
    return _con_imagen(request, "proyectos", consultas.uno(t.conexion, "proyectos", estudiante.usuario_id, id_))
