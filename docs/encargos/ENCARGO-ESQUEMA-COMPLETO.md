# Encargo — Esquema completo de la base de datos (versión 2) y primera migración

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 24-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `backend`. No se une nada a `main`.

## Qué cambió y por qué

La versión 1 del esquema tenía sólo las pantallas del estudiante. Ya están las 11 pantallas del reclutador («Scout Recruiter Web App») y Juan Pablo cerró las decisiones con David el 24-nov-2026. La versión 2 ya está escrita y probada en PostgreSQL 16; este encargo la prueba en 17, la convierte en la primera migración de Alembic y la sube.

Las decisiones que cambian la forma de la base (todas están en `docs/erd.md`, «Decisiones tomadas»):

- **La base vive en Supabase.** Las cuentas las maneja Supabase Auth: `usuario.id` es el identificador de `auth.users` (tipo UUID) y ya no hay contraseñas en nuestras tablas. Los archivos van a Supabase Storage; la base guarda la ruta.
- **Todo pasa por el backend.** El frontend usa Supabase sólo para iniciar sesión. Por eso todas las tablas tienen la seguridad por filas encendida y sin permisos: la interfaz automática de Supabase no ve nada; el backend se conecta como dueño de la base y no le afecta.
- **Un solo camino de postulación**, el del Panel del reclutador: interesado → invitado → aplicó → entrevista → oferta → contratado. La tabla `invitacion` de la versión 1 desaparece: ahora es un estado de `postulacion`.
- **La prioridad es el super like** (la estrella de Descubrir), máximo 5 por semana, y vive en `postulacion`.
- **Alembic** crea la base: la primera migración carga el esquema completo.

## Los archivos ya están en su lugar

En `C:\Scout\repo`, sin guardar en Git todavía:

| Archivo | Qué es |
|---|---|
| `db/schema.sql` | Versión 2: 40 tablas, 15 tipos fijos, 8 reglas automáticas, 6 vistas. Reemplaza a la versión 1. |
| `docs/erd.md` | Diagrama, camino de una postulación, qué pantalla usa cada tabla, vistas, reglas, decisiones tomadas y pendientes. Reemplaza a la versión 1. |
| `db/pruebas/00_auth_de_prueba.sql` | Imita `auth.users` de Supabase para probar fuera de Supabase. **Nunca se corre en Supabase.** |
| `db/pruebas/prueba_reglas.sql` | Datos de ejemplo que recorren una postulación completa y prueban cada regla. Arriba dice qué resultado esperar. Todo se deshace al final. |
| `docs/encargos/ENCARGO-ESQUEMA-COMPLETO.md` | Este encargo. |

**No cambiar el contenido de `db/schema.sql` ni de `docs/erd.md`.** Si algo falla, parar y avisar con el error exacto.

## Pasos

1. **Ubicarse.** `git status` y `git branch`. Tiene que estar en `backend` y mostrar los cinco archivos de arriba como cambiados o nuevos. Traer lo último con `git pull`; si hay choque con los archivos de arriba, parar y avisar.

2. **Probar el esquema en PostgreSQL 17** con Docker (Docker Desktop tiene que estar abierto):
   ```bash
   docker run -d --name scout-prueba -e POSTGRES_PASSWORD=prueba -p 5499:5432 postgres:17
   # esperar a que arranque
   docker cp db scout-prueba:/db
   docker exec scout-prueba psql -U postgres -v ON_ERROR_STOP=1 -f /db/pruebas/00_auth_de_prueba.sql -f /db/schema.sql
   docker exec scout-prueba psql -U postgres -f /db/pruebas/prueba_reglas.sql
   ```
   El primer comando tiene que terminar sin errores. El segundo tiene que dar **exactamente** lo que dice el encabezado de `prueba_reglas.sql`: el historial de cuatro estados, las seis vistas con datos, cero tablas sin seguridad por filas, los cinco errores esperados en ese orden y cero postulaciones al final. Si da otra cosa, parar y avisar. Dejar el contenedor encendido para el paso 3.

3. **Montar Alembic en `backend/`** (Alembic y SQLAlchemy ya están en `requirements.txt`):
   - `alembic init migrations` dentro de `backend/`.
   - Que `migrations/env.py` tome la dirección de la base de la variable de entorno `DATABASE_URL`, nunca escrita en un archivo que se suba.
   - Primera migración, `0001_esquema_inicial`: en `upgrade()`, el contenido de `db/schema.sql` **copiado dentro de la migración** (sin las líneas `BEGIN;` y `COMMIT;`, porque Alembic ya abre su propia transacción). Copiado y no leído del archivo, para que la migración no cambie si `schema.sql` cambia después.
   - `downgrade()` borra todo lo que crea `upgrade()`: las 6 vistas, las 40 tablas, las 9 funciones de las reglas y los 15 tipos fijos. **No toca el esquema `auth`.**
   - Probar contra el contenedor del paso 2, en una base nueva:
     ```bash
     docker exec scout-prueba psql -U postgres -c "CREATE DATABASE migracion"
     docker exec scout-prueba psql -U postgres -d migracion -f /db/pruebas/00_auth_de_prueba.sql
     # DATABASE_URL=postgresql://postgres:prueba@localhost:5499/migracion
     alembic upgrade head      # luego correr prueba_reglas.sql contra «migracion»: mismo resultado que en el paso 2
     alembic downgrade base    # no debe quedar ninguna tabla, vista, tipo ni función nuestra en public
     alembic upgrade head      # vuelve a subir sin errores
     ```
   - Al terminar: `docker rm -f scout-prueba`.

4. **Ajustar `docker-compose.yml`** a la decisión de Supabase:
   - Quitar el servicio `db` y el volumen `postgres_data`.
   - El `DATABASE_URL` del backend sale de un archivo `.env` (que no se sube). Agregar `backend/.env.example` con `DATABASE_URL=` vacío y un comentario de dónde sacar la dirección en Supabase.
   - Comprobar que `.env` está en `.gitignore`.
   - No tocar el servicio `frontend` ni nada de `frontend/`. Este cambio afecta a David: anotarlo en el informe.

5. **Aplicar en Supabase: sólo si Juan Pablo lo pide en ese momento.** Preguntarle antes. Si dice que sí, él pone la dirección de conexión en `backend/.env` (nunca en el chat ni en un archivo que se suba). Correr `SELECT version();` y anotarla; si no es 17, avisar. Luego `alembic upgrade head` contra Supabase y comprobar que existen las 40 tablas. **No correr `00_auth_de_prueba.sql` ni `prueba_reglas.sql` en Supabase.** Si Juan Pablo no lo pide, saltarse este paso y anotarlo como pendiente.

6. **Guardar y subir** en la rama `backend`:
   ```bash
   git add db/ docs/erd.md docs/encargos/ENCARGO-ESQUEMA-COMPLETO.md backend/alembic.ini backend/migrations backend/.env.example docker-compose.yml .gitignore
   git status   # revisar que no entre ningún .env ni ninguna llave
   git commit -m "Esquema versión 2 (estudiante y reclutador, Supabase) y primera migración de Alembic"
   git push
   ```

7. **Informe.** Escribir `docs/encargos/INFORME-ESQUEMA-COMPLETO.md` con el mismo formato que `INFORME-ERD-Y-ESQUEMA.md`: qué se hizo, resultado de cada prueba (con la versión exacta de PostgreSQL), qué cambió en `docker-compose.yml`, si se aplicó o no en Supabase, y cualquier cosa rara. Guardarlo y subirlo en otro commit. Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No cambiar `db/schema.sql` ni `docs/erd.md`.
- No unir a `main` ni abrir un pull request.
- No tocar `frontend/`, la rama `dev` ni otras ramas.
- No subir `.env`, contraseñas, llaves ni la dirección de conexión de Supabase.
- No correr nada en Supabase sin que Juan Pablo lo pida en ese momento.
- No crear modelos de SQLAlchemy ni puntos de la interfaz del backend: es otro encargo.

## Para después (no es parte de este encargo)

- Crear en Supabase Storage los espacios para CV, cartas, fotos y portadas.
- Activar en Supabase Auth los accesos con Google, Apple y Microsoft.
- Los dos pendientes de `docs/erd.md` que hay que ver con David.
- Modelos de SQLAlchemy y la interfaz del backend.

## Terminado quiere decir

- [ ] El esquema cargó en PostgreSQL 17 y la prueba dio exactamente el resultado esperado.
- [ ] La migración de Alembic sube, baja y vuelve a subir sin errores, y con ella la prueba da el mismo resultado.
- [ ] `docker-compose.yml` ya no tiene base local y el backend toma la dirección de `.env`.
- [ ] Todo está en la rama `backend` en GitHub, sin ningún `.env` ni llave.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
