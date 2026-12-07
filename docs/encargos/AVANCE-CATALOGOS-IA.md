# Avance — Unir catálogos con IA

Encargo: `docs/encargos/ENCARGO-UNIR-CATALOGOS-CON-IA.md`. Rama `catalogos-ia`.
Si la sesión se corta: leer esto y seguir desde la primera etapa sin marcar.

## Partida

- `origin/reclutador` ya estaba unida a `main`, así que la rama sale de `origin/main` en `25b1499` (Merge pull request #14).
- 263 pruebas pasan al partir (PostgreSQL 17 local en el puerto 54329; Docker no estaba prendido).
- `backend/.env` tiene: DATABASE_URL, SUPABASE_URL, ORIGENES_PERMITIDOS, ENTORNO, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, ADMIN_SCOUT_CORREO y **ANTHROPIC_API_KEY (con valor)**. No se muestran valores.

## Etapas

- [x] 0. Ubicarse — commit en la línea de abajo.
- [x] 1. Migración (0009, versión 9), aplicada en Supabase (`alembic current` = 0009). Firmas: subir → bajar a 0008 = 0008 desde cero; resubir = igual; `schema.sql` v9 desde cero = migraciones (con el archivo en LF). 266 pruebas.
- [x] 2. Capa 1: `app/normalizar.py`, proponer (200 con la existente / 201 con `parecidas`) y buscar en equivalencias. 273 pruebas.
- [x] 3. Unir y deshacer, sin IA: `app/consultas/unir.py` (`unir_habilidades`, `unir_carreras`, `corregir_nombre_habilidad`, `deshacer`, `pares_deshechos`). 284 pruebas. La ruta de deshacer va en la etapa 5.
- [x] 4. La IA: `app/ia.py` (ConfiguracionIA, ClienteAnthropic, instrucciones, revisar_decisiones, unir_catalogos), dentro de `correr_tareas` con el mismo candado (backend cada hora y `python -m scripts.tareas`). `anthropic==2.18.0` en requirements. 300 pruebas.
- [x] 5. `GET /v1/admin/ia/costos`, `GET /v1/admin/ia/uniones`, `POST /v1/admin/ia/uniones/{id}/deshacer` (`app/rutas/admin_ia.py`) y `python -m scripts.costos_ia --dias 7`. La prueba general de seguridad las recorre (comprobado). 305 pruebas.
- [x] 6. Prueba de calidad (`python -m scripts.prueba_ia`, casos en `backend/tests/datos/casos_ia.json`: 28 de habilidades y 7 de carreras). 306 pruebas.
  - Vuelta 1: 31/35 bien, **2 uniones equivocadas** («exel» → SQL, «tableu» → JavaScript), 1 faltó (Tableau/tableu), 1 sin respuesta válida (Eccel → número de R, que no venía). La IA acertaba la idea pero copiaba mal el número. US$ 0.000838 + 0.000336.
  - Ajuste: la IA contesta también `unir_con_nombre` y la revisión exige que número y nombre coincidan (si no, busca el número por el nombre; si no hay uno solo, se ignora).
  - Vuelta 2: 35/35, 0 equivocadas, 0 faltaron (DuckDB quedó «duckdb»: no corrigió la escritura; no es error). US$ 0.001010 + 0.000401 (se escribió la caché).
  - Vuelta 3 (igual, para ver que sea estable): 35/35, 0 equivocadas; leyó la caché: US$ 0.000635 + 0.000183.
  - Vuelta 4 (después de la etapa 7, ver abajo): instrucciones más claras sobre niveles y adjetivos («Excel avanzado» no es Excel, en las dos direcciones) y dos casos nuevos («Excel Avanzado», «Python para análisis de datos»): 37/37, 0 equivocadas. US$ 0.001063 + 0.000420.
- [x] 7. Revisión inicial en Supabase (`python -m scripts.unir_catalogos --todo [--solo-ver]`).
  - `--solo-ver` (1): uniría **Excel (3) → «Excel Avanzado» (125)**, que choca con I4. No se aplicó; se ajustaron las instrucciones (vuelta 4 de la etapa 6).
  - `--solo-ver` (2): no uniría nada. 4 llamadas, 168 términos, US$ 0.004598 (no queda en `uso_ia`: se deshace).
  - Aplicada: **no unió nada**; 168 términos quedaron revisados (`revisada_por_ia_en`). 4 llamadas, US$ 0.003414, anotadas en `uso_ia`.
- [x] 8. Cierre: `docs/api.md`, `docs/publicar.md` e `INFORME-UNIR-CATALOGOS-CON-IA.md`. 307 pruebas.

## Decidido sobre la marcha

- **La migración es la 0009 y el esquema la versión 9**, no 0005/versión 6: cuando se escribió el encargo `main` ya traía hasta la 0008 (tres niveles de habilidad, mensaje de entrevista, cierres y espera, cancelar sin hora). Se baja «a la 0008» en vez de «a la 0004».
- `catalogos-ia` se agregó a las ramas del workflow `backend.yml`, para que GitHub corra las pruebas en cada push.

- La firma de `schema.sql` no coincidía desde antes en el orden del tipo `tipo_notificacion` (`candidatos_en_espera` lo agrega la 0007 al final). Se movió en `schema.sql` al final; ahora las firmas son idénticas. Los md5 de funciones sólo difieren si `schema.sql` se carga con saltos CRLF (checkout de Windows).

- Proponer resuelto por una **equivalencia** (no por el nombre mismo) deja una fila en `union_catalogo` con capa `al_proponer` y `b_id` vacío (no se movió nada; no hay qué deshacer). Escribir el mismo nombre con otras mayúsculas o acentos no deja fila.
- Proponer sigue regresando la propuesta de otra persona si ya existe (así quedó en la versión 8; el 409 ya no sale para habilidades).
- En el commit de la etapa 1 entraron también tres documentos de encargos anteriores que estaban sin subir (`ENCARGO-PROBAR-SCOUT.md`, `INFORME-PROBAR-SCOUT.md`, `INFORME-ERD-Y-ESQUEMA.md`).

- **Carreras: queda a la que la IA dijo «unir con»**, no la más usada. Todas las carreras están aprobadas; con la regla de «la más usada», «Actuaria» con más estudiantes le ganaría a «Actuaría» y quedaría el nombre mal escrito.
- Deshacer vuelve a crear B **con su mismo número** (`OVERRIDING SYSTEM VALUE`), le pone `revisada_por_ia_en` (la IA no la vuelve a ver) y además la pareja queda en `pares_deshechos`. Si un estudiante, una vacante o una empresa cambió lo que se movió, no se deshace (422 con el motivo): es lo conservador.
- Vacante con las dos: si los pesos difieren, queda el peso y el lugar de la fuerte; con el mismo peso, el lugar más alto. Luego se renumera 1, 2, 3… por peso.
- Una corrección de nombre (I5) sólo se acepta si se parece a lo escrito (difflib ≥ 0.6) y no choca: así no se puede «corregir» «pithon» a otra cosa.
- Fusionar a mano (`/v1/admin/propuestas/habilidades/{id}/fusionar`) ahora también guarda la equivalencia de la propuesta.

- **Pendientes = sin aprobar y sin `revisada_por_ia_en`.** Si fueran todas las sin aprobar, la IA volvería a preguntar cada hora por las nuevas hasta que el administrador las apruebe (y la palabra se pagaría muchas veces).
- La respuesta se pide con **salida JSON con esquema** (`output_config.format`), no con herramienta obligada; `effort: low` (lo más bajo) y sin pensamiento (Haiku 5.5 lo permite con esfuerzo `high` o menor); `max_tokens` 4096. «nueva» = `unir_con: 0` y `nombre_corregido: ""` (el esquema no usa nulos).
- Carreras: el «catálogo» de cada llamada son **todas las demás carreras** (al principio ninguna está revisada). Habilidades: las aprobadas.
- Un pendiente que la IA no contestó, o cuya decisión no pasó la revisión, se queda sin revisar y se vuelve a preguntar la siguiente hora.
- La tarea corre con `IA(ConfiguracionIA())`: una configuración aparte, sólo con las variables de la IA, para que `scripts/tareas.py` no necesite la del backend completo. La llave también se tacha del registro (`Configuracion.anthropic_api_key`).
- Las pruebas nunca llaman a la IA: usan un cliente falso; la del registro usa la librería de verdad contra `http://127.0.0.1:1` (no sale a internet).

- La tabla de costos trae también `errores` (llamadas que fallaron) por día.

- Casos adaptados al catálogo real: no hay PowerPoint ni «Aprendizaje de máquina» ni «Ciencias de la Computación»; `dbt`, `pandas`, Java, C, C++, C#, R, MySQL y Tableau sí existen. Para probar que no se une con lo parecido, al caso se le **quita del catálogo** su propio nombre (así es como llegaría una propuesta). «PowerBI» sustituye a «Power point», «Aprendizaje automático» a «Machine learning» (que ya resuelve la capa 1), «duckdb» a «dbt». «Computer Science» se espera `nueva`.

## Pendiente

- Ver GitHub Actions de la rama (privado; sin `gh` ni sesión): Juan Pablo.
- «Eccel» de punta a punta en Supabase: no autorizado (crearía datos); cubierto por pruebas.
- En producción: `ANTHROPIC_API_KEY` y `TAREAS_AUTOMATICAS=true`.
