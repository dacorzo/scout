"""Mide cuánto tardan las llamadas pesadas contra una base LOCAL llena (etapa 8).

    cd backend
    python -m scripts.datos_de_ejemplo postgresql://postgres:<clave>@localhost:5432/<base>
    python -m scripts.medir_tiempos postgresql://postgres:<clave>@localhost:5432/<base>

- Arma el backend de verdad (con su grupo de conexiones) y llama cada ruta varias
  veces, como lo haría la app, con comprobantes firmados con la llave de prueba
  (por eso sólo corre contra una base local).
- Para cada llamada da la mediana y el peor tiempo, y la consulta más lenta con su
  `EXPLAIN ANALYZE` (tiempo de ejecución en la base).
"""
import statistics
import sys
import time
from pathlib import Path

from sqlalchemy import event, text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

VUELTAS = 15


def medir(url: str, vueltas: int = VUELTAS, explicar: bool = True) -> list[dict]:
    import jwt
    from fastapi.testclient import TestClient

    from app.config import cargar_configuracion
    from app.main import crear_app
    from app.sesion import LLAVE_DE_PRUEBA
    from scripts.datos_de_ejemplo import es_local

    if not es_local(url):
        raise SystemExit("Sólo se mide contra una base local (localhost). No se hizo nada.")
    config = cargar_configuracion(_env_file=None, database_url=url, supabase_url="https://local.supabase.co",
                                  origenes_permitidos="http://localhost:3000", entorno="pruebas",
                                  supabase_service_role_key=None, supabase_jwt_secret=None, limite_consulta_ms=10000)
    app = crear_app(config=config)
    motor = app.state.base.motor

    def comprobante(usuario_id) -> dict:
        ahora = int(time.time())
        datos = {"sub": str(usuario_id), "aud": "authenticated", "iss": "https://local.supabase.co/auth/v1",
                 "iat": ahora, "exp": ahora + 3600}
        return {"Authorization": "Bearer " + jwt.encode(datos, LLAVE_DE_PRUEBA, algorithm="HS256")}

    with motor.connect() as c:
        quien = c.execute(text("""
            WITH v AS (SELECT p.vacante_id, count(*) AS n FROM postulacion p GROUP BY p.vacante_id ORDER BY n DESC LIMIT 1)
            SELECT v.vacante_id, va.empresa_id,
                   (SELECT usuario_id FROM reclutador r WHERE r.empresa_id = va.empresa_id ORDER BY usuario_id LIMIT 1) AS reclutador,
                   (SELECT p.estudiante_id FROM postulacion p GROUP BY p.estudiante_id ORDER BY count(*) DESC LIMIT 1) AS estudiante,
                   (SELECT p.id FROM postulacion p WHERE p.vacante_id = v.vacante_id AND p.estado = 'aplico' LIMIT 1) AS postulacion
              FROM v JOIN vacante va ON va.id = v.vacante_id""")).mappings().one()

    rec, est = comprobante(quien["reclutador"]), comprobante(quien["estudiante"])
    llamadas = [
        ("Descubrir", "/v1/estudiante/descubrir", est),
        ("Postulaciones de una vacante (por match)", f"/v1/reclutador/vacantes/{quien['vacante_id']}/postulaciones", rec),
        ("Postulaciones de una vacante (recientes)",
         f"/v1/reclutador/vacantes/{quien['vacante_id']}/postulaciones?orden=reciente", rec),
        ("Sugeridos", f"/v1/reclutador/vacantes/{quien['vacante_id']}/sugeridos", rec),
        ("Panel", "/v1/reclutador/panel", rec),
        ("Mis vacantes", "/v1/reclutador/vacantes", rec),
        ("Una vacante (5 pasos)", f"/v1/reclutador/vacantes/{quien['vacante_id']}", rec),
        ("Una postulación (reclutador)", f"/v1/reclutador/postulaciones/{quien['postulacion']}", rec),
        ("Buscar estudiantes", "/v1/reclutador/candidatos", rec),
        ("Inicio del estudiante", "/v1/estudiante/inicio", est),
        ("Mis postulaciones", "/v1/estudiante/postulaciones", est),
        ("Guardadas", "/v1/estudiante/guardadas", est),
        ("Mi perfil", "/v1/estudiante/yo", est),
        ("Notificaciones", "/v1/notificaciones", est),
    ]

    consultas: list[tuple[float, str, object]] = []

    @event.listens_for(motor, "before_cursor_execute")
    def _antes(conn, cursor, statement, parameters, context, executemany):
        conn.info["inicio"] = time.perf_counter()

    @event.listens_for(motor, "after_cursor_execute")
    def _despues(conn, cursor, statement, parameters, context, executemany):
        consultas.append((time.perf_counter() - conn.info.pop("inicio", time.perf_counter()), statement, parameters))

    resultados = []
    with TestClient(app) as cliente:
        for nombre, ruta, encabezados in llamadas:
            r = cliente.get(ruta, headers=encabezados)               # una de calentamiento
            assert r.status_code == 200, (ruta, r.status_code, r.text[:300])
            tiempos = []
            for _ in range(vueltas):
                consultas.clear()
                inicio = time.perf_counter()
                cliente.get(ruta, headers=encabezados)
                tiempos.append((time.perf_counter() - inicio) * 1000)
            lenta = max(consultas, key=lambda x: x[0]) if consultas else None
            fila = {"llamada": nombre, "mediana_ms": round(statistics.median(tiempos), 1),
                    "peor_ms": round(max(tiempos), 1), "consultas": len(consultas)}
            if explicar and lenta is not None:
                with motor.connect() as c:
                    plan = c.exec_driver_sql("EXPLAIN (ANALYZE, FORMAT JSON) " + lenta[1], lenta[2]).scalar_one()
                fila["consulta_mas_lenta_ms"] = round(plan[0]["Execution Time"], 1)
                fila["consulta_mas_lenta"] = " ".join(lenta[1].split())[:120]
            resultados.append(fila)
    event.remove(motor, "before_cursor_execute", _antes)
    event.remove(motor, "after_cursor_execute", _despues)
    app.state.base.cerrar()
    return resultados


def main(argumentos: list[str]) -> int:
    if len(argumentos) != 1:
        print("Uso: python -m scripts.medir_tiempos postgresql://usuario:clave@localhost:5432/base")
        return 2
    for fila in medir(argumentos[0]):
        extra = f" · consulta más lenta {fila.get('consulta_mas_lenta_ms')} ms" if "consulta_mas_lenta_ms" in fila else ""
        print(f"{fila['llamada']:<45} mediana {fila['mediana_ms']:>7} ms · peor {fila['peor_ms']:>7} ms · "
              f"{fila['consultas']} consultas{extra}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
