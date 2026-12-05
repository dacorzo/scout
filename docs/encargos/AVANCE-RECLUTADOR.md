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
- [ ] 1. Que compile (falla 1)
- [ ] 2. Sesión y cuenta
- [ ] 3. Registro y perfil de empresa
- [ ] 4. Vacantes
- [ ] 5. Candidatos y tablero
- [ ] 6. Notificaciones
- [ ] 7. Lo que queda
- [ ] 8. Comprobación completa
- [ ] 9. Informe y aviso

## Hecho fuera de orden

- Falla 29 (backend): `app/estados.py` `mensaje_de_cambio`: «todavía no puede pasar a X: primero tiene que pasar por Y» y «primero retira la oferta». Se cambiaron 2 pruebas que exigían el mensaje viejo (ahora exigen el nuevo, exacto) y se agregaron casos. `docs/api.md` actualizado. 259/259.

## Decisiones sobre la marcha

- Plan: la app del reclutador se reescribe alrededor de una sola fuente: `lib/session.ts` = sesión de Supabase + `GET /yo`; sin cuenta demo. Cada pantalla pide lo suyo al backend (`lib/recruiter-api.ts`).
