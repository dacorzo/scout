"""Va al final (zz): revisa todo lo que se anotó en la corrida."""
from app.sesion import LLAVE_DE_PRUEBA
from conftest import CAPTURA, COMPROBANTES_EMITIDOS


def test_ninguna_linea_tiene_comprobante_ni_llave():
    assert len(CAPTURA.lineas) > 50 and len(COMPROBANTES_EMITIDOS) > 20
    todo = "\n".join(CAPTURA.lineas)
    for comprobante in COMPROBANTES_EMITIDOS:
        assert comprobante not in todo
        assert comprobante.split(".")[1] not in todo        # ni siquiera su contenido
    for prohibido in (LLAVE_DE_PRUEBA, "Bearer ", "llave-servicio-falsa", "clave-secreta", "@a.mx", "@uni.mx"):
        assert prohibido not in todo, prohibido


def test_una_linea_por_peticion():
    lineas = [l for l in CAPTURA.lineas if l.startswith("GET /v1/reclutador/yo ")]
    assert lineas and all(l.split()[2].isdigit() and "ms usuario=" in l for l in lineas)


def test_el_500_se_anota_con_detalle():
    assert any("error sin manejar" in l and "RuntimeError" in l for l in CAPTURA.lineas)
