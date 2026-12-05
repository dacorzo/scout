# AVANCE — Arreglar la app del reclutador

Encargo: `docs/encargos/ENCARGO-ARREGLAR-RECLUTADOR.md`. Si la sesión se corta, **seguir desde la primera etapa no marcada como hecha**.

## Partida

- Rama `reclutador`, creada el 5-dic-2026 desde `origin/main` = **`98dc729`** (Merge de la solicitud 11).
- Desde `9856038` (lo probado el 3 y 4-dic), David subió `a9a4d4c` y `50e8094`:
  - logo y portada del perfil de empresa se suben al backend (`PUT /empresa/imagen/...`) — falla 8 a medias (sólo en Perfil de empresa);
  - `company-defaults.ts` separado de `company-profile.ts` — falla 1 **no** quedó arreglada: `vacancy-form.ts` sigue importando `session.ts`;
  - `publishVacancy` reintenta sobre el borrador que dejó un intento fallido — falla 16 a medias (el primer «Publicar» y «Guardar borrador» siguen sin backend; `findOne` sigue tomando el primero parecido).
- Usuarios de prueba: ninguno todavía.

## Inventario de pantallas (etapa 0)

| Pantalla | Archivo | Llamadas hoy | Datos de muestra / navegador |
|---|---|---|---|
| Iniciar sesión | `app/page.tsx` | Supabase `signInWithPassword`, `loadLiveSession` (`/yo`, `/empresa`, `/vacantes`) | Google/Microsoft siempre; «olvidé» y «descarga la app» sin nada |
| Registro | `app/signup/signup-flow.tsx` | `mi-dominio`, `registro`, ciudades, carreras, `cultura`, `PATCH empresa`, logo | Paso guardado en el navegador; recargar salta 3 y 4 |
| Layout (encabezado, campana) | `(recruiter)/recruiter/layout.tsx`, `NotifDrawer.tsx` | `refreshLiveSession` | `MOCK_RECRUITER`; sin sesión muestra la demo; campana con muestra |
| Panel | `dashboard/page.tsx`, `PanelSwitch.tsx`, `PipelineBoard.tsx` | ninguna propia (lee la sesión) | `MOCK_VACANCIES`, `MOCK_CANDIDATES`, `MOCK_KANBAN_CARDS` |
| Mis vacantes | `vacancies/page.tsx` | `/vacantes` (vía sesión) | `MOCK_VACANCIES`; «CDMX · Híbrido» fijo |
| Publicar / editar | `vacancies/new`, `[id]/edit`, `VacancyForm.tsx`, `vacancy-form.ts` | `publishVacancy` (todo al final) | `MOCK_COMPANY`, `MOCK_VACANCIES`; borrador y edición en el navegador |
| Publicada | `vacancies/success/page.tsx` | ninguna | números fijos (~140) |
| Detalle + tablero | `vacancies/[id]/page.tsx` | ninguna | `MOCK_*`; tablero en el navegador (`candidate-stages.ts`) |
| Candidato / documentos / perfil | `CandidateModal.tsx`, `DocReview.tsx`, `CandidateProfile.tsx` | ninguna | todo de muestra; CV armado (`CV_DOC`) |
| Candidatos | `candidates/page.tsx`, `[id]/page.tsx` | ninguna | `MOCK_CANDIDATES` |
| Perfil de empresa | `company/page.tsx`, `company-profile.ts` | logo/portada | `MOCK_COMPANY`; lo demás en el navegador |
| Mi cuenta | `account/page.tsx`, `account.ts` | ninguna | `MOCK_RECRUITER`; equipo y contraseña falsos |

## Etapas

- [x] 0. Ubicarse — inventario arriba.
- [x] 1. Que compile (falla 1) — commit `8363c6a`. El build ya pasaba en `main` (David, `50e8094`). Se agregó `import "client-only"` en `session.ts`, `api.ts` y `supabase/client.ts` (si algo del servidor los importa, el build lo dice claro), `.github/workflows/frontend.yml` (npm ci, lint, build en cada push) y `reclutador` en `backend.yml`. `docker compose up --build`: backend `/health/listo` ok, frontend 200 en `/` y `/recruiter/vacancies/new`. `NEXT_PUBLIC_PROVEEDORES` agregado a Dockerfile y docker-compose.
- [x] 2. Sesión y cuenta (5, 6, 7, 11, 14, 15*, 17, 20, 23, 32) — `lib/session.ts` nuevo (Supabase + `GET /yo` + `GET /empresa`, sin demo), guardia en el layout (sin sesión → `/?siguiente=…`; registro a medias → `/signup` en su paso; estudiante → «Esta sección es sólo para reclutadores»), campana con `/notificaciones/no-leidas` cada minuto, Mi cuenta real (perfil, contraseña D6, equipo D8; preferencias de notificaciones quitadas: el backend no las guarda), «¿Olvidaste tu contraseña?» + `/restablecer` (D7, acepta enlace con `?code=` o con `#access_token`), botones de Google/Microsoft según `NEXT_PUBLIC_PROVEEDORES`, login a 390px. Probado con `e2.mjs`/`e2b.mjs`. *15 se cierra en el Panel (etapa 4).
  - D7: no se mandaron correos reales a dominios de prueba (rebotarían); se comprobó que la pantalla pide `/recover` con `redirect_to=http://localhost:3000/restablecer` y el enlace se probó con uno generado por Supabase (admin `generate_link`): Supabase **sí acepta** esa dirección.
  - Pantallas aún sin reescribir usan `lib/legacy-session.ts` (copia temporal de la sesión vieja); se borra al terminar.
- [x] 3. Registro y perfil de empresa (8, 12, 13, 24, 25, 31, 34; 19 a medias) — Perfil de empresa reescrito: `GET/PATCH /empresa`, `PUT cultura` (valores con «Otro» = `valor_nuevo`, carreras con lista con buscador), `PUT beneficios`, logo y portada (`PUT imagen`, JPG/PNG/WebP ≤ 5 MB); sólo el administrador edita; cifras de `GET /panel` (nada inventado); vacantes publicadas reales; aviso de «en revisión» que explica que no puede publicar y cómo se verifica sola. Errores del backend en su campo. Probado con `e3.mjs` (guardar, otro navegador con B, estudiante E1 guarda la empresa → 0 → 1, C en revisión, 390 px) y `e3b.mjs` (D se une a Prueba Scout: texto correcto, 25). Registro: logo, valores (34), tamaños (31) ya estaban en la etapa 2; se comprueban de punta a punta en la etapa 8 (empresa nueva).
  - 19: falta el aviso en Panel, Mis vacantes y al publicar → se hace con esas pantallas (etapa 4).
  - Portada: el backend no tiene llamada para quitarla, así que no hay botón «Quitar portada» (sólo cambiarla).
- [x] 4. Vacantes (3, 9, 10, 15, 16, 19, 21, 22, 26, 33; D9–D13, D20) — `VacancyForm.tsx` reescrito: el borrador se crea una sola vez (POST) y todo lo demás es `PATCH` + `PUT` de listas sobre ese id; al crearlo, la pantalla pasa a `/vacancies/{id}/edit?paso=N` (recargar o reintentar sigue sobre el mismo). Catálogos con listas con buscador (área de interés, ciudad, carreras, universidades, habilidades; habilidad nueva = `POST /catalogos/habilidades`). Preguntas con privada/obligatoria (D11). Vista previa del paso 5 = lo que se pide al aplicar (22). Errores 422 marcan todos los campos y su paso (26). Mis vacantes, detalle, Panel (por estado), éxito (D20) y acciones (pausar, reanudar, cerrar, duplicar, borrar borrador; `components/VacancyActions.tsx`) con datos del backend. Avisos de «en revisión» en Panel, Mis vacantes, formulario y detalle (19 completa). «Primeros pasos» con `email_confirmed_at` (15). Probado con `e4.mjs` y `e4b.mjs`.
  - D12 (nivel de habilidad): **no se hizo**: `vacante_habilidad` sólo guarda `peso` y `orden`, no el nivel; hace falta cambiar la base → plática.
  - D13 (universidad nueva): **no se hizo**: el backend no tiene llamada para proponer universidades (sí la lista con buscador).
  - Se descubrió que `window.history.replaceState` hace que Next vuelva a montar la pantalla: por eso se usa `router.replace` a la edición del id con `?paso=` (y `&publicar=1` si «Publicar» falló sobre un borrador recién creado, para volver a marcar lo que falta).
  - Borrados: `PanelSwitch.tsx`, `PipelineBoard.tsx`, `vacancy-form.ts`, `live.ts`, `account.ts`, `company-profile.ts`. `candidates/` y los modales viejos del detalle se reescriben en la etapa 5.
- [x] 5. Candidatos y tablero (2, 18, 29; D15–D17) — Tablero nuevo (`vacancies/[id]/Candidatos.tsx`): columnas = estados del backend (interesado → contratado), títulos de `etiqueta_reclutador`; filtros de match, super likes y orden (match / reciente) van como parámetros a `GET /vacantes/{id}/postulaciones`. Arrastrar una tarjeta (o «Mover a…» en el celular) llama al paso de esa columna (invitar, entrevista, oferta, rechazar); si el backend no deja, se muestra su mensaje (29). Zona «Suelta aquí para rechazar» y lista «fuera del proceso». Ficha del candidato (`components/CandidatoPanel.tsx`): lo que escribió, documentos (Ver / Descargar piden una liga nueva cada vez, D17; Aprobar / Pedir cambios), respuestas, entrevistas, oferta (retirar), rechazo con motivo interno y mensaje al estudiante (D16), notas compartidas o privadas con respuestas, historial. Pasos en `components/Pasos.tsx`. Sugeridos (sólo vacante activa y empresa verificada), Buscar estudiantes y Guardados en Candidatos; perfil del estudiante con CV real, guardar e invitar. `?candidate=` abre la ficha. Borrados: CandidateModal, DocReview, CandidateProfile, ConfirmMove, RejectCandidate, MoveBlockedToast, EmptyState, usePipelineDrag, candidate-stages, pipeline-rules, legacy-session, scroll-lock, mock-data. A 390 px: el tablero se desplaza de lado (había un texto para lectores de pantalla con `position:absolute` que ensanchaba la página). Probado con `e5.mjs` (26 comprobaciones; B ve sólo la nota compartida; contratado cuando el estudiante acepta).
- [x] 6. Notificaciones (4, D19) — La campana y el panel (`components/NotifDrawer.tsx`, ya conectados en la etapa 2) se comprobaron con notificaciones reales: número de `GET /notificaciones/no-leidas` al abrir cada pantalla y cada minuto; lista de `GET /notificaciones` (Todas / Sin leer, «Ver más» con `despues`); abrir una la marca leída y lleva a su pantalla (con postulación → ficha del candidato en su vacante; con vacante → detalle; borrador → editar; `sistema` sin vacante = avisos de verificación → Perfil de empresa); «Leída» y «Leer todas» llaman al backend. B recibe las mismas (G4). Probado con `e6.mjs` (aplicó, declinó la invitación, se retiró; 13 comprobaciones; 390 px). Los tipos que sólo crean las tareas programadas (`entrevista_hoy`, `cierra_pronto`, `nuevos_interesados`, `recordatorio_borrador`) no se dispararon: correr las tareas tocaría datos reales; su liga sale de la misma regla (vacante / borrador).
- [x] 7. Lo que queda (27, 28, 30) — 28: `app/not-found.tsx` en español («No encontramos esta página», «← Regresar» = página anterior, «Ir al inicio»); sale en rutas que no existen y en ids mal formados dentro del reclutador; una vacante que no existe o es de otra empresa ya tenía su aviso con «Ir a Mis vacantes». 27: con A se abrieron todas las pantallas del reclutador más la campana, y sin sesión iniciar sesión, registro y restablecer: la app no escribe nada en la consola. Lo único que aparece son las líneas que el propio navegador pone cuando el servidor contesta con error y la pantalla lo maneja: el 404 de la página no encontrada y los 422 de las reglas del backend (falla 29). No se pueden quitar sin dejar de usar esos códigos. 30: logo, «Empresas», menú y acciones medidos a 390, 600, 761, 820, 900, 1024, 1180, 1280 y 1440 px: nada se encima y la página no se ensancha. `frontend/.env.example` documenta las variables, con `NEXT_PUBLIC_PROVEEDORES` (D5); `.gitignore` del frontend ahora lo deja subir. Probado con `e7.mjs` (18 comprobaciones).
- [ ] 8. Comprobación completa
- [ ] 9. Informe y aviso

## Hecho fuera de orden

- Falla 29 (backend): `app/estados.py` `mensaje_de_cambio`: «todavía no puede pasar a X: primero tiene que pasar por Y» y «primero retira la oferta». Se cambiaron 2 pruebas que exigían el mensaje viejo (ahora exigen el nuevo, exacto) y se agregaron casos. `docs/api.md` actualizado. 259/259.

## Decisiones sobre la marcha

- Pruebas: el super like de cada corrida de `e5.mjs` lo da el primer estudiante de prueba con prioridades libres (5 por semana, lo cuenta la base); si no hay, se crea otro `@prueba-scout.mx`.

- Plan: la app del reclutador se reescribe alrededor de una sola fuente: `lib/session.ts` = sesión de Supabase + `GET /yo`; sin cuenta demo. Cada pantalla pide lo suyo al backend (`lib/recruiter-api.ts`).
