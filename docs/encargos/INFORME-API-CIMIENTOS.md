# Informe — Encargo «Cimientos de la API, empezando por el reclutador»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 26-nov-2026
**Estado:** terminado

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| El código está acomodado como en la parte B, sin piezas repetidas | Hecho |
| Las piezas C1 a C13 están hechas | Hecho |
| Todas las pruebas de la parte D pasan en la computadora | Hecho: **64 de 64** |
| Todas las pruebas de la parte D pasan en GitHub | Hecho: **64 de 64** (corrida #1 de «Pruebas del backend», commit `f34d055`, 1 min 18 s) |
| La parte E se hizo | Hecho, con permiso de Juan Pablo. Primero falló desde Docker; se arregló cambiando `DATABASE_URL` (ver parte E) |
| Todo está en `backend` en GitHub, sin `.env` ni llaves | Hecho |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Rama:** `backend`
- **Commit del trabajo:** `f34d055`, «Cimientos de la API: sesión, permisos, errores, transacciones, páginas, archivos y salud». Este informe va en un commit aparte.
- No se cambió nada de `db/` ni `docs/erd.md`. No se tocó `frontend/`, `dev` ni `main`, y no se abrió solicitud de unión.
- No se subió `.env` ni llaves. No se escribió nada en Supabase.
- El rol nunca se toma del comprobante.

## Parte A — Ubicarse

1. **La rama era `backend`.** `git pull` sólo trajo las ramas remotas nuevas (`frontend` y el `main` actualizado); `backend` ya estaba al día.
   - Se leyó `INFORME-ESQUEMA-V4-Y-UNION-A-MAIN.md`: la 0003 quedó en Supabase y no hay nada pendiente de la base.
   - Lo único pendiente de ese encargo es que David proteja `main`, y no le toca a este.
   - Se volvió a comprobar con `alembic current` (sólo lectura): Supabase está en `0003_lo_que_trae_el_esquema_de_david`.
2. **Lo que había en `backend/`:**
   - Era FastAPI en el puerto 8000, con `/` y `/health`, todo en un solo `backend/main.py`.
   - La API no se conectaba a la base. Sólo las migraciones lo hacían, con `psycopg2` y SQLAlchemy 2.1.
   - Las dependencias estaban en `requirements.txt`.
3. **Tipo de dirección de Supabase.** Al empezar, `DATABASE_URL` era la de **«Direct connection»** (`db.<proyecto>.supabase.co`, puerto 5432). No era la del 6543, así que no hubo que avisar. Después, en la parte E, se vio que no servía desde Docker (ver abajo).

### Qué ya existía y se reusó

- **`GET /health`.** Se reusó, con la misma respuesta `{"status": "healthy"}`, ahora en `app/rutas/salud.py`. La ruta `/` se quitó porque nada la usaba.
- **La conversión de la dirección a `postgresql+psycopg2://`.** Estaba en `migrations/env.py`. Ahora vive en `app/config.py` (`url_para_psycopg2`) y `env.py` la importa de ahí, para no tener dos copias.
- **`backend/main.py`.** Se borró: su contenido pasó a `app/main.py`.
  - El `Dockerfile` ahora arranca con `uvicorn app.main:crear_app --factory … --no-access-log`. El registro de cada petición lo hace el propio backend.
  - `docker-compose.yml` no cambió.
- **Las dependencias que ya estaban** (`fastapi`, `uvicorn`, `sqlalchemy`, `alembic`, `psycopg2-binary`, `httpx`) se quedaron igual.
  - Se agregaron `pydantic-settings`, `pyjwt[crypto]`, `filetype`, `python-multipart` (para recibir archivos) y `email-validator` (para revisar correos).
  - Las de pruebas van aparte, en `requirements-pruebas.txt`: `pytest` y `testcontainers[postgres]`.

## Partes B y C — Lo que se hizo

```
backend/app/
  main.py            crear_app(): orígenes, número de petición, límite de 6 MB, errores, rutas
  config.py          lee .env con pydantic-settings; no arranca si falta algo y no muestra valores
  base_de_datos.py   grupo de conexiones (5 + 5, revisa antes de usar, renueva a los 30 min) y la transacción por petición
  sesion.py          revisa el comprobante (ES256/RS256 con JWKS, o HS256) y busca el rol en la base
  permisos.py        usuario_registrado, reclutador_actual, reclutador_administrador, empresa_verificada,
                     estudiante_actual, vacante_de_mi_empresa, postulacion_de_mi_empresa
  errores.py         formato único, traducción de los errores de la base, tabla de 72 restricciones
  paginas.py         limite / despues / siguiente, con marca de fecha + id
  archivos.py        subir, liga_temporal, liga_publica, borrar; revisión del tipo real; rutas con ids
  registro.py        número de petición, una línea por petición, filtro que tacha comprobantes, llaves y correos
  rutas/             salud.py, reclutador.py y pruebas.py (este último sólo existe con ENTORNO=pruebas)
  modelos/           base (Entrada/Salida), tipos con rangos, largos de schema.sql, reclutador, salud, errores
  consultas/         todo el SQL, a mano y con parámetros
backend/tests/       las pruebas de la parte D
docs/api.md          la guía para David
.github/workflows/backend.yml
```

Decisiones que vale la pena saber:

- **La transacción se confirma antes de contestar.** En FastAPI 0.165, una dependencia con `yield` termina, por omisión, *después* de mandar la respuesta. Si la confirmación fallaba, la app habría recibido un 200 de algo que no se guardó.
  - Por eso la transacción usa `Depends(transaccion, scope="function")`.
  - Una prueba con el grupo de conexiones real lo comprueba.
- **El límite de tiempo** se pone con `set_config('statement_timeout', …, true)`. Es lo mismo que `SET LOCAL`, pero acepta parámetros.
- **Archivos sueltos.** Si la base falla después de subir, el archivo se borra. El borrado queda anotado en la transacción y corre si la transacción se deshace por cualquier motivo, también si falla la confirmación.
- **El comprobante se revisa antes de tocar la base.** Sin comprobante, la respuesta es 401 aunque la base esté caída.
- **La llave de prueba** está en `app/sesion.py` (`LLAVE_DE_PRUEBA`) y sólo se acepta con `ENTORNO=pruebas`. Una prueba revisa que con `ENTORNO=local` se rechace.
- **Llaves públicas.** Se guardan en memoria. Si llega una llave desconocida, se vuelven a bajar, como máximo una vez cada 30 segundos, para que nadie pueda hacer que se bajen sin fin.
- **`/docs`** tiene el botón «Authorize» para pegar el comprobante. Las rutas de prueba no aparecen.
- **Errores 500.** Se anotan con el detalle completo. De los errores de la base se anota el código, la restricción y el SQL, pero no los valores, porque podrían ser correos o textos del usuario.
- **Se agregaron estos `tipo`**, que el encargo no nombraba. Están todos en `docs/api.md`:

  | `tipo` | Cuándo sale |
  |---|---|
  | `validacion` | El 422 de validación |
  | `metodo_no_permitido` | Un 405 |
  | `peticion_muy_grande` | Un 413 |
  | `archivo_invalido` | El archivo no es del tipo pedido o pesa más de 5 MB |
  | `servicio_no_disponible` | No se pudieron bajar las llaves públicas |
  | `almacenamiento_no_disponible` | Falló Storage o falta la llave de servicio |
  | `version_distinta` | `/health/listo` encuentra otra versión de la base |
  | `peticion_invalida` | Otros errores 4xx de FastAPI |

## Parte D — Pruebas

Se corrió `pytest` con PostgreSQL 17 en Docker (testcontainers). También se corrió como en GitHub, con una base ya levantada y la variable `URL_BASE_DE_PRUEBAS`. Las dos veces dieron **64 de 64**.

| Qué se prueba | Esperado | Resultado |
|---|---|---|
| Sin comprobante | 401 `sin_sesion` | Pasa |
| Comprobante caducado | 401 `sesion_caducada` | Pasa. También uno que caducó hace 10 s entra por la tolerancia de 30 s |
| Firmado con otra llave · audiencia distinta · algoritmo `none` | 401 `sin_sesion` en los tres | Pasa. También con otro emisor, sin `sub` y mal formado |
| `user_metadata` dice reclutador, en la base es estudiante | 403 `solo_reclutadores` | Pasa (también con `app_metadata` y `role` falsos) |
| `/v1/reclutador/yo` con el reclutador de A | Sus datos y los de A | Pasa. Con el de B sale `en_revision` |
| `/v1/reclutador/yo` con el estudiante | 403 `solo_reclutadores` | Pasa |
| `/v1/reclutador/yo` con el usuario sin registro | 409 `registro_incompleto` | Pasa. También un reclutador sin fila en `reclutador` |
| `vacante_de_mi_empresa` con el reclutador de A y la vacante de B | 404, idéntico a un id que no existe | Pasa: mismo cuerpo (sin el número de petición) y mismo tamaño. Lo mismo con `postulacion_de_mi_empresa` |
| El miembro de A en una ruta de administrador | 403 `solo_administrador` | Pasa |
| Darle 4 valores a una empresa | 422 `regla_de_negocio` con el mensaje de la regla | Pasa: «Una empresa puede elegir hasta 3 valores.», y no quedó ninguno |
| Algo repetido | 409 `ya_existe` en español | Pasa: «Esa carrera ya existe.» |
| Referencia a algo que no existe | 422 `referencia_invalida` | Pasa |
| Consulta más lenta que el límite (`pg_sleep`) | 503 `tiempo_agotado` | Pasa, también con el grupo de conexiones real |
| Un error cualquiera de Python | 500 sin detalle y con número de petición | Pasa |
| Ruta que no existe | 404 con el formato de errores | Pasa (también el 405) |
| Ruta que guarda algo y luego falla | No queda nada | Pasa, también con el grupo de conexiones real, que además confirma lo bueno antes de contestar |
| Campo de más | 422 en español | Pasa: «Este campo no existe.» |
| Texto más largo que lo que permite la base | 422 antes de llegar a la base | Pasa: sale `validacion`, no `dato_invalido` |
| 45 filas en páginas de 20, entrando una nueva a la mitad | 3 páginas sin repetir ni saltar | Pasa: 20, 20 y 5, con fechas repetidas para probar el desempate por id |
| `limite=101` · marca alterada | 422 en los dos | Pasa (4 marcas alteradas distintas) |
| PDF de 6 MB · `.pdf` que es una imagen | 422 en los dos | Pasa |
| La base falla después de subir un archivo | Se borra del Storage falso | Pasa |
| Petición de 7 MB | 413 con el formato de errores | Pasa, con `Content-Length` y también sin él (por partes) |
| Origen permitido · no permitido | Recibe el permiso · no lo recibe | Pasa |
| `/health` sin base | 200 | Pasa. `/health/listo` da 503 y una llamada con base da 503 `base_no_disponible`, no 500 |
| `/health/listo` al día · con otra versión | 200 · 503 | Pasa |
| Registro de todas las pruebas | Ningún comprobante ni llave | Pasa: tampoco aparece `Bearer` ni los correos de prueba |

**Pruebas extra:**

- llaves públicas ES256 con un JWKS falso;
- la llave de prueba rechazada fuera de pruebas;
- `empresa_verificada` y `estudiante_actual`;
- una sola transacción por petición;
- números de petición válidos e inválidos;
- mensajes de validación en español para semestre, promedio, correo y dirección web;
- que las 72 restricciones de la tabla existan en la base;
- que los largos de `modelos/largos.py` sean los de `schema.sql`;
- la configuración (falta una variable, `*`, que las llaves no se impriman);
- que las rutas de prueba no existan fuera de pruebas;
- que `/docs` tenga `/v1/reclutador/yo`;
- cómo se habla con Storage (direcciones y encabezados).

**En GitHub:** `.github/workflows/backend.yml` corre con PostgreSQL 17 en cada subida a `backend` y en cada solicitud de unión a `main`, sólo si cambian `backend/`, `db/` o el propio workflow. No había otros workflows. La primera corrida (#1, https://github.com/dacorzo/scout/actions/runs/45891775954) terminó en verde: `64 passed`.

## Cómo firma Supabase los comprobantes

Con **llaves públicas ES256** (curva P-256). `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` devuelve una llave `EC`, `ES256`, de uso `sig`. Por eso `SUPABASE_JWT_SECRET` no hace falta: se puede dejar vacía. El backend sigue aceptando HS256 por si se configura.

## Tipo de dirección de conexión

- **Al empezar:** «Direct connection», puerto 5432. Sólo funciona por IPv6.
- **Ahora:** **«Session pooler»** (puerto 5432 del pooler). Juan Pablo la cambió en `backend/.env` durante la parte E.

## Parte E — Comprobar contra Supabase

Juan Pablo dijo que sí y agregó `SUPABASE_URL`, `ORIGENES_PERMITIDOS=http://localhost:3000` y `ENTORNO=local` a `backend/.env`. `ENTORNO` también es obligatoria, aunque la parte E no la nombraba.

1. **Primer intento** con `docker compose up --build`:
   - `/health` dio 200.
   - **`/health/listo` dio 503 `base_no_disponible`.** La dirección «Direct connection» sólo tiene IPv6, y los contenedores de Docker Desktop no salen por IPv6.
   - Desde la computadora, fuera de Docker, la misma dirección sí dio 200 con la 0003.
2. **Juan Pablo cambió `DATABASE_URL`** a la de «Session pooler». Con `docker compose up --build`:
   - **`/health/listo`: 200, `{"base": "ok", "version": "0003_lo_que_trae_el_esquema_de_david"}`.**
3. **`/v1/reclutador/yo` sin comprobante:** 401 `sin_sesion`, con el formato de errores y el encabezado `X-Peticion`.
   - El origen `http://localhost:3000` recibió el permiso.
   - El frontend respondió 200.
4. **Llaves públicas:** ES256 (ver arriba).
5. **No se escribió nada en Supabase.** Sólo hubo `SELECT 1`, la lectura de `alembic_version` y `alembic current`. Al terminar se hizo `docker compose down`.

## Mensajes de reglas de la base que no están claros

No se cambió `schema.sql`. El backend les agrega el punto final, porque ninguno lo trae. Estos son los que conviene revisar:

- **`Cambio de estado no permitido: % → %`.** Muestra los valores internos tal cual. Por ejemplo, «Cambio de estado no permitido: aplico → oferta» lleva «aplico» sin acento y son palabras de la base, no las que ve el usuario. Conviene que el backend revise el cambio antes y dé su propio mensaje.
- **`Una postulación empieza como «interesado» o «invitado»`.** Usa nombres internos. Sólo sale por un error del backend, no del usuario.
- **`El reclutador no es de la empresa de esta vacante`** y **`El documento no es de este estudiante o no es del tipo indicado`.** Son claros, pero no los debería ver un usuario, porque los permisos de C4 los evitan antes.
- **`Falta registrar la entrevista (al menos la liga para agendarla)`** y **`Falta registrar la oferta`.** Se entienden, pero hablan de «registrar»; para el reclutador sería mejor algo como «Primero manda la liga para agendar».
- **Las restricciones no tienen nombre propio en el esquema.** PostgreSQL les pone nombres como `postulacion_check3` o `vacante_check1`, que dependen del orden en que se escribieron. La tabla de mensajes de `errores.py` usa esos nombres y una prueba avisa si alguno deja de existir. Aun así, en una migración futura convendría ponerles nombre (`CONSTRAINT nombre CHECK …`).

## Dudas y cosas que hay que saber

1. **`docs/api.md` es un archivo compartido** según `docs/flujo-git.md` («avisar antes de cambiar»). Lo pidió este encargo, pero hay que avisarle a David cuando llegue a `main`.
2. **David necesita su propio `backend/.env` con las variables nuevas.** Si no, `docker compose up` levanta el frontend pero el backend no arranca, y dice qué variable falta. `backend/.env.example` dice de dónde sale cada una.
3. **Rutas de archivos.** El encargo pide `empresas/{empresa_id}/fotos/{uuid}.jpg` y `estudiantes/{estudiante_id}/documentos/{uuid}.pdf`. Los comentarios de `db/supabase/espacios_de_archivos.sql` dicen otras, como `fotos/estudiantes/<id>/foto.jpg` o `documentos/postulaciones/<id>/<tipo>.pdf`.
   - Se siguió el encargo.
   - Convendría decidir cuál queda y corregir el comentario en un encargo de `db/`.
   - Las copias congeladas de las postulaciones necesitarán su propia función de ruta.
4. **La marca de las páginas no va firmada.** Va codificada y se rechaza si llega alterada o mal formada. Una marca inventada pero bien formada sólo mueve el punto de inicio dentro de los datos propios, porque el filtro del dueño va en el SQL. No deja ver nada ajeno.
5. **No se probó contra Supabase de verdad:**
   - un comprobante real de una sesión iniciada (no hay usuarios todavía);
   - Storage real (no hay llave de servicio).

   Las dos cosas están probadas con versiones falsas. Habrá que comprobarlas en el encargo que las use.
6. **Arreglo en `migrations/env.py`.** Ahí había dos detalles que salieron con las pruebas:
   - Copiaba al proceso *todas* las variables de `backend/.env`, no sólo `DATABASE_URL`. Ahora sólo lee esa.
   - Al correr las migraciones se apagaba el registro del backend. Ahora usa `fileConfig(…, disable_existing_loggers=False)`.

   Las migraciones funcionan igual: `alembic current` sigue leyendo `DATABASE_URL` de `.env`.
7. **`supabase==2.34.1` sigue en `requirements.txt`, pero el backend no lo usa:** Storage se maneja con `httpx`, como pide el encargo. Se dejó para no quitar nada sin preguntar. Se puede borrar.
8. **`docs/encargos/INFORME-ERD-Y-ESQUEMA.md`** aparece en la carpeta sin subir desde antes de este encargo. No se tocó ni se subió.
