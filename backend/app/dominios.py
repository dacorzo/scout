"""Dominios de correo y de sitio web (registro de empresa, R3 y R4).

- `DOMINIOS_PERSONALES` es la ÚNICA lista de correos personales del código.
  Con esos correos nunca se verifica por dominio, nadie se une a una empresa
  y `empresa.dominio_correo` queda vacío.
- `coincide_con_el_sitio` es la ÚNICA comparación de dominios.
"""
from urllib.parse import urlsplit

DOMINIOS_PERSONALES: frozenset[str] = frozenset({
    "gmail.com", "googlemail.com",
    "hotmail.com", "hotmail.es", "hotmail.com.mx",
    "outlook.com", "outlook.es", "outlook.com.mx",
    "live.com", "live.com.mx", "msn.com",
    "yahoo.com", "yahoo.com.mx", "yahoo.es", "ymail.com",
    "icloud.com", "me.com", "mac.com",
    "proton.me", "protonmail.com", "pm.me",
    "aol.com", "gmx.com", "gmx.net", "zoho.com", "mail.com", "yandex.com",
    "prodigy.net.mx", "infinitummail.com",
})


def dominio_del_correo(correo: str | None) -> str | None:
    """`Ana@TechWave.mx` → `techwave.mx`."""
    if not correo or "@" not in correo:
        return None
    dominio = correo.rsplit("@", 1)[1].strip().lower().rstrip(".")
    return dominio or None


def es_personal(dominio: str | None) -> bool:
    return dominio is not None and dominio.lower() in DOMINIOS_PERSONALES


def dominio_del_sitio(sitio_web: str | None) -> str | None:
    """`https://WWW.Empresa.com/carreras` o `empresa.com` → `empresa.com`."""
    if not sitio_web or not sitio_web.strip():
        return None
    texto = sitio_web.strip()
    if "://" not in texto:
        texto = "http://" + texto
    try:
        host = urlsplit(texto).hostname
    except ValueError:
        return None
    if not host:
        return None
    host = host.lower().rstrip(".")
    if host.startswith("www."):
        host = host[4:]
    return host or None


_SEGUNDO_NIVEL = {"com", "org", "net", "edu", "gob", "gov", "co", "ac", "mil", "int"}


def _es_solo_sufijo(dominio: str) -> bool:
    """`mx`, `com.mx` o `edu.mx` no son el sitio de nadie: con ellos no se verifica."""
    partes = dominio.split(".")
    return len(partes) < 2 or (len(partes) == 2 and partes[0] in _SEGUNDO_NIVEL)


def coincide_con_el_sitio(dominio_correo: str | None, sitio_web: str | None) -> bool:
    """R4: el dominio del correo es el del sitio (sin `www.`) o un subdominio de él.

    `mx.empresa.com` con `empresa.com` cuenta; `empresa.com` con `mx.empresa.com`
    no; `empresa.com.mx` nunca se confunde con `otra.com.mx`.
    """
    sitio = dominio_del_sitio(sitio_web)
    if not dominio_correo or not sitio or _es_solo_sufijo(sitio):
        return False
    correo = dominio_correo.lower().rstrip(".")
    return correo == sitio or correo.endswith("." + sitio)
