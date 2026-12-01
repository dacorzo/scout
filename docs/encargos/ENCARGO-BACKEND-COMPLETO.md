# Encargo — Terminar todo el backend de Scout

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 30-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `backend`. No se une nada a `main` ni se abre solicitud de unión.

## Qué es

Es el último encargo del backend. Al terminar, la API cubre todas las pantallas de las dos apps:

- la del **reclutador**: equipo, vacantes, panel, candidatos y todo el camino de una postulación;
- la del **estudiante**: registro, perfil, documentos, Descubrir, ficha, empresas, guardadas, postulaciones, entrevistas y ofertas.

También van las notificaciones, las tareas automáticas, las pruebas de punta a punta contra Supabase de verdad y todo lo necesario para publicarlo.

Todo se construye sobre lo que ya existe (lee `docs/encargos/INFORME-API-CIMIENTOS.md` e `INFORME-API-REGISTRO-DE-EMPRESA.md`):

- sesión, permisos, errores, una transacción por petición;
- páginas, archivos y registro;
- `dominios.py`, catálogos, registro de empresa, perfil de empresa y revisión a mano.

Se sigue la misma forma: el SQL a mano en `consultas/`, las rutas en `rutas/`, los modelos en `modelos/` y los errores con `ErrorDeAPI`.

## Cómo trabajar para no detenerse

Juan Pablo pidió que este encargo **termine completo sin pararse a preguntar.** Por eso:

1. **Todas las decisiones ya están tomadas** en la parte «Decisiones». Si aparece algo que no está previsto, se elige lo más conservador: lo que menos deja ver o cambiar a quien no le toca, y lo que no borra datos. Se anota en el informe y se sigue.
2. **Supabase:** Juan Pablo autorizó, sin preguntar:
   - aplicar la migración 0004;
   - cargar los catálogos;
   - crear usuarios de prueba para la parte 9 y borrarlos al final, con todo lo que creen.

   No se borra ni se cambia ningún dato que no haya creado este encargo.
3. **Si falta una llave en `backend/.env`,** se salta sólo lo que la necesita, se anota como pendiente y se sigue con lo demás. Nunca se piden llaves en el chat.
4. **Se trabaja por etapas** (parte «Etapas»). Al terminar cada una:
   - todas las pruebas pasan, las de antes y las nuevas;
   - se hace commit y `git push`;
   - se actualiza `docs/encargos/AVANCE-BACKEND.md`.
5. **`docs/encargos/AVANCE-BACKEND.md`** dice qué etapas están hechas, en qué commit, qué quedó pendiente y qué se decidió sobre la marcha. Si la sesión se corta o se llena la memoria de la conversación, **lo primero es leer ese archivo y seguir desde donde quedó**, sin rehacer lo hecho.
6. **Si una prueba de una etapa anterior se rompe,** se arregla antes de seguir. Nunca se borra ni se debilita una prueba para que pase.
7. **Sólo se detiene** si para seguir habría que hacer algo de la parte «Lo que no se hace». En ese caso, se salta esa parte, se anota y se sigue con lo demás. Avisarle a Juan Pablo es lo último que se hace.

## Decisiones

Ya están tomadas y no se vuelven a discutir. Las de `docs/erd.md` siguen igual: fórmula del match, super likes de los últimos 7 días, niveles «domina» y «conoce», y la estrella es super like.

### Generales

| # | Tema | Queda así |
|---|---|---|
| G1 | Nombres de estados | La API usa los de la base (`interesado`, `invitado`, `aplico`…). Cada postulación trae además `etiqueta_reclutador` y `etiqueta_estudiante` en español, para mostrarlas tal cual (tabla G2). |
| G2 | Etiquetas | Reclutador: Mostró interés · Invitado a aplicar · Aplicó · Entrevista · Oferta · Contratado · Rechazado · Declinó · Se retiró. Estudiante: Enviada · Invitación · En revisión · Entrevista · Oferta · Contratado · No seleccionado · Declinada · Retirada. |
| G3 | Pregunta «Privada» | No aparece en la Ficha de vacante. El estudiante la ve y la puede contestar al aplicar. No es obligatoria, como ya dice la regla de la base. El reclutador ve todas las respuestas. |
| G4 | Quién recibe las notificaciones del reclutador | Todos los reclutadores de la empresa. |
| G5 | Vistas repetidas | Una vista de vacante, de empresa o de perfil del mismo usuario a lo mismo dentro de 1 hora no se vuelve a guardar. |
| G6 | «Deshacer» de 10 segundos | El backend lo revisa: sólo se puede deshacer una X o un corazón dentro de los 10 segundos siguientes. Después: 422 `regla_de_negocio`, «Ya no se puede deshacer.». |
| G7 | Archivos de las postulaciones | Al aplicar, cada documento se **copia** en Storage a `documentos/postulaciones/{postulacion_id}/{tipo}-{uuid}.pdf`. Así, si el estudiante borra el original, la copia sigue. Si algo falla, las copias se borran. |
| G8 | Ligas a documentos | Siempre temporales (10 min). El reclutador sólo ve los documentos enviados a vacantes de su empresa y, si el estudiante tiene el perfil visible, su CV predeterminado. |
| G9 | Fechas y horas | Se guardan con zona horaria. Las tareas usan la hora de `America/Mexico_City`. |

### Reclutador

| # | Tema | Queda así |
|---|---|---|
| R8 | Quién maneja vacantes y candidatos | Cualquier reclutador de la empresa. El equipo (cambiar papel o quitar a alguien) sólo el administrador. Siempre tiene que quedar al menos un administrador. |
| R9 | Publicar | Hace falta que la empresa esté verificada (`empresa_verificada`). Los borradores se pueden hacer antes. Si falta algo, la respuesta dice **todo** lo que falta en `campos`, no sólo lo primero. |
| R10 | Estados de vacante | borrador → activa (publicar) · activa ↔ pausada · activa o pausada → cerrada. Una cerrada no se reabre: se duplica. Sólo un borrador se puede borrar. |
| R11 | Cambiar una vacante publicada | Los datos sí. Las preguntas y los documentos que pide **no**, si alguien ya aplicó: 422 `regla_de_negocio`. |
| R12 | Invitar | Con la vacante activa y la empresa verificada. Si el estudiante ya mostró interés, la invitación no gasta cupo. Si no, cuenta como invitación directa (cupo mensual) y el estudiante tiene que tener el perfil visible. Vence en 7 días si no se dice otra fecha. |
| R13 | Candidatos sugeridos | Estudiantes con perfil visible y registro terminado, sin postulación en esa vacante y con match de 70 o más, ordenados por match. Es la columna «sugerido» de David. |
| R14 | Buscar estudiantes | Sólo los que tienen el perfil visible y el registro terminado. Filtros: carrera, universidad, habilidad, ciudad, modalidad, semestre mínimo y texto en el nombre. |
| R15 | Retirar una oferta | Se borra la oferta y la postulación regresa a «entrevista». |
| R16 | Notas | Cada quien ve sus notas y las compartidas con el equipo. Una respuesta va en la misma postulación y se ve igual que la nota a la que responde. Sólo el autor cambia o borra sus notas. |
| R17 | Empresa rechazada | Al rechazarla se le quita `dominio_correo`, para que no bloquee a la empresa real. |
| R18 | Valores y habilidades propuestos | El administrador de Scout los ve y los aprueba o los rechaza. Rechazar quita el valor o la habilidad de quien lo usaba y lo borra. |

### Estudiante

| # | Tema | Queda así |
|---|---|---|
| E1 | Registro | Una llamada crea `usuario` (rol estudiante) y `estudiante` con nombre, mayor de edad y términos. Lo demás se va guardando paso a paso con las llamadas del perfil. `POST /v1/estudiante/registro/terminar` pone `registro_terminado_en` y exige nombre, universidad, carrera, semestre y al menos un área de interés. Si falta algo, lo dice todo en `campos`. |
| E2 | Descubrir | Vacantes activas, con fecha límite vacía o de hoy en adelante, de empresas verificadas, sin postulación ni X del estudiante. Ordenadas por match y luego por la más reciente. Hacen falta registro terminado. |
| E3 | Me interesa | Corazón: postulación `interesado`. Estrella: lo mismo con super like. Si ya tiene una postulación en esa vacante: 409 `ya_existe` con su estado. Un corazón se puede volver estrella mientras siga en `interesado`. |
| E4 | Aplicar | Sólo desde `invitado`, antes de que venza la invitación. Lleva el CV (el predeterminado si no elige otro), los documentos que pide la vacante, las respuestas obligatorias y una nota opcional. Guarda `match_al_postular`. |
| E5 | Agendar entrevista | La empresa manda la liga. Cuando el estudiante agenda ahí, confirma la hora en Scout y la entrevista pasa a `agendada`. El reclutador también puede poner la hora, cambiarla, cancelar o marcarla como realizada. |
| E6 | Oferta | Aceptar: oferta `aceptada` y postulación `contratado`. Rechazar: oferta `rechazada` y postulación `declinado`. Las dos cosas en la misma transacción. |
| E7 | Documentos | Sólo PDF, de máximo 5 MB, con el número de páginas leído del archivo. El primer CV queda como predeterminado. Al borrar el predeterminado, se vuelve predeterminado el CV más reciente que quede. |

### Notificaciones y tareas

| Cuándo | A quién | Tipo |
|---|---|---|
| La empresa lo invita | Estudiante | `invitacion` |
| La empresa manda la liga para agendar · se agenda la hora | Estudiante | `entrevista_agendada` |
| Le hacen una oferta | Estudiante | `oferta` |
| Lo rechazan (con el mensaje que eligió la empresa, si lo hay) | Estudiante | `rechazo` |
| Le piden cambios en un documento | Estudiante | `cambio_de_estado` |
| Lunes, 9:00: cuántas empresas vieron su perfil la semana pasada (si fue al menos una) | Estudiante | `vistas_al_perfil` |
| Un estudiante da super like | Reclutadores | `super_like` |
| Diario, 9:00: cuántos corazones nuevos hubo ayer por vacante | Reclutadores | `nuevos_interesados` |
| Un estudiante aplica | Reclutadores | `nueva_aplicacion` |
| Aceptan una oferta | Reclutadores | `oferta_aceptada` |
| Declinan una invitación u oferta, o se retiran | Reclutadores | `sistema` |
| Diario, 8:00: entrevistas de hoy | Reclutadores | `entrevista_hoy` |
| Diario, 9:00: vacantes que cierran en 3 días | Reclutadores | `cierra_pronto` |
| Borrador sin publicar 3 días después de creado (una sola vez) | Quien lo creó | `recordatorio_borrador` |

Las tareas automáticas también hacen esto:

- **Vacantes:** las activas o pausadas con fecha límite anterior a hoy pasan a `cerrada`.
- **Ofertas:** las pendientes con `responder_antes_de` anterior a hoy pasan a `vencida`, y su postulación a `declinado`, con el mensaje «La oferta venció.» en el historial.

Cómo corren:

- Cada tarea es **repetible**: si corre dos veces, no duplica nada (revisa si ya hay una notificación igual ese día).
- Corren dentro del backend cada hora cuando `TAREAS_AUTOMATICAS=true`, con un candado de la base (`pg_try_advisory_lock`) para que corran una sola vez aunque haya varios backends.
- También se pueden correr a mano: `python -m scripts.tareas`.

## Migración 0004

Sólo se **agrega**; nunca se borra ni se renombra nada de la base:

- `valor.propuesta_por UUID REFERENCES usuario(id) ON DELETE SET NULL`, como ya tiene `habilidad`.
- `anotar_historial_postulacion` guarda `cambiado_por` con `current_setting('scout.usuario_id', true)`. El backend hace `set_config('scout.usuario_id', …, true)` en cada transacción con usuario.
- Los índices que salgan necesarios en la etapa 8, con su medición en el informe.
- Si hace falta algo más para este encargo, sólo se puede agregar, y se anota en el informe por qué.

Como en los encargos del esquema:

- `db/migraciones/0004_….sql`, la migración de Alembic, `db/schema.sql` como versión 5 y `docs/erd.md` actualizado;
- pruebas con `firma_estructura.sql` (subir, bajar a la 0003 y volver a subir, y que la versión 5 desde cero dé la misma firma) y `prueba_reglas.sql`;
- se aplica en Supabase.

## Las llamadas

Todas llevan en `/docs` una descripción en español, un ejemplo de respuesta y sus errores. Las listas van por páginas. Los nombres exactos de los campos salen de la base.

### Comunes

- **Catálogos:** `GET /v1/catalogos/universidades`, `areas-interes`, `idiomas` y `habilidades?tipo=&buscar=`, como los que ya existen.
  - `POST /v1/catalogos/habilidades` y `POST /v1/catalogos/valores` sirven para proponer uno nuevo (`aprobada = false`, `propuesta_por`). Sólo lo ve quien lo propuso, y su empresa en el caso de los valores, hasta que se apruebe.
- **`db/datos/catalogos.sql` se amplía:**
  - unas 40 universidades de México, con siglas;
  - unas 15 áreas de interés (Datos, Desarrollo de software, Diseño, Finanzas, Consultoría, Mercadotecnia…);
  - unos 15 idiomas;
  - unas 120 habilidades: técnicas (Python, SQL, Excel, R, Figma…) y blandas (Comunicación, Trabajo en equipo…).
- **Notificaciones:** `GET /v1/notificaciones?solo_no_leidas=`, `GET /v1/notificaciones/no-leidas` (cuántas), `POST /v1/notificaciones/{id}/leida` y `POST /v1/notificaciones/leer-todas`. Cada quien sólo ve las suyas.
- **Administrador de Scout:** `GET /v1/admin/propuestas` y `POST /v1/admin/propuestas/{valores|habilidades}/{id}/{aprobar|rechazar}` (R18). El rechazo de empresa ahora quita el dominio (R17).

### Reclutador (`/v1/reclutador/...`)

| Grupo | Llamadas |
|---|---|
| Yo y equipo | `PATCH /yo` (nombre y puesto) · `GET /equipo` · `PATCH /equipo/{usuario_id}` (papel) · `DELETE /equipo/{usuario_id}` |
| Vacantes | `POST /vacantes` (borrador) · `GET /vacantes?estado=` (con los números de `resumen_vacante`) · `GET /vacantes/{id}` (los 5 pasos y su resumen) · `PATCH /vacantes/{id}` · `PUT /vacantes/{id}/{carreras \| universidades \| habilidades \| responsabilidades \| beneficios \| preguntas \| documentos-requeridos}` · `POST /vacantes/{id}/{publicar \| pausar \| reanudar \| cerrar \| duplicar}` · `DELETE /vacantes/{id}` |
| Panel | `GET /panel`: `resumen_empresa` y `respuesta_empresa`, más tres listas cortas (candidatos que esperan más de 7 días, entrevistas de la semana, vacantes que cierran pronto) |
| Candidatos de una vacante | `GET /vacantes/{id}/postulaciones?estado=&compatibilidad=&super_like=&orden=match\|reciente` · `GET /vacantes/{id}/sugeridos` · `POST /vacantes/{id}/invitar` |
| Estudiantes | `GET /candidatos?…` (R14) · `GET /candidatos/{estudiante_id}?vacante_id=` (perfil del candidato; guarda `vista_perfil`) · `GET /candidatos/{id}/cv` (liga temporal, G8) · `PUT`/`DELETE /candidatos/{id}/guardado` · `GET /candidatos/guardados` |
| Una postulación | `GET /postulaciones/{id}` (historial, documentos con ligas, todas las respuestas, notas, entrevista, oferta) · `POST /postulaciones/{id}/revisada` · `PUT /postulaciones/{id}/documentos/{tipo}/revision` · `POST /postulaciones/{id}/entrevista` (liga para agendar; pasa a entrevista) · `PATCH /entrevistas/{id}` · `POST /postulaciones/{id}/oferta` · `PATCH /ofertas/{id}` (sólo si está pendiente) · `DELETE /ofertas/{id}` (R15) · `POST /postulaciones/{id}/rechazar` (motivo y mensaje) |
| Notas | `GET`/`POST /postulaciones/{id}/notas` · `PATCH`/`DELETE /notas/{id}` |

En cada llamada que reciba un id, la pertenencia se revisa con `vacante_de_mi_empresa` o `postulacion_de_mi_empresa`, o con una pieza igual para entrevistas, ofertas, notas y estudiantes. Si no es de su empresa, da el mismo 404 que si no existiera.

### Estudiante (`/v1/estudiante/...`)

| Grupo | Llamadas |
|---|---|
| Registro y yo | `POST /registro` (E1) · `POST /registro/terminar` · `GET /yo` (perfil completo, `perfil_completo` y `resumen_estudiante`; 409 `registro_incompleto` si no hay fila en `estudiante`) |
| Perfil | `PATCH /perfil` · `PUT /perfil/{areas-interes \| tipos-puesto \| modalidades \| ciudades-deseadas \| habilidades \| idiomas}` · `PUT /perfil/imagen/{foto\|portada}` · `GET`/`POST /experiencias`, `PATCH`/`DELETE /experiencias/{id}`, y lo mismo para `actividades` y `proyectos` (con `PUT /proyectos/{id}/imagen`) |
| Documentos | `GET /documentos` · `POST /documentos` (archivo y tipo) · `PATCH /documentos/{id}` (predeterminado) · `DELETE /documentos/{id}` · `GET /documentos/{id}/liga` |
| Inicio | `GET /inicio`: resumen, % de perfil, próximas entrevistas, invitaciones y ofertas pendientes, notificaciones sin leer |
| Descubrir | `GET /descubrir?modalidad=&tipo=&ciudad_id=&area_interes_id=` (E2) · `POST /vacantes/{id}/vista` · `PUT`/`DELETE /vacantes/{id}/descartada` (G6) · `PUT /vacantes/{id}/interes` (`{super_like, motivo}`) · `DELETE /vacantes/{id}/interes` (G6) |
| Ficha y empresas | `GET /vacantes/{id}` (activa, o con postulación suya; con match detallado, habilidades que tiene y le faltan, preguntas no privadas, documentos que pide, si está guardada y su postulación) · `PUT`/`DELETE /vacantes/{id}/guardada` · `GET /guardadas` (vacantes guardadas y prioridades) · `GET /empresas/{id}` (perfil público, `respuesta_empresa` y vacantes activas; guarda `empresa_vista`) · `PUT`/`DELETE /empresas/{id}/guardada` |
| Postulaciones | `GET /postulaciones?estado=` · `GET /postulaciones/{id}` · `GET /postulaciones/{id}/aplicar` (qué le piden y qué documentos tiene) · `POST /postulaciones/{id}/aplicar` (E4) · `POST /postulaciones/{id}/declinar` · `POST /postulaciones/{id}/retirarse` · `POST /postulaciones/{id}/entrevista/agendar` (E5) · `POST /postulaciones/{id}/oferta/{aceptar\|rechazar}` (E6) |

Lo que el estudiante **nunca** ve de una postulación:

- las notas;
- `motivo_rechazo` (sólo ve `mensaje_rechazo`);
- quién de la empresa hizo cada cosa;
- las respuestas de otros.

Cualquier ruta del estudiante con el id de algo de otro estudiante da 404.

### Cambios de estado

Antes de cambiar el estado de una postulación, el backend revisa que el cambio sea válido con la misma tabla de la regla de la base. Así da un mensaje propio y claro: «Esta postulación ya no se puede mover a Oferta.». El mensaje crudo de la base (`aplico → oferta`) nunca llega al usuario.

Lo mismo con «Falta registrar la entrevista» y «Falta registrar la oferta»: el backend crea la entrevista o la oferta y cambia el estado en la misma transacción, así que esas reglas nunca deberían saltar.

## Etapas

Van en este orden. Cada una termina con todas las pruebas en verde, commit, `git push` y `AVANCE-BACKEND.md` al día.

0. **Ubicarse.**
   - Rama `backend`, `git pull`, las 154 pruebas pasan.
   - `docs/encargos/INFORME-API-REGISTRO-DE-EMPRESA.md` aparece cambiado sin commit. Si la diferencia es sólo de fin de línea, `git restore`. Si no, revisar qué es y hacer commit.
   - Revisar qué variables tiene `backend/.env`, sin mostrar valores. Para este encargo sirven `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` (la llave pública del proyecto, para iniciar sesión con los usuarios de prueba) y `ADMIN_SCOUT_CORREO`. Agregarlas a `.env.example` con su comentario. Anotar en `AVANCE` cuáles faltan.
   - **Las llaves de Supabase son del formato nuevo** (`sb_secret_…` y `sb_publishable_…`, no las antiguas en forma de comprobante). Hay que mandarlas **sólo en el encabezado `apikey`**. Hoy `archivos.py` también manda la llave en `Authorization: Bearer`, y Supabase puede rechazar eso con las llaves nuevas: quitarlo, aquí y en todo lo que hable con Supabase (Storage, la interfaz de administración de usuarios y el inicio de sesión de la etapa 9). En `Authorization` sólo va el comprobante de un usuario, cuando lo hay. Agregar una prueba de los encabezados.
   - Si existe `origin/frontend` más nuevo, revisar sus pantallas y anotar cualquier campo que no tenga dónde guardarse.
1. **Migración 0004 y catálogos ampliados,** aplicados en Supabase.
2. **Lo pendiente de antes:** R17, R18, propuestas en catálogos, `PATCH /yo`, equipo, el módulo de notificaciones (crear y leer) y el mensaje propio de los cambios de estado.
3. **Vacantes del reclutador.**
4. **Estudiante: registro, perfil y documentos.**
5. **Estudiante: Descubrir, ficha, empresas, guardadas e interés.**
6. **Postulaciones de punta a punta:** panel, candidatos, sugeridos, invitar, aplicar, revisión de documentos, notas, entrevista, oferta, rechazo, declinar y retirarse, con sus notificaciones.
7. **Tareas automáticas** y las notificaciones programadas.
8. **Seguridad y rendimiento.**
   - **Prueba que recorre todas las rutas** de la aplicación (sacadas de la app misma, no de una lista escrita a mano):
     - sin comprobante, cada una da 401;
     - con el rol equivocado, 403;
     - con ids de otra empresa o de otro estudiante, 404.

     Si mañana alguien agrega una ruta sin permisos, esta prueba falla.
   - **Datos grandes:** `scripts/datos_de_ejemplo.py` llena una base local con 2,000 estudiantes, 60 empresas, 300 vacantes y 20,000 postulaciones.
   - **Tiempo:** medir con `EXPLAIN ANALYZE` las consultas de Descubrir, postulaciones de una vacante, sugeridos, panel y Mis vacantes. Cada llamada tiene que contestar en menos de 300 ms en la computadora. Si no, se agregan índices en la 0004 (o se reescribe la consulta del backend) hasta lograrlo, y se anota el antes y el después.
   - La vista `match_estudiante_vacante` no se cambia; si es la lenta, se filtra por estudiante o por vacante antes de llegar a ella.
9. **Punta a punta contra Supabase de verdad.** Sólo si están las llaves de servicio y pública; si no, queda pendiente.
   - `scripts/prueba_supabase.py` crea por la interfaz de administración de Supabase usuarios con correo ya confirmado, en un dominio inventado (`@prueba-scout.mx`, sitio `prueba-scout.mx`):
     - un reclutador;
     - un segundo reclutador del mismo dominio;
     - dos estudiantes.
   - Inicia sesión con ellos y recorre **con el backend corriendo en Docker y comprobantes reales**:
     - registro de empresa (se verifica sola por dominio) y unión del segundo reclutador;
     - vacante publicada;
     - registro de estudiante con CV real en Storage;
     - corazón, invitación, aplicar (con la copia en Storage), entrevista, agendar, oferta y aceptar;
     - en paralelo, el otro estudiante es rechazado;
     - las notificaciones de cada paso y las ligas temporales (que abran el PDF).
   - **Al final borra todo lo que creó:** archivos en Storage, la empresa y los usuarios de Supabase (lo demás se borra en cascada). Comprueba que no quedó nada con el dominio de prueba.
   - Si queda algo a medias por un error, se vuelve a correr la limpieza sola (`--solo-limpiar`).
   - Si está `ADMIN_SCOUT_CORREO`, correr `hacer_administrador.py` con ese correo.
10. **Listo para publicar y cierre.**
    - El `Dockerfile` sirve para publicar: sin recarga automática, con 2 procesos y con el puerto que pida el servicio (`PORT`).
    - `docs/publicar.md`: guía corta para publicar en Render. Lleva:
      - qué variables poner;
      - `/health` para saber si está vivo;
      - `TAREAS_AUTOMATICAS=true`;
      - los orígenes de las apps;
      - qué cambiar en Supabase (direcciones de regreso del inicio de sesión).
    - No se publica nada.
    - `docs/api.md` completo, con un apartado por app que siga el orden de sus pantallas y el camino de una postulación paso a paso.
    - El informe.

## Pruebas

Cada llamada tiene, como mínimo:

- el caso que funciona;
- cada error que puede dar;
- la prueba de que nadie de fuera la usa (además de la prueba general de la etapa 8).

Y además estas, sin falta:

- **El camino completo de una postulación,** con todos los caminos que permite la base (interés → invitación → aplicar → entrevista → oferta → contratado; y rechazado, declinado y retirado desde cada estado que se puede). Cada cambio de estado que no se permite da el mensaje propio.
- **Super likes:** el sexto de la semana da 422 con «Ya usaste tus 5 prioridades de esta semana.».
- **Cupo de invitaciones:** la invitación número 11 del mes da 422. Invitar a un interesado no gasta cupo.
- **Deshacer:** dentro de los 10 segundos funciona; después, 422. Se prueba moviendo la hora, sin esperar.
- **Aplicar:**
  - sin CV, sin un documento que pide la vacante o sin una respuesta obligatoria: 422, diciendo qué falta;
  - con la invitación vencida: 422;
  - si la copia en Storage falla: no queda nada (ni postulación cambiada, ni copias).
- **Borrar el CV original después de aplicar:** la copia sigue y su liga abre.
- **Vacantes:**
  - publicar con datos faltantes da todos en `campos`;
  - publicar con la empresa en revisión: 403 `empresa_en_revision`;
  - cambiar preguntas con alguien que ya aplicó: 422.
- **Tareas:** correrlas dos veces no duplica nada. Vacantes y ofertas vencidas cambian bien. El candado deja correr una sola a la vez.
- **Notificaciones:** cada fila de la tabla de notificaciones llega a quien debe y a nadie más.
- **`postulacion_historial.cambiado_por`** queda con quien hizo cada cambio.
- **Ningún registro** contiene comprobantes, llaves, correos ni contenido de documentos.

GitHub tiene que correrlas todas y quedar en verde en cada `push`.

## Informe final

En `docs/encargos/INFORME-BACKEND-COMPLETO.md`, con el formato de los anteriores:

- lo hecho por etapa, con su commit;
- cuántas pruebas hay y que pasan;
- las mediciones de tiempo, antes y después;
- el resultado de la etapa 9;
- lo que se decidió sobre la marcha;
- lo que quedó pendiente y por qué;
- **una lista corta de lo que David tiene que saber para conectar sus pantallas.**

Avisarle a Juan Pablo en pocas líneas.

## Lo que no se hace

- No unir a `main`, no abrir solicitud de unión y no tocar `dev`, `frontend/` ni la rama `frontend`.
- No borrar ni renombrar nada de la base. La 0004 sólo agrega.
- No borrar ni cambiar en Supabase datos que no haya creado este encargo.
- No subir `.env` ni llaves, y no pedirlas en el chat.
- No publicar el backend en ningún servicio.
- No tomar el rol, el correo ni la confirmación del correo de lo que trae el comprobante.
- No debilitar ni borrar pruebas para que pasen.
- No usar `git push --force`.

## Terminado quiere decir

- [ ] Las etapas 0 a 10 están hechas, o lo que no se pudo hacer está anotado con su motivo.
- [ ] Todas las llamadas de esta lista existen, están en `/docs` y en `docs/api.md`.
- [ ] La migración 0004 está en Supabase y la base de datos va en la versión 5.
- [ ] Todas las pruebas pasan en la computadora y en GitHub.
- [ ] La prueba contra Supabase de verdad pasó y no dejó nada (o quedó pendiente por falta de llaves).
- [ ] El backend está listo para publicarse, con su guía.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
