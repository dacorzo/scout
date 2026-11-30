# Avance — Encargo «Terminar todo el backend de Scout»

Si la sesión se corta: leer este archivo y seguir desde la primera etapa que no diga «hecha».

## Etapas

| Etapa | Estado | Commit |
|---|---|---|
| 0. Ubicarse | hecha | f1c9d03 |
| 1. Migración 0004 y catálogos | hecha | 3e8bf74 |
| 2. Pendientes de antes, equipo, notificaciones | hecha | 265f125 |
| 3. Vacantes del reclutador | hecha | b0028df |
| 4. Estudiante: registro, perfil y documentos | hecha | 9c2af83 |
| 5. Estudiante: Descubrir, ficha, empresas, guardadas e interés | hecha | 51800d2 |
| 6. Postulaciones de punta a punta | hecha | 82e5e34 |
| 7. Tareas automáticas | hecha | a9acb97 |
| 8. Seguridad y rendimiento | hecha | 5b5325e |
| 9. Punta a punta contra Supabase | hecha | 3bb11f8 |
| 10. Listo para publicar y cierre | hecha | (este commit) |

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

### Pantallas de `origin/frontend` (d82bed2) contra la base

Campos sin lugar o que no encajan (para el informe y para David):
- Registro de estudiante: las casillas de 18 años y términos no se mandan al backend (`signUp` sólo manda correo
  y contraseña). Las tiene que mandar a `POST /v1/estudiante/registro`.
- Oferta (`ConfirmMove.tsx`): compensación, inicio, duración y fecha límite son texto libre; la base pide número y
  fechas. No pide `frecuencia_pago`, `horas_por_semana`, `modalidad` ni `mensaje` (son opcionales o tienen valor por omisión).
- Rechazo (`RejectCandidate.tsx`): un solo texto; la base tiene `motivo_rechazo` (interno) y `mensaje_rechazo` (lo ve el estudiante).
- `VacancyForm.tsx`: no pide `area_interes_id`; ciudad, universidades, carreras y habilidades son texto libre (la base usa catálogos);
  preguntas sin interruptores «Privada»/«Obligatoria»; duración como texto.
- Actividad del candidato «Pasó 6 min en la ficha» y «Desde Descubrir»: no hay columnas.
- «Guardados» por vacante: `candidato_guardado` es por empresa.
- Tarjeta de visitas en notificaciones del reclutador: no hay tipo de notificación para eso.
- Estados del frontend (`mostro_interes`, `invitado_a_aplicar`, `sugerido`; vacante `active/draft/closed`) distintos de los de la base;
  G1 ya dice que la API usa los de la base. El frontend permite rechazar desde Oferta; la base no (oferta → declinado lo hace el estudiante;
  la empresa puede retirar la oferta, R15, y luego rechazar).
- Niveles de match del frontend (Alta ≥85, Media 70–84) distintos de los de la base (Alta ≥70, Media 51–69). Se usan los de la base.
- `DocReview` muestra «Carta de presentación» y «Proyecto»; la base tiene `carta_motivacion` y no tiene «proyecto».

## Etapa 1

- `db/migraciones/0004_lo_que_pide_el_backend_completo.sql`, su migración de Alembic, `db/schema.sql` versión 5 y `docs/erd.md`.
- Sólo agrega: `valor.propuesta_por`; `anotar_historial_postulacion` con `cambiado_por` (de `scout.usuario_id`) y mensaje
  opcional (de `scout.mensaje_historial`); dos reglas de borrado; 4 índices.
- Firma: desde cero = migrada (715 líneas); bajar a 0003 = versión 4 (705); volver a subir = versión 5.
  `prueba_reglas.sql`: los 14 errores de siempre, historial con quién y mensaje, y los tres borrados sin error.
- Catálogos: 40 universidades, 15 áreas, 15 idiomas y 121 habilidades (91 técnicas y 30 blandas).
- **Supabase:** 0004 aplicada (`alembic current` = `0004_lo_que_pide_el_backend_completo`); catálogos cargados
  (antes 0 universidades, 0 áreas, 0 idiomas y 0 habilidades; después 40, 15, 15 y 121; ciudades, carreras y valores igual).

## Etapa 2

- `PATCH /v1/reclutador/yo`, `GET /equipo`, `PATCH`/`DELETE /equipo/{usuario_id}` (siempre queda un administrador).
- `/v1/notificaciones` (lista por páginas, `no-leidas`, `{id}/leida`, `leer-todas`) y `consultas/notificaciones.py`
  (`crear`, `a_reclutadores`, que manda a todos los de la empresa: G4).
- Catálogos: `universidades`, `areas-interes`, `idiomas`, `habilidades` y las propuestas `POST habilidades` y `POST valores`.
- `/v1/admin/propuestas` y `.../{valores|habilidades}/{id}/{aprobar|rechazar}` (R18). Rechazar empresa quita `dominio_correo` (R17).
- `app/estados.py`: tabla de cambios (una prueba la compara con la regla de la base), etiquetas G2 y el mensaje propio.
- `quien_llama` hace `set_config('scout.usuario_id', …, true)` en cada petición con usuario registrado.
- Pruebas: 177.

## Etapa 3

- `/v1/reclutador/vacantes`: crear borrador, Mis vacantes (con `resumen`), ver (5 pasos, `ya_aplicaron`,
  `faltan_para_publicar`), `PATCH`, los 7 `PUT` de listas, publicar, pausar, reanudar, cerrar, duplicar y borrar.
- Pruebas: 187.

## Etapa 4

- `/v1/estudiante`: `registro`, `registro/terminar`, `yo`, `PATCH /perfil`, los 6 `PUT /perfil/...`, `PUT /perfil/imagen/{foto|portada}`,
  experiencias, actividades y proyectos (con `PUT /proyectos/{id}/imagen`).
- `/v1/estudiante/documentos`: lista, subir (PDF, páginas con `pypdf`), predeterminado, borrar (E7) y liga temporal.
- Dependencia nueva: `pypdf==5.4.0` (para leer el número de páginas).
- Pruebas: 197.

## Etapa 5

- `/v1/estudiante`: `descubrir` (páginas por match con su propia marca), `vacantes/{id}` (Ficha), `vista`, `descartada`
  (PUT/DELETE, G6), `interes` (PUT/DELETE, E3 y G6), `guardada`, `guardadas`, `empresas/{id}` y su `guardada`.
- `consultas/postulaciones.py` empieza aquí: lo que ve el estudiante de una postulación (sin notas, `motivo_rechazo`,
  quién lo hizo ni `revisada_en`).
- Pruebas: 208.

## Etapa 6

- Reclutador: `panel`, `vacantes/{id}/postulaciones`, `sugeridos`, `invitar`, `postulaciones/{id}` (+ `revisada`,
  revisión de documentos, `entrevista`, `oferta`, `rechazar`, `notas`), `entrevistas/{id}`, `ofertas/{id}` (PATCH/DELETE),
  `notas/{id}`, `candidatos` (buscar, `guardados`, perfil, `cv`, `guardado`).
- Estudiante: `inicio`, `postulaciones` (lista y una), `aplicar` (GET y POST, con copia en Storage, G7), `declinar`,
  `retirarse`, `entrevista/agendar`, `oferta/{aceptar|rechazar}`.
- `app/proceso.py` (mover con mensaje propio, avisos, ligas) y `consultas/proceso.py`, `notas.py`, `candidatos.py`.
- Pruebas: 242 (34 nuevas del camino completo, cupo, aplicar, copias, notas, pertenencia y notificaciones).

## Etapa 7

- `app/tareas.py`: vacantes vencidas → `cerrada`; ofertas vencidas → `vencida` y postulación `declinado` con «La oferta
  venció.»; `entrevista_hoy` (8:00), `nuevos_interesados` y `cierra_pronto` (9:00), `vistas_al_perfil` (lunes 9:00) y
  `recordatorio_borrador` (una sola vez). Todo con la fecha de la Ciudad de México.
- Corre cada hora dentro del backend con `TAREAS_AUTOMATICAS=true` (hilo `TareasEnSegundoPlano`), o a mano con
  `python -m scripts.tareas`.
- Pruebas: 248 (las de tareas mueven la hora con el parámetro `ahora`).

## Etapa 8

- `tests/test_seguridad_rutas.py`: recorre las 121 rutas de la app (`iter_route_contexts`): sin comprobante 401; con
  el rol equivocado 403 (212 combinaciones); con ids de otra empresa o de otro estudiante 404 (63 rutas),
  y revisa que nada ajeno cambió.
- `scripts/datos_de_ejemplo.py` (sólo base local): 2,000 estudiantes, 60 empresas, 300 vacantes, 20,000 postulaciones.
- `scripts/medir_tiempos.py` (sólo base local): mediana de 15 llamadas por ruta y `EXPLAIN ANALYZE` de la consulta más lenta.
- Mediciones (PostgreSQL 17 en Docker, en la computadora; mediana de 15):

  | Llamada | Antes | Después |
  |---|---|---|
  | Descubrir | 24 ms | 24 ms |
  | Postulaciones de una vacante (por match) | 83 ms | 85 ms |
  | Sugeridos | 27 ms | 28 ms |
  | Panel | 24 ms | 23 ms |
  | **Mis vacantes** | **2,210 ms** | **28 ms** |
  | **Una vacante (5 pasos)** | **2,139 ms** | **23 ms** |
  | **Una postulación (reclutador)** | **3,733 ms** | **17 ms** |

  Lo lento era la vista `match_estudiante_vacante` sin filtrar: `resumen_vacante` (y el LATERAL de una postulación)
  la calculaban para todos los estudiantes y vacantes. Se reescribió la consulta del backend (`vacantes.resumen`, que
  da lo mismo que la vista: hay prueba) y el match de una postulación se pide con el estudiante y la vacante ya
  conocidos. **No se cambió ninguna vista.**
- Los 4 índices de la 0004, quitándolos y volviéndolos a poner: Descubrir 27 → 23 ms, Notificaciones 8.9 → 7.5 ms,
  Mi perfil 17.4 → 15.3 ms; lo demás igual. No hizo falta ningún índice más.
- `test_zz_registro.py` ahora también revisa correos de todos los usuarios de prueba, llaves `sb_…` y contenido de
  documentos y textos de usuario.
- Pruebas: 256.

## Etapa 9

- `scripts/prueba_supabase.py` corrió completo contra Supabase de verdad, con el backend en Docker
  (`docker compose up -d --build backend`, `/health/listo` en la 0004) y comprobantes reales (ES256):
  registro de empresa verificada sola por dominio, unión del segundo reclutador, vacante publicada, dos estudiantes con
  CV real en Storage (la liga temporal abre el PDF), corazón → invitación sin cupo, invitación directa (1 del cupo),
  aplicar con la copia en Storage (la liga del reclutador abre el PDF), rechazo del otro estudiante, revisión del CV,
  entrevista → agendada → oferta → aceptada (contratado, con quién hizo cada cambio) y las notificaciones de cada quien.
  **Todo bien (203 s).**
- Limpieza: 4 usuarios, 1 empresa y 3 archivos borrados; quedan 0 usuarios, 0 empresas, 0 filas y 0 archivos del dominio
  de prueba. `--solo-limpiar` también corrió (no encontró nada).
- Las llaves nuevas funcionaron sólo en `apikey` (Storage, administración de usuarios e inicio de sesión).
- Lentitud desde la computadora: una ida y vuelta a la base de Supabase tarda ~70 ms, y cada petición hace ~15 consultas;
  la mediana de una petición desde Docker fue ~2 s. Una vez Storage tardó más de 30 s en dar una liga (se contestó sin
  liga, como está previsto). En producción conviene publicar el backend en la misma región que Supabase.
- `ADMIN_SCOUT_CORREO`: se corrió `hacer_administrador.py` con ese correo, pero **todavía no hay cuenta de Supabase con
  ese correo**: no se cambió nada. Pendiente: que Juan Pablo cree su cuenta y lo vuelva a correr.
- Pruebas: 259 (3 nuevas del script, sin Supabase).

## Etapa 10

- `backend/Dockerfile`: sin recarga automática, 2 procesos (`WEB_CONCURRENCY`), puerto `PORT` y `--proxy-headers`.
  Probado en Docker: arrancan 2 procesos; con `PORT=9123` escucha en 9123; `/health/listo` 200; 121 operaciones en `/docs`.
- `docs/publicar.md` (Render), `docs/api.md` completo (un apartado por app y el camino de una postulación) e
  `INFORME-BACKEND-COMPLETO.md`. No se publicó nada.
- Pruebas: 259.

## Decisiones sobre la marcha

1. **Borrar una empresa fallaba ya en la versión 4** (y borrar la cuenta de un estudiante habría empezado a fallar con
   `cambiado_por`): PostgreSQL corre a veces el `ON DELETE SET NULL` de «quién lo hizo» sobre filas cuya postulación
   ya se borró. La etapa 9 necesita borrar la empresa y las cuentas, así que la 0004 agrega dos reglas
   (`antes_de_borrar_postulacion`, `antes_de_borrar_empresa`) que borran primero lo que de todos modos iba a borrar la cascada.
2. **Mensaje del historial:** «La oferta venció.» se guarda con `scout.mensaje_historial`, que lee la misma regla del historial.
3. **Índices:** se pusieron en la 0004 desde ahora (ya aplicada en Supabase). Si la etapa 8 pide más, se agregan a la 0004 con
   `IF NOT EXISTS` y se aplican a mano en Supabase, anotándolo.
4. **Proponer algo que otro ya propuso y sigue en revisión:** 409 `ya_existe` (no se le deja usar lo que propuso otro
   sin aprobar). Si ya existe aprobado, o lo propuso él (o su empresa, en valores), contesta 200 con ese.
5. **`GET /v1/catalogos/valores` sigue sin los valores sin aprobar**, ni siquiera los de la propia empresa: la empresa
   los ve en su perfil (`GET /v1/reclutador/empresa`). Así no cambia lo que ya probaba el encargo anterior.
6. **Quitar a alguien del equipo** borra su fila de `reclutador`; su cuenta (`usuario`) se queda. Después recibe 409
   `registro_incompleto` y no puede volver a registrarse (ya tiene `usuario`): queda para un encargo futuro si hace falta.
7. **La lista del equipo no trae correos**: lo más conservador.
9. **Publicar también revisa que la fecha límite no haya pasado** (además de lo que pide la base). Reanudar pide la
   empresa verificada, igual que publicar. Cambiar una publicada no puede dejarla sin descripción, modalidad, tipo o ciudad.
10. **Duplicar** copia datos y listas (no postulaciones ni vistas); el título se queda igual y `creada_por` es quien duplica.
11. **Un PDF que no se puede leer** (dañado o con contraseña) se rechaza: 422 `archivo_invalido`.
12. **Fotos del estudiante** en `fotos/estudiantes/{id}/{foto|portada|proyectos}/{uuid}.{ext}` (espacio público, como las de la empresa).
13. **`fecha_graduacion`** se guarda como el día 1 del mes que llegue.
14. **Un corazón que se vuelve estrella** pone `interes_en = ahora`: si no, una estrella sobre un corazón de hace
    más de 7 días no contaría en las 5 de la semana.
15. **Descubrir, la Ficha, la X y el interés piden registro terminado** (409 `registro_incompleto`, «Termina tu registro
    para ver vacantes.»). Guardar, ver empresas y deshacer no.
16. **Perfil de empresa del estudiante:** sólo empresas verificadas (las demás, 404) y sólo valores aprobados. Una vacante
    a la vista es activa, no vencida y de empresa verificada.
17. **409 `ya_existe` del interés:** el estado va en `campos` (`[{"campo": "estado", "mensaje": "invitado"}]`) y la etiqueta en el mensaje.
18. **Deshacer el corazón** borra la postulación; sus notificaciones (p. ej. `super_like`) se borran con ella (cascada).
19. **Buscar estudiantes, sugeridos y el CV predeterminado piden la empresa verificada** (403 `empresa_en_revision`):
    una empresa sin verificar no puede recorrer perfiles. Una empresa sí ve el perfil de quien tiene una postulación en
    sus vacantes, aunque después lo oculte.
20. **El perfil que ve el reclutador** no trae `sueldo_minimo_deseado`, `perfil_visible`, `registro_terminado_en`, el %
    de perfil ni el resumen privado, ni habilidades sin aprobar.
21. **Aplicar**: también pide la vacante activa; mandar un documento que la vacante no pide es error (en `campos`).
22. **Entrevista**: estando ya en `entrevista`, `POST /entrevista` agrega otra ronda sin cambiar el estado. Una entrevista
    realizada o cancelada ya no se cambia. Cuando el estudiante agenda, se le manda `entrevista_agendada` con la hora
    (la tabla dice «se agenda la hora → Estudiante»).
23. **Retirar la oferta (R15)** sin ninguna entrevista vigente daría el error de la base; el backend lo revisa antes y da su mensaje.
24. **Notas**: si una nota deja de compartirse, sus respuestas también (se ven igual). Una respuesta no cambia su
    visibilidad sola (422). Editar o borrar la nota de otro del equipo: 403 `solo_el_autor` (tipo nuevo).
25. **Declinar** es sólo para la invitación; la oferta se rechaza con `oferta/rechazar` (mensaje propio si lo intentan).
26. **Los números con decimales** (sueldos) salen como número JSON en las respuestas sin modelo (p. ej. `20000.0`).
27. **Candado de las tareas:** `pg_try_advisory_xact_lock` (la versión de `pg_try_advisory_lock` que se suelta sola al
    terminar la transacción, aunque algo falle). Si otro backend ya las corre, ésta no hace nada.
28. **Las tareas de hora corren desde esa hora**: si el backend arranca a las 10, las de las 8 y las 9 salen igual, una
    sola vez ese día (se revisa que no haya ya una igual ese día, por usuario, tipo, vacante y entrevista).
29. **`entrevista_hoy` va una por entrevista** (con su `entrevista_id`); `nuevos_interesados` y `cierra_pronto`, una por vacante.
30. **Una oferta que vence no manda notificación** (la tabla no la pide); queda en el historial con su mensaje.
31. **`cierra_pronto`** avisa de las vacantes activas cuya fecha límite es exactamente dentro de 3 días.
8. **No hay `gh` en la computadora** y el navegador no tiene sesión en GitHub: no se pudo leer el estado de GitHub
   Actions desde aquí (queda pendiente para Juan Pablo).

## Pendientes

- Hacer administrador de Scout la cuenta de `ADMIN_SCOUT_CORREO` cuando exista (`python -m scripts.hacer_administrador <correo>`).
- Ver en GitHub Actions que las corridas de la rama `backend` quedaron en verde.
