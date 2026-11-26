# Encargo — Esquema versión 3: los pasos completos de Publicar vacante y Registro de empresa

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 24-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `backend`. No se une nada a `main`.

## Qué cambió y por qué

La versión 2 se hizo viendo sólo el primer paso de «Publicar vacante» y de «Registro de empresa». En la vista previa del prototipo de David están los 5 pasos de la vacante y los 4 del registro, y piden cosas que la versión 2 no tenía. David también contestó las dudas pendientes. La versión 3 ya está escrita y probada en PostgreSQL 16; este encargo la prueba en 17, la convierte en la segunda migración de Alembic y la sube.

Lo nuevo:

| De dónde sale | Qué agrega |
|---|---|
| Publicar vacante, paso 2 «El candidato» | `vacante.candidato_ideal`; tabla `vacante_universidad` (universidades preferidas) |
| Paso 3 «Skills» | `vacante_habilidad.orden` (indispensables y deseables en orden de importancia) |
| Paso 4 «La vacante» | `vacante.cultura` («Así es la vida aquí»); tabla `vacante_beneficio` |
| Paso 5 «Preguntas» | `vacante_pregunta.tipo` (texto libre, sí/no, opción múltiple) y `.privada`; tabla `vacante_pregunta_opcion`; `respuesta_pregunta` guarda texto, sí/no u opción; máximo 5 preguntas |
| Registro de empresa, pasos 3 y 4 | Catálogo `valor` y `empresa_valor` con máximo 3; verificación de la empresa: sola por dominio o «en revisión» para revisarla a mano |
| Respuestas de David | Sin Apple para iniciar sesión; la app del estudiante y la del reclutador son distintas pero comparten esta base y el backend |

## Los archivos ya están en su lugar

En `C:\Scout\repo`, sin guardar en Git todavía:

| Archivo | Qué es |
|---|---|
| `db/schema.sql` | Versión 3 completa: 44 tablas, 18 tipos fijos, 11 reglas automáticas, 6 vistas. Reemplaza a la versión 2. |
| `db/migraciones/0002_pasos_publicar_vacante_y_registro.sql` | El cambio de la versión 2 a la 3. **Ya se comprobó** que versión 2 + este cambio deja la base idéntica a la versión 3 cargada desde cero. |
| `docs/erd.md` | Diagrama y documentación de la versión 3, con lo que queda pendiente con David. |
| `db/pruebas/prueba_reglas.sql` | Ampliada: ahora espera 10 errores (dice cuáles arriba). |
| `db/pruebas/firma_estructura.sql` | Nuevo. Imprime la estructura de una base en texto; dos bases iguales dan exactamente el mismo texto. Ignora la tabla de Alembic. |
| `docs/encargos/ENCARGO-ESQUEMA-V3.md` | Este encargo. |

**No cambiar el contenido de `db/schema.sql`, `docs/erd.md` ni `db/migraciones/0002_…sql`.** Si algo falla, parar y avisar con el error exacto.

## Pasos

1. **Ubicarse.** `git status` y `git branch`: rama `backend`, con los seis archivos de arriba como cambiados o nuevos. `git pull`; si hay choque con esos archivos, parar y avisar.

2. **Probar la versión 3 desde cero en PostgreSQL 17** (Docker Desktop abierto):
   ```bash
   docker run -d --name scout-prueba -e POSTGRES_PASSWORD=prueba -p 5499:5432 postgres:17
   docker cp db scout-prueba:/db
   docker exec scout-prueba psql -U postgres -c "CREATE DATABASE desde_cero"
   docker exec scout-prueba psql -U postgres -d desde_cero -v ON_ERROR_STOP=1 -f /db/pruebas/00_auth_de_prueba.sql -f /db/schema.sql
   docker exec scout-prueba psql -U postgres -d desde_cero -f /db/pruebas/prueba_reglas.sql
   ```
   Tiene que dar exactamente lo que dice el encabezado de `prueba_reglas.sql`: los 10 errores en ese orden, cero tablas sin seguridad por filas y cero postulaciones al final.

3. **Segunda migración de Alembic**, `0002_pasos_publicar_vacante_y_registro` en `backend/migrations/versions/`, después de `0001_esquema_inicial`:
   - `upgrade()`: el contenido de `db/migraciones/0002_pasos_publicar_vacante_y_registro.sql` **copiado dentro**, sin `BEGIN;` ni `COMMIT;`, y mandado igual que en la 0001 (con el cursor de psycopg2, por los `%`).
   - `downgrade()`: deshace todo lo de `upgrade()` y deja la base como la versión 2. En particular: quita las reglas y funciones nuevas; vuelve a crear `empresa_valor` como en la versión 2 (`id`, `empresa_id`, `orden`, `texto`); quita `valor`, `vacante_beneficio`, `vacante_universidad` y `vacante_pregunta_opcion`; quita las columnas nuevas; renombra `respuesta_pregunta.texto` a `respuesta` y la vuelve obligatoria; regresa `empresa.como_es_trabajar` a texto sin límite; quita los tres tipos nuevos. La definición exacta de la versión 2 está en la migración 0001.

4. **Probar la migración** en el mismo contenedor:
   ```bash
   docker exec scout-prueba psql -U postgres -c "CREATE DATABASE migrada"
   docker exec scout-prueba psql -U postgres -d migrada -f /db/pruebas/00_auth_de_prueba.sql
   # DATABASE_URL=postgresql://postgres:prueba@localhost:5499/migrada
   alembic upgrade head
   ```
   Luego comparar las firmas:
   ```bash
   docker exec scout-prueba psql -U postgres -d desde_cero -q -f /db/pruebas/firma_estructura.sql > firma_cero.txt
   docker exec scout-prueba psql -U postgres -d migrada    -q -f /db/pruebas/firma_estructura.sql > firma_migrada.txt
   ```
   **Tienen que ser idénticas.** Luego correr `prueba_reglas.sql` en `migrada`: mismo resultado que en el paso 2.
   - `alembic downgrade 0001_esquema_inicial` y comparar la firma de `migrada` con la de una base nueva donde sólo se corrió `alembic upgrade 0001_esquema_inicial`: **idénticas**.
   - `alembic upgrade head` otra vez: la firma vuelve a ser idéntica a `firma_cero.txt`.
   - Borrar los archivos de firma (no se suben) y el contenedor: `docker rm -f scout-prueba`.

5. **Aplicar en Supabase: preguntarle a Juan Pablo si ya quiere.** David ya lo agregó al proyecto de Supabase. Si dice que sí: él pone la dirección de conexión en `backend/.env` (nunca en el chat ni en un archivo que se suba); correr `SELECT version();` y anotarla; `alembic upgrade head`; comprobar que hay 44 tablas en `public`, todas con la seguridad por filas encendida, y que `alembic_version` dice `0002_pasos_publicar_vacante_y_registro`. **No correr `00_auth_de_prueba.sql` ni `prueba_reglas.sql` en Supabase.** Si dice que no, anotarlo como pendiente.

6. **Guardar y subir** en `backend`:
   ```bash
   git add db/ docs/erd.md docs/encargos/ENCARGO-ESQUEMA-V3.md backend/migrations
   git status   # que no entre ningún .env, llave ni archivo de firma
   git commit -m "Esquema versión 3 (pasos completos de Publicar vacante y Registro de empresa) y migración 0002"
   git push
   ```

7. **Informe** en `docs/encargos/INFORME-ESQUEMA-V3.md`, con el mismo formato que los anteriores: resultado de cada prueba con la versión exacta de PostgreSQL, si las firmas salieron idénticas en los tres puntos, si se aplicó en Supabase, y cualquier cosa rara. En otro commit. Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No cambiar `db/schema.sql`, `docs/erd.md` ni `db/migraciones/0002_…sql`.
- No tocar la migración 0001.
- No unir a `main` ni abrir un pull request; no tocar `frontend/` ni otras ramas.
- No subir `.env`, contraseñas, llaves ni la dirección de Supabase.
- No correr nada en Supabase sin que Juan Pablo lo pida en ese momento.
- No activar inicios de sesión en Supabase (Google, Microsoft): se hace desde la página de Supabase y lo hace Juan Pablo.

## Terminado quiere decir

- [ ] La versión 3 cargó en PostgreSQL 17 y la prueba dio exactamente los 10 errores esperados.
- [ ] La migración 0002 sube, baja a la 0001 y vuelve a subir, y las tres firmas salieron idénticas a las de referencia.
- [ ] Todo está en la rama `backend` en GitHub, sin `.env` ni llaves.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
