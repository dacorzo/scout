"""Etapa 8: lo que se reescribió por tiempo da lo mismo que las vistas, y los scripts de medir no tocan Supabase."""
import pytest
from sqlalchemy import text

from app.consultas import vacantes as consultas_vacantes
from conftest import ADMIN_A, con_sesion, estudiante_nuevo, vacante_publicada
from test_postulaciones import Escenario


def test_resumen_de_vacante_igual_a_la_vista(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("aplico")
    otro = Escenario(cliente, conexion, ids, nombre="Beto")
    otro.vacante = esc.vacante
    otro.interes(super_like=True)
    sin_nada = vacante_publicada(conexion, ids["empresa_a"], "Sin postulaciones", fecha_limite="2030-01-01")
    cliente.post(f"/v1/estudiante/vacantes/{esc.vacante}/vista", headers=con_sesion(estudiante_nuevo(conexion)))
    vacantes = [esc.vacante, sin_nada, ids["vacante_a"]]
    nuestro = consultas_vacantes.resumen(conexion, vacantes)
    vista = {f["vacante_id"]: {k: v for k, v in f.items() if k not in ("vacante_id", "empresa_id")}
             for f in conexion.execute(text("SELECT * FROM resumen_vacante WHERE vacante_id = ANY(:v)"),
                                       {"v": vacantes}).mappings()}
    assert nuestro == vista
    assert nuestro[esc.vacante]["match_promedio"] is not None and nuestro[sin_nada]["match_promedio"] is None


def test_match_de_una_postulacion_igual_a_la_vista(cliente, conexion, ids):
    esc = Escenario(cliente, conexion, ids)
    esc.hasta("aplico")
    d = cliente.get(f"/v1/reclutador/postulaciones/{esc.pid}", headers=con_sesion(ADMIN_A)).json()
    vista = conexion.execute(text("SELECT porcentaje_match, compatibilidad FROM match_estudiante_vacante "
                                  "WHERE estudiante_id = :e AND vacante_id = :v"), {"e": esc.est, "v": esc.vacante}).one()
    assert (d["porcentaje_match"], d["compatibilidad"]) == tuple(vista)


def test_los_scripts_de_datos_y_tiempos_solo_corren_en_local():
    from scripts.datos_de_ejemplo import es_local, llenar, main
    assert es_local("postgresql://postgres:x@localhost:5432/scout")
    assert es_local("postgresql+psycopg2://postgres:x@127.0.0.1:55432/scout")
    assert not es_local("postgresql://postgres.abc:x@aws-0-us-east-1.pooler.supabase.com:5432/postgres")
    with pytest.raises(SystemExit):
        llenar("postgresql://postgres:x@db.proyecto.supabase.co:5432/postgres")
    assert main([]) == 2
    from scripts import medir_tiempos
    with pytest.raises(SystemExit):
        medir_tiempos.medir("postgresql://postgres:x@db.proyecto.supabase.co:5432/postgres")
    assert medir_tiempos.main([]) == 2
