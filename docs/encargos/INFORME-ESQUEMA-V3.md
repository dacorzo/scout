# Informe — Encargo «Esquema versión 3: los pasos completos de Publicar vacante y Registro de empresa»

**De:** Claude Code, en la computadora de Juan Pablo
**Fechas:** 24 y 25-nov-2026 (se pausó una noche esperando la dirección de Supabase)
**Estado:** terminado

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| La versión 3 cargó en PostgreSQL 17 y la prueba dio exactamente los 10 errores esperados | Hecho |
| La migración 0002 sube, baja a la 0001 y vuelve a subir, y las tres firmas salieron idénticas a las de referencia | Hecho |
| Aplicar en Supabase | **Hecho**, a pedido de Juan Pablo (25-nov-2026) |
| Todo en la rama `backend` en GitHub, sin `.env` ni llaves | Hecho |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Rama:** `backend`
- **Commit del trabajo:** `d84c1dc`, «Esquema versión 3 (pasos completos de Publicar vacante y Registro de empresa) y migración 0002». Este informe va en un commit aparte.
- No se cambiaron `db/schema.sql`, `docs/erd.md`, `db/migraciones/0002_…sql` ni la migración 0001.
- No se unió nada a `main` ni se abrió ningún pull request. No se tocó `frontend/` ni otras ramas. No se subió `.env`, contraseñas, llaves ni la dirección de Supabase.

## Paso por paso

1. **Ubicarse.** La rama era `backend` y `git pull` no trajo nada nuevo, así que no hubo choques. Los seis archivos del encargo aparecían como cambiados o nuevos.
2. **Versión 3 desde cero.** Se usó `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`, con la imagen `postgres:17`, en la base `desde_cero`.
   - El esquema cargó sin errores, con 44 tablas, 18 tipos, 6 vistas, 11 reglas (disparadores) y 12 funciones.
   - `prueba_reglas.sql` dio exactamente lo que dice su encabezado:
     - Historial: interesado, invitado, aplico, entrevista.
     - Las 6 vistas responden.
     - 0 tablas sin seguridad por filas.
     - Los 10 errores, en este orden: áreas de interés, reclutador de otra empresa, `vacante_check1`, `postulacion_check3`, «hasta 3 valores», «hasta 5 preguntas», «La respuesta no corresponde al tipo de la pregunta», «La opción elegida no es de esta pregunta», `empresa_check` y `postulacion_documento_id_fkey`.
     - 0 postulaciones al final.
3. **Migración `0002_pasos_publicar_vacante_y_registro`** (`backend/migrations/versions/`, va después de `0001_esquema_inicial`):
   - `upgrade()`: lleva **copiado** el contenido de `db/migraciones/0002_…sql`, sin `BEGIN;` ni `COMMIT;`. Se comprobó que el texto copiado es idéntico al archivo. Se manda con el cursor de psycopg2, igual que en la 0001.
   - `downgrade()`:
     - Quita los 3 disparadores y las 3 funciones nuevas.
     - Regresa `respuesta_pregunta` a la versión 2: quita la regla de que haya una sola respuesta, `si_no` y `opcion_id`; renombra `texto` a `respuesta` y la vuelve obligatoria.
     - Quita `vacante_pregunta_opcion` y las columnas `tipo` y `privada` de `vacante_pregunta`.
     - Quita `orden` de `vacante_habilidad`, junto con su restricción única.
     - Quita `vacante_universidad`, `vacante_beneficio`, `cultura` y `candidato_ideal`.
     - En `empresa`: quita `empresa_check` y las dos columnas de verificación, y regresa `como_es_trabajar` a texto sin límite.
     - Borra `empresa_valor` y `valor`, y vuelve a crear `empresa_valor` como en la versión 2 (`id`, `empresa_id`, `orden`, `texto`), con la seguridad por filas encendida.
     - Quita los 3 tipos nuevos.
4. **Prueba de la migración**, en la base `migrada`:
   - `alembic upgrade head` aplicó la 0001 y luego la 0002 sin errores.
   - **Firma 1:** `desde_cero` contra `migrada` dio **idénticas** (612 líneas).
   - `prueba_reglas.sql` en `migrada` dio el mismo resultado que en el paso 2: los mismos 10 errores en el mismo orden y las mismas filas. Ver «Cosas raras».
   - **Firma 2:** `alembic downgrade 0001_esquema_inicial` en `migrada`, comparada contra una base nueva `solo_0001` con `alembic upgrade 0001_esquema_inicial`, dio **idénticas** (557 líneas).
   - **Firma 3:** después de `alembic upgrade head` otra vez, `migrada` comparada contra `desde_cero` dio **idénticas**.
   - Al terminar se borraron los archivos de firma y el contenedor `scout-prueba`.
5. **Supabase** (25-nov-2026, con permiso de Juan Pablo):
   - Juan Pablo puso la dirección en `backend/.env`. Se usó la conexión directa (`db.<proyecto>.supabase.co:5432`), y en ningún momento la dirección se mostró en pantalla ni se guardó en otro lado.
   - `SELECT version();` dio `PostgreSQL 17.12 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit`. Es la versión 17, como se esperaba.
   - Antes de aplicar, `public` estaba vacío y `auth.users` existía.
   - `alembic upgrade head` aplicó la 0001 y la 0002 sin errores.
   - Comprobación final:
     - 44 tablas en `public`, sin contar `alembic_version`, y las 44 con seguridad por filas encendida.
     - 6 vistas, todas con `security_invoker=true`.
     - 18 tipos, 11 disparadores y 12 funciones.
     - `alembic_version` = `0002_pasos_publicar_vacante_y_registro`.
     - 0 filas en `usuario`.
   - **No** se corrieron `00_auth_de_prueba.sql` ni `prueba_reglas.sql` en Supabase.
6. **Guardar y subir.** Se agregaron solo las rutas del encargo, sin `.env` ni archivos de firma. Commit `d84c1dc`, subido a `backend`.

## Cosas raras y decisiones técnicas

- **El nombre de la versión no cabía en `alembic_version`.** Alembic crea `alembic_version.version_num` como `VARCHAR(32)`, y `0002_pasos_publicar_vacante_y_registro` tiene 38 caracteres. Por eso el `upgrade()` de la 0002 primero amplía esa columna a `VARCHAR(64)` y después aplica el cambio. El `downgrade()` no la regresa a 32, porque no hace falta. `alembic_version` es de Alembic, no de nuestro esquema, y `firma_estructura.sql` la ignora. La 0001 no se tocó.
- **La prueba en la base migrada difiere solo en la forma.** En los mensajes `DETAIL` las columnas salen en otro orden, porque `ALTER TABLE … ADD COLUMN` pone las columnas nuevas al final. Fuera de eso, los valores son los mismos, y los errores y su orden son idénticos. Por eso la firma no toma en cuenta el orden de las columnas.
- **Correr `prueba_reglas.sql` dos veces en la misma base falla**, con `estudiante_universidad_id_fkey`. La prueba deshace sus datos al final, pero los contadores de `id` no se reinician, así que en la segunda corrida los datos de ejemplo ya no cuadran. Hay que correrla siempre en una base recién creada.
- **Permisos de Supabase.** Supabase les da automáticamente a `anon` y `authenticated` permisos sobre las tablas nuevas (306 permisos en total). Como todas tienen la seguridad por filas encendida y no hay ninguna política, esos usuarios no pueden ver ni escribir ninguna fila. Es lo que pide el diseño. En Supabase, `alembic_version` también quedó con la seguridad por filas encendida, porque Supabase la enciende solo en las tablas nuevas.
- **Contraseña de la base.** David no sabía cuál era la contraseña de la base, así que Juan Pablo, que es Owner del proyecto, la cambió. Hay que avisarle a David.
- **Conexión directa.** La dirección que está en `backend/.env` es la de conexión directa, que necesita IPv6. Funcionó desde esta red. Si en otra red falla, hay que usar la del «Session pooler».
- **`backend/.env.example`** apareció como borrado, porque se había renombrado a `.env` en lugar de copiarse. Juan Pablo lo recuperó antes del commit, y en el commit no aparece ningún cambio a ese archivo.

## Pendiente

- Avisarle a David que cambió la contraseña de la base de Supabase.
- Crear en Supabase Storage los espacios para CV, cartas, fotos y portadas.
- Activar en Supabase Auth los inicios de sesión con Google y Microsoft. Esto lo hace Juan Pablo desde la página de Supabase; Apple ya no va.
- Los pendientes con David que quedan en `docs/erd.md`.
- Hacer los modelos de SQLAlchemy y la interfaz del backend. Al conectarse, hay que usar `postgresql+psycopg2://`, igual que hace `migrations/env.py`.
