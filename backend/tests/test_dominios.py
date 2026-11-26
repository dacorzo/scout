"""Comparación de dominios (R4) y correos personales (R3)."""
import pytest

from app import dominios


@pytest.mark.parametrize("correo, sitio, esperado", [
    ("techwave.mx", "techwave.mx", True),
    ("techwave.mx", "TechWave.MX", True),                       # mayúsculas
    ("TECHWAVE.mx", "techwave.mx", True),
    ("techwave.mx", "www.techwave.mx", True),                   # www.
    ("techwave.mx", "https://www.techwave.mx", True),
    ("techwave.mx", "techwave.mx/carreras", True),              # sitio sin https:// y con ruta
    ("techwave.mx", "https://techwave.mx/carreras?x=1", True),
    ("techwave.mx", "http://techwave.mx:8080/", True),
    ("mx.empresa.com", "empresa.com", True),                    # subdominio del correo
    ("rh.mx.empresa.com", "https://www.empresa.com", True),
    ("empresa.com", "mx.empresa.com", False),                   # al revés no cuenta
    ("empresa.com.mx", "otra.com.mx", False),                   # no se confunden
    ("otra.com.mx", "empresa.com.mx", False),
    ("miempresa.com", "empresa.com", False),                    # termina igual, pero no es subdominio
    ("empresa.com.mx", "com.mx", False),                        # un sufijo no es el sitio de nadie
    ("empresa.mx", "mx", False),
    ("techwave.mx", None, False),
    ("techwave.mx", "   ", False),
    (None, "techwave.mx", False),
])
def test_coincide_con_el_sitio(correo, sitio, esperado):
    assert dominios.coincide_con_el_sitio(correo, sitio) is esperado


def test_dominio_del_correo():
    assert dominios.dominio_del_correo("Ana@TechWave.MX") == "techwave.mx"
    assert dominios.dominio_del_correo("sin-arroba") is None
    assert dominios.dominio_del_correo(None) is None


def test_lista_de_correos_personales():
    pedidos = {"gmail.com", "googlemail.com", "hotmail.com", "hotmail.es", "outlook.com", "outlook.es",
               "live.com", "live.com.mx", "msn.com", "yahoo.com", "yahoo.com.mx", "icloud.com", "me.com",
               "proton.me", "protonmail.com", "aol.com", "gmx.com", "zoho.com", "prodigy.net.mx"}
    assert pedidos <= dominios.DOMINIOS_PERSONALES
    assert dominios.es_personal("gmail.com") and dominios.es_personal("GMAIL.COM")
    assert not dominios.es_personal("techwave.mx") and not dominios.es_personal(None)
