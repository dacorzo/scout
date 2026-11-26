# Encargo — Cimientos de la API (lo que la hace robusta), empezando por el reclutador

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 26-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `backend`. No se une nada a `main` ni se abre solicitud de unión.

## Qué es y por qué va primero

Antes de hacer las llamadas de cada pantalla, se hacen las piezas que todas van a usar:

- saber quién llama y qué puede ver;
- revisar lo que llega;
- contestar los errores siempre igual;
- guardar todo o nada;
- manejar bien las conexiones a Supabase;
- dar las listas por páginas;
- manejar los archivos;
- decidir quién puede llamar desde el navegador;
- saber si el backend está sano.

Si esto queda bien, cada llamada nueva sólo agrega su consulta y sus pruebas.

Se empieza por el reclutador. La única llamada de pantalla de este encargo es `GET /v1/reclutador/yo`, que prueba toda la cadena de punta a punta. Registro de empresa, Mis vacantes y las demás van en los siguientes encargos.

Lo que ya está decidido no se vuelve a discutir: está en `docs/erd.md`, apartado «Decisiones tomadas». En particular, todo pasa por el backend, y el frontend usa Supabase sólo para iniciar sesión y manda el comprobante de la sesión en cada llamada.

**Lo más importante de este encargo:** el backend entra a Supabase con el usuario dueño de las tablas, así que la seguridad por filas no lo frena. **El backend es lo único que impide que alguien vea o cambie lo ajeno.** Las partes C3 y C4 existen por eso, y todos los encargos que siguen dependen de ellas.

## Parte A — Ubicarse

1. `git status` y `git branch`: rama `backend`. `git pull`. Si existe `docs/encargos/INFORME-ESQUEMA-V4-Y-UNION-A-MAIN.md`, leerlo. Si la 0003 no quedó en Supabase o quedó algo pendiente, anotarlo en el informe; no lo arregla este encargo.
2. **Ver qué hay en `backend/`**: qué marco usa (se espera FastAPI en Python, puerto 8000, con `/health`), cómo se conecta hoy a la base y dónde están las dependencias (`requirements.txt` o `pyproject.toml`).
   - **Si no es FastAPI, parar y avisar** antes de seguir.
   - Si ya existe alguna de las piezas que pide este encargo, reusarla y anotarlo. No debe haber dos de lo mismo.
3. **Ver qué tipo de dirección de Supabase está en `backend/.env`**, sin mostrarla ni copiarla. Si es la del puerto 6543 (el modo que comparte la conexión en cada transacción), avisarle a Juan Pablo: para un servidor que guarda y reusa sus propias conexiones conviene la de «Session pooler» (puerto 5432 del pooler). No cambiar `.env` sin él.

## Parte B — Cómo se acomoda el código

```
backend/
  app/
    main.py            arma la aplicación: orígenes permitidos, número de petición, errores, rutas
    config.py          lee la configuración de .env; no arranca si falta algo
    base_de_datos.py   conexiones y la transacción de cada petición
    sesion.py          revisa el comprobante de Supabase y dice quién llama
    permisos.py        qué puede ver cada quien
    errores.py         formato único de errores y traducción de los errores de la base
    paginas.py         listas por páginas
    archivos.py        subir, ligas que caducan y borrar en Supabase Storage
    registro.py        lo que se anota de cada petición
    rutas/
      salud.py
      reclutador.py
    modelos/           lo que entra y lo que sale de cada llamada (Pydantic)
    consultas/         el SQL, separado de las rutas
  tests/
```

Reglas para este encargo y los que siguen:

- **Las rutas no escriben SQL**: llaman a `consultas/`. El SQL se escribe a mano, porque es lo que se evalúa en la materia, y siempre con parámetros. Nunca se arma texto de SQL con lo que manda el usuario.
- SQLAlchemy 2 se usa sólo para el grupo de conexiones y para ejecutar ese SQL escrito a mano, sin modelos de tablas. El controlador de PostgreSQL es el mismo que ya usan las migraciones.
- Todo va bajo `/v1`. Lo del reclutador va en `/v1/reclutador/...`, lo del estudiante en `/v1/estudiante/...` y lo común (catálogos) en `/v1/...`.
- Los nombres van en español, como la base.
- Dependencias nuevas, si no están: `fastapi`, `uvicorn`, `sqlalchemy>=2`, `pydantic-settings`, `pyjwt[crypto]`, `httpx`, `filetype`. Para las pruebas: `pytest` y `testcontainers[postgres]` (o el mismo arreglo de Docker que se usó en los encargos del esquema).

## Parte C — Las piezas

### C1. Configuración (`config.py`)

Se lee con `pydantic-settings`.

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `DATABASE_URL` | Ya existe. Dirección de la base | Sí |
| `SUPABASE_URL` | Dirección del proyecto de Supabase (para revisar comprobantes y para Storage) | Sí |
| `SUPABASE_JWT_SECRET` | Sólo si el proyecto todavía firma los comprobantes con la llave compartida antigua | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Para subir y borrar archivos. Sólo vive en el servidor | No por ahora; sí cuando se usen archivos |
| `ORIGENES_PERMITIDOS` | Direcciones de las apps que pueden llamar desde el navegador, separadas por comas | Sí |
| `ENTORNO` | `local`, `pruebas` o `produccion` | Sí |
| `LIMITE_CONSULTA_MS` | Tiempo máximo de una consulta; 5000 por omisión | No |

- Si falta una obligatoria, el backend no arranca y dice cuál falta, sin mostrar ningún valor.
- Actualizar `backend/.env.example` con todas, vacías, cada una con un comentario de dónde sacarla en Supabase.
- Ninguna llave se escribe en el registro ni en una respuesta.
- Las llaves las pone Juan Pablo directo en `.env`. **Nunca se piden en el chat.**

### C2. Conexiones y todo o nada (`base_de_datos.py`)

- **Un grupo pequeño de conexiones que se reusan**: 5, más 5 extra en momentos de mucho uso. Se revisa que cada conexión siga viva antes de usarla y se renueva cada 30 minutos. Supabase deja abiertas pocas conexiones a la vez; abrir una por petición lo saturaría.
- **Una sola transacción por petición.** Empieza al llegar la petición. Se confirma sólo si todo salió bien y se deshace con cualquier error. Se entrega a las rutas como dependencia de FastAPI. Así, aplicar, publicar una vacante o hacer una oferta quedan completos o no quedan.
- Al empezar cada transacción: `SET LOCAL statement_timeout` con `LIMITE_CONSULTA_MS`. Una consulta trabada no debe dejar trabado al backend.

### C3. Quién llama (`sesion.py`)

- El frontend manda `Authorization: Bearer <comprobante de sesión de Supabase>`.
- **Revisar la firma.** Supabase puede firmar de dos maneras y hay que aceptar las dos:
  - **Con llaves públicas** (algoritmos ES256 o RS256). Se bajan de `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, se guardan en memoria y se vuelven a bajar si llega un comprobante con una llave que no se conoce.
  - **Con la llave compartida antigua** (HS256). Se usa `SUPABASE_JWT_SECRET`.
  - No se acepta ningún otro algoritmo, y en especial nunca `none`.
  - Anotar en el informe cuál de las dos usa el proyecto de Juan Pablo.
- **Revisar también** que no esté caducado (con 30 segundos de tolerancia), que la audiencia sea `authenticated`, que el emisor sea `{SUPABASE_URL}/auth/v1` y que traiga `sub`.
- **Nunca se toma el rol de lo que viene dentro del comprobante.** El propio usuario puede cambiar su `user_metadata`. El rol sale de `usuario.rol` en la base, buscando por `sub`.
- Hay dos resultados posibles: `UsuarioActual` (id y rol), o `UsuarioSinRegistro` (id y correo) si el id todavía no está en `usuario`. Las llamadas de registro del siguiente encargo van a aceptar este segundo caso.
- Errores:
  - sin comprobante, mal formado o con firma inválida: 401 `sin_sesion`;
  - caducado: 401 `sesion_caducada`.
- Para las pruebas hay una llave de prueba que sólo se acepta cuando `ENTORNO=pruebas`.

### C4. Qué puede ver cada quien (`permisos.py`)

Piezas que cada ruta pide según lo que necesite:

| Pieza | Deja pasar a | Si no |
|---|---|---|
| `usuario_registrado` | Cualquier usuario con fila en `usuario` | 409 `registro_incompleto` |
| `reclutador_actual` | Rol reclutador con fila en `reclutador`. Carga `empresa_id`, `papel` y el estado de verificación de la empresa | Si es de otro rol: 403 `solo_reclutadores`. Si no tiene fila en `usuario` o en `reclutador`: 409 `registro_incompleto` |
| `reclutador_administrador` | Además, `papel = administrador` | 403 `solo_administrador` |
| `empresa_verificada` | Reclutador de una empresa ya verificada | 403 `empresa_en_revision` |
| `estudiante_actual` | Lo mismo para estudiantes. Se deja hecha aunque se use después | 403 `solo_estudiantes` / 409 `registro_incompleto` |

Qué llamadas exigen `empresa_verificada` se decide en cada encargo, no aquí.

**Pertenencia:** funciones `vacante_de_mi_empresa(conexion, reclutador, vacante_id)` y `postulacion_de_mi_empresa(conexion, reclutador, postulacion_id)`. Si la vacante no existe **o es de otra empresa**, la respuesta es exactamente la misma: 404 `no_encontrado`. Así nadie puede adivinar qué existe en otras empresas.

**Regla para todos los encargos que siguen:** toda consulta del reclutador filtra por su `empresa_id` **dentro del SQL**, no después en Python, y toda consulta del estudiante filtra por su id. Escribir esta regla en `docs/api.md`.

### C5. Revisar lo que llega (`modelos/`)

- Cada llamada que recibe datos tiene su modelo. **Un campo que no existe da error**; no se ignora en silencio.
- Los largos máximos son los mismos que en la base; leerlos de `db/schema.sql`. Así el error sale claro antes de llegar a la base.
- A los textos se les quitan los espacios de los lados. También se revisa que las direcciones web y los correos sean válidos y que los números estén en sus rangos (semestre, promedio, sueldos).
- Los mensajes de validación van en español. Hay que traducir los casos comunes: falta el dato, muy largo, muy corto, no es un número, no es una dirección válida, valor no permitido, campo que no existe.
- **Lo que sale también tiene modelo.** Nunca se devuelve una fila completa de la base «porque sí»: así no se cuelan columnas internas.

### C6. Errores siempre iguales (`errores.py`)

Todos los errores, sin excepción, tienen este formato:

```json
{
  "error": {
    "tipo": "regla_de_negocio",
    "mensaje": "Una empresa puede elegir hasta 3 valores.",
    "campos": [{ "campo": "valores", "mensaje": "Elige máximo 3." }],
    "peticion": "c1f2a9…"
  }
}
```

- `tipo` es una palabra fija en español. La app la usa para decidir qué hacer.
- `mensaje` está listo para mostrarse al usuario.
- `campos` sólo aparece en los errores de validación.
- `peticion` es el número de la petición (C10).

**Traducción de los errores de la base:**

| Lo que dice la base | Respuesta |
|---|---|
| Una regla del esquema (`RAISE EXCEPTION`; revisar en `schema.sql` qué código usa cada una) | 422 `regla_de_negocio`, con el mensaje en español que ya trae la regla |
| Repetido (23505) | 409 `ya_existe`, con el mensaje de esa restricción |
| Referencia a algo que no existe (23503) | 422 `referencia_invalida` |
| Restricción de valores (23514), falta un dato (23502) o valor de un tipo fijo que no existe (22P02) | 422 `dato_invalido`, con el mensaje de esa restricción |
| Tardó más que el límite (57014) | 503 `tiempo_agotado` |
| Choque entre dos transacciones (40001, 40P01) | 409 `intenta_de_nuevo` |
| No hay conexión con la base | 503 `base_no_disponible` |
| Cualquier otra cosa | 500 `error_interno`, con mensaje genérico |

- Leer en `db/schema.sql` todas las reglas y restricciones con nombre. Hacer en `errores.py` una tabla «nombre de la restricción → mensaje en español» para las que un usuario puede provocar. Por ejemplo, la de una sola postulación por estudiante y vacante: «Ya existe una postulación para esta vacante.»
- Si alguna regla de la base da un mensaje que no está en español claro, anotarlo en el informe. No cambiar `schema.sql`.
- **Nunca se devuelve el texto original de la base, el SQL ni el detalle del error de Python.** Todo eso va sólo al registro, junto con el número de petición.
- También llevan este formato el 401, el 403, el 404 de una ruta que no existe, el 405, el 422 de validación y el 500.

### C7. Listas por páginas (`paginas.py`)

- Parámetros: `limite` (20 por omisión, máximo 100) y `despues` (una marca que devuelve la página anterior).
- Respuesta: `{ "elementos": [...], "siguiente": "<marca>" }`. `siguiente` vale `null` en la última página.
- La marca guarda dónde quedó la última fila (su fecha y su id); **no** es «sáltate N filas». Así, cuando entran filas nuevas, no se repite ni se brinca ninguna. Va codificada; si llega alterada o mal formada, 422.
- El orden siempre desempata por id.

### C8. Archivos (`archivos.py`)

- Los espacios ya existen (`db/supabase/espacios_de_archivos.sql`): `fotos` (pública) y `documentos` (privada).
- Funciones:
  - `subir(espacio, ruta, contenido, tipo)`;
  - `liga_temporal(ruta)`, sólo para `documentos`, que caduca en 10 minutos;
  - `liga_publica(ruta)`, sólo para `fotos`;
  - `borrar(espacio, ruta)`.
- **Antes de subir se revisa el tipo real del archivo por su contenido**, no por el nombre: PDF para documentos; JPG, PNG o WebP para fotos. Tamaño máximo: 5 MB en los dos, que se pueda cambiar en la configuración.
- **Las rutas se arman con identificadores**, nunca con el nombre que mandó el usuario: `empresas/{empresa_id}/fotos/{uuid}.jpg` y `estudiantes/{estudiante_id}/documentos/{uuid}.pdf`.
- Se usa la interfaz de Storage de Supabase con `httpx` y `SUPABASE_SERVICE_ROLE_KEY`. Esa llave nunca sale del servidor.
- **Si la base falla después de subir un archivo, el archivo se borra**, para que no queden archivos sueltos.
- En este encargo no se sube nada real: las pruebas usan un Storage falso.

### C9. Quién puede llamar desde el navegador (`main.py`)

- Sólo los orígenes de `ORIGENES_PERMITIDOS`; nunca `*`. En local, los puertos del frontend que estén en `docker-compose.yml`.
- Se permiten los encabezados `Authorization` y `Content-Type`, y se deja leer `X-Peticion`.
- Tamaño máximo de una petición: 6 MB. Una más grande se rechaza antes de leerla, con 413 y el formato de errores.

### C10. Número de petición y registro (`registro.py`)

- Cada petición recibe un número. Si el frontend manda uno válido en `X-Peticion`, se usa ese. Se devuelve en el encabezado `X-Peticion` y dentro de cada error. Así David puede decir «falló la petición c1f2…» y se encuentra en el registro.
- Una línea por petición: hora, método, ruta, estado, duración e id del usuario, si lo hay.
- **Nunca se anota:** el comprobante, llaves, el cuerpo de la petición, correos ni documentos.
- Los errores 500 se anotan con el detalle completo y su número de petición.

### C11. Salud (`rutas/salud.py`)

- `GET /health` ya existe. Sigue contestando sin tocar la base: sirve para saber si el backend está prendido. No romper lo que use `docker-compose.yml`.
- `GET /health/listo` hace `SELECT 1` y compara `alembic_version` con la última migración del código. Contesta 200 con `{"base": "ok", "version": "0003_lo_que_trae_el_esquema_de_david"}`, o 503 si no hay base o si la versión no coincide. Así nunca se usa el backend contra una base vieja sin darse cuenta.

### C12. Primera llamada del reclutador (`rutas/reclutador.py`)

`GET /v1/reclutador/yo`, con `reclutador_actual`:

```json
{
  "usuario_id": "…",
  "nombre_completo": "…",
  "puesto": "…",
  "papel": "administrador",
  "empresa": { "id": 1, "nombre": "…", "estado_verificacion": "verificada" }
}
```

Los nombres exactos de las columnas están en `schema.sql`. La app del reclutador la llama al iniciar sesión para saber a dónde mandarlo. Si recibe 409 `registro_incompleto`, va al registro de empresa. Si `estado_verificacion` no es `verificada`, va a «En revisión». Si no, va al Panel.

### C13. Documentación para David (`docs/api.md`)

Corta y en español:

- cómo llamar: dirección, `/v1` y el encabezado con el comprobante;
- el formato de errores, con la tabla de todos los `tipo`, qué significa cada uno y qué debería hacer la app;
- cómo funcionan las listas por páginas;
- que la página automática de FastAPI en `/docs` tiene todas las llamadas (cada una con su descripción en español y un ejemplo de respuesta);
- la regla de permisos de C4.

## Parte D — Pruebas

Con `pytest`. La base de pruebas es PostgreSQL 17 en Docker. Por corrida se carga una sola vez `db/pruebas/00_auth_de_prueba.sql` y se corre `alembic upgrade head`. Cada prueba va en su propia transacción, que se deshace al terminar. Los comprobantes se firman con la llave de prueba.

**Datos de prueba:**

- dos empresas, A (verificada) y B;
- en A, un reclutador administrador y un reclutador miembro;
- en B, un reclutador;
- un estudiante;
- una vacante en cada empresa;
- un usuario de Supabase que todavía no tiene fila en `usuario`.

Para provocar los errores sin tener todavía llamadas de pantallas, se usan rutas que sólo existen cuando `ENTORNO=pruebas`.

Todas tienen que pasar:

| Qué se prueba | Esperado |
|---|---|
| Sin comprobante | 401 `sin_sesion` |
| Comprobante caducado | 401 `sesion_caducada` |
| Firmado con otra llave · audiencia distinta · algoritmo `none` | 401 `sin_sesion` en los tres |
| Comprobante con `user_metadata` que dice reclutador, de un usuario que en la base es estudiante, en `/v1/reclutador/yo` | 403 `solo_reclutadores` |
| `/v1/reclutador/yo` con el reclutador de A | Sus datos y los de la empresa A |
| `/v1/reclutador/yo` con el estudiante | 403 `solo_reclutadores` |
| `/v1/reclutador/yo` con el usuario sin registro | 409 `registro_incompleto` |
| `vacante_de_mi_empresa` con el reclutador de A y la vacante de B | 404 `no_encontrado`, **idéntico** al de un id que no existe |
| El miembro de A en una ruta de administrador | 403 `solo_administrador` |
| Darle 4 valores a una empresa | 422 `regla_de_negocio` con el mensaje de la regla |
| Algo repetido | 409 `ya_existe` con mensaje en español |
| Referencia a algo que no existe | 422 `referencia_invalida` |
| Consulta más lenta que el límite (`pg_sleep`) | 503 `tiempo_agotado` |
| Un error cualquiera de Python | 500 `error_interno`, sin detalle y con número de petición |
| Ruta que no existe | 404 con el formato de errores |
| Ruta que guarda algo y luego falla | No queda nada guardado |
| Campo de más | 422 con mensaje en español |
| Texto más largo que lo que permite la base | 422 antes de llegar a la base |
| 45 filas en páginas de 20 | 3 páginas, sin repetir ni saltar ninguna, aunque entre una fila nueva a la mitad |
| `limite=101` · marca alterada | 422 en los dos |
| Documento PDF de 6 MB · archivo `.pdf` que en realidad es una imagen | 422 en los dos |
| La base falla después de subir un archivo | El archivo se borra del Storage falso |
| Petición de 7 MB | 413 con el formato de errores |
| Origen permitido · origen no permitido | Recibe el permiso · no lo recibe |
| `/health` sin base | 200 |
| `/health/listo` con la base al día · con otra versión | 200 · 503 |
| Registro de todas las pruebas | Ninguna línea contiene un comprobante ni una llave |

**Pruebas en GitHub:** agregar `.github/workflows/backend.yml` para que GitHub corra estas pruebas en cada subida a `backend` y en cada solicitud de unión a `main`, sólo cuando cambien `backend/` o `db/`, con PostgreSQL 17. Si ya hay otros archivos de David en `.github/workflows/`, no tocarlos.

## Parte E — Comprobar contra Supabase (sólo si Juan Pablo dice que sí)

Preguntarle antes. Si dice que sí:

1. Él agrega `SUPABASE_URL` y `ORIGENES_PERMITIDOS` a `backend/.env`. La llave de servicio no hace falta todavía.
2. `docker compose up --build` y llamar `/health/listo`: tiene que dar 200 con la versión 0003.
3. Llamar `/v1/reclutador/yo` sin comprobante: 401 con el formato de errores.
4. Bajar las llaves públicas del proyecto (C3) y anotar cómo firma.
5. **No escribir nada en Supabase.** Apagar al terminar.

Si dice que no, anotarlo como pendiente.

## Parte F — Guardar, subir e informe

```bash
git add backend/ docs/api.md docs/encargos/ENCARGO-API-CIMIENTOS.md .github/workflows/backend.yml
git status   # que no entre ningún .env ni ninguna llave
git commit -m "Cimientos de la API: sesión, permisos, errores, transacciones, páginas, archivos y salud"
git push
```

Revisar en GitHub que las pruebas corrieron y pasaron.

**Informe** en `docs/encargos/INFORME-API-CIMIENTOS.md`, con el mismo formato que los anteriores:

- qué se hizo y qué ya existía y se reusó;
- el resultado de cada prueba de la tabla;
- cómo firma Supabase los comprobantes;
- qué tipo de dirección de conexión se usa (el tipo, no la dirección);
- qué pasó con la parte E;
- los mensajes de reglas de la base que no estén claros;
- cualquier duda.

Guardarlo y subirlo en otro commit. Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No cambiar nada de `db/` ni `docs/erd.md`.
- No hacer llamadas de pantallas, salvo `/v1/reclutador/yo`.
- No tocar `frontend/`, `dev` ni `main`, y no abrir solicitud de unión.
- No subir `.env` ni llaves, y no pedirlas en el chat.
- No escribir nada en Supabase.
- No tomar el rol de lo que trae el comprobante.

## Terminado quiere decir

- [ ] El código está acomodado como en la parte B, sin piezas repetidas.
- [ ] Las piezas C1 a C13 están hechas.
- [ ] Todas las pruebas de la parte D pasan en la computadora y en GitHub.
- [ ] La parte E se hizo o quedó anotada como pendiente.
- [ ] Todo está en `backend` en GitHub, sin `.env` ni llaves.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
