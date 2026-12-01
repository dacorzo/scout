# Informe — Encargo «Terminar todo el backend de Scout»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 30-nov-2026
**Estado:** terminado, con dos puntos pendientes que no dependen del backend (ver «Pendiente»)

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| Las etapas 0 a 10 están hechas, o lo que no se pudo está anotado | Hecho: las 11 etapas, cada una con su commit |
| Todas las llamadas existen, están en `/docs` y en `docs/api.md` | Hecho: **121 llamadas** en `/docs`, todas con descripción, ejemplo de respuesta y errores; `docs/api.md` con un apartado por app y el camino de una postulación |
| La 0004 está en Supabase y la base va en la versión 5 | Hecho: `alembic current` en Supabase = `0004_lo_que_pide_el_backend_completo` |
| Todas las pruebas pasan en la computadora y en GitHub | En la computadora: **259 de 259**. En GitHub: **no se pudo comprobar desde aquí** (no hay `gh` y el navegador no tiene sesión en GitHub); ver «Pendiente» |
| La prueba contra Supabase de verdad pasó y no dejó nada | Hecho: todo bien; quedaron 0 usuarios, 0 empresas, 0 filas y 0 archivos del dominio de prueba |
| El backend está listo para publicarse, con su guía | Hecho: `Dockerfile` (2 procesos, `PORT`) y `docs/publicar.md`. No se publicó nada |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Rama:** `backend`. No se unió nada a `main`, no se abrió solicitud de unión y no se tocó `dev`, `frontend/` ni la rama `frontend`.
- No se subió `.env` ni llaves, y no se pidieron en el chat. No se usó `git push --force`.
- En la base sólo se agregó (0004). En Supabase sólo se escribió: la 0004, los catálogos y lo de la prueba de la etapa 9, que se borró completo.
- El rol, el correo y su confirmación nunca se toman del comprobante.
- El avance etapa por etapa quedó en `docs/encargos/AVANCE-BACKEND.md`.

## Lo hecho por etapa

| Etapa | Commit | Qué |
|---|---|---|
| 0. Ubicarse | `f1c9d03` | 154 de 154 al empezar. `.env` tiene todas las llaves que pide el encargo. Las llaves nuevas de Supabase van **sólo en `apikey`** (se quitó `Authorization: Bearer` de Storage), con prueba de encabezados. `Almacen.copiar` (Storage `object/copy`) para G7. `.env.example` con `SUPABASE_ANON_KEY`, `ADMIN_SCOUT_CORREO` y `TAREAS_AUTOMATICAS`. Revisión de las pantallas de `origin/frontend` (abajo) |
| 1. Migración 0004 y catálogos | `3e8bf74` | `db/migraciones/0004_…sql`, su migración de Alembic, `db/schema.sql` versión 5 y `docs/erd.md`. Firma igual desde cero y migrada (715 líneas); bajar a 0003 = versión 4; volver a subir = versión 5. `prueba_reglas.sql` con quién hizo cada cambio y los borrados. Catálogos: 40 universidades, 15 áreas, 15 idiomas, 121 habilidades. **Aplicada y cargada en Supabase** |
| 2. Pendientes de antes | `265f125` | `PATCH /yo`, equipo, notificaciones (crear y leer), catálogos nuevos, propuestas de habilidades y valores, `/v1/admin/propuestas` (R18), rechazo de empresa sin dominio (R17), `app/estados.py` (tabla de cambios, etiquetas G2 y mensaje propio) y `cambiado_por` en cada petición |
| 3. Vacantes del reclutador | `b0028df` | Los 5 pasos, Mis vacantes, publicar/pausar/reanudar/cerrar/duplicar/borrar |
| 4. Estudiante: registro, perfil y documentos | `9c2af83` | Registro (E1), perfil con todas sus listas, fotos, experiencias/actividades/proyectos, documentos PDF con número de páginas (E7) |
| 5. Descubrir, ficha, empresas, guardadas e interés | `51800d2` | E2, E3, G5 y G6 |
| 6. Postulaciones de punta a punta | `82e5e34` | Panel, candidatos, sugeridos, invitar, aplicar (con copia en Storage), revisión, notas, entrevista, oferta, rechazo, declinar, retirarse, con sus notificaciones |
| 7. Tareas automáticas | `a9acb97` | `app/tareas.py`, hilo cada hora con `TAREAS_AUTOMATICAS=true` y `python -m scripts.tareas` |
| 8. Seguridad y rendimiento | `5b5325e` | Prueba que recorre todas las rutas; datos grandes; mediciones; dos consultas reescritas |
| 9. Punta a punta contra Supabase | `3bb11f8` | `scripts/prueba_supabase.py`: pasó y no dejó nada |
| 10. Listo para publicar y cierre | (commit de este informe) | `Dockerfile`, `docs/publicar.md`, `docs/api.md` completo y este informe |

### Lo que se construyó (forma de siempre: SQL en `consultas/`, rutas en `rutas/`, modelos en `modelos/`, errores con `ErrorDeAPI`)

```
backend/app/
  estados.py                  tabla de cambios (igual a la de la base), etiquetas G2 y mensaje propio
  proceso.py                  mover de estado, avisos (a quién le llega qué) y ligas temporales
  tareas.py                   tareas automáticas con candado
  consultas/  notificaciones, vacantes, estudiantes, descubrir, postulaciones, proceso, notas, candidatos
  rutas/      notificaciones, vacantes, estudiante, estudiante_documentos, estudiante_vacantes,
              estudiante_postulaciones, reclutador_postulaciones, reclutador_candidatos (+ reclutador, admin, catalogos)
  modelos/    vacante, estudiante, proceso, notificaciones (+ catalogos, reclutador)
backend/scripts/  tareas.py, datos_de_ejemplo.py, medir_tiempos.py, prueba_supabase.py
docs/publicar.md, docs/api.md, docs/erd.md (versión 5)
```

## Pruebas

**259 de 259** en la computadora (PostgreSQL 17 en Docker, `pytest`): las 154 de antes y 105 nuevas. Sólo se cambiaron dos pruebas de antes, y por lo que pedía el encargo: la de Storage ahora exige que **no** vaya `Authorization` (antes exigía que sí), y la de `/health/listo` espera la versión `0004_…`. Ninguna se borró ni se debilitó.

Las que pedía el encargo «sin falta»:

| Prueba | Dónde | Resultado |
|---|---|---|
| Camino completo interés → invitación → aplicar → entrevista → oferta → contratado | `test_postulaciones.py` | Pasa, con el historial y las notificaciones de cada paso |
| Rechazado, declinado y retirado desde cada estado que se puede, y el mensaje propio de los que no | `test_postulaciones.py` (parametrizadas) | Pasa: «Esta postulación ya no se puede mover a Oferta.»; nunca llega `aplico → oferta` |
| Sexta prioridad de la semana | `test_estudiante_vacantes.py` | 422 «Ya usaste tus 5 prioridades de esta semana.»; pasados 7 días, vuelve a poder |
| Invitación 11 del mes; invitar a un interesado no gasta cupo | `test_postulaciones.py` | 422 «Ya usaron sus 10 invitaciones directas de este mes.»; el interesado se invita igual |
| Deshacer dentro de 10 s sí, después 422 (moviendo la hora) | `test_estudiante_vacantes.py` | Pasa, para la X y para el corazón |
| Aplicar sin CV, sin documento o sin respuesta obligatoria | `test_postulaciones.py` | 422 con **los tres** en `campos` |
| Aplicar con la invitación vencida | `test_postulaciones.py` | 422 «Tu invitación ya venció.» |
| Si la copia en Storage falla, no queda nada | `test_postulaciones.py` | 503; la postulación sigue en `invitado`, sin documentos, sin respuestas, sin copias y sin avisos |
| Borrar el CV original después de aplicar | `test_postulaciones.py` | La copia sigue en Storage y la liga del reclutador apunta a ella |
| Publicar con faltantes · empresa en revisión · cambiar preguntas con alguien que ya aplicó | `test_vacantes.py` | Todos en `campos` · 403 `empresa_en_revision` · 422 |
| Tareas dos veces · vacantes y ofertas vencidas · el candado | `test_tareas.py` | No duplica; cambian bien (con «La oferta venció.»); con el candado tomado, no corre |
| Cada notificación a quien debe y a nadie más | `test_postulaciones.py`, `test_tareas.py`, `test_estudiante_vacantes.py` | Pasa para los 14 tipos de la tabla; ni la empresa B ni otros estudiantes reciben nada |
| `postulacion_historial.cambiado_por` | `test_postulaciones.py`, `test_esquema_v5.py` | Estudiante, reclutador o vacío (tareas), según quién hizo cada cambio |
| Ningún registro con comprobantes, llaves, correos ni contenido de documentos | `test_zz_registro.py` | Pasa (también llaves `sb_…`, correos de todos los usuarios de prueba, `%PDF` y textos de usuario) |
| **Todas las rutas** (sacadas de la app): sin comprobante 401, rol equivocado 403, ids ajenos 404 | `test_seguridad_rutas.py` | Pasa: 121 rutas; 212 combinaciones de rol equivocado dan 403; 63 rutas con ids ajenos dan el mismo 404, y nada ajeno cambió |

## Mediciones de tiempo

Con `scripts/datos_de_ejemplo.py` (2,000 estudiantes, 60 empresas, 300 vacantes, 20,000 postulaciones) en PostgreSQL 17 local, y `scripts/medir_tiempos.py` (el backend completo, mediana de 15 llamadas):

| Llamada | Antes | Después |
|---|---|---|
| Descubrir | 24 ms | 24 ms |
| Postulaciones de una vacante (por match) | 83 ms | 85 ms |
| Sugeridos | 27 ms | 28 ms |
| Panel | 24 ms | 23 ms |
| **Mis vacantes** | **2,210 ms** | **28 ms** |
| **Una vacante (5 pasos)** | **2,139 ms** | **23 ms** |
| **Una postulación (reclutador)** | **3,733 ms** | **17 ms** |
| Buscar estudiantes · Inicio · Mis postulaciones · Guardadas · Mi perfil · Notificaciones | 7–15 ms | igual |

- **Lo lento era la vista `match_estudiante_vacante` sin filtrar.** `resumen_vacante` (que usaban Mis vacantes y Una vacante) y el `LATERAL` del match de una postulación la calculaban para todos los estudiantes contra todas las vacantes (600,000 combinaciones) antes de filtrar.
  - Se reescribió la consulta del backend: `vacantes.resumen` cuenta lo mismo que `resumen_vacante` y pide el match promedio a la vista **ya filtrada por vacante y por estudiante**. Una prueba revisa que dé exactamente lo mismo que la vista.
  - El match de una postulación se pide con el estudiante y la vacante ya conocidos.
  - **No se cambió ninguna vista.**
- **Los 4 índices de la 0004** (medidos quitándolos y volviéndolos a poner): Descubrir 27 → 23 ms, Notificaciones 8.9 → 7.5 ms, Mi perfil 17.4 → 15.3 ms; lo demás igual. No hizo falta ningún índice más. Todo queda muy por debajo de 300 ms (lo más lento, 85 ms).

## Resultado de la etapa 9 (Supabase de verdad)

`python -m scripts.prueba_supabase`, con el backend en Docker (`/health/listo` en la 0004) y comprobantes reales firmados por Supabase (ES256):

1. 4 usuarios creados por la interfaz de administración, con el correo confirmado (`@prueba-scout.mx`), e inicio de sesión con la llave pública.
2. Empresa registrada y **verificada sola por dominio**; el segundo reclutador se unió como `miembro`.
3. Vacante con pregunta, publicada.
4. Dos estudiantes registrados con su **CV real en Storage**; la liga temporal abre el PDF.
5. Corazón → invitación **sin gastar cupo**; invitación directa al otro (1 del cupo).
6. Aplicar: **el CV se copió en Storage** y la liga del reclutador abre el PDF.
7. El otro estudiante, rechazado con mensaje.
8. Revisión del CV, entrevista → agendada → oferta → aceptada: **contratado**, con quién hizo cada cambio en el historial.
9. Notificaciones: estudiante 1 `invitacion`, `entrevista_agendada` ×2, `oferta`; estudiante 2 `invitacion`, `rechazo`; cada reclutador `nueva_aplicacion` y `oferta_aceptada`. Nada más.

**Todo bien.** Limpieza: 4 usuarios, 1 empresa y 3 archivos borrados; **quedan 0** usuarios, empresas, filas y archivos del dominio de prueba. `--solo-limpiar` también corrió y no encontró nada.

- Las llaves nuevas funcionaron **sólo en `apikey`** en Storage, la administración de usuarios y el inicio de sesión.
- **Lento desde la computadora:** la prueba tardó 203 s. Una ida y vuelta a la base de Supabase tarda ~70 ms y cada petición hace ~15 consultas, así que la mediana de una petición desde Docker fue ~2 s. Una vez Storage tardó más de 30 s en dar una liga; la pantalla contestó sin esa liga, como está previsto. **Al publicar, conviene que el backend esté en la misma región que Supabase** (está en `docs/publicar.md`).
- `ADMIN_SCOUT_CORREO`: se corrió `hacer_administrador.py` con ese correo, pero **todavía no existe esa cuenta en Supabase**; no se cambió nada (pendiente).

## Lo que se decidió sobre la marcha

Con la regla del punto 1 (lo más conservador: lo que menos deja ver o cambiar a quien no le toca, y lo que no borra datos):

1. **Borrar una empresa ya fallaba en la versión 4**, y borrar la cuenta de un estudiante habría empezado a fallar con `cambiado_por`. PostgreSQL corre a veces el `ON DELETE SET NULL` de «quién lo hizo» sobre filas cuya postulación ya se borró. La etapa 9 necesita borrar empresa y cuentas, así que la 0004 **agrega** dos reglas (`antes_de_borrar_postulacion`, `antes_de_borrar_empresa`) que borran primero lo que la cascada iba a borrar de todos modos.
2. **«La oferta venció.»** se guarda en el historial con `scout.mensaje_historial`, que lee la misma regla del historial (también agregado en la 0004).
3. **Los índices** se pusieron en la 0004 desde la etapa 1 (ya aplicada en Supabase); la etapa 8 no pidió más.
4. **Proponer algo que otro ya propuso y sigue en revisión:** 409 `ya_existe`. Si ya existe aprobado, o lo propuso él (o su empresa, en valores), contesta 200 con ese.
5. **`GET /v1/catalogos/valores` sigue sin los no aprobados**, ni los de la propia empresa (los ve en su perfil); así no cambia lo que probaba el encargo anterior.
6. **Quitar a alguien del equipo** borra su fila de `reclutador`; su cuenta se queda. La lista del equipo no trae correos.
7. **Publicar** también pide que la fecha límite no haya pasado; **reanudar** pide la empresa verificada; una publicada no puede quedar sin lo obligatorio. **Duplicar** copia datos y listas, no postulaciones.
8. **Un PDF que no se puede leer** (dañado o con contraseña) se rechaza con 422. Las fotos del estudiante van en `fotos/estudiantes/{id}/…`. `fecha_graduacion` se guarda como día 1 del mes.
9. **Corazón → estrella** pone `interes_en = ahora` (si no, una estrella sobre un corazón viejo no contaría en las 5 de la semana).
10. **Descubrir, la Ficha, la X y el interés piden registro terminado.** El perfil de empresa del estudiante sólo muestra empresas verificadas y valores aprobados.
11. **El 409 del interés** trae el estado en `campos` y la etiqueta en el mensaje. **Deshacer el corazón** borra la postulación y sus avisos.
12. **Buscar estudiantes, sugeridos y el CV predeterminado piden la empresa verificada**: una empresa sin verificar no recorre perfiles. Una empresa sí ve el perfil de quien tiene una postulación con ella, aunque después lo oculte. El perfil que ve el reclutador no trae sueldo deseado, sus números privados ni habilidades sin aprobar.
13. **Aplicar** pide además la vacante activa; mandar un documento que la vacante no pide es error en `campos`.
14. **Entrevista:** estando en `entrevista`, otra liga agrega otra ronda; una realizada o cancelada ya no se cambia. Cuando el estudiante agenda, también le llega `entrevista_agendada` con la hora (la tabla dice «se agenda la hora → Estudiante»).
15. **Retirar la oferta sin entrevista vigente** se revisa antes con mensaje propio.
16. **Notas:** si una nota deja de compartirse, sus respuestas también; editar o borrar la de otro: 403 `solo_el_autor` (tipo nuevo, en `docs/api.md`).
17. **Declinar** es para la invitación; la oferta se rechaza con `oferta/rechazar`.
18. **Tareas:** candado `pg_try_advisory_xact_lock` (se suelta solo al terminar la transacción, aunque algo falle). Las de hora corren desde esa hora, una vez al día. `entrevista_hoy` va una por entrevista. Una oferta que vence no manda aviso (la tabla no lo pide). `cierra_pronto` avisa cuando faltan exactamente 3 días.
19. **Las cifras con decimales** salen como número JSON en las respuestas sin modelo (`20000.0`).
20. **`Dockerfile`:** además de lo pedido, `--proxy-headers` (Render pone un proxy delante) y `WEB_CONCURRENCY` para cambiar el número de procesos sin tocar el archivo.
21. **Nueva dependencia:** `pypdf==5.4.0`, para leer el número de páginas.

## Campos de las pantallas de David que no encajan (de `origin/frontend`, `d82bed2`)

- **Registro de estudiante:** las casillas de 18 años y términos no se mandan al backend. Ahora van en `POST /v1/estudiante/registro`.
- **Oferta (`ConfirmMove.tsx`):** compensación, inicio, duración y fecha límite son texto libre; la base pide número y fechas.
- **Rechazo (`RejectCandidate.tsx`):** un solo texto; la base tiene `motivo` (interno) y `mensaje` (lo ve el estudiante).
- **`VacancyForm.tsx`:** no pide `area_interes_id` (sirve para Descubrir); ciudad, universidades, carreras y habilidades son texto libre y la base usa catálogos; las preguntas no tienen «Privada»/«Obligatoria».
- **Sin columna:** «Pasó 6 min en la ficha», «Desde Descubrir», «Guardados» por vacante (es por empresa) y la tarjeta de visitas de las notificaciones del reclutador.
- **Estados distintos:** el frontend usa `mostro_interes`, `invitado_a_aplicar`, `sugerido` y vacantes `active/draft/closed`; la API usa los de la base (G1). El frontend deja rechazar desde Oferta; la base no.
- **Niveles de match:** el frontend usa Alta ≥85 y Media 70–84; la base, Alta ≥70 y Media 51–69.
- **Documentos:** `DocReview` muestra «Carta de presentación» y «Proyecto»; la base tiene `carta_motivacion` y no tiene «proyecto».

## Pendiente

1. **GitHub Actions:** cada etapa se subió con `git push`, pero desde aquí no se pudo ver si las corridas quedaron en verde: no hay `gh` en la computadora y el navegador no tiene sesión en GitHub (el repositorio es privado). Juan Pablo puede verlo en https://github.com/dacorzo/scout/actions (rama `backend`). En la computadora pasan las 259, con la misma base (PostgreSQL 17) que usa el workflow.
2. **Administrador de Scout:** la cuenta de `ADMIN_SCOUT_CORREO` todavía no existe en Supabase. Cuando Juan Pablo la cree: `cd backend` y `.venv\Scripts\python -m scripts.hacer_administrador <correo>`.
3. **Quien sale del equipo no puede volver a registrarse** (ya tiene `usuario`): queda para un encargo futuro si hace falta.
4. **`docs/api.md` es un archivo compartido:** hay que avisarle a David de lo nuevo cuando llegue a `main`.
5. **`docs/encargos/INFORME-ERD-Y-ESQUEMA.md`** sigue sin subir, como en los encargos anteriores. No se tocó.

## Lo que David tiene que saber para conectar sus pantallas

1. **Todo está en `docs/api.md`**, en el orden de las pantallas de cada app, y cada llamada en `http://localhost:8000/docs` con ejemplo. Siempre `Authorization: Bearer <access_token de Supabase>`.
2. **Al entrar:** reclutador → `GET /v1/reclutador/yo`; estudiante → `GET /v1/estudiante/yo`. Con 409 `registro_incompleto`, al registro.
3. **Registro de estudiante:** después de crear la cuenta en Supabase, `POST /v1/estudiante/registro` con las dos casillas en `true`; luego el perfil y `POST /registro/terminar`.
4. **Estados:** usar `estado` para la lógica y mostrar `etiqueta_reclutador` o `etiqueta_estudiante` tal cual. Para mover de columna no hay un «cambiar estado» genérico: cada paso tiene su llamada (invitar, entrevista, oferta, rechazar…) y el error trae el mensaje listo.
5. **Catálogos por id:** ciudad, universidades, carreras, habilidades, áreas e idiomas se mandan como ids de `/v1/catalogos/...`. «Otro» se propone con `POST /v1/catalogos/habilidades` o `/valores`.
6. **Oferta y fechas:** sueldo como número y fechas `AAAA-MM-DD`; horas de entrevista con zona horaria (`2026-12-03T17:00:00-06:00`).
7. **Rechazo:** `motivo` (interno) y `mensaje` (lo ve el estudiante).
8. **Archivos:** `multipart/form-data` con `archivo` (y `tipo` en documentos). PDF hasta 5 MB; fotos JPG, PNG o WebP. Las ligas a documentos duran 10 minutos: pedirlas justo antes de abrir.
9. **«Deshacer»** de Descubrir: 10 segundos; después el backend contesta 422.
10. **Listas:** por páginas con `limite` y `despues`; la marca `siguiente` se manda tal cual.
11. **Notificaciones:** `GET /v1/notificaciones/no-leidas` para la campanita; `tipo` y los ids dicen a qué pantalla llevar.
12. **`ORIGENES_PERMITIDOS`** del backend tiene que traer la dirección de cada app (en local, `http://localhost:3000`).
