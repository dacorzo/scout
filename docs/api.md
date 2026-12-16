# Scout — Cómo usar la API del backend

Para David (frontend). Corta a propósito: el detalle de cada llamada está en la página automática **`/docs`** (ver abajo).

## Cómo llamar

- **Dirección:** en local, `http://localhost:8000` (la que ya está en `NEXT_PUBLIC_API_URL` de `docker-compose.yml`).
- **Todo va bajo `/v1`:**
  - lo del reclutador, en `/v1/reclutador/...`;
  - lo del estudiante, en `/v1/estudiante/...`;
  - lo común: catálogos en `/v1/catalogos/...` y notificaciones en `/v1/notificaciones`;
  - lo de los administradores de Scout (revisión de empresas y propuestas), en `/v1/admin/...`.
- **Cada llamada lleva el comprobante de la sesión de Supabase:**

  ```
  Authorization: Bearer <session.access_token>
  ```

  En el frontend sale de `supabase.auth.getSession()`. Supabase se usa **sólo para iniciar sesión**; todo lo demás pasa por el backend.
- Lo que se manda va en JSON (`Content-Type: application/json`), salvo los archivos (`multipart/form-data`).
- **Número de petición:** cada respuesta trae el encabezado `X-Peticion`, que también va dentro de cada error. Si algo falla, con ese número se encuentra en el registro («falló la petición c1f2…»). El frontend puede mandar el suyo en `X-Peticion` (8 a 64 letras, números, `-` o `_`).
- Tamaño máximo de una petición: 6 MB. Archivos: 5 MB, por su contenido real: PDF para documentos; JPG, PNG o WebP para fotos.
- Sólo pueden llamar desde el navegador los orígenes de `ORIGENES_PERMITIDOS` (en local, `http://localhost:3000`).

### Al iniciar sesión en la app del reclutador

Llamar `GET /v1/reclutador/yo`:

| Respuesta | A dónde mandarlo |
|---|---|
| 409 `registro_incompleto` | Registro de empresa |
| 200 y `empresa.estado_verificacion` distinto de `verificada` | «En revisión» |
| 200 y `verificada` | Panel |

## Registro de empresa

Cuatro pasos: tu cuenta, tu empresa, cómo es tu empresa y en revisión. El detalle de cada llamada está en `/docs`.

1. **Tu cuenta.** La app crea la cuenta en Supabase y guarda en la pantalla el nombre, el puesto y las dos casillas («Tengo 18 años o más» y los términos). **Todavía no llama al backend para guardar nada.**
2. **Tu empresa.**
   1. `GET /v1/reclutador/registro/mi-dominio` dice qué mostrar (ver abajo).
   2. Para la ciudad: `GET /v1/catalogos/ciudades?buscar=…`.
   3. `POST /v1/reclutador/registro` con `cuenta` (lo del paso 1) y, si es empresa nueva, `empresa`. Crea todo junto y contesta 201 con lo mismo que `GET /v1/reclutador/yo`.
3. **Cómo es tu empresa.** La empresa ya existe:
   - `GET /v1/catalogos/valores` y `GET /v1/catalogos/carreras?buscar=…` para las opciones;
   - `PUT /v1/reclutador/empresa/cultura` con `valores` (ids), `valor_nuevo` («Otro», opcional) y `carreras` (ids). Máximo 3 entre `valores` y `valor_nuevo`. Reemplaza lo que hubiera;
   - opcional: `PUT /v1/reclutador/empresa/beneficios` y `PUT /v1/reclutador/empresa/imagen/logo` (o `/portada`).
4. **En revisión.** Si la respuesta del paso 2 trae `empresa.estado_verificacion` = `verificada`, va directo al Panel; si no, a «En revisión». Al verificarla o rechazarla a mano, a cada reclutador le llega una notificación de tipo `sistema`.

**Qué hacer con la respuesta de `mi-dominio`:**

| Respuesta | Qué muestra la app en el paso 2 |
|---|---|
| `empresa_de_mi_dominio` trae una empresa | «Ya hay una empresa con tu dominio: {nombre}». Si dice que sí, `POST /v1/reclutador/registro` **sin** `empresa`: entra como `miembro` |
| `null` y `correo_personal: true` | El formulario de empresa nueva, avisando que con un correo personal la empresa queda en revisión (1–2 días hábiles) |
| `null` y `correo_confirmado: false` | El formulario de empresa nueva, avisando que queda en revisión; si confirma su correo antes de registrarse, puede verificarse sola |
| `null` (correo de empresa confirmado) | El formulario de empresa nueva. Si el sitio web es del mismo dominio que el correo (o el correo es de un subdominio), se verifica sola |

**El perfil de empresa** (`/recruiter/company`): `GET /v1/reclutador/empresa` para verlo (cualquier reclutador de la empresa) y `PATCH /v1/reclutador/empresa` para cambiar sólo los campos que lleguen (sólo el administrador de la empresa). Todas las llamadas de `/v1/reclutador/empresa…` contestan con lo mismo que el `GET`.

## La app del reclutador, pantalla por pantalla

Todo bajo `/v1/reclutador`. Cualquier reclutador de la empresa maneja vacantes y candidatos (R8); el equipo (papeles, quitar a alguien) sólo el administrador.

| Pantalla | Llamadas |
|---|---|
| Al iniciar sesión | `GET /yo` (ver la tabla de arriba) |
| Mi cuenta | `PATCH /yo` (`nombre_completo`, `puesto`) |
| Equipo | `GET /equipo` · `PATCH /equipo/{usuario_id}` (`{"papel": "administrador" \| "miembro"}`) · `DELETE /equipo/{usuario_id}`. Siempre queda al menos un administrador |
| Perfil de empresa | `GET`/`PATCH /empresa`, `PUT /empresa/cultura`, `/empresa/beneficios`, `/empresa/imagen/{logo\|portada}` |
| Panel | `GET /panel`: `resumen` (los números), `invitaciones` (`usadas` / `cupo` del mes), `esperan_mas_de_7_dias`, `entrevistas_semana`, `cierran_pronto` |
| Mis vacantes | `GET /vacantes?estado=` (cada una con `resumen`: interesados, aplicaron, por revisar, visualizaciones, tasa de interés, días restantes, match promedio) |
| Publicar vacante (5 pasos) | `POST /vacantes` (borrador, sólo `titulo` obligatorio) → `PATCH /vacantes/{id}` (pasos 1, 2 y 4) → `PUT /vacantes/{id}/carreras`, `/universidades` (paso 2), `/habilidades` (paso 3), `/responsabilidades`, `/beneficios` (paso 4), `/preguntas`, `/documentos-requeridos` (paso 5) → `POST /vacantes/{id}/publicar` |
| Detalle de vacante | `GET /vacantes/{id}` (los 5 pasos, `resumen`, `ya_aplicaron`, `faltan_para_publicar`) · `POST /vacantes/{id}/pausar`, `/reanudar`, `/cerrar`, `/duplicar` · `DELETE /vacantes/{id}` (sólo borradores) |
| Columnas del Panel de una vacante | `GET /vacantes/{id}/postulaciones?estado=&compatibilidad=&super_like=&orden=match\|reciente` · `GET /vacantes/{id}/sugeridos` (columna «Sugerido») · `POST /vacantes/{id}/invitar` |
| Candidato (modal) | `GET /postulaciones/{id}` (todo: historial con quién, documentos con liga, respuestas con las privadas, notas, entrevistas, oferta) · `POST /postulaciones/{id}/revisada` |
| Revisión de documentos | `PUT /postulaciones/{id}/documentos/{tipo}/revision` (`aprobado`, `requiere_cambios`, `pendiente`) |
| Mover de columna | `POST /postulaciones/{id}/entrevista` · `PATCH /entrevistas/{id}` · `POST /postulaciones/{id}/oferta` · `PATCH`/`DELETE /ofertas/{id}` · `POST /postulaciones/{id}/rechazar` |
| Notas | `GET`/`POST /postulaciones/{id}/notas` · `PATCH`/`DELETE /notas/{id}` |
| Buscar estudiantes | `GET /candidatos?carrera_id=&universidad_id=&habilidad_id=&ciudad_id=&modalidad=&semestre_minimo=&buscar=` · `GET /candidatos/{estudiante_id}?vacante_id=` · `GET /candidatos/{id}/cv` · `PUT`/`DELETE /candidatos/{id}/guardado` · `GET /candidatos/guardados` |

Cosas que hay que saber:

- **Match (versión 11).** Los candidatos de una vacante, la ficha de una postulación y el perfil del candidato con `vacante_id` traen `match` (porcentaje, banda, `elegible`, `faltantes`, `puntaje_habilidades`, `puntaje_preferencias`, `formula`). Alta ≥ 70, media 50–69, baja ≤ 49. Quien no cumple un requisito mínimo sale con 0 % (baja) y `faltantes` dice cuál (`semestre`, `promedio`, `carrera`, `universidad`); sin match (`null`) cuenta como baja en el filtro. En la vacante: `semestre_minimo` y `promedio_minimo` con `semestre_minimo_imprescindible` / `promedio_minimo_imprescindible` (sólo cuentan para el match si son imprescindibles; si no, se muestran), `solo_carreras_preferidas`, `solo_universidades_preferidas` (`POST /vacantes`, `PATCH /vacantes/{id}`; mandar `null` a un booleano da 422) y `nivel_requerido` por habilidad (`basico`, `conoce` = Intermedio, `domina` = Avanzado; Básico si no se manda).
- **Perfil completo sólo después de aplicar:** mientras el estudiante no haya aplicado (a esa vacante si llega `vacante_id`; si no, a ninguna de la empresa), `GET /candidatos/{id}` es la vista previa (`perfil_completo_visible: false`: sin promedio, idiomas, proyectos ni ligas; sí experiencia, habilidades y «Sobre mí») y `GET /candidatos/{id}/cv?vacante_id=` contesta 403 `sin_aplicar`.
- **Publicar, reanudar, invitar, sugeridos, buscar estudiantes y el CV predeterminado piden la empresa verificada** (403 `empresa_en_revision`). Los borradores se pueden hacer antes.
- **Publicar con datos faltantes** contesta 422 `validacion` con **todos** los que faltan en `campos` (`descripcion`, `modalidad`, `tipo`, `ciudad_id`, `fecha_limite`, y desde la versión 11 `sueldo_minimo` y `sueldo_maximo`: el rango es obligatorio, positivo y con máximo ≥ mínimo, aunque `sueldo_visible: false` lo esconda a los estudiantes). `faltan_para_publicar` en `GET /vacantes/{id}` dice lo mismo antes de intentar.
- **Si alguien ya aplicó**, las preguntas y los documentos que pide la vacante ya no se cambian (422). `ya_aplicaron` lo dice.
- **Una vacante cerrada no se reabre:** se duplica (`POST /duplicar` crea un borrador con todo).
- **Invitar** (`{"estudiante_id": "…", "invitacion_vence": "2026-12-07"}`, la fecha es opcional: 7 días): si el estudiante ya mostró interés, no gasta cupo; si no, gasta una de las 10 del mes. La 11.ª da 422.
- **Rechazar** lleva `motivo` (interno, el estudiante nunca lo ve) y `mensaje` (obligatorio, lo ve el estudiante). No se puede rechazar a alguien con oferta pendiente: primero se retira la oferta (`DELETE /ofertas/{id}`, regresa a Entrevista).
- **La oferta** pide números y fechas: `sueldo_mensual` (número), `fecha_inicio` y `responder_antes_de` (fechas `AAAA-MM-DD`), `duracion_meses` (entero). Las pantallas de hoy los piden como texto libre: hay que convertirlos.
- **Notas:** cada quien ve las suyas y las compartidas. Una respuesta (`respuesta_a`) se ve igual que la nota a la que responde. Sólo el autor cambia o borra (403 `solo_el_autor`).

## La app del estudiante, pantalla por pantalla

Todo bajo `/v1/estudiante`.

| Pantalla | Llamadas |
|---|---|
| Registro | `POST /registro` (`nombre_completo`, `es_mayor_de_edad`, `acepto_terminos`) → llamadas del perfil → `POST /registro/terminar` (pide universidad, carrera, semestre y al menos un área; si falta algo, todo en `campos`) |
| Al iniciar sesión | `GET /yo`: 409 `registro_incompleto` → al registro; `registro_terminado_en: null` → a terminarlo; si no, a Inicio |
| Inicio | `GET /inicio`: `resumen` (con `vistas_por_dia`: las vistas al perfil de los últimos 7 días, hora de CDMX, de la más vieja a hoy), `perfil_completo`, `proximas_entrevistas`, `invitaciones`, `ofertas`, `notificaciones_no_leidas` |
| Perfil | `GET /yo` · `PATCH /perfil` · `PUT /perfil/areas-interes`, `/tipos-puesto`, `/modalidades`, `/ciudades-deseadas`, `/habilidades`, `/idiomas`, `/prioridades` · `PUT /perfil/imagen/{foto\|portada}` · `GET`/`POST /experiencias`, `PATCH`/`DELETE /experiencias/{id}` (igual `actividades` y `proyectos`, más `PUT /proyectos/{id}/imagen`) |
| Documentos | `GET /documentos` · `POST /documentos` (multipart: `archivo` y `tipo`) · `PATCH /documentos/{id}` (`{"es_predeterminado": true}`) · `DELETE /documentos/{id}` · `GET /documentos/{id}/liga` |
| Descubrir | `GET /descubrir?modalidad=&tipo=&ciudad_id=&area_interes_id=` · al abrir una tarjeta `POST /vacantes/{id}/vista` · X: `PUT /vacantes/{id}/descartada` · corazón o estrella: `PUT /vacantes/{id}/interes` (`{"super_like": true, "motivo": "…"}`) · «Deshacer»: `DELETE /vacantes/{id}/descartada` o `DELETE /vacantes/{id}/interes` |
| Ficha de vacante | `GET /vacantes/{id}` · `PUT`/`DELETE /vacantes/{id}/guardada` |
| Perfil de empresa | `GET /empresas/{id}` · `PUT`/`DELETE /empresas/{id}/guardada` |
| Guardadas | `GET /guardadas` (`vacantes`, `prioridades`, `prioridades_disponibles`) · `GET /descartadas` (las que tienen X y siguen a la vista) |
| Postulaciones | `GET /postulaciones?estado=` · `GET /postulaciones/{id}` |
| Confirmar aplicación | `GET /postulaciones/{id}/aplicar` (qué le piden y qué documentos tiene) · `POST /postulaciones/{id}/aplicar` |
| Invitación, entrevista, oferta | `POST /postulaciones/{id}/declinar` · `POST /postulaciones/{id}/retirarse` · `POST /postulaciones/{id}/entrevista/agendar` (`{"inicia_en": "2026-12-03T17:00:00-06:00"}`) · `POST /postulaciones/{id}/oferta/aceptar` o `/rechazar` |

Cosas que hay que saber:

- **Match (versión 11).** Descubrir, guardadas, la Ficha y las postulaciones traen `match`: `{porcentaje_match, compatibilidad, elegible, faltantes, puntaje_habilidades, puntaje_preferencias, formula}` (la fórmula está en `docs/erd.md`). `porcentaje_match` y `compatibilidad` también vienen sueltos como antes, pero ahora pueden ser `null` (sin habilidades en la vacante ni preferencias en el perfil no hay match). Una vacante en la que no cumple un requisito mínimo (`elegible: false`) no sale en Descubrir; por enlace, la Ficha la abre con 0 % y `faltantes`. Una vacante cerrada o vencida trae `match: null`. El orden de importancia de sus preferencias: `PUT /perfil/prioridades` con `{"preferencias": ["ciudad", "sueldo", …]}` (`area_interes`, `tipo_puesto`, `modalidad`, `ciudad`, `sueldo`, `disponibilidad`); Reemplaza el orden completo y sólo acepta las que llenó en su perfil (si no, 422 `validacion`); `GET /yo` lo trae en `prioridades` (sólo las que siguen llenas). `PATCH /perfil` con `ignora_sueldo_no_divulgado: true`: en las vacantes con sueldo oculto su preferencia de sueldo no cuenta (si no, cuenta como no cumplida); el reclutador no lo ve. Al aplicar se guarda `match_al_postular` (no cambia después) con la fecha de la fórmula.
- **Descubrir, la Ficha, la X y el interés piden registro terminado** (409 `registro_incompleto`, «Termina tu registro para ver vacantes.»).
- **«Deshacer»** sólo funciona dentro de los 10 segundos siguientes; después da 422 «Ya no se puede deshacer.». El botón de la app puede durar 10 s.
- **Estrella:** máximo 5 en 7 días. La sexta da 422 «Ya usaste tus 5 prioridades de esta semana.». Un corazón se vuelve estrella con otro `PUT /interes` con `super_like: true`.
- **Si ya tiene una postulación** en la vacante (que no esté en `interesado`), `PUT /interes` da 409 `ya_existe` y su estado viene en `campos`.
- **Aplicar** sólo desde `invitado` y antes de que venza la invitación. Lleva `cv_id` (si no, el predeterminado), `documentos` (`{"kardex": 9}`), `respuestas` (`[{"pregunta_id": 21, "si_no": true}]`, con `texto`, `si_no` u `opcion_id` según el tipo) y `nota_empresa`. Si falta algo, 422 con **todo** lo que falta en `campos` (`cv_id`, `documentos.kardex`, `respuestas.21`).
- **Las preguntas privadas** no salen en la Ficha; sí en `GET /postulaciones/{id}/aplicar`, y no son obligatorias.
- El estudiante **nunca** ve notas, `motivo_rechazo` ni quién de la empresa hizo cada cosa; sí ve `mensaje_rechazo`.
- **Las ligas a documentos** duran 10 minutos: pedirlas justo antes de abrir el PDF.

## El camino de una postulación, paso a paso

Una postulación es una sola fila por estudiante y vacante, de principio a fin. La API usa los nombres de la base en `estado` y además trae `etiqueta_reclutador` y `etiqueta_estudiante` para mostrarlas tal cual:

| `estado` | Reclutador | Estudiante |
|---|---|---|
| `interesado` | Mostró interés | Enviada |
| `invitado` | Invitado a aplicar | Invitación |
| `aplico` | Aplicó | En revisión |
| `entrevista` | Entrevista | Entrevista |
| `oferta` | Oferta | Oferta |
| `contratado` | Contratado | Contratado |
| `rechazado` | Rechazado | No seleccionado |
| `declinado` | Declinó | Declinada |
| `retirado` | Se retiró | Retirada |
| `cerrado` | Cerrada | Cerrada |

1. **Interés.** El estudiante da corazón o estrella en Descubrir: `PUT /v1/estudiante/vacantes/{id}/interes` → `interesado`. Con estrella, a los reclutadores les llega `super_like`. (O la empresa invita directo: el paso 2 crea la postulación.)
2. **Invitación.** La empresa: `POST /v1/reclutador/vacantes/{id}/invitar` → `invitado`. Al estudiante le llega `invitacion`.
3. **Aplicar.** El estudiante: `GET` y luego `POST /v1/estudiante/postulaciones/{id}/aplicar` → `aplico`. Sus documentos se copian (si después borra el original, la copia sigue). A los reclutadores les llega `nueva_aplicacion`.
4. **Revisión.** La empresa ve todo en `GET /v1/reclutador/postulaciones/{id}` y revisa documentos (`requiere_cambios` avisa al estudiante con `cambio_de_estado`).
5. **Entrevista.** La empresa manda la liga para agendar: `POST /v1/reclutador/postulaciones/{id}/entrevista` (`{"enlace_agenda": "https://calendly.com/…"}`) → `entrevista`; al estudiante le llega `entrevista_agendada`. El estudiante agenda en esa liga y confirma la hora con `POST /v1/estudiante/postulaciones/{id}/entrevista/agendar`. La empresa también puede poner o cambiar la hora, cancelar o marcarla realizada con `PATCH /v1/reclutador/entrevistas/{id}`.
6. **Oferta.** La empresa: `POST /v1/reclutador/postulaciones/{id}/oferta` → `oferta`; al estudiante le llega `oferta`. Mientras esté pendiente, la puede cambiar (`PATCH /ofertas/{id}`) o retirar (`DELETE /ofertas/{id}`, regresa a `entrevista`).
7. **Respuesta.** El estudiante: `POST /v1/estudiante/postulaciones/{id}/oferta/aceptar` → `contratado` (a los reclutadores: `oferta_aceptada`) o `/rechazar` → `declinado` (a los reclutadores: `sistema`). Si no responde antes de `responder_antes_de`, la tarea automática la vence y la postulación pasa a `declinado` con «La oferta venció.» en el historial.

**Fecha límite (versión 8).** Al pasar `fecha_limite` la vacante sigue `activa`: sólo deja de salir en Descubrir y de recibir interés e invitaciones nuevas (422 `regla_de_negocio` al invitar). Quien ya está en proceso sigue hasta que la empresa la cierre.

**Cerrar con gente en proceso (versión 8).** `GET /v1/reclutador/vacantes/{id}/cierre` dice cuántos siguen, por estado (`en_proceso`). `POST /v1/reclutador/vacantes/{id}/cerrar` con `{"mensaje": "…"}` (obligatorio si hay alguien en Mostró interés, Invitado, Aplicó o Entrevista) los pasa a `cerrado` con `cierre: "vacante"`, cancela sus entrevistas pendientes y les manda `rechazo` con ese mensaje (va en `mensaje_rechazo`). Con alguien en Oferta: 422 `regla_de_negocio`.

**Espera y cierre automático (versión 8).** Cada postulación del tablero (y la del detalle) trae `espera`: `null` si la siguiente jugada es del estudiante (Invitado, Oferta, entrevista por agendar sin aviso o todavía por suceder); si no, `{"dias", "nivel", "cierra_en_dias"}` con `nivel` `null` (menos de 7 días), `atencion` (7+), `urgente` (14+) o `por_cerrar` (21+). A los 30 días la tarea automática la pasa a `cerrado` con `cierre: "sin_respuesta"` y un mensaje amable de Scout; ese cierre no cuenta como respuesta en `tasa_respuesta`. `GET /panel` → `esperan_mas_de_7_dias` trae a todos los que esperan 7+ días (los que más llevan primero) con su `espera` y etiqueta.

Salidas en cualquier momento:

| Desde | Rechazar (empresa) | Declinar (estudiante) | Retirarse (estudiante) |
|---|---|---|---|
| `interesado` | Sí | No | Sí |
| `invitado` | Sí | Sí | No (se declina) |
| `aplico` | Sí | No | Sí |
| `entrevista` | Sí | No | Sí |
| `oferta` | No (primero se retira la oferta) | Con `oferta/rechazar` | No (se rechaza la oferta) |

Cualquier cambio que no se permite da 422 `regla_de_negocio` con un mensaje propio:

- si se salta un paso hacia adelante: «Esta postulación todavía no puede pasar a Oferta: primero tiene que pasar por Entrevista.»;
- si se quiere rechazar con una oferta pendiente: «No se puede rechazar a alguien con una oferta pendiente: primero retira la oferta.»;
- lo demás (regresar, o desde un estado final): «Esta postulación ya no se puede mover a Oferta.».

## Notificaciones

`GET /v1/notificaciones?solo_no_leidas=` (por páginas) · `GET /v1/notificaciones/no-leidas` (`{"no_leidas": 3}`) · `POST /v1/notificaciones/{id}/leida` · `POST /v1/notificaciones/leer-todas`. Cada quien sólo ve las suyas. Los ids que traen (`vacante_id`, `postulacion_id`, `entrevista_id`) dicen a qué pantalla llevar.

| `tipo` | A quién | Cuándo |
|---|---|---|
| `invitacion` | Estudiante | La empresa lo invita |
| `entrevista_agendada` | Estudiante | Le mandan la liga para agendar, o se agenda la hora |
| `oferta` | Estudiante | Le hacen una oferta (o se la cambian) |
| `rechazo` | Estudiante | Lo rechazan (con el mensaje que escribió la empresa, obligatorio), la empresa cierra la vacante con él en proceso, o se cierra sola a los 30 días sin respuesta |
| `cambio_de_estado` | Estudiante | Le piden cambios en un documento |
| `vistas_al_perfil` | Estudiante | Lunes 9:00, si alguna empresa vio su perfil la semana pasada |
| `super_like` | Reclutadores | Un estudiante da estrella |
| `nuevos_interesados` | Reclutadores | Diario 9:00: corazones nuevos de ayer, por vacante |
| `nueva_aplicacion` | Reclutadores | Un estudiante aplica |
| `oferta_aceptada` | Reclutadores | Aceptan su oferta |
| `entrevista_hoy` | Reclutadores | Diario 8:00: cada entrevista de hoy |
| `cierra_pronto` | Reclutadores | Diario 9:00: vacantes cuya fecha límite (dejar de recibir aplicaciones) es en 3 días |
| `candidatos_en_espera` | Reclutadores | Lunes 9:00: un solo resumen con quienes esperan 7+ días, por vacante, con urgentes y por cerrarse |
| `recordatorio_borrador` | Quien creó el borrador | 3 días sin publicarlo (una vez) |
| `sistema` | Reclutadores | Declinan una invitación u oferta, se retiran, o se verifica o rechaza la empresa |

«Reclutadores» = todos los de la empresa.

## Catálogos

`GET /v1/catalogos/ciudades`, `carreras`, `universidades` (por páginas, con `buscar`), `areas-interes`, `idiomas`, `valores` (sin páginas) y `habilidades?tipo=tecnica|blanda&buscar=` (por páginas). Sirven con sesión aunque no se haya terminado el registro.

«Otro»: `POST /v1/catalogos/habilidades` (`{"nombre": "Polars", "tipo": "tecnica"}`) y `POST /v1/catalogos/valores` (`{"nombre": "Bienestar"}`, sólo reclutadores). Se crean sin aprobar: sólo los ve quien los propuso (y su empresa, en valores) hasta que un administrador de Scout los apruebe. Si ya existe aprobado, contesta 200 con ese. Una habilidad en revisión que propuso otra persona también contesta 200 con esa y se puede usar (versión 8: así la vacante que la pide y el estudiante que la tiene hacen match); un valor en revisión de otra empresa sigue dando 409.

**Versión 9 (unir catálogos con IA) — proponer una habilidad puede regresar una que ya existía: usa siempre el `id` que regresa.** Antes de crear la propuesta, lo escrito se normaliza (minúsculas, sin acentos ni espacios de más; `+`, `#` y `.` cuentan: C, C++ y C# son distintas) y se busca en los nombres del catálogo y en las escrituras que ya se unieron, sin importar si es técnica o blanda: «comunicacion» regresa Comunicación y, una vez que la IA unió «Eccel» con Excel, proponer «Eccel» regresa **200** con Excel sin crear nada. Si no aparece, se crea como antes (**201**) y la respuesta trae además `parecidas`: hasta 3 habilidades aprobadas con letras parecidas, para mostrar «¿Quisiste decir Excel?» (`[]` cuando no hay; también `[]` en los 200). Las parecidas nunca se unen solas.

```json
{"id": 140, "nombre": "Exel avanzado", "tipo": "tecnica", "aprobada": false,
 "parecidas": [{"id": 3, "nombre": "Excel", "tipo": "tecnica", "aprobada": true}]}
```

`GET /v1/catalogos/habilidades?buscar=` también busca en esas escrituras: `buscar=eccel` trae Excel.

Cada hora (con `TAREAS_AUTOMATICAS=true`), una IA (Claude Haiku 5.5) revisa las propuestas nuevas y las carreras que no ha visto, y une las que son lo mismo escrito distinto (errores, mayúsculas, acentos, siglas, traducciones, con o sin marca): lo de B pasa a A sin repetidos (gana el nivel más alto y el peso más fuerte) y el match lo cuenta solo. En duda no une; lo parecido no se une (Pandas no es Python, Java no es JavaScript). Lo que decide que es nuevo sigue esperando al administrador.

## Administrador de Scout

`GET /v1/admin/empresas?estado=` · `POST /v1/admin/empresas/{id}/verificar` o `/rechazar` (rechazar le quita el dominio a la empresa, para que no bloquee a la real) · `GET /v1/admin/propuestas` · `POST /v1/admin/propuestas/{valores|habilidades}/{id}/{aprobar|rechazar}` (rechazar la quita de quien la usaba y la borra).

Versión 8: `GET /v1/admin/yo` (200 si eres administrador de Scout, si no 403; lo usa `/admin` en la web). Al aprobar se puede corregir el nombre con `{"nombre": "…"}` (422 `validacion` en `nombre` si ya existe otra igual). `POST /v1/admin/propuestas/habilidades/{id}/fusionar` con `{"con": <habilidad aprobada>}` pasa a estudiantes y vacantes a la aprobada (sin duplicarla) y borra la propuesta; `movidos` dice a cuántos se les cambió (404 si alguna no existe o `con` no está aprobada; 422 si la propuesta ya está aprobada).

Versión 9 (la IA que une catálogos):

- `GET /v1/admin/ia/costos?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (por omisión, los últimos 30 días; máximo 92): una fila por día, con la fecha de la Ciudad de México (una llamada a las 23:30 cuenta para ese día), con `llamadas`, `tokens_entrada`, `tokens_salida`, `tokens_cache_lectura`, `tokens_cache_escritura`, `costo_usd`, `terminos_revisados`, `uniones` y `errores`; los días sin llamadas salen en cero. Trae `total` del periodo. 422 `validacion` si `desde` > `hasta` o son más de 92 días.
- `GET /v1/admin/ia/uniones` (por páginas, la más nueva primero): `catalogo`, `b_id`/`b_nombre` (la que desapareció), `a_id`/`a_nombre` (la que quedó), `capa` (`al_proponer`, `ia` o `revision_inicial`), `unida_en`, `deshecha_en`, `uso_ia_id`.
- `POST /v1/admin/ia/uniones/{id}/deshacer`: vuelve a crear B con su mismo número, nombre y estado, le regresa lo que se movió y borra su equivalencia; la IA no la vuelve a unir sola. 404 si no existe; 422 `regla_de_negocio` (con el motivo) si ya se deshizo, se resolvió al proponer o algo cambió desde entonces.
- Fusionar a mano ahora también guarda la equivalencia: la próxima vez esa escritura se resuelve sola. Rechazar una propuesta borra también sus equivalencias.
- En la terminal: `python -m scripts.costos_ia --dias 7` (la misma tabla de costos), `python -m scripts.unir_catalogos --todo --solo-ver` (revisión de todo el catálogo, sin cambiar nada) y `python -m scripts.prueba_ia` (prueba de calidad con la IA de verdad; no toca la base).

## Errores

Todos los errores, sin excepción (también el 401, 403, 404, 405, 413, 422 y 500), tienen este formato:

```json
{
  "error": {
    "tipo": "regla_de_negocio",
    "mensaje": "Una empresa puede elegir hasta 3 valores.",
    "campos": [{ "campo": "valores", "mensaje": "Elige máximo 3." }],
    "peticion": "c1f2a9…"
  }
}
```

- `tipo` es una palabra fija. **La app decide qué hacer con `tipo`**, nunca con el texto.
- `mensaje` está listo para mostrarse al usuario.
- `campos` sólo aparece en los errores de validación; cada uno va junto a su campo del formulario.

| Estado | `tipo` | Qué significa | Qué debería hacer la app |
|---|---|---|---|
| 401 | `sin_sesion` | No hay comprobante, está mal formado o su firma no es válida | Mandar a iniciar sesión |
| 401 | `sesion_caducada` | El comprobante caducó | Renovar la sesión con Supabase y repetir; si no se puede, iniciar sesión |
| 403 | `solo_reclutadores` | La llamada es de la app del reclutador y quien llama no lo es | Mostrar el mensaje; no reintentar |
| 403 | `solo_estudiantes` | La llamada es de la app del estudiante y quien llama no lo es | Mostrar el mensaje; no reintentar |
| 403 | `solo_administrador` | Sólo el administrador de la empresa puede hacerlo | Mostrar el mensaje o esconder la opción |
| 403 | `empresa_en_revision` | La empresa todavía no está verificada | Mandar a «En revisión» |
| 403 | `solo_administradores_de_scout` | La llamada es de `/v1/admin/...` y quien llama no es administrador de Scout | Mostrar el mensaje; no reintentar |
| 403 | `solo_el_autor` | Quiere cambiar o borrar la nota de otro del equipo | Esconder la opción en notas ajenas |
| 404 | `no_encontrado` | No existe, **o no es tuyo** (la respuesta es la misma a propósito) o la ruta no existe | Mostrar «no encontrado» |
| 405 | `metodo_no_permitido` | La ruta no acepta ese método | Es un error del frontend |
| 409 | `registro_incompleto` | Tiene cuenta de Supabase pero no terminó su registro (en el estudiante, también si no ha terminado el registro y pide Descubrir, la Ficha o dar interés) | Mandar al registro |
| 409 | `ya_registrado` | Ya tiene registro y manda otra vez `POST /v1/reclutador/registro` o `POST /v1/estudiante/registro` | Llamar su `GET /yo` y mandarlo a donde diga |
| 409 | `empresa_ya_registrada` | Quiere registrar una empresa nueva, pero el dominio de su correo ya es de otra (el mensaje trae su nombre) | Ofrecer unirse a esa empresa (registro sin `empresa`) |
| 409 | `ya_existe` | Algo repetido (p. ej. «Ya tienes una postulación en esta vacante (Invitación).»; en ese caso `campos` trae el `estado`) | Mostrar el mensaje |
| 409 | `intenta_de_nuevo` | Dos cambios chocaron al mismo tiempo | Repetir la llamada una vez |
| 413 | `peticion_muy_grande` | La petición pesa más de 6 MB | Mostrar el mensaje |
| 422 | `validacion` | Los datos no pasaron la revisión; ver `campos` | Marcar cada campo con su mensaje |
| 422 | `regla_de_negocio` | Una regla de Scout no lo permite (máximo 3 valores, 5 prioridades por semana, 10 invitaciones al mes, «Esta postulación ya no se puede mover a Oferta.», «Ya no se puede deshacer.») | Mostrar el mensaje |
| 422 | `dato_invalido` | La base rechazó un valor (fuera de rango, falta un dato, valor no permitido) | Mostrar el mensaje |
| 422 | `referencia_invalida` | Se mandó el id de algo que no existe (o que todavía se usa) | Recargar los catálogos y volver a intentar |
| 422 | `archivo_invalido` | El archivo no es del tipo pedido o pesa más de 5 MB | Mostrar el mensaje |
| 500 | `error_interno` | Falla nuestra | Mostrar el mensaje y el número de petición |
| 503 | `tiempo_agotado` | La consulta tardó demasiado | Ofrecer reintentar |
| 503 | `base_no_disponible` | No hay conexión con la base | Ofrecer reintentar más tarde |
| 503 | `servicio_no_disponible` | No se pudo revisar la sesión con Supabase | Ofrecer reintentar más tarde |
| 503 | `almacenamiento_no_disponible` | No se pudo usar Supabase Storage | Ofrecer reintentar más tarde |
| 503 | `version_distinta` | Sólo en `/health/listo`: la base no tiene la última migración | Avisar a Juan Pablo |

## Listas por páginas

Las llamadas que devuelven listas aceptan:

- `limite`: cuántos elementos (20 por omisión, máximo 100).
- `despues`: la marca `siguiente` de la página anterior.

Y contestan:

```json
{ "elementos": [ ... ], "siguiente": "WyIyMDI2LTExLTI2…" }
```

- Para la siguiente página, mandar `?despues=<siguiente>`. En la última página, `siguiente` vale `null`.
- Descubrir, sugeridos y los candidatos de una vacante por match usan una marca por match: sirve igual (se manda tal cual), pero sólo en la misma lista y con el mismo `orden`.
- La marca guarda dónde quedó la última fila, no «sáltate N filas»: si entran filas nuevas mientras se pasa de página, no se repite ni se brinca ninguna.
- La marca no se arma ni se cambia en el frontend: se manda tal cual. Si llega alterada, la respuesta es 422.

## La página automática: `/docs`

En `http://localhost:8000/docs` están todas las llamadas, cada una con su descripción en español, lo que recibe, un ejemplo de respuesta y los errores que puede dar. Ahí mismo se pueden probar (botón «Authorize» para pegar el comprobante).

Otras dos direcciones, sin `/v1`:

- `GET /health`: ¿está prendido el backend? No toca la base.
- `GET /health/listo`: ¿hay base y tiene la última migración? Contesta `{"base": "ok", "version": "0004_lo_que_pide_el_backend_completo"}` o 503.

## Permisos (regla para todas las llamadas)

El backend entra a la base con el usuario dueño de las tablas, así que la seguridad por filas de Supabase **no lo frena**. **El backend es lo único que impide que alguien vea o cambie lo ajeno.** Por eso:

1. **El rol nunca sale del comprobante.** El usuario puede cambiar su `user_metadata`. El rol sale de `usuario.rol` en la base.
2. Cada llamada pide la pieza de permiso que necesita (`backend/app/permisos.py`):

   | Pieza | Quién pasa |
   |---|---|
   | `usuario_registrado` | Cualquiera que ya terminó su registro |
   | `reclutador_actual` | Un reclutador con su empresa |
   | `reclutador_administrador` | El administrador de su empresa (`reclutador.papel`) |
   | `empresa_verificada` | Un reclutador de una empresa ya verificada |
   | `estudiante_actual` | Un estudiante con su perfil |
   | `administrador_de_scout` | Un administrador de Scout (`usuario.rol = 'administrador'`); no es lo mismo que el administrador de una empresa |
   | `estudiante_con_registro_terminado` | Un estudiante que ya terminó su registro (Descubrir, Ficha, interés) |
   | `vacante_de_mi_empresa`, `postulacion_de_mi_empresa`, `entrevista_de_mi_empresa`, `oferta_de_mi_empresa`, `nota_de_mi_empresa`, `estudiante_para_mi_empresa` | Lo que es de su empresa (o, en notas, lo que puede ver; en estudiantes, quien tiene una postulación con la empresa o el perfil visible) |
3. **Toda consulta del reclutador filtra por su `empresa_id` dentro del SQL**, no después en Python. **Toda consulta del estudiante filtra por su id** dentro del SQL.
4. Si algo no existe **o es de otra empresa (o de otro estudiante)**, la respuesta es exactamente la misma: 404 `no_encontrado`. Así nadie puede adivinar qué existe.
   `backend/tests/test_seguridad_rutas.py` recorre todas las rutas de la app: sin comprobante, 401; con el rol equivocado, 403; con ids ajenos, 404. Si alguien agrega una ruta sin permisos, falla.
5. Las rutas no escriben SQL: lo llaman de `backend/app/consultas/`. El SQL va escrito a mano y siempre con parámetros; nunca se arma texto de SQL con lo que manda el usuario.
