# Encargo — API del registro de empresa (app del reclutador)

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 26-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `backend`. No se une nada a `main` ni se abre solicitud de unión.

## Qué es

Son las llamadas que necesita «Registro de empresa». Tiene cuatro pasos: tu cuenta, tu empresa, cómo es tu empresa y en revisión. También van los catálogos que usan sus formularios, la edición del perfil de la empresa y la revisión a mano de las empresas que no se verificaron solas.

Todo se construye sobre los cimientos del encargo anterior (`docs/encargos/INFORME-API-CIMIENTOS.md`): sesión, permisos, errores, una transacción por petición, páginas, archivos y registro. **No se hace ninguna pieza nueva de cimientos.** Si hace falta cambiar una, se cambia la que existe y se anota en el informe.

Las pantallas de David que esto alimenta son estas:

- el registro de empresa;
- «En revisión»;
- el perfil de empresa del reclutador (`frontend/src/app/(recruiter)/recruiter/company/page.tsx` en la rama `origin/frontend`, hoy con datos de ejemplo). Sus campos coinciden con las columnas de `empresa`.

## Decisiones de este encargo

Las tomó Claude en el chat con Juan Pablo, y se pueden cambiar después sin tocar la base:

| # | Tema | Queda así |
|---|---|---|
| R1 | Cómo se guarda el registro | **Una sola llamada** al terminar el paso 2 crea el usuario, la empresa y al reclutador como administrador, todo junto. El paso 1 (cuenta en Supabase y casillas) lo guarda la app hasta ese momento. El paso 3 es otra llamada, porque la empresa ya existe. |
| R2 | Otra persona de la misma empresa se registra | Si su **correo confirmado** es del mismo dominio que una empresa ya registrada, **se une a esa empresa como miembro**, sin crear otra. Si manda datos de empresa nueva con un dominio que ya tiene dueña: 409 `empresa_ya_registrada`, con el nombre de la empresa. |
| R3 | Correos personales | Gmail, Hotmail, Outlook, Yahoo, iCloud, Proton y similares **nunca** verifican por dominio ni unen a nadie. En esos casos `empresa.dominio_correo` queda vacío (si no, la regla de dominio único dejaría a una sola empresa usar `gmail.com`). |
| R4 | Cuándo se verifica sola | Cuando el correo está **confirmado** en Supabase y su dominio es igual al del sitio web, sin `www.`, o es un subdominio de él (`mx.empresa.com` con `empresa.com`). Al revés no cuenta. |
| R5 | Revisión a mano | La hace un usuario con `usuario.rol = 'administrador'` (administrador de Scout, que no es lo mismo que el administrador de una empresa). Puede verificar una empresa en revisión o rechazada, o rechazar una en revisión. A los reclutadores de esa empresa les llega una notificación de tipo `sistema`. |
| R6 | «Otro» en los valores | Crea un valor nuevo con `aprobado = false`. Cuenta dentro de los 3. Sólo lo ve su empresa hasta que se apruebe. |
| R7 | Quién edita la empresa | Sólo el reclutador administrador de la empresa. Cualquier reclutador de la empresa la puede ver. Nada de esto exige que la empresa esté verificada. |

## Parte A — Ubicarse

1. `git status` y `git branch`: rama `backend`. `git pull`. Correr las pruebas: tienen que dar 64 de 64 antes de empezar.
2. Leer `docs/api.md`, `backend/app/permisos.py`, `backend/app/errores.py` y `backend/app/archivos.py`. Seguir su forma de trabajar.

## Parte B — De dónde sale el correo

- El correo y si está confirmado **se leen de la base**, en `auth.users` (`email`, `email_confirmed_at`). No salen de lo que viene dentro del comprobante.
- La tabla de prueba `db/pruebas/00_auth_de_prueba.sql` sólo tiene `id` y `email`. **Este encargo permite un solo cambio en `db/`:** agregarle `email_confirmed_at TIMESTAMPTZ` a esa tabla de prueba, con `ADD COLUMN IF NOT EXISTS`. En Supabase la columna ya existe.
  - Después del cambio, `prueba_reglas.sql` tiene que dar lo mismo que antes.
  - `firma_estructura.sql` tiene que dar lo mismo que antes (ignora `auth`; comprobarlo).
- La lista de dominios personales (R3) va en un solo lugar del código, con al menos estos: `gmail.com`, `googlemail.com`, `hotmail.com`, `hotmail.es`, `outlook.com`, `outlook.es`, `live.com`, `live.com.mx`, `msn.com`, `yahoo.com`, `yahoo.com.mx`, `icloud.com`, `me.com`, `proton.me`, `protonmail.com`, `aol.com`, `gmx.com`, `zoho.com`, `prodigy.net.mx`.
- La comparación de dominios (R4) es una función sola, con pruebas propias: mayúsculas, `www.`, sitio sin `https://`, sitio con ruta (`empresa.com/carreras`), subdominio del correo, y que `empresa.com.mx` no se confunda con `otra.com.mx`.

## Parte C — Las llamadas

Todas siguen las reglas de `docs/api.md`. Cada una lleva una descripción en español para `/docs`, un ejemplo de respuesta y la lista de errores que puede dar. Los largos máximos salen de `modelos/largos.py`.

### C1. Catálogos (cualquiera con sesión, aunque todavía no se registre)

| Llamada | Qué da |
|---|---|
| `GET /v1/catalogos/ciudades?buscar=&limite=&despues=` | `id`, `nombre`, `estado`; busca sin importar acentos ni mayúsculas, ordenadas por nombre |
| `GET /v1/catalogos/carreras?buscar=&limite=&despues=` | `id`, `nombre` |
| `GET /v1/catalogos/valores` | Sólo los aprobados: `id`, `nombre`. Sin páginas (son pocos) |

- El esquema no tiene la extensión `unaccent`, y no se crea. Para buscar sin acentos ni mayúsculas se usa `translate(lower(...), 'áéíóúüñ', 'aeiouun')` en los dos lados de la comparación.
- **Los catálogos están vacíos.** Agregar `db/datos/catalogos.sql`, que se puede correr las veces que sea sin repetir nada (`ON CONFLICT DO NOTHING`). Lleva:
  - **valores:** los 8 del comentario de `schema.sql` (Aprendizaje continuo, Transparencia, Impacto social, Innovación, Diversidad, Colaboración, Excelencia, Autonomía);
  - **ciudades:** las 32 capitales de los estados y las 20 ciudades más pobladas de México que no sean capitales, cada una con su estado;
  - **carreras:** unas 40 licenciaturas comunes en México (Economía, Actuaría, Matemáticas Aplicadas, Ciencia de Datos, Ingeniería en Computación, Administración, Contaduría, Derecho, Relaciones Internacionales, Ciencia Política, Mercadotecnia, Diseño, Psicología, las ingenierías principales, etc.).
- Las pruebas cargan este archivo.

### C2. Registro (paso 2 de «Registro de empresa»)

`GET /v1/reclutador/registro/mi-dominio`. Acepta un usuario sin registro. Le dice a la app qué mostrar en el paso 2:

```json
{ "correo": "ana@techwave.mx", "correo_confirmado": true, "correo_personal": false,
  "empresa_de_mi_dominio": { "id": 7, "nombre": "TechWave" } }
```

`empresa_de_mi_dominio` vale `null` si no hay ninguna empresa con ese dominio, o si el correo es personal o no está confirmado.

`POST /v1/reclutador/registro`. Acepta un usuario sin registro. Si ya tiene fila en `usuario`: 409 `ya_registrado`.

```json
{
  "cuenta":  { "nombre_completo": "Ana López", "puesto": "Líder de Talento",
               "es_mayor_de_edad": true, "acepto_terminos": true },
  "empresa": { "nombre": "TechWave", "sitio_web": "techwave.mx", "industria": "Tecnología · Software",
               "tamano": "20–50 personas", "ciudad_id": 1, "colonia": "Roma Norte", "anio_fundacion": 2019 }
}
```

- `es_mayor_de_edad` y `acepto_terminos` tienen que ser `true`; si no, 422 `validacion`. `acepto_terminos_en` es la hora del servidor.
- **Con `empresa`:**
  - Si el dominio del correo (no personal y confirmado) ya es de otra empresa: 409 `empresa_ya_registrada`, con el nombre en el mensaje.
  - Si ya hay una empresa con el mismo nombre, sin importar mayúsculas: 409 `ya_existe`, «Ya hay una empresa registrada con ese nombre.».
  - Si no, se crea la empresa con `dominio_correo` (sólo si el correo no es personal) y al reclutador como `administrador`.
  - Se verifica sola si se cumple R4 (`verificada`, `dominio`, `verificada_en = now()`). Si no, queda `en_revision`.
- **Sin `empresa`:** sólo vale si `mi-dominio` daría una empresa. Se une como `miembro` (R2). Si no hay empresa para su dominio: 422 `regla_de_negocio`, «Para unirte a una empresa necesitas un correo confirmado con su dominio.».
- `usuario`, `empresa` y `reclutador` se crean en la misma transacción.
- Contesta 201 con lo mismo que `GET /v1/reclutador/yo`, para que la app sepa a dónde mandarlo.
- **Dos personas registrando el mismo dominio al mismo tiempo:** la segunda tiene que recibir 409 (`empresa_ya_registrada` o `intenta_de_nuevo`), nunca 500. Probarlo con dos conexiones.

### C3. La empresa del reclutador (paso 3 y perfil de empresa)

| Llamada | Pieza de permiso | Qué hace |
|---|---|---|
| `GET /v1/reclutador/empresa` | `reclutador_actual` | Todos los datos de su empresa: los de `empresa`, la liga pública del logo y de la portada, `valores` (`id`, `nombre`, `aprobado`), `carreras` (`id`, `nombre`), `beneficios`, `estado_verificacion` y cuántos reclutadores tiene |
| `PATCH /v1/reclutador/empresa` | `reclutador_administrador` | Cambia sólo los campos que lleguen: los del paso 2 y además `descripcion`, `como_es_trabajar`, `linkedin_url`, `instagram`, `correo_contacto`. No se pueden cambiar `estado_verificacion`, `dominio_correo` ni `cupo_invitaciones_mes` |
| `PUT /v1/reclutador/empresa/cultura` | `reclutador_administrador` | Paso 3: `{ "valores": [1, 4], "valor_nuevo": "Bienestar", "carreras": [2, 5, 9] }`. **Reemplaza** los valores y las carreras de la empresa por los que lleguen |
| `PUT /v1/reclutador/empresa/beneficios` | `reclutador_administrador` | `{ "beneficios": ["Home office", "Seguro de gastos médicos"] }`. Reemplaza la lista y guarda el orden |
| `PUT /v1/reclutador/empresa/imagen/{logo\|portada}` | `reclutador_administrador` | Sube la imagen al espacio `fotos`, en `empresas/{empresa_id}/{logo\|portada}/{uuid}.{ext}`, y guarda la ruta. **La imagen anterior se borra sólo después de que se confirme la transacción**; si ese borrado falla, sólo se anota en el registro |

Reglas:

- **Si cambia `sitio_web`** y la empresa está `en_revision`, se vuelve a revisar R4: si ahora coincide, se verifica sola. Si ya estaba `verificada` o `rechazada`, no cambia de estado.
- En `cultura`: máximo 3 entre `valores` y `valor_nuevo` (422 `validacion` antes de llegar a la base). Sin repetidos. Los ids tienen que existir (422 `referencia_invalida`). Los valores que no son de la lista aprobada sólo se aceptan si ya eran de esta empresa. `valor_nuevo`, si ya existe con ese nombre (sin importar mayúsculas), usa el que existe.
- Las listas vacías dejan la empresa sin valores, sin carreras o sin beneficios.
- Cada una de estas llamadas contesta con lo mismo que `GET /v1/reclutador/empresa`.

### C4. Revisión a mano (administradores de Scout)

- Pieza nueva en `permisos.py`: `administrador_de_scout` (`usuario.rol = 'administrador'`). Si no lo es: 403 `solo_administradores_de_scout`. Agregarla a la tabla de `docs/api.md`.

| Llamada | Qué hace |
|---|---|
| `GET /v1/admin/empresas?estado=en_revision&limite=&despues=` | Lista por páginas, las más viejas primero: datos de la empresa, sitio web, dominio, cuándo se registró, y nombre y correo de su administrador |
| `POST /v1/admin/empresas/{id}/verificar` | De `en_revision` o `rechazada` a `verificada`, con `manual` y `verificada_en = now()` |
| `POST /v1/admin/empresas/{id}/rechazar` | De `en_revision` a `rechazada`. Al rechazar se borran `verificada_en` y `metodo_verificacion`, para cumplir la regla de la tabla |

- Desde otro estado: 422 `regla_de_negocio`, con un mensaje claro.
- Al verificar o rechazar, se le crea una notificación de tipo `sistema` a cada reclutador de la empresa, con título «Tu empresa ya está verificada» o «No pudimos verificar tu empresa», en la misma transacción.
- Agregar `backend/scripts/hacer_administrador.py <correo>`. Le pone `rol = 'administrador'` a un usuario que ya existe en `auth.users`. Si todavía no tiene fila en `usuario`, se la crea con `es_mayor_de_edad = true` y `acepto_terminos_en = now()`. Sólo se corre cuando Juan Pablo lo pida.

### C5. `docs/api.md`

Agregar un apartado corto, «Registro de empresa», con:

- el orden de las llamadas paso por paso;
- qué hacer con cada respuesta de `mi-dominio`;
- los `tipo` nuevos (`ya_registrado`, `empresa_ya_registrada`, `solo_administradores_de_scout`) en la tabla de errores.

## Parte D — Pruebas

Se suman a las 64, que tienen que seguir pasando. Datos de prueba: los del encargo anterior, más los catálogos de `db/datos/catalogos.sql` y usuarios sin registro con correo de empresa confirmado, correo de empresa sin confirmar y correo de Gmail.

| Qué se prueba | Esperado |
|---|---|
| Comparación de dominios (los casos de la parte B) | Cada caso da lo que debe |
| Catálogos: buscar «mexico» encuentra «Ciudad de México»; páginas de ciudades; valores sin los no aprobados | Correcto |
| `mi-dominio` con correo de empresa confirmado y empresa existente · con Gmail · sin confirmar | Da la empresa · `null` y `correo_personal: true` · `null` |
| Registro con empresa nueva y correo que coincide con el sitio | 201, `verificada` por `dominio`, reclutador `administrador` |
| Igual, pero con Gmail, o con correo sin confirmar, o con sitio de otro dominio | 201, `en_revision`; con Gmail, `dominio_correo` vacío |
| Dos empresas registradas con Gmail | Las dos se crean, sin chocar por dominio |
| Registro sin `empresa` con dominio de una empresa existente | 201, `miembro` de esa empresa |
| Registro sin `empresa` y sin empresa para su dominio | 422 `regla_de_negocio` |
| Empresa nueva con un dominio que ya tiene dueña | 409 `empresa_ya_registrada` |
| Nombre de empresa repetido, con otras mayúsculas | 409 `ya_existe` |
| Registrarse dos veces | 409 `ya_registrado` |
| `es_mayor_de_edad` o `acepto_terminos` en `false` | 422 `validacion` |
| Falla a la mitad del registro (forzada en una prueba) | No queda ni usuario, ni empresa, ni reclutador |
| Dos registros al mismo tiempo con el mismo dominio | Uno 201 y el otro 409; nunca 500 |
| `GET /v1/reclutador/empresa` con el miembro | 200 |
| `PATCH`, `cultura`, `beneficios` e `imagen` con el miembro | 403 `solo_administrador` |
| `PATCH` de un campo que no se puede cambiar (`estado_verificacion`) | 422 `validacion` (campo que no existe) |
| `PATCH` de `sitio_web` en una empresa en revisión, ahora coincidiendo | Pasa a `verificada` |
| `cultura` con 4 valores · con 3 valores y `valor_nuevo` | 422 `validacion` en los dos |
| `cultura` con un id de carrera que no existe | 422 `referencia_invalida` |
| `cultura` con `valor_nuevo` | Se crea con `aprobado = false`, no sale en `/v1/catalogos/valores` y sí en la empresa |
| `cultura` dos veces seguidas | La segunda reemplaza a la primera, sin repetidos |
| `beneficios` | Guarda el orden; la lista vacía los quita |
| `imagen/logo` con PNG (Storage falso) | Sube, guarda la ruta y borra el logo anterior después de confirmar |
| `imagen/logo` con un PDF o con 6 MB | 422 `archivo_invalido` |
| Un reclutador de A con cualquier llamada de C3 | Sólo ve y cambia A, nunca B |
| `/v1/admin/...` con un reclutador o un estudiante | 403 `solo_administradores_de_scout` |
| Verificar una empresa en revisión | `verificada`, `manual`, y una notificación a cada reclutador |
| Rechazar · verificar después una rechazada | `rechazada` sin fecha ni método · `verificada` |
| Rechazar una ya verificada | 422 `regla_de_negocio` |
| Lista de empresas en revisión | Las más viejas primero, por páginas |
| `hacer_administrador.py` contra la base de pruebas | Deja `rol = 'administrador'`; con un correo que no existe, avisa y no cambia nada |

GitHub tiene que correrlas y quedar en verde.

## Parte E — Supabase (sólo si Juan Pablo dice que sí, y preguntando cada punto)

1. **Cargar los catálogos:** correr `db/datos/catalogos.sql` en Supabase. Es lo único que escribe datos. Comprobar cuántas ciudades, carreras y valores quedaron.
2. **Hacer administrador de Scout a Juan Pablo:** `hacer_administrador.py` con el correo que él diga. Su cuenta ya tiene que existir en Supabase.
3. Con `docker compose up --build`: `/health/listo` da 200 y `GET /v1/catalogos/valores` sin comprobante da 401. Apagar al terminar.

Si dice que no a algo, anotarlo como pendiente.

## Parte F — Guardar, subir e informe

```bash
git add backend/ db/datos/catalogos.sql db/pruebas/00_auth_de_prueba.sql docs/api.md docs/encargos/ENCARGO-API-REGISTRO-DE-EMPRESA.md
git status   # que no entre ningún .env ni ninguna llave
git commit -m "API del registro de empresa: catálogos, registro, perfil de empresa y revisión a mano"
git push
```

Revisar que GitHub corrió las pruebas y pasaron.

**Informe** en `docs/encargos/INFORME-API-REGISTRO-DE-EMPRESA.md`, con el mismo formato que el anterior:

- el resultado de cada prueba;
- qué pasó con la parte E;
- cualquier campo de las pantallas de David que no tuviera dónde guardarse;
- dudas.

Guardarlo y subirlo en otro commit. Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No cambiar nada de `db/`, salvo agregar `db/datos/catalogos.sql` y la columna de prueba de la parte B.
- No hacer piezas de cimientos nuevas.
- No tocar `frontend/`, `dev` ni `main`, y no abrir solicitud de unión.
- No subir `.env` ni llaves, y no pedirlas en el chat.
- No escribir en Supabase sin el sí de Juan Pablo en ese momento.
- No tomar el correo, el rol ni la confirmación del correo de lo que trae el comprobante.

## Terminado quiere decir

- [ ] Las llamadas de C1 a C4 están hechas y documentadas en `/docs` y en `docs/api.md`.
- [ ] Todas las pruebas (las 64 de antes y las nuevas) pasan en la computadora y en GitHub.
- [ ] La parte E se hizo o quedó anotada como pendiente.
- [ ] Todo está en `backend` en GitHub, sin `.env` ni llaves.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
