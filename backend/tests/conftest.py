"""Arreglo de las pruebas.

- Base: PostgreSQL 17 en Docker (testcontainers). En GitHub se usa el servicio
  de PostgreSQL del workflow (variable URL_BASE_DE_PRUEBAS).
- Por corrida, una sola vez: db/pruebas/00_auth_de_prueba.sql, `alembic upgrade
  head` y los datos de prueba.
- Cada prueba va en su propia transacción, que se deshace al terminar. Cada
  petición de la app abre ahí un punto de guardado (SAVEPOINT) que se confirma
  o se deshace igual que la transacción de verdad.
- Los comprobantes se firman con la llave de prueba (sólo vale con ENTORNO=pruebas).
- NUNCA se usa backend/.env: la configuración se arma aquí.
"""
import logging
import os
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit

import jwt
import psycopg2
import pytest
from alembic import command
from alembic.config import Config as ConfigDeAlembic
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.base_de_datos import fijar_limite_de_tiempo
from app.config import cargar_configuracion, url_para_psycopg2
from app.main import crear_app
from app.sesion import LLAVE_DE_PRUEBA

CARPETA_BACKEND = Path(__file__).resolve().parent.parent
CARPETA_DB = CARPETA_BACKEND.parent / "db"
SUPABASE_URL = "https://proyecto-de-prueba.supabase.co"
LIMITE_CONSULTA_MS = 500

# Datos de prueba (ids fijos)
ADMIN_A = uuid.UUID("00000000-0000-4000-8000-00000000000a")
MIEMBRO_A = uuid.UUID("00000000-0000-4000-8000-00000000000b")
RECLUTADOR_B = uuid.UUID("00000000-0000-4000-8000-00000000000c")
ESTUDIANTE = uuid.UUID("00000000-0000-4000-8000-00000000000d")
SIN_REGISTRO = uuid.UUID("00000000-0000-4000-8000-00000000000e")
ADMIN_SCOUT = uuid.UUID("00000000-0000-4000-8000-00000000000f")


# ---------------------------------------------------------------------------
# Registro: se guarda todo lo que se anota en la corrida (ver test_zz_registro.py)
# ---------------------------------------------------------------------------
class _Captura(logging.Handler):
    def __init__(self):
        super().__init__(level=logging.DEBUG)
        self.lineas: list[str] = []

    def emit(self, record):
        texto = record.getMessage()
        if record.exc_info:
            texto += "\n" + logging.Formatter().formatException(record.exc_info)
        self.lineas.append(texto)


CAPTURA = _Captura()
logging.getLogger("scout").addHandler(CAPTURA)       # lo del backend
for _otro in ("sqlalchemy", "uvicorn", "fastapi", "httpx", "alembic"):   # y lo de las bibliotecas
    logging.getLogger(_otro).addHandler(CAPTURA)
COMPROBANTES_EMITIDOS: list[str] = []


# ---------------------------------------------------------------------------
# Base de pruebas
# ---------------------------------------------------------------------------
def _es_local(url: str) -> bool:
    return urlsplit(url).hostname in ("localhost", "127.0.0.1", "::1", "postgres")


@pytest.fixture(scope="session")
def url_de_base():
    url = os.environ.get("URL_BASE_DE_PRUEBAS")
    if url:
        yield url
        return
    from testcontainers.postgres import PostgresContainer
    with PostgresContainer("postgres:17", driver=None) as pg:
        yield pg.get_connection_url()


@pytest.fixture(scope="session")
def motor(url_de_base):
    assert _es_local(url_de_base), "Las pruebas sólo corren contra una base local"
    # 1) auth.users de mentiras
    con = psycopg2.connect(url_de_base)
    con.autocommit = True
    with con.cursor() as cur:
        cur.execute((CARPETA_DB / "pruebas" / "00_auth_de_prueba.sql").read_text(encoding="utf-8"))
    con.close()
    # 2) migraciones (env.py lee DATABASE_URL de aquí y no de backend/.env)
    entorno_antes = dict(os.environ)
    os.environ["DATABASE_URL"] = url_de_base
    try:
        config = ConfigDeAlembic(str(CARPETA_BACKEND / "alembic.ini"))
        config.set_main_option("script_location", str(CARPETA_BACKEND / "migrations"))
        command.upgrade(config, "head")
    finally:
        os.environ.clear()
        os.environ.update(entorno_antes)
    motor = create_engine(url_para_psycopg2(url_de_base))
    with motor.begin() as c:
        _cargar_datos(c)
    # 3) los catálogos de db/datos/catalogos.sql (dos veces: no debe repetir nada)
    con = psycopg2.connect(url_de_base)
    con.autocommit = True
    with con.cursor() as cur:
        for _ in range(2):
            cur.execute((CARPETA_DB / "datos" / "catalogos.sql").read_text(encoding="utf-8"))
    con.close()
    yield motor
    motor.dispose()


def _cargar_datos(c):
    for uid, correo in [(ADMIN_A, "admin@a.mx"), (MIEMBRO_A, "miembro@a.mx"), (RECLUTADOR_B, "rec@b.mx"),
                        (ESTUDIANTE, "est@uni.mx"), (SIN_REGISTRO, "nuevo@x.mx"), (ADMIN_SCOUT, "equipo@scout.mx")]:
        c.execute(text("INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (:id, :email, now())"),
                  {"id": uid, "email": correo})
    for uid, rol in [(ADMIN_A, "reclutador"), (MIEMBRO_A, "reclutador"), (RECLUTADOR_B, "reclutador"),
                     (ESTUDIANTE, "estudiante"), (ADMIN_SCOUT, "administrador")]:
        c.execute(text("INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en) "
                       "VALUES (:id, CAST(:rol AS rol_usuario), true, now())"), {"id": uid, "rol": rol})
    a = c.execute(text("INSERT INTO empresa (nombre, sitio_web, dominio_correo, estado_verificacion, "
                       "metodo_verificacion, verificada_en) "
                       "VALUES ('Empresa A', 'a.mx', 'a.mx', 'verificada', 'dominio', now()) RETURNING id")).scalar_one()
    b = c.execute(text("INSERT INTO empresa (nombre) VALUES ('Empresa B') RETURNING id")).scalar_one()
    for uid, empresa, nombre, papel in [(ADMIN_A, a, "Ana Admin", "administrador"),
                                         (MIEMBRO_A, a, "Mario Miembro", "miembro"),
                                         (RECLUTADOR_B, b, "Berta B", "administrador")]:
        c.execute(text("INSERT INTO reclutador (usuario_id, empresa_id, nombre_completo, puesto, papel) "
                       "VALUES (:u, :e, :n, 'Líder de Talento', CAST(:p AS papel_reclutador))"),
                  {"u": uid, "e": empresa, "n": nombre, "p": papel})
    c.execute(text("INSERT INTO estudiante (usuario_id, nombre_completo) VALUES (:u, 'Esteban Estudiante')"),
              {"u": ESTUDIANTE})
    va = c.execute(text("INSERT INTO vacante (empresa_id, titulo) VALUES (:e, 'Vacante de A') RETURNING id"),
                   {"e": a}).scalar_one()
    vb = c.execute(text("INSERT INTO vacante (empresa_id, titulo) VALUES (:e, 'Vacante de B') RETURNING id"),
                   {"e": b}).scalar_one()
    for nombre in ("Innovación", "Transparencia", "Colaboración", "Autonomía"):
        c.execute(text("INSERT INTO valor (nombre) VALUES (:n)"), {"n": nombre})
    c.execute(text("INSERT INTO carrera (nombre) VALUES ('Actuaría')"))
    c.execute(text("CREATE TABLE IF NOT EXISTS public._ids_de_prueba (nombre text PRIMARY KEY, id int)"))
    c.execute(text("INSERT INTO public._ids_de_prueba VALUES ('empresa_a', :a), ('empresa_b', :b), "
                   "('vacante_a', :va), ('vacante_b', :vb)"), {"a": a, "b": b, "va": va, "vb": vb})


@pytest.fixture(scope="session")
def ids(motor):
    with motor.connect() as c:
        return dict(c.execute(text("SELECT nombre, id FROM public._ids_de_prueba")).all())


@pytest.fixture
def conexion(motor):
    """La transacción de la prueba: todo lo que haga se deshace al final."""
    with motor.connect() as c:
        t = c.begin()
        try:
            yield c
        finally:
            t.rollback()


class BaseDePrueba:
    """Como app.base_de_datos.Base, pero cada petición es un SAVEPOINT dentro de la prueba."""

    def __init__(self, conexion, limite_ms=LIMITE_CONSULTA_MS):
        self.conexion = conexion
        self.limite_ms = limite_ms
        self.transacciones_abiertas = 0

    @contextmanager
    def transaccion(self):
        self.transacciones_abiertas += 1
        with self.conexion.begin_nested():
            fijar_limite_de_tiempo(self.conexion, self.limite_ms)
            yield self.conexion

    def cerrar(self):
        pass


class AlmacenFalso:
    def __init__(self):
        self.archivos: dict[tuple[str, str], tuple[bytes, str]] = {}
        self.fallar_copia_numero: int | None = None    # la copia número N falla (para probar G7)
        self.copias = 0

    def subir(self, espacio, ruta, contenido, tipo):
        self.archivos[(espacio, ruta)] = (contenido, tipo)

    def copiar(self, espacio, origen, destino):
        from app.errores import ErrorDeAPI
        self.copias += 1
        if self.fallar_copia_numero is not None and self.copias == self.fallar_copia_numero:
            raise ErrorDeAPI(503, "almacenamiento_no_disponible",
                             "No pudimos guardar el archivo. Intenta de nuevo en un momento.")
        if (espacio, origen) not in self.archivos:
            raise ErrorDeAPI(503, "almacenamiento_no_disponible",
                             "No pudimos guardar el archivo. Intenta de nuevo en un momento.")
        self.archivos[(espacio, destino)] = self.archivos[(espacio, origen)]

    def liga_temporal(self, ruta):
        return f"https://falso/documentos/{ruta}?token=x"

    def liga_publica(self, ruta):
        return f"https://falso/fotos/{ruta}"

    def borrar(self, espacio, ruta):
        self.archivos.pop((espacio, ruta), None)


def config_de_pruebas(url="postgresql://nadie:nada@127.0.0.1:1/nada", **cambios):
    valores = dict(
        _env_file=None,
        database_url=url,
        supabase_url=SUPABASE_URL,
        origenes_permitidos="http://localhost:3000",
        entorno="pruebas",
        limite_consulta_ms=LIMITE_CONSULTA_MS,
        # Todo explícito: nada de la terminal ni de backend/.env llega a las pruebas.
        supabase_jwt_secret=None,
        supabase_service_role_key=None,
        anthropic_api_key=None,
        limite_archivo_bytes=5 * 1024 * 1024,
        limite_peticion_bytes=6 * 1024 * 1024,
    )
    valores.update(cambios)
    return cargar_configuracion(**valores)


@pytest.fixture
def almacen():
    return AlmacenFalso()


@pytest.fixture
def base(conexion):
    return BaseDePrueba(conexion)


@pytest.fixture
def app(base, almacen):
    return crear_app(config=config_de_pruebas(), base=base, almacen=almacen)


@pytest.fixture
def cliente(app):
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


# ---------------------------------------------------------------------------
# Comprobantes
# ---------------------------------------------------------------------------
def firmar(sub=ADMIN_A, *, llave=LLAVE_DE_PRUEBA, algoritmo="HS256", caduca_en=3600, encabezado=None, **cambios):
    ahora = int(time.time())
    datos = {
        "sub": str(sub),
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "iat": ahora,
        "exp": ahora + caduca_en,
        "email": "alguien@ejemplo.mx",
        "role": "authenticated",
    }
    datos.update(cambios)
    datos = {k: v for k, v in datos.items() if v is not None}
    comprobante = jwt.encode(datos, llave, algorithm=algoritmo, headers=encabezado)
    COMPROBANTES_EMITIDOS.append(comprobante)
    return comprobante


def con_sesion(sub=ADMIN_A, **kwargs) -> dict:
    return {"Authorization": f"Bearer {firmar(sub, **kwargs)}"}


def sin_peticion(cuerpo: dict) -> dict:
    """El error sin su número de petición, para comparar dos errores."""
    error = dict(cuerpo["error"])
    error.pop("peticion")
    return error


def cuenta_nueva(conexion, correo: str, confirmado: bool = True) -> uuid.UUID:
    """Una cuenta de Supabase sin registro en Scout (dentro de la transacción de la prueba)."""
    uid = uuid.uuid4()
    conexion.execute(text("INSERT INTO auth.users (id, email, email_confirmed_at) "
                          "VALUES (:id, :email, CASE WHEN :c THEN now() END)"),
                     {"id": uid, "email": correo, "c": confirmado})
    return uid


def pdf_valido(paginas: int = 1) -> bytes:
    """Un PDF de verdad, con esas páginas en blanco (para documentos del estudiante)."""
    import io
    from pypdf import PdfWriter
    escritor = PdfWriter()
    for _ in range(paginas):
        escritor.add_blank_page(width=612, height=792)
    salida = io.BytesIO()
    escritor.write(salida)
    return salida.getvalue()


PNG_VALIDO = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + b"\x00" * 40


def estudiante_nuevo(conexion, nombre="Estudiante Nuevo", terminado=True, visible=True, correo=None) -> uuid.UUID:
    """Un estudiante con registro (y, si se pide, terminado), dentro de la transacción de la prueba."""
    uid = cuenta_nueva(conexion, correo or f"{uuid.uuid4().hex[:8]}@alumnos.mx")
    conexion.execute(text("INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en) "
                          "VALUES (:id, 'estudiante', true, now())"), {"id": uid})
    conexion.execute(text("""INSERT INTO estudiante (usuario_id, nombre_completo, universidad_id, carrera_id, semestre,
                                                     perfil_visible, registro_terminado_en)
                             VALUES (:id, :n, (SELECT min(id) FROM universidad), (SELECT min(id) FROM carrera), 7,
                                     :visible, CASE WHEN :t THEN now() END)"""),
                      {"id": uid, "n": nombre, "t": terminado, "visible": visible})
    if terminado:
        conexion.execute(text("INSERT INTO estudiante_area_interes SELECT :id, min(id) FROM area_interes"), {"id": uid})
    return uid


def vacante_publicada(conexion, empresa_id: int, titulo: str = "Vacante publicada", creada_por=None, **campos) -> int:
    """Una vacante activa, lista para que la vean los estudiantes (dentro de la transacción de la prueba)."""
    datos = {"modalidad": "remoto", "tipo": "practicas_profesionales", "descripcion": "Descripción.", **campos}
    columnas = ", ".join(datos)
    valores = ", ".join(f"CAST(:{c} AS modalidad_trabajo)" if c == "modalidad" else
                        f"CAST(:{c} AS tipo_puesto)" if c == "tipo" else f":{c}" for c in datos)
    return conexion.execute(
        text(f"INSERT INTO vacante (empresa_id, titulo, creada_por, estado, publicada_en, {columnas}) "
             f"VALUES (:empresa_id, :titulo, :creada_por, 'activa', now(), {valores}) RETURNING id"),
        {"empresa_id": empresa_id, "titulo": titulo, "creada_por": creada_por, **datos}).scalar_one()
