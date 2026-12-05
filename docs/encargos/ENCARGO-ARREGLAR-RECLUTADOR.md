# Encargo — Arreglar las fallas de la app del reclutador

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 5-dic-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `reclutador`, nueva, creada desde el `main` más reciente. No se une nada a `main` ni se abre solicitud de unión.

## Qué es

Las pruebas del 3 y 4 de diciembre y la revisión de David encontraron **34 fallas en la app del reclutador** (`frontend/`). La lista completa, con su número, está al final de este encargo («Las 34 fallas»). Es la misma numeración del documento «Scout - Fallas de la app del reclutador» que tiene Juan Pablo.

Este encargo las arregla todas. Al terminar, el reclutador hace todo su trabajo **con datos reales**, de principio a fin:

- registrarse y editar su empresa;
- crear, guardar, publicar y administrar vacantes;
- ver a sus candidatos y moverlos por todo el camino de una postulación;
- recibir sus notificaciones.

**Nada de la app del reclutador vuelve a mostrar datos de muestra.**

Juan Pablo arregla la app del reclutador y David la del estudiante (`student/`), al mismo tiempo. Por eso **no se toca `student/`**.

Antes de empezar, leer:

- `docs/api.md`: todas las llamadas del backend, en el orden de las pantallas;
- `docs/encargos/INFORME-PROBAR-SCOUT.md`: cómo se encontró cada falla, con sus capturas en `C:\Scout\pruebas\capturas\`;
- `docs/encargos/INFORME-BACKEND-COMPLETO.md`, sobre todo «Lo que David tiene que saber para conectar sus pantallas»: son las reglas para conectar el reclutador.

## Cómo trabajar para no detenerse

Juan Pablo pidió que este encargo **termine completo sin pararse a preguntar.** Por eso:

1. **Las decisiones ya están tomadas** en la parte «Decisiones». Si aparece algo no previsto, se elige lo más conservador: lo que menos deja ver o cambiar a quien no le toca, lo que no borra datos y lo que no inventa información. Se anota en el informe y se sigue.
2. **Supabase:** Juan Pablo autorizó, sin preguntar:
   - crear usuarios de prueba, empresas, vacantes, documentos y lo que haga falta para comprobar los arreglos, **sólo con correos de `@prueba-scout.mx` y `@revision-scout.mx`**, como en `scripts/prueba_supabase.py`;
   - borrarlos al final, con todo lo que crearon, y comprobar que no quedó nada.

   No se borra ni se cambia ningún dato que no haya creado este encargo. **No se cambia ningún ajuste de Supabase.**
3. **Si falta una llave,** se salta sólo lo que la necesita, se anota y se sigue. Nunca se piden ni se muestran llaves.
4. **Se trabaja por etapas** (parte «Etapas»). Al terminar cada una:
   - `npm run lint` y `npm run build` del frontend pasan sin errores;
   - las pruebas del backend pasan todas (hoy son 259), las de antes y las nuevas;
   - lo arreglado en la etapa se comprobó en el navegador con usuarios de prueba (ver «Cómo se comprueba»);
   - se hace commit y `git push` a `reclutador`;
   - se actualiza `docs/encargos/AVANCE-RECLUTADOR.md`.
5. **`AVANCE-RECLUTADOR.md`** dice qué etapas están hechas, en qué commit, qué falla quedó arreglada y cuál no, y qué se decidió sobre la marcha. Si la sesión se corta o se llena la memoria de la conversación, **lo primero es leer ese archivo y seguir desde donde quedó**, sin rehacer lo hecho.
6. **Si algo que ya funcionaba se rompe,** se arregla antes de seguir. Nunca se borra ni se debilita una prueba para que pase.
7. **Sólo se detiene** si para seguir habría que hacer algo de «Lo que no se hace». En ese caso, se salta esa parte, se anota y se sigue. Avisarle a Juan Pablo es lo último que se hace.

## Decisiones

Ya están tomadas y no se vuelven a discutir.

| # | Tema | Queda así |
|---|---|---|
| D1 | Datos de muestra | La app del reclutador **no usa** `mock-data.ts` ni ningún dato inventado. Si no hay datos, se muestra la pantalla vacía con un texto claro («Todavía no tienes vacantes», etc.). Si al final `mock-data.ts` ya no lo usa nadie, se borra. |
| D2 | Sin sesión | Toda pantalla bajo `/recruiter` pide sesión. Sin sesión, manda a iniciar sesión y, al entrar, regresa a donde iba. Con sesión pero sin registro de empresa terminado, manda al paso del registro donde se quedó (falla 20). Un estudiante ve «Esta sección es sólo para reclutadores», como hoy. |
| D3 | Lo que viene del backend | Cada pantalla muestra lo que contesta el backend: estados, etiquetas, fechas, números y mensajes de error. **Nada se calcula ni se inventa en la pantalla** si el backend ya lo da (por ejemplo, la etiqueta del estado de una postulación y los números del Panel). |
| D4 | Mensajes de error | Si el backend contesta con un error, la pantalla muestra **su mensaje tal cual** (ya viene en español y claro), y si trae `campos`, marca cada campo que falta. Nunca un mensaje técnico, en inglés o con nombres internos. |
| D5 | Google y Microsoft | Hoy no están activados en Supabase y activarlos pide llaves de Google y Microsoft que no tenemos. Los botones sólo aparecen si su proveedor está en la variable `NEXT_PUBLIC_PROVEEDORES` (por ejemplo `google,azure`). Si no está, no aparece. Se anota en `.env.example` y en el informe. Por ahora, sólo correo y contraseña. |
| D6 | Cambiar contraseña | En Mi cuenta: primero se comprueba la contraseña actual (iniciando sesión con ella) y sólo entonces se cambia en Supabase. Si la actual está mal: «La contraseña actual no es correcta.». Si la cuenta entró con Google o Microsoft, la sección no aparece. |
| D7 | Olvidé mi contraseña | Manda el enlace de Supabase y lleva a una pantalla nueva para escribir la contraseña nueva. Si Supabase no acepta la dirección de regreso, se anota la dirección exacta como pendiente para que Juan Pablo la agregue en Supabase, sin cambiar el ajuste. **El correo de Supabase sólo manda unos cuantos mensajes por hora:** se prueba con un solo correo. |
| D8 | Invitar al equipo | El backend no tiene invitaciones: un compañero se une registrándose con un correo del dominio de la empresa. El botón «Invitar» se cambia por ese texto, con el dominio de la empresa. El equipo se lee de `GET /v1/reclutador/equipo`: cambiar el papel y quitar a alguien sólo lo ve el administrador, con las reglas del backend (siempre queda un administrador). |
| D9 | Vacantes: guardar y publicar | La vacante se crea **una sola vez**, como borrador, en cuanto se guarda por primera vez. Desde ahí todo es sobre ese mismo borrador (`PATCH` y los `PUT` de sus listas). «Guardar borrador» la deja en Mis vacantes. «Publicar» publica ese borrador. Reintentar nunca crea otra (falla 16). |
| D10 | Catálogos | Ciudad, carreras, universidades, habilidades y área de interés se eligen de **listas desplegables con buscador**, con los catálogos del backend. Nunca se adivina «la primera parecida». Si no encuentra algo, lo dice. |
| D11 | Vacantes: lo que falta | El formulario manda el área de interés, y cada pregunta dice si es **privada** y si es **obligatoria**. |
| D12 | Nivel de cada habilidad (mejora de David) | Si la base ya guarda el nivel de las habilidades de una vacante («domina» o «conoce»), el formulario lo pide. Si no lo guarda, **no se hace** (hace falta cambiar la base) y queda para la plática de Juan Pablo y David. |
| D13 | Universidad nueva (mejora de David) | La lista desplegable de universidades sí se hace (D10). Agregar una universidad que no está sólo se hace si el backend ya lo permite; si hace falta cambiar la base, queda para la plática. |
| D14 | Habilidades compartidas (mejora de David) | **No se toca.** Va con el algoritmo de match y la idea de ordenar habilidades con inteligencia artificial, que Juan Pablo y David ven juntos. |
| D15 | Tablero de candidatos | Las columnas son los estados del backend y sus títulos son `etiqueta_reclutador`. Mover una tarjeta llama a la llamada de ese paso (invitar, entrevista, oferta, rechazar…), con su ventana para pedir lo que falte. Si el backend no lo permite, se muestra su mensaje. Se quitan las columnas inventadas (`sugerido`, etc.): los sugeridos van en su propia lista. |
| D16 | Oferta y rechazo | Oferta: sueldo como número y fechas con calendario (`AAAA-MM-DD`). Rechazo: dos campos, **motivo** (interno, sólo lo ve la empresa) y **mensaje** (lo ve el estudiante), y se dice cuál es cuál. |
| D17 | Documentos del candidato | Se muestran los que el backend dice que se mandaron, con sus nombres de la base («CV», «Carta de motivación»…). «Ver» y «Descargar» abren el PDF real con la liga temporal, pedida justo antes de abrir (dura 10 minutos). Nada se arma en la pantalla (falla 18). |
| D18 | Fechas | Siempre en hora de México (`America/Mexico_City`), nunca en hora universal (falla 33). |
| D19 | Notificaciones | La campanita muestra el número de `GET /v1/notificaciones/no-leidas` y se actualiza al abrir cada pantalla y cada minuto. Cada notificación lleva a su pantalla por su `tipo` y sus ids. «Marcar como leída» y «Leer todas» llaman al backend. |
| D20 | Pantalla de éxito | Sólo se llega desde publicar, con el id de la vacante. Muestra los datos de esa vacante y ningún número inventado. Si se abre directo sin id, manda a Mis vacantes. |
| D21 | Celular | Todas las pantallas del reclutador se ven bien a 390 px de ancho, empezando por iniciar sesión (falla 17). |
| D22 | Backend | Se puede cambiar el backend para arreglar las fallas de este encargo (por ejemplo, la 29), con la misma forma de siempre y con sus pruebas. **No se cambia la base de datos.** Si un arreglo pide cambiar la base, no se hace y se anota. Si cambia una llamada, se actualiza `docs/api.md`. |

## Etapas

Van en este orden. Cada una termina como dice el punto 4 de «Cómo trabajar».

0. **Ubicarse.**
   - `git fetch`; crear `reclutador` desde `origin/main`. Anotar en `AVANCE` el commit de partida.
   - Revisar que siga `main` como se probó (o qué cambió desde `9856038`): si David ya arregló algo de esta lista en `main`, se anota y no se rehace.
   - Leer el código de `frontend/` y hacer en `AVANCE` la lista de cada pantalla del reclutador: qué llamadas hace hoy y qué partes usan datos de muestra.
1. **Que compile y no vuelva a pasar** (falla 1).
   - Arreglar el error de `session.ts`: lo que usa la sesión del navegador no puede quedar dentro de algo que se arma en el servidor.
   - Agregar al flujo de GitHub (`.github/`) un paso que corra `npm ci`, `npm run lint` y `npm run build` del frontend en cada `push`, para que la falla no vuelva a entrar sin que nadie se dé cuenta.
   - `docker compose up --build` levanta todo.
2. **Sesión y cuenta** (fallas 5, 6, 7, 11, 14, 15, 17, 20, 23, 32).
   - Sesión según D2; la página principal lleva al Panel si ya hay sesión (32).
   - Google y Microsoft según D5; contraseña según D6; olvidé mi contraseña según D7.
   - «Confirma tu correo» se marca hecho si Supabase dice que el correo ya está confirmado (15).
   - Mi cuenta y equipo, con datos reales y D8 (11).
   - Iniciar sesión bien a 390 px (17).
   - «¿Eres estudiante? Descarga la app»: lleva a una página sencilla que explica que la app del estudiante todavía no está en las tiendas, o se quita el enlace; lo que sea más simple (23).
3. **Registro y perfil de empresa** (fallas 8, 12, 13, 19, 24, 25, 31, 34).
   - Las fotos y documentos que se suben en el registro se guardan de verdad en el backend (8); si no hay llamada del backend para algo que pide la pantalla, se anota y se quita de la pantalla.
   - El registro no se salta los pasos 3 y 4 al recargar o volver a entrar (ya cubierto por D2, se comprueba aquí).
   - Editar el perfil de empresa guarda en el backend y se ve en otro navegador (12).
   - Número de estudiantes que guardaron la empresa, del backend (13). Para comprobarlo, un estudiante de prueba guarda la empresa llamando al backend.
   - Empresa en revisión: aviso claro y visible en Panel, Mis vacantes y al publicar, que diga que no puede publicar hasta que la verifiquen (19).
   - Textos y diseño: 24, 25, 31, 34.
4. **Vacantes** (fallas 3, 9, 10, 16, 21, 22, 26, 33, y D9 a D13).
   - Guardar borrador, seguir un borrador, editar una publicada (con las reglas del backend), publicar, pausar, reanudar, cerrar, duplicar y borrar un borrador, todo contra el backend.
   - Editar abre cualquier vacante real de la empresa, sin 404.
   - Detalle y Mis vacantes con los datos reales de cada vacante: ciudad, modalidad, tipo, fecha límite y estado (9).
   - Panel separado por estado: publicadas, pausadas, borradores y cerradas, con los números del backend (10).
   - Publicar con datos faltantes marca **todos** los campos que dice el backend (26).
   - Vista previa de cada paso: en «Preguntas» muestra las preguntas (22).
   - Pantalla de éxito según D20 (21). Fechas según D18 (33).
5. **Candidatos y tablero** (fallas 2, 18, 29, y D15 a D17).
   - Detalle de vacante y Candidatos con las postulaciones reales: filtros, orden por match o reciente, super likes.
   - Tablero según D15, con todo el camino: interesado → invitar → aplicó → revisión de documentos → entrevista (liga para agendar) → oferta → contratado; rechazar desde donde se pueda, retirar una oferta.
   - Perfil del candidato con sus datos reales, su CV (D17), sus respuestas y su historial.
   - Notas: compartidas con el equipo o privadas, y responder.
   - Sugeridos, buscar estudiantes y candidatos guardados, cada uno en su lista.
   - Backend (29): mensaje propio para «primero tiene que pasar por Entrevista» y «primero retira la oferta», con sus pruebas.
6. **Notificaciones** (falla 4, D19).
7. **Lo que queda** (fallas 27, 28, 30).
   - Consola del navegador sin errores ni avisos en todas las pantallas del reclutador (27).
   - Página no encontrada en español, con un botón para regresar (28).
   - Logo sin encimarse (30).
8. **Comprobación completa.**
   - Recorrer **todas** las pantallas del reclutador con los usuarios de prueba, en computadora (1440 px) y en celular (390 px), con la consola abierta.
   - Hacer de punta a punta el camino de la parte «Cómo se comprueba».
   - Revisar en el código que ninguna pantalla del reclutador importe datos de muestra (D1).
   - Borrar todo lo de prueba y comprobar que quedaron 0 usuarios, empresas, filas y archivos de los dos dominios.
9. **Informe y aviso.**

## Cómo se comprueba

- Igual que en las pruebas del 3 y 4 de diciembre: backend en Docker, frontend corriendo, navegador automático (Playwright) instalado en `C:\Scout\pruebas\`, **no en el repositorio**. Se pueden reusar los guiones de `C:\Scout\pruebas\recorridos\`.
- Usuarios de prueba:
  - reclutadora A de `@prueba-scout.mx`, que se verifica sola por dominio;
  - reclutador B del mismo dominio, que se une a la empresa;
  - reclutadora C de `@revision-scout.mx`, que queda en revisión;
  - dos estudiantes de `@prueba-scout.mx`.

  Se crean por la interfaz de administración de Supabase con el correo ya confirmado. Lo que hacen los estudiantes (interés, aplicar, aceptar la oferta) se hace **llamando al backend**, porque su app no es parte de este encargo.
- **Camino de punta a punta, todo en las pantallas del reclutador:**
  1. A registra la empresa y la edita; B se une; C queda en revisión y ve el aviso.
  2. A guarda un borrador, sale y lo sigue; lo publica; lo pausa, lo reanuda y lo duplica.
  3. El estudiante 1 muestra interés y la campanita de A sube.
  4. A ve al estudiante 1 en el detalle y en el tablero, lo invita, y el estudiante aplica con su CV.
  5. A abre el CV real, deja una nota compartida y otra privada (B sólo ve la compartida), manda la liga de entrevista, hace la oferta y el estudiante la acepta: contratado.
  6. El estudiante 2 aplica y A lo rechaza con motivo y mensaje.
  7. A intenta un movimiento que no se permite y ve el mensaje propio.
  8. A cierra la vacante.

  En cada paso, la notificación llega a quien debe.
- Al final, borrar todo lo de prueba (puede ampliarse la limpieza de `prueba_supabase.py`, en `C:\Scout\pruebas\`).

## Informe final

En `docs/encargos/INFORME-ARREGLAR-RECLUTADOR.md`, con el formato de los anteriores:

- el commit de `main` de partida y los commits de cada etapa;
- **una tabla con las 34 fallas:** número, qué se hizo y si quedó arreglada, a medias o pendiente (con su motivo);
- qué pasó con las mejoras de David (D12, D13, D14);
- las pruebas del backend (cuántas y que pasan), lint y build;
- el resultado del camino de punta a punta y de la limpieza;
- lo que se decidió sobre la marcha;
- lo que quedó pendiente, sobre todo lo que necesita a Juan Pablo (ajustes de Supabase, llaves) o la plática con David;
- **una lista corta de lo que David tiene que saber:** archivos compartidos que cambiaron (`docker-compose.yml`, `.github/`, `docs/api.md`) y llamadas nuevas o cambiadas del backend.

Avisarle a Juan Pablo en pocas líneas: cuántas fallas quedaron arregladas y cuáles no.

## Lo que no se hace

- No tocar `student/` (la app del estudiante es de David) ni la rama de David.
- No unir a `main`, no abrir solicitud de unión, no usar `git push --force`.
- No cambiar la base de datos ni correr migraciones. No cambiar ajustes de Supabase.
- No borrar ni cambiar en Supabase datos que no haya creado este encargo.
- No decidir nada del algoritmo de match, de los niveles de match ni de cómo se ordenan las habilidades: eso lo ven Juan Pablo y David juntos.
- No subir `.env` ni llaves, no mostrarlas y no pedirlas en el chat.
- No entrar con cuentas reales de nadie.
- No debilitar ni borrar pruebas para que pasen.
- No publicar nada en ningún servicio.

## Terminado quiere decir

- [ ] Las 34 fallas están arregladas, o la que no, está anotada con su motivo.
- [ ] Ninguna pantalla del reclutador usa datos de muestra.
- [ ] `npm run lint` y `npm run build` pasan, también en GitHub, y `docker compose up --build` levanta todo.
- [ ] Todas las pruebas del backend pasan, en la computadora y en GitHub.
- [ ] El camino de punta a punta funcionó en las pantallas, en computadora y en celular.
- [ ] En Supabase no quedó nada de los dominios de prueba.
- [ ] La rama `reclutador` está en GitHub, el informe está en `docs/encargos/` y Juan Pablo recibió el aviso.

## Las 34 fallas

Mismos números que el documento «Scout - Fallas de la app del reclutador». «Pruebas» = pruebas del 3 y 4-dic; «David» = su revisión.

### Bloquean

1. **La app no compila.** `npm run build` y `docker compose up --build` fallan por `session.ts` (usado por `company-profile.ts` ← `vacancy-form.ts` ← `vacancies/new/page.tsx`). En desarrollo, Publicar y Editar vacante dan 500 y luego todo. (Pruebas)
2. **No puede ver ni mover candidatos.** Mis vacantes dice «1 interesados» y el detalle «0 postulaciones»; Panel y Candidatos vacíos; la página nunca pide `/vacantes/{id}/postulaciones`. No hay invitar, entrevista, oferta, rechazar, notas, documentos, sugeridos ni buscar estudiantes. (Los dos)
3. **No se puede guardar ni administrar una vacante.** «Guardar borrador» no la deja en Mis vacantes; Editar da 404 con una vacante real (sólo conoce las de muestra) y guarda sólo en el navegador; no hay pausar, reanudar, cerrar, duplicar ni borrar. (Los dos)
4. **Las notificaciones no llegan.** La campanita siempre vacía; el backend sí las crea. (Pruebas)
5. **Google y Microsoft muestran un error técnico:** «Unsupported provider: provider is not enabled». (Pruebas)
6. **«Contraseña actualizada» sin cambiarla,** con la contraseña actual incorrecta y sin llamar a nada. (Pruebas)
7. **Sin sesión se abren pantallas internas con una cuenta de ejemplo** (Sofía de TechWave). También con sesión, al terminar el registro sin presionar «Ir a mi panel». (Pruebas)

### Importantes

8. **Las fotos y documentos del registro de empresa no se guardan.** (David)
9. **El detalle de una vacante muestra datos que no son suyos:** «Ciudad de México · Híbrido», «hasta el 15 dic» en una remota que cierra el 23-dic; borradores y vacantes en revisión dicen «Scout ya está mostrando esta vacante»; las tarjetas dicen siempre «CDMX · Híbrido». (Pruebas)
10. **El Panel no distingue borradores, cerradas y publicadas:** «Tus vacantes ya están publicadas» con sólo un borrador; cerradas y borradores «Esperando candidatos»; una pausada se ve activa. (Los dos)
11. **«Invitación enviada» y equipo falsos:** no llama a nada; el equipo no muestra a un miembro real; cambiar el nombre sólo queda en el navegador. (Pruebas)
12. **Editar el perfil de la empresa no se guarda** en el backend. (Pruebas)
13. **No se actualiza cuántos estudiantes guardaron la empresa.** (David)
14. **«¿Olvidaste tu contraseña?» no manda nada.** (Pruebas)
15. **«Confirma tu correo» sigue pendiente** con el correo confirmado («Primeros pasos 1 de 3»). (Pruebas)
16. **Cada intento de publicar crea otro borrador** (`publishVacancy` siempre hace `POST /vacantes`); además se calla si no encuentra ciudad, carrera o habilidad, o toma la primera parecida (`findOne`). (Pruebas)
17. **El inicio de sesión no sirve en celular:** a 390 px las columnas se enciman. (Pruebas)
18. **«Descargar PDF» del candidato baja un HTML** armado con datos de muestra (`DocReview.tsx`, `CV_DOC`); no hay forma de abrir el PDF real. (Pruebas)
19. **No dice que una empresa en revisión no puede publicar;** el aviso del Panel es pequeño y cambiar el sitio web no lo cambia. (Pruebas)
20. **El registro se salta los pasos 3 y 4** si se recarga o se vuelve a entrar. (Pruebas)

### Detalles

21. La pantalla de éxito tiene números fijos («~140 estudiantes») y, abierta directo, felicita por una vacante inventada. (Los dos)
22. La vista previa de «Preguntas» muestra los detalles de la vacante, no las preguntas. (David)
23. «¿Eres estudiante? Descarga la app» no lleva a nada. (Pruebas)
24. «Cómo es trabajar con ustedes» sale en «Sobre la empresa», y su propia sección dice que falta. (Pruebas)
25. Al unirse a una empresa que ya existe dice «Tu correo coincide con el sitio web de tu empresa». (Pruebas)
26. Un borrador dice «Completa la descripción para publicarla» aunque falte otra cosa. (Pruebas)
27. Avisos en la consola del navegador en iniciar sesión. (Pruebas)
28. Las páginas no encontradas salen en inglés. (Pruebas)
29. **Backend:** de «Aplicó» a «Oferta» dice «ya no se puede», cuando nunca se pudo; rechazar desde Oferta no dice que primero hay que retirar la oferta. (Pruebas)
30. El logo «Scout» se encima con «Empresas». (Pruebas)
31. En el registro, los tamaños «11–20» y «20–50» se enciman. (Pruebas)
32. Con la sesión abierta, la página principal muestra iniciar sesión en vez del Panel. (Pruebas)
33. «Publicada 5 dic» cuando en México era 4: la fecha sale en hora universal. (Pruebas)
34. Al llegar a 3 valores, la cuarta opción no responde y no dice por qué. (Pruebas)

**Por completar:** David anotó «Hay un error al dar click en…» sin decir dónde. Si durante el trabajo aparece un error al dar clic en algo que no está en esta lista, se arregla y se anota como posible candidata a esa nota.
