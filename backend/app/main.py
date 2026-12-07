"""Arma la aplicación: orígenes permitidos, número de petición, errores y rutas.

Se arranca con:  uvicorn app.main:crear_app --factory --host 0.0.0.0 --port 8000
"""
import time
from contextlib import asynccontextmanager
from pathlib import Path

from alembic.config import Config as ConfigDeAlembic
from alembic.script import ScriptDirectory
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.archivos import Almacen, AlmacenSupabase
from app.base_de_datos import Base
from app.config import Configuracion, configuracion
from app.errores import ErrorDeAPI, MENSAJE_INTERNO, registrar_manejadores, respuesta_de_error
from app.registro import (anotar_peticion, configurar_registro, numero_de_peticion, peticion_actual,
                          registro)
from app.rutas import (admin, catalogos, empresa, estudiante, estudiante_documentos, estudiante_postulaciones,
                       estudiante_vacantes, notificaciones, reclutador, reclutador_candidatos,
                       reclutador_postulaciones,
                       salud, vacantes)
from app.rutas import admin_ia
from app.rutas import registro as rutas_registro
from app.sesion import RevisorDeComprobantes

CARPETA_BACKEND = Path(__file__).resolve().parent.parent


def ultima_migracion() -> str:
    """La última migración que trae el código (backend/migrations/versions)."""
    config = ConfigDeAlembic(str(CARPETA_BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(CARPETA_BACKEND / "migrations"))
    return ScriptDirectory.from_config(config).get_current_head()


class _PeticionMuyGrande(Exception):
    pass


class MiddlewareDePeticion:
    """Número de petición, límite de tamaño, línea del registro y el 500 de último recurso."""

    def __init__(self, app, limite_bytes: int):
        self.app = app
        self.limite_bytes = limite_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        encabezados = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
        peticion = numero_de_peticion(encabezados.get("x-peticion"))
        token = peticion_actual.set(peticion)
        scope.setdefault("state", {})["peticion"] = peticion
        inicio = time.perf_counter()
        estado = {"codigo": 500, "empezada": False, "muy_grande": False}

        async def send_con_numero(mensaje):
            if estado["muy_grande"] and not estado["empezada"]:
                return      # se ignora lo que conteste la app: va el 413 (ver abajo)
            if mensaje["type"] == "http.response.start":
                estado["codigo"] = mensaje["status"]
                estado["empezada"] = True
                mensaje.setdefault("headers", [])
                mensaje["headers"] = [h for h in mensaje["headers"] if h[0].lower() != b"x-peticion"]
                mensaje["headers"].append((b"x-peticion", peticion.encode()))
            await send(mensaje)

        async def contestar(error: ErrorDeAPI):
            await respuesta_de_error(error, peticion)(scope, receive, send_con_numero)

        try:
            largo = encabezados.get("content-length")
            if largo is not None and (not largo.isdigit() or int(largo) > self.limite_bytes):
                # Se rechaza antes de leer el cuerpo.
                await contestar(_muy_grande(self.limite_bytes))
                return

            recibido = 0

            async def receive_con_limite():
                nonlocal recibido
                mensaje = await receive()
                if mensaje["type"] == "http.request":
                    recibido += len(mensaje.get("body", b""))
                    if recibido > self.limite_bytes:
                        estado["muy_grande"] = True
                        raise _PeticionMuyGrande()
                return mensaje

            try:
                await self.app(scope, receive_con_limite, send_con_numero)
            except _PeticionMuyGrande:
                pass
            except Exception:
                if not estado["muy_grande"]:
                    registro.exception("error sin manejar en %s %s", scope.get("method"), scope.get("path"))
                    if not estado["empezada"]:
                        await contestar(ErrorDeAPI(500, "error_interno", MENSAJE_INTERNO))
            if estado["muy_grande"] and not estado["empezada"]:
                # Pasó el límite a media lectura (sin Content-Length): 413, diga lo que diga la app.
                estado["muy_grande"] = False
                await contestar(_muy_grande(self.limite_bytes))
        finally:
            usuario = scope.get("state", {}).get("usuario_id")
            anotar_peticion(scope.get("method", "-"), scope.get("path", "-"), estado["codigo"],
                            (time.perf_counter() - inicio) * 1000, usuario)
            peticion_actual.reset(token)


def _muy_grande(limite: int) -> ErrorDeAPI:
    return ErrorDeAPI(413, "peticion_muy_grande",
                      f"La petición pesa más de {limite // (1024 * 1024)} MB.")


def crear_app(config: Configuracion | None = None, base: Base | None = None,
              almacen: Almacen | None = None, revisor: RevisorDeComprobantes | None = None) -> FastAPI:
    config = config or configuracion()
    configurar_registro(config.valores_secretos())

    @asynccontextmanager
    async def ciclo_de_vida(app: FastAPI):
        tareas = None
        if config.tareas_automaticas and hasattr(app.state.base, "motor"):
            from app.ia import IA, ConfiguracionIA
            from app.tareas import TareasEnSegundoPlano
            tareas = TareasEnSegundoPlano(app.state.base.motor, ia=IA(ConfiguracionIA()))
            tareas.iniciar()
        yield
        if tareas is not None:
            tareas.detener()
        app.state.base.cerrar()

    es_pruebas = config.entorno == "pruebas"
    app = FastAPI(
        title="Scout API",
        version="1",
        description=(
            "Backend de Scout. Todas las llamadas van bajo `/v1` y llevan el encabezado "
            "`Authorization: Bearer <comprobante de sesión de Supabase>`. "
            "Los errores siempre tienen el mismo formato (ver docs/api.md)."
        ),
        lifespan=ciclo_de_vida,
    )
    app.state.config = config
    app.state.base = base or Base(config.database_url.get_secret_value(), config.limite_consulta_ms)
    app.state.revisor = revisor or RevisorDeComprobantes(config)
    if almacen is None and config.supabase_service_role_key is not None:
        almacen = AlmacenSupabase(config.supabase_url, config.supabase_service_role_key.get_secret_value())
    app.state.almacen = almacen
    app.state.version_de_migraciones = ultima_migracion()

    registrar_manejadores(app)
    app.include_router(salud.router)
    app.include_router(reclutador.router)
    app.include_router(rutas_registro.router)
    app.include_router(empresa.router)
    app.include_router(catalogos.router)
    app.include_router(admin.router)
    app.include_router(admin_ia.router)
    app.include_router(notificaciones.router)
    app.include_router(vacantes.router)
    app.include_router(estudiante.router)
    app.include_router(estudiante_documentos.router)
    app.include_router(estudiante_vacantes.router)
    app.include_router(estudiante_postulaciones.router)
    app.include_router(reclutador_postulaciones.router)
    app.include_router(reclutador_candidatos.router)
    if es_pruebas:
        from app.rutas import pruebas
        app.include_router(pruebas.router)

    # El orden importa: el último que se agrega es el de más afuera.
    app.add_middleware(MiddlewareDePeticion, limite_bytes=config.limite_peticion_bytes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.origenes,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Peticion"],
        expose_headers=["X-Peticion"],
        max_age=600,
    )
    return app
