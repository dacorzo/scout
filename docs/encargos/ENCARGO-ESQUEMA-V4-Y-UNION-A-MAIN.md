# Encargo — Esquema versión 4 (lo que trae el esquema de David) y primera unión a `main`

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 25-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Ramas:** se trabaja en `backend`; al final se une `backend` a `main` **sólo cuando Juan Pablo confirme que David ya lo revisó**.

## Qué cambió y por qué

David escribió su propio esquema (`scout_schema.sql`) sobre una versión más nueva de sus pantallas. Se comparó con la versión 3, que ya está en Supabase: la versión 4 se queda con la 3 como base (nombres en español, tablas normalizadas, todo por el backend) y le agrega todo lo que el esquema de David trae de sus pantallas y la 3 no tenía. El detalle de qué se tomó y qué no, y por qué, está en `docs/erd.md`, apartados «Lo que se tomó del esquema de David» y «Pendiente de revisar con David».

Lo nuevo de la versión 4:

| Qué | Dónde |
|---|---|
| Documentos que pide cada vacante (además del CV) | tabla `vacante_documento_requerido`; tipo `tipo_documento` con 4 valores nuevos |
| Documentos enviados con la postulación: copia congelada y revisión de cada uno | tabla `postulacion_documento`; **sustituye a `postulacion.documento_id`, que desaparece** |
| Ofertas con sus términos | tabla `oferta` |
| Entrevista: primero la liga para agendar, luego la hora | `entrevista.enlace_agenda`, estado `por_agendar`, `inicia_en` ya no es obligatoria |
| Mensaje de rechazo para el estudiante y foto del % de match al aplicar | columnas en `postulacion` |
| Notas con respuestas y compartidas con el equipo | columnas en `nota_candidato` |
| Cupo mensual de invitaciones directas | `empresa.cupo_invitaciones_mes` y una regla |
| Fotos y beneficios de la empresa; colonia | tablas `empresa_foto`, `empresa_beneficio`; columna `empresa.colonia` |
| Vacante «pausada»; sueldo mínimo que busca el estudiante | tipo `estado_vacante`; columna `estudiante.sueldo_minimo_deseado` |
| Qué estado puede seguir a cuál, y qué hace falta para aplicar, pasar a entrevista o a oferta | regla `cambio_de_estado_valido` |
| Espacios de archivos de Supabase (`fotos` pública, `documentos` privada) | `db/supabase/espacios_de_archivos.sql` |

Total: 49 tablas, 20 tipos fijos, 15 reglas automáticas, 15 funciones, 6 vistas.

## Los archivos ya están en su lugar

En `C:\Scout\repo`, sin guardar en Git todavía:

| Archivo | Qué es |
|---|---|
| `db/schema.sql` | Versión 4 completa. |
| `db/migraciones/0003_lo_que_trae_el_esquema_de_david.sql` | El cambio de la 3 a la 4, en dos partes (la primera va fuera de una transacción). **Ya se comprobó** que versión 3 + este cambio deja la base idéntica a la versión 4 cargada desde cero. |
| `db/supabase/espacios_de_archivos.sql` | Crea los dos espacios de archivos. Sólo se corre en Supabase. |
| `db/pruebas/prueba_reglas.sql` | Ampliada: ahora espera 14 errores (dice cuáles arriba). |
| `docs/erd.md` | Diagrama y documentación de la versión 4. |
| `docs/flujo-git.md` | Las reglas para subir cambios a `main`. Nuevo. |
| `docs/encargos/ENCARGO-ESQUEMA-V4-Y-UNION-A-MAIN.md` | Este encargo. |

**No cambiar el contenido de ninguno de estos archivos.** Si algo falla, parar y avisar con el error exacto.

## Parte A — Versión 4 y migración 0003

1. **Ubicarse.** `git status` y `git branch`: rama `backend`, con los siete archivos de arriba como cambiados o nuevos. `git pull`; si hay choque con esos archivos, parar y avisar.

2. **Probar la versión 4 desde cero en PostgreSQL 17** (Docker Desktop abierto), en una base nueva `desde_cero`, igual que en el encargo de la versión 3: `00_auth_de_prueba.sql`, luego `schema.sql` con `ON_ERROR_STOP=1`, luego `prueba_reglas.sql`. Tiene que dar exactamente lo que dice su encabezado: el historial de cinco cambios, las 6 vistas, cero tablas sin seguridad por filas, los 14 errores en ese orden, 1 documento enviado después de borrar el CV original y 0 postulaciones al final.

3. **Migración 0003 de Alembic**, `0003_lo_que_trae_el_esquema_de_david` en `backend/migrations/versions/`, después de la 0002. El nombre tiene 38 caracteres: `alembic_version` ya se amplió a 64 en la 0002.
   - `upgrade()`, copiado de `db/migraciones/0003_…sql`:
     - La **parte 1** (los `ALTER TYPE … ADD VALUE`) dentro de `with op.get_context().autocommit_block():`, porque PostgreSQL no deja usar un valor nuevo de un tipo fijo en la misma transacción que lo agrega.
     - La **parte 2**, sin `BEGIN;` ni `COMMIT;`, con el cursor de psycopg2 como en la 0001 y la 0002.
   - `downgrade()`: deshace la parte 2 y deja la base como la versión 3. En particular, vuelve a crear `postulacion.documento_id` y lo llena con el CV de `postulacion_documento` antes de borrar esa tabla; regresa la regla `cv_postulacion` y la restricción `postulacion_check3` como estaban; regresa `anotar_historial_postulacion` y la vista `respuesta_empresa` como en la versión 3. **Los valores nuevos de los 4 tipos fijos se quedan**: PostgreSQL no permite quitarlos sin rehacer el tipo, y no hace falta.

4. **Probar la migración**, con `firma_estructura.sql` como en el encargo de la versión 3:
   - En una base nueva `migrada` (con `00_auth_de_prueba.sql`): `alembic upgrade head`. Su firma tiene que ser **idéntica** a la de `desde_cero`. Luego `prueba_reglas.sql` en `migrada`: mismos 14 errores en el mismo orden.
   - `alembic downgrade 0002_pasos_publicar_vacante_y_registro` en `migrada`, y comparar su firma con una base nueva `solo_0002` donde se corrió `alembic upgrade 0002_pasos_publicar_vacante_y_registro`. Tienen que ser **idénticas salvo** las cuatro líneas `typ` de `tipo_documento`, `estado_vacante`, `estado_entrevista` y `tipo_notificacion` (los valores que se quedan). Anotar en el informe exactamente qué líneas difirieron.
   - `alembic upgrade head` otra vez: la firma vuelve a ser idéntica a la de `desde_cero`.
   - Borrar los archivos de firma y el contenedor.

5. **Aplicar en Supabase: preguntarle a Juan Pablo si ya quiere.** Si dice que sí (la dirección ya está en `backend/.env`):
   - `alembic upgrade head`.
   - Correr `db/supabase/espacios_de_archivos.sql` en Supabase.
   - Comprobar: 49 tablas en `public` (sin contar `alembic_version`), todas con seguridad por filas; 6 vistas con `security_invoker=true`; `alembic_version` = `0003_lo_que_trae_el_esquema_de_david`; los espacios `fotos` (pública) y `documentos` (privada) en `storage.buckets`.
   - **No** correr `00_auth_de_prueba.sql` ni `prueba_reglas.sql` en Supabase.

6. **Guardar y subir** en `backend`:
   ```bash
   git add db/ docs/erd.md docs/flujo-git.md docs/encargos/ENCARGO-ESQUEMA-V4-Y-UNION-A-MAIN.md backend/migrations
   git status   # que no entre ningún .env, llave ni archivo de firma
   git commit -m "Esquema versión 4 (lo que trae el esquema de David), migración 0003 y flujo de ramas"
   git push
   ```

## Parte B — Primera unión de `backend` a `main`

Sigue `docs/flujo-git.md`. **Antes de unir, preguntarle a Juan Pablo y esperar su respuesta: «¿David ya revisó la solicitud de unión?».** Sin un sí, se deja la solicitud abierta y se para ahí.

7. **Ver cómo están las ramas en GitHub.** `git fetch origin` y luego:
   - `git log --oneline origin/main..origin/dev`: si `dev` tiene commits que no están en `main`, **avisarle a Juan Pablo** y parar: lo primero es que David una `dev` a `main`. No tocar `dev`.
   - `git log --oneline origin/main..backend`: lo que va a entrar.
8. **Traer `main` a `backend`:** estando en `backend`, `git merge origin/main`. Si hay choques en `frontend/` o en archivos que no son del backend, parar y mostrarlos; no resolverlos por adivinanza. Si chocan `docker-compose.yml`, `README.md` o `.gitignore`, mostrar las dos versiones y preguntar.
9. **Comprobar que arranca:** `docker compose config` sin errores, y `docker compose up --build` con el backend respondiendo en `http://localhost:8000/health`. Apagar al terminar. Si el frontend no arranca por algo que no tiene que ver con este cambio, anotarlo y avisar.
10. **Subir `backend`** (`git push`) y **abrir la solicitud de unión** a `main`, con título «Base de datos (versión 4), migraciones y flujo de ramas» y una descripción corta en español: qué entra, que `docker-compose.yml` ya no tiene base local, y el enlace a `docs/erd.md`. Con `gh pr create` si está instalado y con sesión; si no, darle a Juan Pablo el enlace de GitHub para abrirla él.
11. **Preguntar si David ya la revisó.** Con el sí de Juan Pablo: unir con «Create a merge commit» (`gh pr merge --merge`, o en la página, el botón de «Create a merge commit»). **Nunca** «Squash» ni «Rebase».
12. **Después de unir:** `git checkout main`, `git pull`, comprobar que `main` tiene `db/schema.sql` versión 4. Volver a `backend` y `git merge origin/main` para que quede al día.
13. **Proteger `main`:** si la cuenta de Juan Pablo tiene permiso de administrador en el repositorio (es de `dacorzo`), activar que `main` sólo acepte cambios por solicitud de unión con una aprobación. Si no tiene permiso, decirle que lo haga David en Settings → Branches.

14. **Informe** en `docs/encargos/INFORME-ESQUEMA-V4-Y-UNION-A-MAIN.md`, con el mismo formato que los anteriores: resultado de cada prueba, las firmas, si se aplicó en Supabase, cómo estaban las ramas, si hubo choques, el número de la solicitud de unión y si se unió. Guardarlo en `backend` y subirlo (en otra solicitud de unión más adelante, no hace falta abrir una sólo para el informe). Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No cambiar ninguno de los archivos de la tabla de arriba.
- No unir a `main` sin el sí de Juan Pablo de que David ya revisó.
- No tocar `dev` ni `frontend/`, salvo lo que traiga `main` al unirse.
- Nunca `git push --force`, «Squash» ni «Rebase» en `main`.
- No subir `.env`, contraseñas, llaves ni la dirección de Supabase.
- No correr nada en Supabase sin que Juan Pablo lo pida en ese momento.

## Terminado quiere decir

- [ ] La versión 4 cargó en PostgreSQL 17 y la prueba dio exactamente lo esperado.
- [ ] La migración 0003 sube, baja a la 0002 y vuelve a subir, con las firmas como se pide.
- [ ] Supabase quedó en la 0003 con los dos espacios de archivos (o quedó anotado como pendiente).
- [ ] `backend` está unida a `main` con «Create a merge commit», después de la revisión de David (o la solicitud quedó abierta esperándola).
- [ ] Los dos pueden traer `main` a su rama y seguir.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
