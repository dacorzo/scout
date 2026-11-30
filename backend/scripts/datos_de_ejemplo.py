"""Llena una base LOCAL con muchos datos de ejemplo, para medir tiempos (etapa 8).

    cd backend
    python -m scripts.datos_de_ejemplo postgresql://postgres:<clave>@localhost:5432/<base>

- 2,000 estudiantes, 60 empresas (con 2 reclutadores cada una), 300 vacantes y
  20,000 postulaciones en todos los estados, con habilidades, vistas y notificaciones.
- La base ya tiene que tener el esquema (db/schema.sql o `alembic upgrade head`) y los
  catálogos (db/datos/catalogos.sql). Si no hay `auth.users`, corre antes
  db/pruebas/00_auth_de_prueba.sql.
- SÓLO corre contra una base local (localhost, 127.0.0.1 o ::1): nunca contra Supabase.
- Se puede correr las veces que sea: antes borra lo que creó la vez anterior (todo lo
  de ejemplo usa correos @ejemplo-scout.mx).
"""
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy import create_engine, text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.config import url_para_psycopg2   # noqa: E402

ESTUDIANTES, EMPRESAS, VACANTES, POSTULACIONES = 2000, 60, 300, 20000

PASOS = [
    ("borrar lo de la vez anterior", """
        DELETE FROM empresa WHERE dominio_correo LIKE '%.ejemplo-scout.mx';
        DELETE FROM auth.users WHERE email LIKE '%@ejemplo-scout.mx' OR email LIKE '%.ejemplo-scout.mx';
    """),
    ("cuentas", f"""
        INSERT INTO auth.users (id, email, email_confirmed_at)
        SELECT gen_random_uuid(), 'estudiante' || n || '@ejemplo-scout.mx', now() FROM generate_series(1, {ESTUDIANTES}) n;
        INSERT INTO auth.users (id, email, email_confirmed_at)
        SELECT gen_random_uuid(), 'r' || r || '@e' || n || '.ejemplo-scout.mx', now()
          FROM generate_series(1, {EMPRESAS}) n, generate_series(1, 2) r;
        INSERT INTO usuario (id, rol, es_mayor_de_edad, acepto_terminos_en)
        SELECT id, CASE WHEN email LIKE 'estudiante%' THEN 'estudiante' ELSE 'reclutador' END::rol_usuario, true, now()
          FROM auth.users WHERE email LIKE '%ejemplo-scout.mx';
    """),
    ("estudiantes", """
        INSERT INTO estudiante (usuario_id, nombre_completo, universidad_id, carrera_id, ciudad_id, semestre, promedio,
                                perfil_visible, registro_terminado_en)
        SELECT u.id, 'Estudiante ' || split_part(a.email, '@', 1),
               (SELECT id FROM universidad ORDER BY id OFFSET (abs(hashtext(a.email)) % 40) LIMIT 1),
               (SELECT id FROM carrera ORDER BY id OFFSET (abs(hashtext(a.email || 'c')) % 40) LIMIT 1),
               (SELECT id FROM ciudad ORDER BY id OFFSET (abs(hashtext(a.email || 'z')) % 52) LIMIT 1),
               1 + abs(hashtext(a.email || 's')) % 10, 7 + (abs(hashtext(a.email || 'p')) % 300) / 100.0,
               abs(hashtext(a.email || 'v')) % 10 <> 0, now() - (abs(hashtext(a.email || 't')) % 200) * INTERVAL '1 day'
          FROM usuario u JOIN auth.users a ON a.id = u.id
         WHERE a.email LIKE 'estudiante%@ejemplo-scout.mx';
        INSERT INTO estudiante_area_interes
        SELECT e.usuario_id, (SELECT id FROM area_interes ORDER BY id OFFSET (abs(hashtext(e.usuario_id::text)) % 15) LIMIT 1)
          FROM estudiante e JOIN auth.users a ON a.id = e.usuario_id WHERE a.email LIKE '%@ejemplo-scout.mx';
        INSERT INTO estudiante_modalidad
        SELECT e.usuario_id, (ARRAY['hibrido','remoto','presencial'])[1 + abs(hashtext(e.usuario_id::text)) % 3]::modalidad_trabajo
          FROM estudiante e JOIN auth.users a ON a.id = e.usuario_id WHERE a.email LIKE '%@ejemplo-scout.mx';
        INSERT INTO estudiante_habilidad (estudiante_id, habilidad_id, nivel)
        SELECT DISTINCT ON (e.usuario_id, h.id) e.usuario_id, h.id,
               CASE WHEN k % 2 = 0 THEN 'domina' ELSE 'conoce' END::nivel_habilidad
          FROM estudiante e JOIN auth.users a ON a.id = e.usuario_id
          CROSS JOIN generate_series(1, 8) k
          JOIN LATERAL (SELECT id FROM habilidad WHERE aprobada ORDER BY id
                         OFFSET (abs(hashtext(e.usuario_id::text || k)) % 60) LIMIT 1) h ON true
         WHERE a.email LIKE '%@ejemplo-scout.mx';
    """),
    ("empresas y reclutadores", f"""
        INSERT INTO empresa (nombre, sitio_web, dominio_correo, estado_verificacion, metodo_verificacion, verificada_en,
                             ciudad_id, cupo_invitaciones_mes)
        SELECT 'Empresa de ejemplo ' || n, 'e' || n || '.ejemplo-scout.mx', 'e' || n || '.ejemplo-scout.mx',
               'verificada', 'dominio', now(), (SELECT min(id) FROM ciudad), 10000
          FROM generate_series(1, {EMPRESAS}) n;
        INSERT INTO reclutador (usuario_id, empresa_id, nombre_completo, papel)
        SELECT a.id, e.id, 'Reclutador ' || split_part(a.email, '@', 1),
               CASE WHEN a.email LIKE 'r1@%' THEN 'administrador' ELSE 'miembro' END::papel_reclutador
          FROM auth.users a JOIN empresa e ON e.dominio_correo = split_part(a.email, '@', 2)
         WHERE a.email LIKE 'r_@e%.ejemplo-scout.mx';
    """),
    ("vacantes", f"""
        INSERT INTO vacante (empresa_id, creada_por, titulo, descripcion, modalidad, tipo, ciudad_id, area_interes_id,
                             semestre_minimo, fecha_limite, estado, publicada_en, creada_en)
        SELECT e.id, (SELECT usuario_id FROM reclutador WHERE empresa_id = e.id ORDER BY usuario_id LIMIT 1),
               'Vacante ' || n, 'Descripción de ejemplo.',
               (ARRAY['hibrido','remoto','presencial'])[1 + n % 3]::modalidad_trabajo,
               (ARRAY['practicas_profesionales','medio_tiempo','tiempo_completo','proyecto'])[1 + n % 4]::tipo_puesto,
               (SELECT min(id) FROM ciudad), (SELECT id FROM area_interes ORDER BY id OFFSET (n % 15) LIMIT 1),
               1 + n % 8, CURRENT_DATE + (n % 60),
               CASE WHEN n % 10 = 0 THEN 'borrador' WHEN n % 10 = 1 THEN 'pausada' ELSE 'activa' END::estado_vacante,
               CASE WHEN n % 10 = 0 THEN NULL ELSE now() - (n % 90) * INTERVAL '1 day' END,
               now() - (n % 120) * INTERVAL '1 day'
          FROM generate_series(1, {VACANTES}) n
          JOIN empresa e ON e.nombre = 'Empresa de ejemplo ' || (1 + n % {EMPRESAS});
        INSERT INTO vacante_habilidad (vacante_id, habilidad_id, peso, orden)
        SELECT v.id, h.id, CASE WHEN k <= 3 THEN 'necesaria' ELSE 'suma_puntos' END::peso_habilidad,
               CASE WHEN k <= 3 THEN k ELSE k - 3 END
          FROM vacante v JOIN empresa e ON e.id = v.empresa_id
          CROSS JOIN generate_series(1, 5) k
          JOIN LATERAL (SELECT id FROM habilidad WHERE aprobada ORDER BY id OFFSET ((v.id * 7 + k * 13) % 60) LIMIT 1) h ON true
         WHERE e.dominio_correo LIKE '%.ejemplo-scout.mx'
        ON CONFLICT DO NOTHING;
        INSERT INTO vacante_carrera
        SELECT v.id, (SELECT id FROM carrera ORDER BY id OFFSET (v.id % 40) LIMIT 1)
          FROM vacante v JOIN empresa e ON e.id = v.empresa_id WHERE e.dominio_correo LIKE '%.ejemplo-scout.mx';
    """),
    ("postulaciones", f"""
        CREATE TEMP TABLE pares AS
        SELECT DISTINCT ON (e.usuario_id, v.id) e.usuario_id AS estudiante_id, v.id AS vacante_id, row_number() OVER () AS n
          FROM (SELECT es.usuario_id, row_number() OVER (ORDER BY es.usuario_id) AS i
                  FROM estudiante es JOIN auth.users a ON a.id = es.usuario_id WHERE a.email LIKE '%@ejemplo-scout.mx') e
          JOIN LATERAL (SELECT v.id FROM vacante v JOIN empresa em ON em.id = v.empresa_id
                         WHERE em.dominio_correo LIKE '%.ejemplo-scout.mx' AND v.estado <> 'borrador'
                         ORDER BY (v.id * 31 + e.i * 17) % 997 LIMIT {POSTULACIONES // ESTUDIANTES}) v ON true;
        INSERT INTO postulacion (estudiante_id, vacante_id, origen, estado, es_super_like, interes_en, invitado_en,
                                 invitacion_vence, creada_en, revisada_en)
        SELECT estudiante_id, vacante_id,
               CASE WHEN n % 5 = 0 THEN 'empresa' ELSE 'estudiante' END::origen_postulacion,
               CASE WHEN n % 5 = 0 THEN 'invitado' ELSE 'interesado' END::estado_postulacion,
               n % 5 <> 0 AND n % 97 = 0,
               CASE WHEN n % 5 <> 0 THEN now() - (n % 30) * INTERVAL '1 day' END,
               CASE WHEN n % 5 = 0 THEN now() - (n % 30) * INTERVAL '1 day' END,
               CURRENT_DATE + 7, now() - (n % 30) * INTERVAL '1 day',
               CASE WHEN n % 3 = 0 THEN now() END
          FROM pares;
        -- Una parte de los interesados pasan a invitados; de los invitados, una parte aplica, etc.
        UPDATE postulacion p SET estado = 'invitado', invitado_en = now()
          FROM pares x WHERE x.estudiante_id = p.estudiante_id AND x.vacante_id = p.vacante_id
           AND p.estado = 'interesado' AND x.n % 4 = 1;
        INSERT INTO postulacion_documento (postulacion_id, tipo, ruta, nombre_archivo)
        SELECT p.id, 'cv', 'postulaciones/' || p.id || '/cv-ejemplo.pdf', 'cv.pdf'
          FROM postulacion p JOIN pares x ON x.estudiante_id = p.estudiante_id AND x.vacante_id = p.vacante_id
         WHERE p.estado = 'invitado' AND x.n % 2 = 1;
        UPDATE postulacion p SET estado = 'aplico', aplico_en = now() - INTERVAL '1 day', match_al_postular = 70
          FROM postulacion_documento d WHERE d.postulacion_id = p.id AND p.estado = 'invitado';
        INSERT INTO entrevista (postulacion_id, inicia_en, estado)
        SELECT p.id, now() + (p.id % 7) * INTERVAL '1 day', 'agendada'
          FROM postulacion p WHERE p.estado = 'aplico' AND p.id % 3 = 0;
        UPDATE postulacion p SET estado = 'entrevista' WHERE p.estado = 'aplico' AND p.id % 3 = 0;
        INSERT INTO oferta (postulacion_id, sueldo_mensual, fecha_inicio, duracion_meses, responder_antes_de)
        SELECT p.id, 15000, CURRENT_DATE + 30, 6, CURRENT_DATE + 5 FROM postulacion p
         WHERE p.estado = 'entrevista' AND p.id % 4 = 0;
        UPDATE postulacion p SET estado = 'oferta' WHERE p.estado = 'entrevista' AND p.id % 4 = 0;
        UPDATE postulacion p SET estado = 'rechazado', motivo_rechazo = 'Perfil' WHERE p.estado = 'interesado' AND p.id % 11 = 0;
        DROP TABLE pares;
    """),
    ("vistas y notificaciones", """
        INSERT INTO vacante_vista (vacante_id, estudiante_id, vista_en)
        SELECT vacante_id, estudiante_id, creada_en FROM postulacion p
          JOIN auth.users a ON a.id = p.estudiante_id WHERE a.email LIKE '%@ejemplo-scout.mx';
        INSERT INTO vista_perfil (estudiante_id, empresa_id, vista_en)
        SELECT p.estudiante_id, v.empresa_id, now() - (p.id % 14) * INTERVAL '1 day'
          FROM postulacion p JOIN vacante v ON v.id = p.vacante_id JOIN auth.users a ON a.id = p.estudiante_id
         WHERE a.email LIKE '%@ejemplo-scout.mx' AND p.id % 2 = 0;
        INSERT INTO notificacion (usuario_id, tipo, titulo, postulacion_id, vacante_id, creada_en)
        SELECT p.estudiante_id, 'invitacion', 'Te invitaron', p.id, p.vacante_id, p.creada_en
          FROM postulacion p JOIN auth.users a ON a.id = p.estudiante_id
         WHERE a.email LIKE '%@ejemplo-scout.mx' AND p.invitado_en IS NOT NULL;
        ANALYZE;
    """),
]


def es_local(url: str) -> bool:
    return urlsplit(url.replace("postgresql+psycopg2", "postgresql")).hostname in ("localhost", "127.0.0.1", "::1")


def llenar(url: str) -> dict:
    if not es_local(url):
        raise SystemExit("Sólo se llena una base local (localhost). No se hizo nada.")
    motor = create_engine(url_para_psycopg2(url))
    tiempos = {}
    try:
        for nombre, sql in PASOS:
            inicio = time.perf_counter()
            with motor.begin() as c:
                cursor = c.connection.cursor()        # el SQL va tal cual (sin parámetros: los «%» son de LIKE)
                try:
                    cursor.execute(sql)
                finally:
                    cursor.close()
            tiempos[nombre] = round(time.perf_counter() - inicio, 1)
        with motor.connect() as c:
            cuentas = c.execute(text("""
                SELECT (SELECT count(*) FROM estudiante e JOIN auth.users a ON a.id = e.usuario_id
                         WHERE a.email LIKE '%@ejemplo-scout.mx') AS estudiantes,
                       (SELECT count(*) FROM empresa WHERE dominio_correo LIKE '%.ejemplo-scout.mx') AS empresas,
                       (SELECT count(*) FROM vacante v JOIN empresa e ON e.id = v.empresa_id
                         WHERE e.dominio_correo LIKE '%.ejemplo-scout.mx') AS vacantes,
                       (SELECT count(*) FROM postulacion p JOIN auth.users a ON a.id = p.estudiante_id
                         WHERE a.email LIKE '%@ejemplo-scout.mx') AS postulaciones""")).mappings().one()
    finally:
        motor.dispose()
    return {"cuentas": dict(cuentas), "segundos": tiempos}


def main(argumentos: list[str]) -> int:
    if len(argumentos) != 1:
        print("Uso: python -m scripts.datos_de_ejemplo postgresql://usuario:clave@localhost:5432/base")
        return 2
    resultado = llenar(argumentos[0])
    print("Listo:", resultado["cuentas"])
    print("Segundos por paso:", resultado["segundos"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
