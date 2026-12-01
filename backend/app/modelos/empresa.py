"""Lo que recibe y contesta el registro y el perfil de la empresa."""
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, Field

from app import dominios
from app.modelos import largos
from app.modelos.base import Entrada, Salida
from app.modelos.tipos import Anio, Correo, Texto

# Columnas TEXT del esquema (sin largo en la base): el límite lo pone el backend.
DESCRIPCION_MAXIMO = 5000
LINKEDIN_MAXIMO = 500
CARRERAS_MAXIMO = 30
BENEFICIOS_MAXIMO = 20
VALORES_MAXIMO = 3


def _sitio_valido(valor: str | None) -> str | None:
    if valor is None:
        return None
    dominio = dominios.dominio_del_sitio(valor)
    if dominio is None or "." not in dominio:
        raise ValueError("No es una dirección web válida.")
    return valor


SitioWeb = Annotated[Texto(largos.EMPRESA_SITIO_WEB), AfterValidator(_sitio_valido)]
IdDeCatalogo = Annotated[int, Field(ge=1, le=2_147_483_647)]


def _tiene_que_ser_si(mensaje: str):
    def revisar(valor: bool) -> bool:
        if valor is not True:
            raise ValueError(mensaje)
        return valor
    return AfterValidator(revisar)


# --- Registro (paso 2) ----------------------------------------------------------

class CuentaDeRegistro(Entrada):
    nombre_completo: Texto(largos.RECLUTADOR_NOMBRE_COMPLETO)
    puesto: Texto(largos.RECLUTADOR_PUESTO) | None = None
    es_mayor_de_edad: Annotated[bool, _tiene_que_ser_si("Tienes que tener 18 años o más.")]
    acepto_terminos: Annotated[bool, _tiene_que_ser_si("Tienes que aceptar el aviso de privacidad y los términos.")]


class DatosDeEmpresa(Entrada):
    nombre: Texto(largos.EMPRESA_NOMBRE)
    sitio_web: SitioWeb | None = None
    industria: Texto(largos.EMPRESA_INDUSTRIA) | None = None
    tamano: Texto(largos.EMPRESA_TAMANO) | None = None
    ciudad_id: IdDeCatalogo | None = None
    colonia: Texto(largos.EMPRESA_COLONIA) | None = None
    anio_fundacion: Anio | None = None


class Registro(Entrada):
    cuenta: CuentaDeRegistro
    empresa: DatosDeEmpresa | None = None

    model_config = {"json_schema_extra": {"examples": [{
        "cuenta": {"nombre_completo": "Ana López", "puesto": "Líder de Talento",
                   "es_mayor_de_edad": True, "acepto_terminos": True},
        "empresa": {"nombre": "TechWave", "sitio_web": "techwave.mx", "industria": "Tecnología · Software",
                    "tamano": "20–50 personas", "ciudad_id": 1, "colonia": "Roma Norte", "anio_fundacion": 2019},
    }]}}


class EmpresaDeMiDominio(Salida):
    id: int
    nombre: str


class MiDominio(Salida):
    correo: str | None
    correo_confirmado: bool
    correo_personal: bool
    empresa_de_mi_dominio: EmpresaDeMiDominio | None

    model_config = {"json_schema_extra": {"examples": [{
        "correo": "ana@techwave.mx", "correo_confirmado": True, "correo_personal": False,
        "empresa_de_mi_dominio": {"id": 7, "nombre": "TechWave"},
    }]}}


# --- Perfil de la empresa -------------------------------------------------------

class CambiosDeEmpresa(DatosDeEmpresa):
    """Sólo cambian los campos que lleguen. `null` borra el dato (salvo `nombre`)."""
    nombre: Texto(largos.EMPRESA_NOMBRE) | None = None
    descripcion: Texto(DESCRIPCION_MAXIMO) | None = None
    como_es_trabajar: Texto(largos.EMPRESA_COMO_ES_TRABAJAR) | None = None
    linkedin_url: Texto(LINKEDIN_MAXIMO) | None = None
    instagram: Texto(largos.EMPRESA_INSTAGRAM) | None = None
    correo_contacto: Correo | None = None

    model_config = {"json_schema_extra": {"examples": [{
        "descripcion": "Construimos productos digitales para empresas en México.",
        "sitio_web": "techwave.mx", "instagram": "@techwave.mx",
    }]}}


class Cultura(Entrada):
    valores: list[IdDeCatalogo] = Field(default_factory=list, max_length=10)
    valor_nuevo: Texto(largos.VALOR_NOMBRE) | None = None
    carreras: list[IdDeCatalogo] = Field(default_factory=list, max_length=CARRERAS_MAXIMO)

    model_config = {"json_schema_extra": {"examples": [
        {"valores": [1, 4], "valor_nuevo": "Bienestar", "carreras": [2, 5, 9]},
    ]}}


class Beneficios(Entrada):
    beneficios: list[Texto(largos.EMPRESA_BENEFICIO_TEXTO)] = Field(max_length=BENEFICIOS_MAXIMO)

    model_config = {"json_schema_extra": {"examples": [
        {"beneficios": ["Home office", "Seguro de gastos médicos"]},
    ]}}


class ValorDeEmpresa(Salida):
    id: int
    nombre: str
    aprobado: bool


class CarreraDeEmpresa(Salida):
    id: int
    nombre: str


class CiudadDeEmpresa(Salida):
    id: int
    nombre: str
    estado: str


class EmpresaCompleta(Salida):
    id: int
    nombre: str
    logo_url: str | None
    portada_url: str | None
    industria: str | None
    tamano: str | None
    ciudad_id: int | None
    ciudad: CiudadDeEmpresa | None
    colonia: str | None
    anio_fundacion: int | None
    descripcion: str | None
    como_es_trabajar: str | None
    sitio_web: str | None
    linkedin_url: str | None
    instagram: str | None
    correo_contacto: str | None
    dominio_correo: str | None
    estado_verificacion: Literal["en_revision", "verificada", "rechazada"]
    metodo_verificacion: Literal["dominio", "manual"] | None
    verificada_en: datetime | None
    cupo_invitaciones_mes: int
    creada_en: datetime
    valores: list[ValorDeEmpresa]
    carreras: list[CarreraDeEmpresa]
    beneficios: list[str]
    reclutadores: int

    model_config = {"json_schema_extra": {"examples": [{
        "id": 7, "nombre": "TechWave",
        "logo_url": "https://<proyecto>.supabase.co/storage/v1/object/public/fotos/empresas/7/logo/5b1c….png",
        "portada_url": None, "industria": "Tecnología · Software", "tamano": "20–50 personas",
        "ciudad_id": 7, "ciudad": {"id": 7, "nombre": "Ciudad de México", "estado": "Ciudad de México"},
        "colonia": "Roma Norte", "anio_fundacion": 2019,
        "descripcion": "TechWave ayuda a empresas en México a construir productos digitales.",
        "como_es_trabajar": "Equipos pequeños y problemas reales desde la primera semana.",
        "sitio_web": "techwave.mx", "linkedin_url": "linkedin.com/company/techwave",
        "instagram": "@techwave.mx", "correo_contacto": "talento@techwave.mx", "dominio_correo": "techwave.mx",
        "estado_verificacion": "verificada", "metodo_verificacion": "dominio",
        "verificada_en": "2026-11-26T18:00:00Z", "cupo_invitaciones_mes": 10,
        "creada_en": "2026-11-26T18:00:00Z",
        "valores": [{"id": 1, "nombre": "Aprendizaje continuo", "aprobado": True},
                    {"id": 9, "nombre": "Bienestar", "aprobado": False}],
        "carreras": [{"id": 2, "nombre": "Actuaría"}, {"id": 13, "nombre": "Economía"}],
        "beneficios": ["Home office", "Seguro de gastos médicos"],
        "reclutadores": 2,
    }]}}


# --- Revisión a mano (administradores de Scout) ----------------------------------

class AdministradorDeEmpresa(Salida):
    nombre_completo: str
    correo: str | None


class EmpresaParaRevisar(Salida):
    id: int
    nombre: str
    sitio_web: str | None
    dominio_correo: str | None
    industria: str | None
    tamano: str | None
    estado_verificacion: Literal["en_revision", "verificada", "rechazada"]
    metodo_verificacion: Literal["dominio", "manual"] | None
    verificada_en: datetime | None
    creada_en: datetime
    administrador: AdministradorDeEmpresa | None

    model_config = {"json_schema_extra": {"examples": [{
        "id": 8, "nombre": "Datos del Sur", "sitio_web": "datosdelsur.mx", "dominio_correo": None,
        "industria": "Consultoría", "tamano": "1–10 personas", "estado_verificacion": "en_revision",
        "metodo_verificacion": None, "verificada_en": None, "creada_en": "2026-11-26T18:00:00Z",
        "administrador": {"nombre_completo": "Luis Pérez", "correo": "luis.perez@gmail.com"},
    }]}}


class PaginaDeEmpresasParaRevisar(Salida):
    elementos: list[EmpresaParaRevisar]
    siguiente: str | None
