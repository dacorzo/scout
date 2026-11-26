# Informe — Encargo «API del registro de empresa (app del reclutador)»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 26-nov-2026
**Estado:** terminado, con un punto de la parte E pendiente (Juan Pablo dijo que no por ahora)

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| Las llamadas de C1 a C4 están hechas y documentadas en `/docs` y en `docs/api.md` | Hecho: 11 llamadas nuevas (15 en total en `/docs`) |
| Todas las pruebas pasan en la computadora | Hecho: **154 de 154** (las 64 de antes y 90 nuevas) |
| Todas las pruebas pasan en GitHub | Hecho: **154 de 154** (corrida #2 de «Pruebas del backend», commit `dd6d305`, 44 s) |
| La parte E se hizo o quedó anotada como pendiente | Puntos 1 y 3 hechos, con permiso de Juan Pablo. **Punto 2 pendiente** (dijo que no por ahora) |
| Todo está en `backend` en GitHub, sin `.env` ni llaves | Hecho |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Rama:** `backend`
- **Commit del trabajo:** `dd6d305`, «API del registro de empresa: catálogos, registro, perfil de empresa y revisión a mano». Este informe va en un commit aparte.
- En `db/` sólo se agregó `db/datos/catalogos.sql` y la columna `email_confirmed_at` de la tabla de prueba. No se tocó `frontend/`, `dev` ni `main`, y no se abrió solicitud de unión.
- No se subió `.env` ni llaves, y no se pidieron en el chat.
- El correo, su confirmación y el rol nunca se toman del comprobante: salen de `auth.users` y de `usuario.rol`. Hay una prueba que manda un comprobante con otro correo «confirmado» y revisa que no se use.

## Decisión que tomó Juan Pablo durante el encargo

**`empresa.dominio_correo` sólo se guarda si el correo está confirmado y no es personal.** El encargo decía «sólo si el correo no es personal», o sea también con un correo de empresa sin confirmar. Con eso, alguien con `ceo@bigcorp.com` sin confirmar podía registrar una «BigCorp» falsa y quedarse con el dominio. Después, los empleados reales de BigCorp, con su correo confirmado, se habrían unido a esa empresa por R2. Se le preguntó a Juan Pablo y eligió guardar el dominio sólo con correo confirmado. Así, un correo de empresa sin confirmar queda igual que uno de Gmail: la empresa queda `en_revision` y sin dominio.

## Parte A — Ubicarse

1. La rama era `backend`, al día con GitHub (`git pull`: «Already up to date»). Antes de empezar, las pruebas dieron **64 de 64**.
2. Se leyeron `docs/api.md`, `permisos.py`, `errores.py` y `archivos.py`, además de `base_de_datos.py`, `sesion.py`, `paginas.py` y las pruebas. Todo lo nuevo sigue su forma:
   - el SQL va en `consultas/`;
   - las rutas, en `rutas/`;
   - los modelos `Entrada`/`Salida`, en `modelos/`;
   - una transacción por petición;
   - los errores salen con `ErrorDeAPI`.

## Parte B — De dónde sale el correo

- **El correo y si está confirmado se leen de `auth.users`** (`email`, `email_confirmed_at`), en `consultas/registro.py` (`cuenta_de_supabase`).
- **`db/pruebas/00_auth_de_prueba.sql`:** se agregó `ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_confirmed_at TIMESTAMPTZ`. Es el único cambio en un archivo de `db/` que ya existía.
  - **`prueba_reglas.sql` da lo mismo que antes.** Se corrió en PostgreSQL 17 (Docker), con la tabla de prueba de antes y con la de ahora. Las únicas diferencias son las horas de `now()` dentro de tres mensajes `DETAIL`.
  - **`firma_estructura.sql` da exactamente lo mismo** (706 líneas idénticas). Se comprobó que ignora `auth`: sólo lee `public`. Lo único de `auth` que aparece es la llave foránea `usuario → auth.users(id)`, igual en las dos.
- **Correos personales:** la lista está en un solo lugar, `backend/app/dominios.py` (`DOMINIOS_PERSONALES`). Trae los 19 que pide el encargo y unos más del mismo tipo: `hotmail.com.mx`, `outlook.com.mx`, `yahoo.es`, `ymail.com`, `mac.com`, `pm.me`, `gmx.net`, `mail.com`, `yandex.com` e `infinitummail.com`.
- **Comparación de dominios:** es una sola función, `dominios.coincide_con_el_sitio`, con sus propias pruebas (`tests/test_dominios.py`).
  - **Un agregado que el encargo no pedía:** si el sitio es sólo un sufijo (`mx`, `com.mx`, `edu.mx`), no se verifica a nadie. Si no, con `sitio_web = "com.mx"`, cualquier correo confirmado de un `*.com.mx` habría verificado su empresa sola.

## Partes C — Lo que se hizo

```
backend/app/
  dominios.py               R3 y R4: lista de correos personales y la comparación de dominios
  consultas/catalogos.py    ciudades, carreras y valores (búsqueda sin acentos con translate(lower(...)))
  consultas/registro.py     correo de auth.users, candados, crear usuario, empresa y reclutador
  consultas/empresas.py     la empresa del reclutador: ver, cambiar, valores, carreras, beneficios, imágenes
  consultas/admin.py        lista para revisar, cambio de estado, notificaciones y lo del script
  modelos/catalogos.py, modelos/empresa.py
  rutas/catalogos.py        C1
  rutas/registro.py         C2
  rutas/empresa.py          C3
  rutas/admin.py            C4
backend/scripts/hacer_administrador.py
db/datos/catalogos.sql
```

### C1. Catálogos

| Llamada | Notas |
|---|---|
| `GET /v1/catalogos/ciudades?buscar=&limite=&despues=` | `id`, `nombre`, `estado`. Busca en el nombre **y en el estado** (con «jalisco» salen las ciudades de Jalisco), sin acentos ni mayúsculas |
| `GET /v1/catalogos/carreras?buscar=&limite=&despues=` | `id`, `nombre` |
| `GET /v1/catalogos/valores` | Sólo los aprobados, sin páginas |

- Las tres aceptan a cualquiera con sesión, aunque no haya terminado su registro. Sin comprobante: 401.
- `buscar` usa `translate(lower(...), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')` en los dos lados de la comparación. Lleva también las mayúsculas acentuadas, por si la base usa una intercalación en la que `lower()` no las cambia. Los `%` y `_` que escribe el usuario se buscan tal cual.
- **El orden es alfabético según la base:** `Ciudad de México` va antes que `Ciudad Juárez`, porque la base no distingue mayúsculas al ordenar.
- **`db/datos/catalogos.sql`** se puede correr las veces que sea. Las pruebas lo corren dos veces y comprueban que no repite nada. Lleva:
  - **8 valores**, los del comentario de `schema.sql`;
  - **52 ciudades:** las 32 capitales y 20 ciudades grandes que no son capital;
  - **40 carreras.**

  Las 20 ciudades se escogieron por la población de su municipio en el censo 2020; la lista es aproximada. Son: Tijuana, León, Ecatepec, Ciudad Juárez, Zapopan, Nezahualcóyotl, Cancún, Naucalpan, Acapulco, Tlajomulco, Torreón, Chimalhuacán, Reynosa, Tlaquepaque, Tlalnepantla, Apodaca, Guadalupe, Irapuato, Tonalá y Cuautitlán Izcalli. Las capitales llevan su nombre corto: «Toluca», «Pachuca», «Oaxaca» y «Querétaro».

### C2. Registro

- **`GET /v1/reclutador/registro/mi-dominio`** contesta como pide el encargo. `correo_personal` vale `true` con Gmail y los demás de la lista, esté o no confirmado.
- **`POST /v1/reclutador/registro`:**
  - Contesta **201 con lo mismo que `GET /v1/reclutador/yo`**. Para eso, la respuesta de `/yo` se sacó a la función `datos_de_yo`, que usan las dos.
  - `usuario`, `empresa` y `reclutador` se crean en la transacción de la petición.
  - Los mensajes nuevos:
    - **`ya_registrado`:** «Ya terminaste tu registro.»
    - **`empresa_ya_registrada`:** «TechWave ya está registrada con el dominio de tu correo. Únete a ella en lugar de registrar otra empresa.»
- **Dos registros al mismo tiempo:** dentro de la transacción se toman candados de PostgreSQL (`pg_advisory_xact_lock`), siempre en este orden:
  1. la cuenta;
  2. el dominio;
  3. el nombre en minúsculas.

  El segundo registro espera a que termine el primero y entonces ya ve la empresa: recibe 409 `empresa_ya_registrada`. Si aun así chocara una restricción única (`usuario_pkey`, `empresa_dominio_correo_key` o `empresa_nombre_key`), se convierte en el 409 que corresponde, nunca en 500.
- **El nombre repetido sin importar mayúsculas** se revisa en el backend: la restricción `UNIQUE` de la base sí distingue mayúsculas. El candado del nombre evita que dos registros con «TechWave» y «techwave» pasen al mismo tiempo.

### C3. La empresa del reclutador

- **`GET /v1/reclutador/empresa`** da:
  - todas las columnas de `empresa`, salvo las rutas: en su lugar van `logo_url` y `portada_url`, las ligas públicas;
  - `ciudad` con su nombre y estado, además de `ciudad_id`;
  - `valores` con `aprobado`, `carreras`, `beneficios` en orden y `reclutadores` (cuántos tiene).

  Las ligas se arman aunque no haya llave de servicio, porque el espacio `fotos` es público: se agregó `archivos.liga_publica_de_foto`.
- **`PATCH /v1/reclutador/empresa`:**
  - Sólo cambia los campos que llegan. `null` borra el dato, salvo `nombre`, que da 422.
  - Mandar `estado_verificacion`, `dominio_correo`, `cupo_invitaciones_mes` o `id` da 422 «Este campo no existe.».
  - Cambiar el nombre revisa que no se repita, sin importar mayúsculas. Sí se puede cambiar sólo las mayúsculas del nombre propio.
- **Si cambia `sitio_web`** y la empresa está `en_revision`, se compara con `empresa.dominio_correo`, el dominio confirmado de quien la registró. Si coincide, se verifica sola por `dominio`. Si la empresa no tiene dominio guardado (Gmail o correo sin confirmar), no se verifica sola.
- **`PUT …/cultura`:**
  - **422 `validacion`:** más de 3 entre `valores` y `valor_nuevo`, ids repetidos, o un `valor_nuevo` que ya está en la lista.
  - **422 `referencia_invalida`:** un valor que no existe, o uno sin aprobar que no era de esta empresa, o una carrera que no existe.
  - `valor_nuevo` usa el valor que ya existe con ese nombre, sin importar mayúsculas. Si no hay, lo crea con `aprobado = false`.
- **`PUT …/beneficios`:** guarda el orden (`orden` = 1, 2, 3…).
- **`PUT …/imagen/{logo|portada}`:**
  - sube a `fotos/empresas/{id}/{logo|portada}/{uuid}.{ext}`;
  - si la base falla, la nueva se borra;
  - la anterior se borra sólo después de confirmar; si ese borrado falla, sólo se anota en el registro.
- **Límites que pone el backend**, porque en la base son `TEXT` sin largo:
  - `descripcion`: 5000 caracteres;
  - `linkedin_url`: 500 caracteres;
  - `carreras`: 30 como máximo;
  - `beneficios`: 20 como máximo.

  Están en `modelos/empresa.py` y no en `largos.py`, porque `largos.py` sólo lleva los `VARCHAR` del esquema y su prueba lo revisa.

### C4. Revisión a mano

- **La pieza `administrador_de_scout`** está en `permisos.py` y en la tabla de piezas de `docs/api.md`.
- **`GET /v1/admin/empresas`:**
  - lista las empresas `en_revision`, o las de otro estado con `estado=`;
  - las más viejas primero, por páginas;
  - con el nombre y el correo de su administrador (de `auth.users`).
- **`POST /v1/admin/empresas/{id}/verificar` y `…/rechazar`:**
  - toman la fila con `FOR UPDATE`, cambian el estado y crean una notificación `sistema` a cada reclutador de esa empresa, todo en la misma transacción;
  - contestan con la empresa en el mismo formato que la lista;
  - si la empresa no existe, 404.
- **`backend/scripts/hacer_administrador.py`** se corre así: `python -m scripts.hacer_administrador <correo>`, dentro de `backend/`.
  - Lee sólo `DATABASE_URL`, de la terminal o de `backend/.env`, y nunca la imprime.
  - Si la cuenta ya era reclutador o estudiante, avisa que deja de entrar a esa app: `usuario.rol` es uno solo.
  - Se probó contra la base de pruebas. **No se corrió en Supabase** (parte E, punto 2).

### C5. `docs/api.md`

Se agregaron:

- el apartado «Registro de empresa», con el orden de las llamadas y qué hacer con cada respuesta de `mi-dominio`;
- los `tipo` `ya_registrado`, `empresa_ya_registrada` y `solo_administradores_de_scout` en la tabla de errores;
- la tabla de piezas de permiso;
- las rutas `/v1/catalogos/...` y `/v1/admin/...`.

### Piezas de cimientos que se cambiaron (no se hizo ninguna nueva)

| Pieza | Cambio |
|---|---|
| `paginas.py` | Listas en orden alfabético: `pedido_de_pagina_por_nombre`, `armar_pagina_por_nombre` y su marca (nombre + id). La marca de una lista por nombre no sirve en una por fecha, y al revés (422) |
| `base_de_datos.py` | `Transaccion.al_confirmar`: lo que se hace fuera de la base **sólo después de confirmar**. Si falla, sólo se anota |
| `archivos.py` | `ruta_imagen_empresa` (logo o portada), `borrar_despues_de_confirmar` y `liga_publica_de_foto` (la usa también `AlmacenSupabase.liga_publica`) |
| `config.py` y `migrations/env.py` | La lectura de `DATABASE_URL` sola pasó de `env.py` a `config.database_url_sola`, para que el script la use sin copiarla. Las migraciones funcionan igual |
| `rutas/reclutador.py` | `datos_de_yo`, la respuesta de `/yo`, ahora la usa también el registro |

## Parte D — Pruebas

`pytest` con PostgreSQL 17 en Docker (testcontainers): **154 de 154**. Las 64 de antes siguen pasando.

**Cambios a pruebas que ya existían:**

- `test_falta_el_dato_y_espacios_de_los_lados` creaba la carrera «Física», que ahora ya viene en los catálogos. Se cambió por «Astronomía».
- En `conftest.py`:
  - las cuentas de prueba ahora tienen el correo confirmado;
  - la Empresa A tiene `sitio_web` y `dominio_correo` = `a.mx`, para probar R2;
  - se agregó un administrador de Scout;
  - se cargan los catálogos;
  - se agregó `cuenta_nueva()`, que crea cuentas sin registro: confirmadas, sin confirmar o de Gmail.

| Qué se prueba | Esperado | Resultado |
|---|---|---|
| Comparación de dominios (los casos de la parte B) | Cada caso da lo que debe | Pasa: 19 casos. Mayúsculas, `www.`, sin `https://`, con ruta y puerto, subdominio, al revés, `empresa.com.mx` contra `otra.com.mx`, `miempresa.com` contra `empresa.com` y sufijos solos |
| Catálogos: «mexico» encuentra «Ciudad de México»; páginas de ciudades; valores sin los no aprobados | Correcto | Pasa. También «MÉXICO» y «queretaro». Páginas de 20, 20 y 12, en el mismo orden que la lista completa. Una marca de otra lista da 422 |
| `mi-dominio` con correo de empresa confirmado y empresa existente · con Gmail · sin confirmar | Da la empresa · `null` y `correo_personal: true` · `null` | Pasa |
| Registro con empresa nueva y correo que coincide con el sitio | 201, `verificada` por `dominio`, reclutador `administrador` | Pasa; `/yo` contesta lo mismo después |
| Igual, pero con Gmail, o con correo sin confirmar, o con sitio de otro dominio | 201, `en_revision`; con Gmail, `dominio_correo` vacío | Pasa. Sin confirmar, `dominio_correo` también vacío (decisión de Juan Pablo) |
| Dos empresas registradas con Gmail | Las dos se crean, sin chocar por dominio | Pasa |
| Registro sin `empresa` con dominio de una empresa existente | 201, `miembro` de esa empresa | Pasa |
| Registro sin `empresa` y sin empresa para su dominio | 422 `regla_de_negocio` | Pasa, también con Gmail y con correo sin confirmar |
| Empresa nueva con un dominio que ya tiene dueña | 409 `empresa_ya_registrada` | Pasa; el mensaje trae «Empresa A» y no quedó usuario |
| Nombre de empresa repetido, con otras mayúsculas | 409 `ya_existe` | Pasa («EMPRESA a») |
| Registrarse dos veces | 409 `ya_registrado` | Pasa; también un reclutador y un estudiante que ya existen |
| `es_mayor_de_edad` o `acepto_terminos` en `false` | 422 `validacion` | Pasa, con el campo marcado |
| Falla a la mitad del registro (forzada en una prueba) | No queda ni usuario, ni empresa, ni reclutador | Pasa |
| Dos registros al mismo tiempo con el mismo dominio | Uno 201 y el otro 409; nunca 500 | Pasa: 3 rondas con el grupo de conexiones real, dos hilos que salen juntos. Siempre 201 + 409 `empresa_ya_registrada` |
| `GET /v1/reclutador/empresa` con el miembro | 200 | Pasa |
| `PATCH`, `cultura`, `beneficios` e `imagen` con el miembro | 403 `solo_administrador` | Pasa |
| `PATCH` de un campo que no se puede cambiar (`estado_verificacion`) | 422 `validacion` (campo que no existe) | Pasa, también `dominio_correo` y `cupo_invitaciones_mes` |
| `PATCH` de `sitio_web` en una empresa en revisión, ahora coincidiendo | Pasa a `verificada` | Pasa. Una `rechazada` no cambia, y una sin dominio guardado no se verifica |
| `cultura` con 4 valores · con 3 valores y `valor_nuevo` | 422 `validacion` en los dos | Pasa; no se creó el valor nuevo |
| `cultura` con un id de carrera que no existe | 422 `referencia_invalida` | Pasa, también con un valor que no existe |
| `cultura` con `valor_nuevo` | Se crea con `aprobado = false`, no sale en `/v1/catalogos/valores` y sí en la empresa | Pasa. Otra empresa no lo puede pedir por su id, y con el mismo nombre en otras mayúsculas usa el que ya existe |
| `cultura` dos veces seguidas | La segunda reemplaza a la primera, sin repetidos | Pasa; las listas vacías los quitan |
| `beneficios` | Guarda el orden; la lista vacía los quita | Pasa |
| `imagen/logo` con PNG (Storage falso) | Sube, guarda la ruta y borra el logo anterior después de confirmar | Pasa. Si la base falla, la anterior se queda y la nueva se borra. Si falla el borrado, contesta 200 y lo anota |
| `imagen/logo` con un PDF o con 6 MB | 422 `archivo_invalido` | Pasa |
| Un reclutador de A con cualquier llamada de C3 | Sólo ve y cambia A, nunca B | Pasa |
| `/v1/admin/...` con un reclutador o un estudiante | 403 `solo_administradores_de_scout` | Pasa, aunque su `user_metadata` diga «administrador» |
| Verificar una empresa en revisión | `verificada`, `manual`, y una notificación a cada reclutador | Pasa; a los de otra empresa no les llega nada |
| Rechazar · verificar después una rechazada | `rechazada` sin fecha ni método · `verificada` | Pasa |
| Rechazar una ya verificada | 422 `regla_de_negocio` | Pasa, también verificar una ya verificada |
| Lista de empresas en revisión | Las más viejas primero, por páginas | Pasa: 26 empresas en páginas de 10, 10 y 6, con fechas repetidas; trae al administrador con su correo |
| `hacer_administrador.py` contra la base de pruebas | Deja `rol = 'administrador'`; con un correo que no existe, avisa y no cambia nada | Pasa, también corriéndolo como en la terminal (no imprime la dirección de la base) |

**En GitHub:** la corrida #2 de «Pruebas del backend» (https://github.com/dacorzo/scout/actions/runs/45911235335) terminó en verde: `154 passed`. No hizo falta cambiar el workflow.

## Parte E — Supabase

| Punto | Qué pasó |
|---|---|
| 1. Cargar los catálogos | **Hecho**, con el sí de Juan Pablo. Antes: 0 ciudades, 0 carreras, 0 valores. Después: **52 ciudades (32 estados), 40 carreras y 8 valores, los 8 aprobados**. Supabase está en `0003_lo_que_trae_el_esquema_de_david` |
| 2. Hacer administrador de Scout a Juan Pablo | **Pendiente:** Juan Pablo dijo que no por ahora. No se le pidió su correo en el chat. Cuando quiera, lo corre él en `backend/`: `.venv\Scripts\python -m scripts.hacer_administrador <su correo>` |
| 3. `docker compose up --build` | **Hecho**, con el sí de Juan Pablo. `/health/listo`: 200, `{"base": "ok", "version": "0003_lo_que_trae_el_esquema_de_david"}`. `GET /v1/catalogos/valores` sin comprobante: 401 `sin_sesion`, con `X-Peticion`. `/docs` tiene las 15 rutas. El registro del backend no tuvo errores. Al terminar se hizo `docker compose down` |

Lo único que se escribió en Supabase fueron los catálogos.

## Campos de las pantallas de David que no tienen dónde guardarse

Se revisó `frontend/src/app/(recruiter)/recruiter/company/page.tsx` en `origin/frontend`.

- **Todos los campos que se editan tienen su columna:**
  - el sitio web, la industria, el tamaño, la ciudad y la fundación;
  - LinkedIn, Instagram y el correo;
  - «Sobre la empresa» (`descripcion`) y «Cómo es trabajar aquí» (`como_es_trabajar`);
  - los valores, las carreras, el logo y la portada;
  - «Empresa verificada» (`estado_verificacion`).
- **No se guardan porque se calculan:**
  - las métricas de «Sólo tú ves esto» (visitas, «guardaron tu empresa», vistas a vacantes, tasa de aplicación);
  - «Así te ven los estudiantes» (tasa y tiempo de respuesta).

  Salen de `empresa_vista`, `empresa_guardada`, `vacante_vista` y `postulacion`. Ninguna llamada de este encargo las da: tocan en un encargo de métricas.
- **Las pantallas del registro de empresa** (pasos 1 a 4 y «En revisión») todavía no están en `origin/frontend`. En `registro/` sólo está el registro de estudiante. Los campos se tomaron del encargo. Cuando David las suba, hay que revisar que coincidan.

## Dudas y cosas que hay que saber

1. **Una empresa rechazada se queda con su dominio.** Nadie más puede registrar otra empresa con ese dominio (409 `empresa_ya_registrada`), y quien se registre con ese dominio se une a la rechazada. Hay que decidir si al rechazar se le quita `dominio_correo`.
2. **Si alguien se registra con su correo de empresa sin confirmar y lo confirma después,** su empresa no tiene dominio guardado y no se puede verificar sola, ni cambiando el sitio web. Queda para revisión a mano. Se podría volver a revisar cuando confirme, pero la base no avisa cuándo pasa eso.
3. **Hay que saber si Supabase deja iniciar sesión sin confirmar el correo** (la opción «Confirm email»). Si la pide, los usuarios sin confirmar casi no existirán, salvo con Google, Apple o Microsoft, que llegan confirmados.
4. **No hay manera de aprobar un valor de «Otro».** La tabla `valor` no guarda quién lo propuso (no tiene `propuesta_por`, como `habilidad`), y no hay llamada para aprobarlo. Por ahora se aprueba a mano en la base. Además, si otra empresa escribe el mismo nombre, usa ese valor sin aprobar (lo pide el encargo): las dos lo ven y ninguna sabe quién lo creó.
5. **No se probó contra Supabase de verdad:**
   - que el usuario de la base del backend pueda leer `auth.users` (en Supabase el usuario `postgres` normalmente puede);
   - un comprobante de una sesión real;
   - Storage real.

   Todo esto está probado con versiones falsas. El punto 2 de la parte E habría comprobado lo primero.
6. **`docs/api.md` es un archivo compartido** («avisar antes de cambiar»). Hay que avisarle a David de lo nuevo cuando llegue a `main`.
7. **`docs/encargos/INFORME-ERD-Y-ESQUEMA.md`** sigue en la carpeta sin subir, como en el encargo anterior. No se tocó.
