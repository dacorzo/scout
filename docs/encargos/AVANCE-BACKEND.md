# Avance — Encargo «Terminar todo el backend de Scout»

Si la sesión se corta: leer este archivo y seguir desde la primera etapa que no diga «hecha».

## Etapas

| Etapa | Estado | Commit |
|---|---|---|
| 0. Ubicarse | hecha | (este commit) |
| 1. Migración 0004 y catálogos | pendiente | |
| 2. Pendientes de antes, equipo, notificaciones | pendiente | |
| 3. Vacantes del reclutador | pendiente | |
| 4. Estudiante: registro, perfil y documentos | pendiente | |
| 5. Estudiante: Descubrir, ficha, empresas, guardadas e interés | pendiente | |
| 6. Postulaciones de punta a punta | pendiente | |
| 7. Tareas automáticas | pendiente | |
| 8. Seguridad y rendimiento | pendiente | |
| 9. Punta a punta contra Supabase | pendiente | |
| 10. Listo para publicar y cierre | pendiente | |

## Etapa 0

- Rama `backend`, al día. Antes de empezar: **154 de 154** pruebas.
- `INFORME-API-REGISTRO-DE-EMPRESA.md` ya no aparecía cambiado: no hubo nada que restaurar.
- `backend/.env` tiene: `DATABASE_URL`, `SUPABASE_URL`, `ORIGENES_PERMITIDOS`, `ENTORNO`,
  `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` y `ADMIN_SCOUT_CORREO` (no se mostraron valores).
  No falta ninguna de las que pide el encargo.
- `.env.example`: se agregaron `SUPABASE_ANON_KEY`, `ADMIN_SCOUT_CORREO` y `TAREAS_AUTOMATICAS`, con su comentario.
- Llaves nuevas: `archivos.py` ya no manda la llave en `Authorization: Bearer`; sólo en `apikey`
  (`encabezados_de_supabase`). Pruebas: `test_encabezados_de_supabase` y la de Storage, que ahora
  exige que no vaya `Authorization`.
- Se agregó `Almacen.copiar` (Storage `object/copy`) y `copiar_en_transaccion`, para G7.

## Decisiones sobre la marcha

(se van agregando)

## Pendientes

(ninguno por ahora)
