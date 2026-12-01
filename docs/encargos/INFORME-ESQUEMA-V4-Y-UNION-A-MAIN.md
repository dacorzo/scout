# Informe — Encargo «Esquema versión 4 (lo que trae el esquema de David) y primera unión a `main`»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 25-nov-2026
**Estado:** terminado, salvo la protección de `main`, que tiene que activar David (ver «Pendiente»)

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| La versión 4 cargó en PostgreSQL 17 y la prueba dio exactamente lo esperado | Hecho |
| La migración 0003 sube, baja a la 0002 y vuelve a subir, con las firmas como se pide | Hecho |
| Supabase en la 0003, con los dos espacios de archivos | Hecho, a pedido de Juan Pablo |
| `backend` unida a `main` con «Create a merge commit», después de la revisión de David | Hecho: solicitud de unión **#2** |
| Los dos pueden traer `main` a su rama y seguir | Hecho; `backend` ya está al día con `main` |
| Proteger `main` | **Pendiente**: se le pidió a David (ver abajo) |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Commit del trabajo:** `8c762a1`, «Esquema versión 4 (lo que trae el esquema de David), migración 0003 y flujo de ramas».
- **Unión:** solicitud de unión #2 → commit `233ddad`, «Merge pull request #2 from dacorzo/backend». Tiene dos padres: el `main` anterior, `3b92776`, y `backend`, `8c762a1`. Es decir, se unió con «Create a merge commit» y no con Squash ni Rebase.
- No se cambió ninguno de los archivos del encargo. No se tocó `dev` ni `frontend/`. No se subió `.env`, llaves ni la dirección de Supabase. No se usó `--force`.

## Parte A — Versión 4 y migración 0003

1. **Ubicarse.** La rama era `backend` y `git pull` no trajo nada nuevo, así que no hubo choques. Los siete archivos del encargo aparecían como cambiados o nuevos.
2. **Versión 4 desde cero.** Se usó `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`, con la imagen `postgres:17`, en la base `desde_cero`.
   - El esquema cargó sin errores, con 49 tablas, 20 tipos, 6 vistas, 15 reglas y 15 funciones.
   - `prueba_reglas.sql` dio exactamente lo que dice su encabezado:
     - Historial: (vacío) → interesado → invitado → aplico → entrevista → oferta.
     - Las 6 vistas responden.
     - 0 tablas sin seguridad por filas.
     - Los 14 errores en el orden del encabezado.
     - 1 documento enviado después de borrar el CV original.
     - 0 postulaciones al final.
3. **Migración `0003_lo_que_trae_el_esquema_de_david`** (`backend/migrations/versions/`, va después de la 0002):
   - `upgrade()`:
     - Los 8 `ALTER TYPE … ADD VALUE` (parte 1) van dentro de `op.get_context().autocommit_block()`.
     - La parte 2 va sin `BEGIN;` ni `COMMIT;`, con el cursor de psycopg2.
     - Se comprobó que el SQL copiado es idéntico al archivo. Solo faltan dos líneas en blanco: la que separaba las partes y la que quedaba junto al `COMMIT;`.
   - `downgrade()`:
     - Quita las reglas, funciones, tablas, columnas y tipos nuevos.
     - Vuelve a crear `postulacion.documento_id` y lo llena con el CV de `postulacion_documento` antes de borrar esa tabla.
     - Regresa `postulacion_check3`, `revisar_cv_postulacion` y `cv_postulacion`, `anotar_historial_postulacion` y la vista `respuesta_empresa` como estaban en la versión 3.
     - Los valores nuevos de los 4 tipos fijos se quedan.
4. **Prueba de la migración:**
   - En la base `migrada`, `alembic upgrade head` (0001 → 0002 → 0003) terminó sin errores.
     - **Firma 1:** `desde_cero` contra `migrada` dio **idénticas** (705 líneas).
     - `prueba_reglas.sql` en `migrada` dio los mismos 14 errores en el mismo orden, y el resto de la salida es igual.
   - `alembic downgrade 0002_pasos_publicar_vacante_y_registro` en `migrada` se comparó contra `solo_0002`.
     - **Firma 2:** solo difieren estas cuatro líneas, que son las permitidas:
       ```
       typ|estado_entrevista   solo_0002: agendada,realizada,cancelada
                               migrada:   por_agendar,agendada,realizada,cancelada
       typ|estado_vacante      solo_0002: borrador,activa,cerrada
                               migrada:   borrador,activa,pausada,cerrada
       typ|tipo_documento      solo_0002: cv,carta_recomendacion
                               migrada:   cv,carta_recomendacion,carta_motivacion,kardex,portafolio,comprobante_inscripcion
       typ|tipo_notificacion   solo_0002: invitacion,entrevista_agendada,cambio_de_estado,vistas_al_perfil,nuevo_interes,…,sistema
                               migrada:   (lo mismo, con oferta,rechazo después de vistas_al_perfil)
       ```
   - **Firma 3:** después de `alembic upgrade head` otra vez, `migrada` comparada contra `desde_cero` dio **idénticas**.
   - Al terminar se borraron los archivos de firma y el contenedor.
5. **Supabase** (con permiso de Juan Pablo en ese momento):
   - `alembic upgrade head` aplicó 0002 → 0003 sin errores.
   - Se corrió `db/supabase/espacios_de_archivos.sql`.
   - Comprobación:
     - 49 tablas en `public`, sin contar `alembic_version`, todas con seguridad por filas.
     - 6 vistas, todas con `security_invoker=true`.
     - 20 tipos, 15 reglas y 15 funciones.
     - `alembic_version` = `0003_lo_que_trae_el_esquema_de_david`.
     - Espacios: `fotos` (público, 5 MB, jpeg/png/webp) y `documentos` (privado, 5 MB, pdf).
   - No se corrieron `00_auth_de_prueba.sql` ni `prueba_reglas.sql` en Supabase.
6. **Guardar y subir.** Commit `8c762a1` en `backend`. Antes del commit se revisó que no entrara ningún `.env`, llave ni archivo de firma.

## Parte B — Primera unión a `main`

7. **Cómo estaban las ramas.** Después de `git fetch origin`:
   - `origin/main..origin/dev` estaba **vacío**: `dev` no tenía nada que no estuviera en `main`.
   - `origin/main..backend` tenía 6 commits, desde `923e851` (versión 1) hasta `8c762a1` (versión 4).
8. **Traer `main` a `backend`.** `git merge origin/main` dijo «Already up to date», así que **no hubo choques**.
9. **Comprobar que arranca.** `docker compose config` no dio errores. Con `docker compose up --build`, el backend respondió `{"status":"healthy"}` en `http://localhost:8000/health` y el frontend respondió HTTP 200 en `http://localhost:3000`. Después se apagó todo.
10. **Solicitud de unión.** `gh` no está instalado, así que Juan Pablo la abrió en GitHub con el título y la descripción preparados. Quedó como la **#2**.
11. **Revisión y unión.** David la revisó y la unió con «Create a merge commit». Se comprobó que el commit `233ddad` tiene dos padres.
12. **Después de unir.**
    - `main` local: se hizo `git pull`, y `db/schema.sql` dice «versión 4, 25-nov-2026».
    - En `backend` se hizo `git merge origin/main`, que fue un avance directo hasta `233ddad`, y se subió. Las dos ramas quedaron al día.
13. **Proteger `main`.** No se pudo hacer desde aquí: no está `gh`, y GitHub no deja ver ni cambiar la protección sin sesión (respondió HTTP 401). Además el repositorio es de `dacorzo`. Quedó pendiente para David.

## Cosas raras y decisiones técnicas

- **Docker Desktop estaba cerrado** al empezar. Se abrió desde aquí y la prueba siguió normal.
- **La vista `respuesta_empresa` en el `downgrade()`.** En la versión 3 la vista decía `p.*`. PostgreSQL guarda ese `*` como la lista de columnas en el orden que tenían al crear la vista. Al bajar, `documento_id` se vuelve a crear al final de `postulacion`, así que con `p.*` la vista quedaría distinta. Por eso en el `downgrade()` las columnas se escriben una por una, en el orden de la versión 3. La firma 2 confirmó que la vista queda idéntica.
- **Límites del `downgrade()`.** Falla si hay entrevistas sin hora, porque en la versión 3 la hora es obligatoria. Al bajar se pierden ofertas, documentos extra enviados, fotos y beneficios de empresa, y notas en respuesta.

## Pendiente

- **Proteger `main` (que lo haga David).** En GitHub: **Settings → Branches → Add branch protection rule** (o «Rules → Rulesets»). Nombre de la rama: `main`. Activar «Require a pull request before merging» con «Require approvals: 1». Si se quiere, también «Do not allow bypassing the above settings».
- Activar en Supabase Auth el inicio de sesión con Google y Microsoft (lo hace Juan Pablo).
- Lo «Pendiente de revisar con David» que queda en `docs/erd.md`.
- Hacer los modelos de SQLAlchemy y la interfaz del backend. Al conectarse, hay que usar `postgresql+psycopg2://`.
- Este informe va en la siguiente solicitud de unión de `backend` a `main`.
