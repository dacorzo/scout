# Informe — Encargo «Esquema completo de la base de datos (versión 2) y primera migración»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 24-nov-2026
**Estado:** terminado, salvo el paso 5 (aplicar en Supabase), que se dejó pendiente por decisión de Juan Pablo

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| El esquema cargó en PostgreSQL 17 y la prueba dio exactamente el resultado esperado | Hecho |
| La migración de Alembic sube, baja y vuelve a subir sin errores, y con ella la prueba da el mismo resultado | Hecho |
| `docker-compose.yml` ya no tiene base local y el backend toma la dirección de `.env` | Hecho |
| Todo está en la rama `backend` en GitHub, sin ningún `.env` ni llave | Hecho |
| Aplicar en Supabase | **Pendiente**: Juan Pablo decidió no aplicarlo todavía |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Rama:** `backend`
- **Commit del trabajo:** `c7a978e`, «Esquema versión 2 (estudiante y reclutador, Supabase) y primera migración de Alembic». Este informe va en un commit aparte.
- **Diagrama:** https://github.com/dacorzo/scout/blob/backend/docs/erd.md
- No se unió nada a `main` ni se abrió ningún pull request. No se tocó `frontend/`, la rama `dev` ni otras ramas. No se subió ningún `.env` ni ninguna llave. No se corrió nada en Supabase.
- No se cambiaron `db/schema.sql` ni `docs/erd.md`: se subieron tal como estaban.

## Paso por paso

1. **Ubicarse.** La rama era `backend` y `git pull` no trajo nada nuevo, así que no hubo choques. Los cinco archivos del encargo aparecían como cambiados o nuevos.
2. **Prueba en PostgreSQL 17.** Se usó `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`, en Docker, con la imagen `postgres:17`.
   - `00_auth_de_prueba.sql` y `schema.sql` cargaron sin errores (`ON_ERROR_STOP=1`).
   - Se contaron 40 tablas, 15 tipos fijos, 6 vistas, 8 reglas (disparadores) y 9 funciones.
   - `prueba_reglas.sql` dio exactamente lo que dice su encabezado:
     - Historial: interesado, invitado, aplico, entrevista.
     - Las 6 vistas responden con datos.
     - 0 tablas sin seguridad por filas.
     - Los 5 errores esperados, en este orden: «Un estudiante puede elegir hasta 3 áreas de interés», «El reclutador no es de la empresa de esta vacante», `vacante_check1`, `postulacion_check3` y `postulacion_documento_id_fkey`.
     - 0 postulaciones después de borrar la cuenta del estudiante.
3. **Alembic en `backend/`.**
   - Se corrió `alembic init migrations` con Alembic 1.20.1 y SQLAlchemy 2.1.9, las versiones de `requirements.txt`. Se instalaron en un entorno local `backend/.venv`, que no se sube a Git.
   - `alembic.ini` ya no tiene dirección de base. `migrations/env.py` la toma de la variable de entorno `DATABASE_URL`. Si esa variable no está puesta, la lee de `backend/.env`. Si falta en los dos lugares, se detiene con un mensaje claro.
   - Migración `0001_esquema_inicial` (archivo `migrations/versions/0001_esquema_inicial.py`):
     - `upgrade()` lleva el contenido de `schema.sql` **copiado dentro**, sin las líneas `BEGIN;` y `COMMIT;`. Se comprobó que el texto copiado es idéntico al archivo.
     - `downgrade()` borra las 6 vistas, las 40 tablas (y con ellas sus disparadores, índices y secuencias), las 9 funciones y los 15 tipos. No toca el esquema `auth`.
   - Prueba sobre la base nueva `migracion`:
     - `alembic upgrade head` terminó sin errores, y `prueba_reglas.sql` dio **el mismo resultado que en el paso 2**. Se comparó línea por línea; solo cambian las fechas y horas.
     - `alembic downgrade base` terminó sin errores. En `public` no quedó ninguna vista, tipo, función ni secuencia, y la única tabla que quedó es `alembic_version`, que es de Alembic y no del esquema. `auth.users` siguió intacta.
     - El segundo `alembic upgrade head` terminó sin errores. Volvieron las 40 tablas, 6 vistas, 15 tipos, 9 funciones y 8 disparadores, y la prueba volvió a dar lo mismo.
   - Al terminar se borró el contenedor `scout-prueba`.
4. **`docker-compose.yml`.** Ver «Qué cambió en `docker-compose.yml`».
5. **Supabase.** Se le preguntó a Juan Pablo y decidió dejarlo pendiente. No se corrió nada en Supabase.
6. **Guardar y subir.** Se agregaron solo las rutas del encargo. Antes del commit se revisó que no entrara ningún `.env` ni ninguna llave. Commit `c7a978e`, subido a `backend`.

## Qué cambió en `docker-compose.yml`

**Esto afecta a David.**

- Se quitaron el servicio `db` (`postgres:17-alpine`) y el volumen `postgres_data`. Ya no se levanta una base local.
- En el servicio `backend` se quitaron la línea `DATABASE_URL` que apuntaba a `db` y el `depends_on: db`. Ahora la dirección sale de `backend/.env` con `env_file` (`required: false`). Así `docker compose up` sigue funcionando aunque alguien no tenga ese archivo, porque el backend todavía no usa la base.
- El servicio `frontend` no cambió.
- Nuevo archivo `backend/.env.example`: tiene `DATABASE_URL=` vacío y explica dónde sacar la dirección en Supabase.
- Se comprobó que `.env` ya está en `.gitignore` (reglas `.env` y `.env.*`, con `!.env.example`). No hizo falta cambiar `.gitignore`.
- `docker compose config` valida el archivo sin errores.

## Cosas raras y decisiones técnicas

- **SQLAlchemy 2.1 y el controlador de PostgreSQL.** Con una dirección `postgresql://...`, SQLAlchemy 2.1 intenta usar `psycopg` (versión 3), que no está en `requirements.txt`: el que está es `psycopg2-binary`. La primera prueba falló con `ModuleNotFoundError: No module named 'psycopg'`. `env.py` ahora convierte `postgresql://` (y `postgres://`) en `postgresql+psycopg2://`. **Cuando el backend se conecte a la base, tendrá que hacer lo mismo** o agregar `psycopg` a `requirements.txt`.
- **Cómo se ejecuta el esquema en la migración.** El esquema tiene `%` en comentarios y en `format('... %I ...')`. Con `exec_driver_sql`, psycopg2 falló con `TypeError: ... immutabledict is not a sequence`. Por eso la migración manda el SQL con el cursor de psycopg2, dentro de la misma transacción de Alembic. Consecuencia: el modo sin conexión (`alembic upgrade head --sql`) no sirve para esta migración.
- **`alembic_version`.** Después de `alembic downgrade base` queda la tabla `alembic_version`, vacía. Es normal en Alembic.
- **`env_file` con `required: false`** necesita Docker Compose 2.24 o más nuevo. Docker Desktop actual lo trae.
- **Docker** no estaba en el PATH de la terminal. Se usó desde `C:\Program Files\Docker\Docker\resources\bin`.

## Pendiente

- **Paso 5: aplicar en Supabase**, cuando Juan Pablo lo pida:
  1. Él pone la dirección en `backend/.env`.
  2. Se corre `SELECT version();`; si no es 17, hay que avisar.
  3. Se corre `alembic upgrade head` y se comprueba que existen las 40 tablas.
  4. Sin correr `00_auth_de_prueba.sql` ni `prueba_reglas.sql`.
- Avisarle a David del cambio en `docker-compose.yml`.
- De «Para después» del encargo:
  - Crear en Supabase Storage los espacios para CV, cartas, fotos y portadas.
  - Activar en Supabase Auth los accesos con Google, Apple y Microsoft.
  - Ver con David los dos pendientes de `docs/erd.md`.
  - Hacer los modelos de SQLAlchemy y la interfaz del backend.
