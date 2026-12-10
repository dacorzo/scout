"""Configuración del backend, leída de las variables de entorno (o de backend/.env).

Si falta una variable obligatoria, el backend no arranca y dice cuál falta,
sin mostrar ningún valor. Las llaves se guardan como SecretStr: aunque alguien
imprima la configuración, no salen.
"""
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, ValidationError, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ARCHIVO_ENV = Path(__file__).resolve().parent.parent / ".env"   # backend/.env

MB = 1024 * 1024


class ConfiguracionIncompleta(RuntimeError):
    """El backend no puede arrancar: falta o está mal una variable."""


class Configuracion(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ARCHIVO_ENV, env_file_encoding="utf-8", extra="ignore", case_sensitive=False,
        env_ignore_empty=True,   # «VARIABLE=» vacía cuenta como que falta (o toma su valor por omisión)
    )

    database_url: SecretStr
    supabase_url: str
    supabase_jwt_secret: SecretStr | None = None
    supabase_service_role_key: SecretStr | None = None
    origenes_permitidos: str
    entorno: Literal["local", "pruebas", "produccion"]
    limite_consulta_ms: int = Field(default=5000, gt=0)
    limite_archivo_bytes: int = Field(default=5 * MB, gt=0)
    limite_peticion_bytes: int = Field(default=6 * MB, gt=0)
    tareas_automaticas: bool = False      # true: el backend corre las tareas cada hora (app/tareas.py)
    anthropic_api_key: SecretStr | None = None   # la usa app/ia.py; aquí sólo para tacharla del registro

    @field_validator("supabase_url")
    @classmethod
    def _sin_diagonal_final(cls, valor: str) -> str:
        valor = valor.strip().rstrip("/")
        if not valor.startswith(("https://", "http://")):
            raise ValueError("tiene que empezar con https://")
        return valor

    @field_validator("origenes_permitidos")
    @classmethod
    def _origenes_validos(cls, valor: str) -> str:
        origenes = [o.strip().rstrip("/") for o in valor.split(",") if o.strip()]
        if not origenes:
            raise ValueError("tiene que tener al menos un origen")
        if "*" in origenes:
            raise ValueError("no se permite «*»")
        return ",".join(origenes)

    @field_validator("supabase_jwt_secret", "supabase_service_role_key", "anthropic_api_key", mode="before")
    @classmethod
    def _vacio_es_nada(cls, valor):
        return None if isinstance(valor, str) and not valor.strip() else valor

    @property
    def origenes(self) -> list[str]:
        return self.origenes_permitidos.split(",")

    @property
    def emisor_de_comprobantes(self) -> str:
        return f"{self.supabase_url}/auth/v1"

    def valores_secretos(self) -> list[str]:
        """Lo que nunca debe aparecer en el registro ni en una respuesta."""
        secretos = [self.database_url.get_secret_value()]
        for s in (self.supabase_jwt_secret, self.supabase_service_role_key, self.anthropic_api_key):
            if s is not None:
                secretos.append(s.get_secret_value())
        return [s for s in secretos if s]


def cargar_configuracion(**valores) -> Configuracion:
    """Lee la configuración. Si algo falta o está mal, dice qué variable, nunca el valor."""
    try:
        return Configuracion(**valores)
    except ValidationError as error:
        faltan, mal = [], []
        for e in error.errors(include_input=False, include_url=False):
            nombre = str(e["loc"][0]).upper() if e["loc"] else "?"
            (faltan if e["type"] == "missing" else mal).append(nombre)
        partes = []
        if faltan:
            partes.append("faltan estas variables: " + ", ".join(faltan))
        if mal:
            partes.append("estas variables tienen un valor no válido: " + ", ".join(mal))
        raise ConfiguracionIncompleta(
            "El backend no arranca: " + "; ".join(partes)
            + ". Ponlas en backend/.env (ver backend/.env.example)."
        ) from None


@lru_cache
def configuracion() -> Configuracion:
    return cargar_configuracion()


def url_para_psycopg2(url: str) -> str:
    """Supabase da la dirección como postgresql:// (a veces postgres://).

    SQLAlchemy 2.1 usaría con eso el controlador psycopg 3; se le indica
    psycopg2, que es el que usan las migraciones. (También lo usa
    migrations/env.py, para no tener dos versiones de lo mismo.)
    """
    for prefijo in ("postgres://", "postgresql://"):
        if url.startswith(prefijo):
            return "postgresql+psycopg2://" + url[len(prefijo):]
    return url


def database_url_sola() -> str:
    """SÓLO DATABASE_URL: de la terminal o, si no está, de backend/.env.

    No lee ni toca las demás variables. La usan las migraciones
    (migrations/env.py) y los scripts de backend/scripts/.
    """
    import os
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url and ARCHIVO_ENV.exists():
        for linea in ARCHIVO_ENV.read_text(encoding="utf-8").splitlines():
            linea = linea.strip()
            if linea.startswith("DATABASE_URL="):
                url = linea.split("=", 1)[1].strip().strip('"').strip("'")
                break
    if not url:
        raise RuntimeError(
            "Falta la variable de entorno DATABASE_URL. "
            "Ponla en backend/.env (ver backend/.env.example) o en la terminal."
        )
    return url
