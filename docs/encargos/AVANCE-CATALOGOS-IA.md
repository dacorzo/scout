# Avance — Unir catálogos con IA

Encargo: `docs/encargos/ENCARGO-UNIR-CATALOGOS-CON-IA.md`. Rama `catalogos-ia`.
Si la sesión se corta: leer esto y seguir desde la primera etapa sin marcar.

## Partida

- `origin/reclutador` ya estaba unida a `main`, así que la rama sale de `origin/main` en `25b1499` (Merge pull request #14).
- 263 pruebas pasan al partir (PostgreSQL 17 local en el puerto 54329; Docker no estaba prendido).
- `backend/.env` tiene: DATABASE_URL, SUPABASE_URL, ORIGENES_PERMITIDOS, ENTORNO, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, ADMIN_SCOUT_CORREO y **ANTHROPIC_API_KEY (con valor)**. No se muestran valores.

## Etapas

- [x] 0. Ubicarse — commit en la línea de abajo.
- [ ] 1. Migración (0009, versión 9), aplicada en Supabase.
- [ ] 2. Capa 1: normalizar, proponer y buscar.
- [ ] 3. Unir y deshacer, sin IA.
- [ ] 4. La IA: cliente, instrucciones, revisión, tarea, uso_ia, topes y fallas.
- [ ] 5. Costos y uniones para el administrador; scripts/costos_ia.py.
- [ ] 6. Prueba de calidad con la IA de verdad.
- [ ] 7. Revisión inicial en Supabase.
- [ ] 8. Cierre (api.md, publicar.md, informe).

## Decidido sobre la marcha

- **La migración es la 0009 y el esquema la versión 9**, no 0005/versión 6: cuando se escribió el encargo `main` ya traía hasta la 0008 (tres niveles de habilidad, mensaje de entrevista, cierres y espera, cancelar sin hora). Se baja «a la 0008» en vez de «a la 0004».
- `catalogos-ia` se agregó a las ramas del workflow `backend.yml`, para que GitHub corra las pruebas en cada push.

## Pendiente

(nada todavía)
