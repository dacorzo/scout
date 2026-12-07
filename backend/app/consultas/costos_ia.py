"""Lo que ve el administrador de Scout sobre la IA: costo por día (hora de México) y las uniones hechas."""
from datetime import date, datetime

from sqlalchemy import Connection, text

ZONA = "America/Mexico_City"


def hoy_en_mexico(conexion: Connection) -> date:
    return conexion.execute(text(f"SELECT (now() AT TIME ZONE '{ZONA}')::date")).scalar_one()


def costos_por_dia(conexion: Connection, desde: date, hasta: date) -> list[dict]:
    """Una fila por día de `desde` a `hasta` (incluidos), en la fecha de la Ciudad de México; los días sin
    llamadas salen en cero."""
    filas = conexion.execute(
        text(f"""
            WITH dias AS (SELECT generate_series(CAST(:desde AS date), CAST(:hasta AS date), INTERVAL '1 day')::date AS dia),
                 uso AS (SELECT (creada_en AT TIME ZONE '{ZONA}')::date AS dia, * FROM uso_ia
                          WHERE creada_en >= (CAST(:desde AS date)::timestamp AT TIME ZONE '{ZONA}')
                            AND creada_en <  ((CAST(:hasta AS date) + 1)::timestamp AT TIME ZONE '{ZONA}'))
            SELECT d.dia, count(u.id) AS llamadas,
                   coalesce(sum(u.tokens_entrada), 0) AS tokens_entrada,
                   coalesce(sum(u.tokens_salida), 0) AS tokens_salida,
                   coalesce(sum(u.tokens_cache_lectura), 0) AS tokens_cache_lectura,
                   coalesce(sum(u.tokens_cache_escritura), 0) AS tokens_cache_escritura,
                   coalesce(sum(u.costo_usd), 0) AS costo_usd,
                   coalesce(sum(u.terminos_revisados), 0) AS terminos_revisados,
                   coalesce(sum(u.uniones), 0) AS uniones,
                   count(u.error) AS errores
              FROM dias d LEFT JOIN uso u ON u.dia = d.dia
             GROUP BY d.dia ORDER BY d.dia"""),
        {"desde": desde, "hasta": hasta}).mappings().all()
    return [dict(f) for f in filas]


CAMPOS = ("llamadas", "tokens_entrada", "tokens_salida", "tokens_cache_lectura", "tokens_cache_escritura",
          "costo_usd", "terminos_revisados", "uniones", "errores")


def total(dias: list[dict]) -> dict:
    return {c: sum(d[c] for d in dias) for c in CAMPOS}


def uniones(conexion: Connection, despues_fecha: datetime | None, despues_id: int | None,
            limite_mas_uno: int) -> list[dict]:
    """Las más nuevas primero, con el nombre de la que quedó (si todavía existe)."""
    filas = conexion.execute(
        text("""
            SELECT u.id, u.catalogo, u.b_id, u.b_nombre, u.a_id,
                   coalesce(h.nombre, c.nombre) AS a_nombre, u.capa, u.unida_en, u.deshecha_en,
                   u.uso_ia_id
              FROM union_catalogo u
              LEFT JOIN habilidad h ON u.catalogo = 'habilidad' AND h.id = u.a_id
              LEFT JOIN carrera c ON u.catalogo = 'carrera' AND c.id = u.a_id
             WHERE CAST(:despues_fecha AS timestamptz) IS NULL
                OR (u.unida_en, u.id) < (CAST(:despues_fecha AS timestamptz), CAST(:despues_id AS integer))
             ORDER BY u.unida_en DESC, u.id DESC
             LIMIT :limite_mas_uno"""),
        {"despues_fecha": despues_fecha, "despues_id": despues_id, "limite_mas_uno": limite_mas_uno}).mappings().all()
    return [dict(f) for f in filas]
