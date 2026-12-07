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
- [ ] 3. Unir y deshacer, sin IA.
- [ ] 4. La IA: cliente, instrucciones, revisión, tarea, uso_ia, topes y fallas.
- [ ] 5. Costos y uniones para el administrador; scripts/costos_ia.py.
- [ ] 6. Prueba de calidad con la IA de verdad.
- [ ] 7. Revisión inicial en Supabase.
- [ ] 8. Cierre (api.md, publicar.md, informe).

## Decidido sobre la marcha

- **La migración es la 0009 y el esquema la versión 9**, no 0005/versión 6: cuando se escribió el encargo `main` ya traía hasta la 0008 (tres niveles de habilidad, mensaje de entrevista, cierres y espera, cancelar sin hora). Se baja «a la 0008» en vez de «a la 0004».
- `catalogos-ia` se agregó a las ramas del workflow `backend.yml`, para que GitHub corra las pruebas en cada push.

- La firma de `schema.sql` no coincidía desde antes en el orden del tipo `tipo_notificacion` (`candidatos_en_espera` lo agrega la 0007 al final). Se movió en `schema.sql` al final; ahora las firmas son idénticas. Los md5 de funciones sólo difieren si `schema.sql` se carga con saltos CRLF (checkout de Windows).

- Proponer resuelto por una **equivalencia** (no por el nombre mismo) deja una fila en `union_catalogo` con capa `al_proponer` y `b_id` vacío (no se movió nada; no hay qué deshacer). Escribir el mismo nombre con otras mayúsculas o acentos no deja fila.
- Proponer sigue regresando la propuesta de otra persona si ya existe (así quedó en la versión 8; el 409 ya no sale para habilidades).
- En el commit de la etapa 1 entraron también tres documentos de encargos anteriores que estaban sin subir (`ENCARGO-PROBAR-SCOUT.md`, `INFORME-PROBAR-SCOUT.md`, `INFORME-ERD-Y-ESQUEMA.md`).

## Pendiente

(nada todavía)
