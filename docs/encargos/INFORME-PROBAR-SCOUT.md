# Informe — Encargo «Probar Scout completo»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 3-dic-2026 (lista de Juan Pablo: 3 y 4-dic)
**Commit de `main` probado:** `9856038` (Merge de la solicitud 10). Al terminar seguía siendo el último.
**Estado:** **final.** Juan Pablo hizo H1, H3, H5 y H6; H4 y H8 las terminaron agentes que simulan personas. El 4-dic Juan Pablo decidió no hacer más pruebas: H2, H7 y H4 con personas no se harán. La copia `C:\Scout\prueba-main` y Docker ya se quitaron.

## Resumen

| Gravedad | Pantallas | Backend | Los dos | Total |
|---|---|---|---|---|
| Bloquea | 10 | 1 | 0 | **11** |
| Importante | 20 | 0 | 1 | **21** |
| Detalle | 16 | 1 | 0 | **17** |
| **Total** | **46** | **2** | **1** | **49** |

En una frase: **el backend hace bien todo lo que se le pidió; `main` no compila, y de las pantallas sólo está conectada la primera mitad del camino** (cuentas, registro, lista de vacantes, Descubrir e interés). Desde «invitar» en adelante, el camino sólo existe en el backend y en las cuentas de ejemplo.

No se vio ningún caso en que alguien viera o cambiara datos de otra cuenta **a través del backend**.

**Cómo leer el alcance:** por F01 el frontend se probó con `npm run dev` y no compilado en Docker. La app del estudiante se probó en el navegador, no en un teléfono. Lo marcado «(código)» se leyó en el código y no se vio en pantalla.

## Pantallas

### Reclutador (`frontend/`, http://localhost:3000)

| Pantalla | Dirección | Estado |
|---|---|---|
| Iniciar sesión | `/` | Funciona con fallas (F08, F16, F23, F33) |
| Registro de empresa, 4 pasos | `/signup` | Funciona |
| Panel | `/recruiter/dashboard` | Funciona con fallas: sin candidatos ni números (F03, F17, F18) |
| Mis vacantes | `/recruiter/vacancies` | Funciona con fallas (F11, F17, F21) |
| Publicar vacante | `/recruiter/vacancies/new` | No abre (F01) |
| Editar vacante o seguir borrador | `/recruiter/vacancies/[id]/edit` | No abre (F01); aunque abriera, no conoce vacantes reales (F06) |
| Publicada | `/recruiter/vacancies/success` | Funciona con fallas (F32) |
| Detalle y tablero | `/recruiter/vacancies/[id]` | Todavía con datos de muestra (F03, F11) |
| Candidato, revisión de documentos, perfil | `?candidate=` | Todavía con datos de muestra (F03) |
| Candidatos | `/recruiter/candidates` | Todavía con datos de muestra; vacía en cuentas reales (F03) |
| Perfil de empresa | `/recruiter/company` | Se lee; editar no llega al backend (F14) |
| Mi cuenta y equipo | `/recruiter/account` | Todavía con datos de muestra (F09, F13) |
| Notificaciones | campanita | Todavía con datos de muestra; vacía (F05) |
| Candidatos sugeridos, buscar estudiantes, guardar candidatos | — | No existe en cuentas reales (F03) |

### Estudiante (`student/`, Expo; en navegador http://localhost:8081)

| Pantalla | Dirección | Estado |
|---|---|---|
| Bienvenida | `/` | Funciona |
| Iniciar sesión / Crear cuenta | `/login`, `/signup` | Funciona con fallas (F16, F23). La cuenta nueva con correo no se probó |
| Registro, 4 pasos | `/register` | Funciona con fallas (F12, F19, F24) |
| Inicio | `/home` | Funciona con fallas (F10, F28) |
| Descubrir y filtros | `/discover` | Funciona con fallas (F15, F20, F26) |
| Ficha de vacante y «Me interesa» | hoja | Funciona con fallas (F07, F15, F22) |
| Perfil de empresa | hoja | Todavía con datos de muestra o inventados (F07) |
| Guardadas | `/saved` | Funciona con fallas (F04, F22) |
| Perfil y editar perfil | `/profile` | Se lee; editar no llega al backend (F14) |
| Documentos del perfil | `/profile` | Se leen; subir no llega al backend (F14) |
| Notificaciones | `/notifications` | Todavía con datos de muestra; vacía (F05) |
| Confirmar aplicación | `/apply` | Todavía con datos de muestra (F04) |
| Entrevista, Oferta, Cerrada | `/interview`, `/offer`, `/closed` | Todavía con datos de muestra (F04) |

## Arranque y pruebas automáticas

| Prueba | Resultado |
|---|---|
| `docker compose up --build` | **Falla** al construir el frontend (F01). El backend solo sí levanta |
| `/health/listo` | `{"base":"ok","version":"0004_lo_que_pide_el_backend_completo"}` |
| `ORIGENES_PERMITIDOS` | Trae `http://localhost:3000`. Para la app del estudiante en navegador agregué `:8081` sólo en el `.env` de la copia |
| `pytest` en `main` | **259 de 259** (45 s) |
| Frontend `npm run lint` | Sin errores ni avisos |
| Frontend `npm run build` | **Falla** (F01) |
| Estudiante `tsc --noEmit` y `expo lint` | Sin errores |

## Fallas

Capturas en `C:\Scout\pruebas\capturas\`.

### Bloquea

**F01 · `main` no compila.** Pantallas.
- Dónde: `frontend/`; `/recruiter/vacancies/new` y `/[id]/edit`.
- Pasos: `docker compose up --build` o `npm run build`.
- Pasó: «You're importing a component that needs `useSyncExternalStore`», en `src/lib/session.ts` ← `company-profile.ts` ← `vacancy-form.ts` ← `vacancies/new/page.tsx`. En modo desarrollo esas dos pantallas dan 500 y, desde ahí, todas las demás hasta reiniciar. Debía compilar.
- Nadie puede publicar una vacante ni levantar Scout con Docker. Lo vio también una persona: Juan Pablo, en H8, al dar «Publicar vacante» con su cuenta de reclutador (`H8-publicar-error-JP.png`).
- Prueba: `R05-publicar-vacante-error.png`, `C:\Scout\pruebas\build.log`.

**F02 · Cerrar sesión no saca al estudiante.** Pantallas.
- Dónde: estudiante, Perfil → ⋮ → Cerrar sesión.
- Pasó (3 de 3 veces, y a Juan Pablo en H1): regresa solo a Inicio con su nombre y sus datos. La sesión de Supabase ya se cerró (`logout` 204) y las llamadas dan 401. Debía quedar en la bienvenida.
- Por qué (código): `profile.tsx` sale antes de cerrar la sesión y la bienvenida (`enterLive`) la encuentra todavía viva.
- En un teléfono prestado, los datos quedan a la vista. Falta confirmarlo en el celular.
- Prueba: `E10-tras-cerrar.png`. **Visto en iPhone (H3):** Perfil → ⋯ → «Cerrar sesión» lo saca y casi enseguida lo vuelve a meter (Juan Pablo).

**F03 · El reclutador no puede ver ni mover candidatos.** Pantallas.
- Dónde: Panel, detalle, Candidatos.
- Pasos: con un interesado, un contratado, un rechazado y otros en la misma empresa, abrir esas pantallas.
- Pasó: «Todavía no hay candidatos» y 0 en todo. El backend sí los da (`GET /vacantes/3/postulaciones` 200). No hay invitar, entrevista, oferta, rechazar, notas, documentos, sugeridos ni buscar estudiantes.
- Prueba: `R06-panel-con-datos.png`, `R06-datos-3.png`, `R06-datos-candidates.png`.
- Visto de punta a punta por agentes (H8): Mateo dio «Me interesa» a la vacante 22 de Rodrigo (postulación 19, 201). Rodrigo ve «1 interesados · 1 por revisar» en la tarjeta de Mis vacantes, pero el detalle dice «0 postulaciones · Todavía no hay candidatos», Candidatos 0, buscar «Mateo» nada, Panel 0, campana vacía (F05). La página nunca pide `/vacantes/22/postulaciones`. `H8-rodrigo-10` a `-17`.

**F04 · El estudiante no puede responder nada después del interés.** Pantallas.
- Pasó: una invitación se ve como «Te interesa» y no hay cómo aceptarla ni declinarla. En entrevista, oferta y rechazo se ve la etiqueta, pero no se abre su pantalla: sólo la ficha. `/apply?id=3` dice «Esta postulación ya no está disponible»; `/interview`, `/offer` y `/closed` salen vacías. El mensaje del rechazo nunca se ve. Tampoco hay retirarse.
- Debía: aplicar, declinar, retirarse, agendar, aceptar o rechazar la oferta.
- Prueba: `E12-est2-inicio.png`, `E12-est3-guardadas.png`, `E12-est4-inicio.png`, `E11-*.png`.

**F05 · Las notificaciones no llegan a ninguna de las dos apps.** Pantallas.
- Pasó: vacías siempre. El backend las creó bien, a quien debía (ver «Lo que sí funciona»).
- Prueba: `R06-campanita.png`, `E10-notificaciones.png`.

**F06 · No se puede seguir ni administrar una vacante.** Pantallas.
- Pasó: no hay pausar, reanudar, cerrar, duplicar ni borrar. Editar sólo conoce las de muestra y las locales («n…»): para un id real da «no encontrada» (código). Guardar cambios al editar sólo escribe en el navegador (código). No hay guardar borrador en el backend antes de publicar (código).
- Prueba: `R03-ana-1440-detalle.png`.

**F07 · La ficha y el perfil de empresa inventan información.** Pantallas.
- Pasos: abrir la ficha de una vacante publicada sin beneficios, sueldo ni candidato ideal.
- Pasó: muestra «Apoyo económico mensual», «Horario flexible…», «Mentoría», «Buscamos a alguien con ganas de aprender…», «$0k», «0 h». El perfil de empresa dice 0% de respuesta, «2 días», 0 vacantes (tenía 10) y «Información de la empresa próximamente»; pone «verificada» a cualquier empresa por omisión (código).
- Se calificó Bloquea porque promete beneficios que la empresa no ofreció; si se prefiere, es Importante.
- Prueba: `E07-ficha.png`, `E07-empresa.png`.

**F08 · Google y Microsoft muestran un error técnico.** Pantallas (y hay que activar los proveedores en Supabase).
- Pasó: la página queda en `{"code":400,"error_code":"validation_failed","msg":"Unsupported provider: provider is not enabled"}`. Debía abrir el proveedor o decir que aún no está.
- Prueba: `R01-sso-Google.png`, `R01-sso-Microsoft.png`.

**F09 · «Contraseña actualizada» sin cambiarla.** Pantallas.
- Pasos: Mi cuenta → contraseña actual incorrecta, nueva y confirmación.
- Pasó: «Contraseña actualizada», sin ninguna llamada. La persona cree que su contraseña cambió.
- Prueba: `R05-cuenta-clave.png`.

**F10 · Sin sesión se abren las pantallas internas con una cuenta de ejemplo.** Pantallas.
- Pasos: sin sesión, abrir `/recruiter/dashboard` (o cualquier otra del reclutador), o `/home` y `/saved` del estudiante.
- Pasó: aparece Sofía de TechWave o Ana García. Son datos de muestra, no de otra persona. Le pasa también **a alguien con sesión**: al terminar el registro sin presionar «Ir a mi panel», y al estudiante al recargar `/home`. Ve a otra empresa o persona como si fuera la suya. Debía mandar a iniciar sesión o cargar su cuenta.
- Prueba: `R03-anon-1440-panel.png`, `sin-ir-a-panel\R03-ana-1440-panel.png`, `E10-recarga-home.png`.

**F37 · Supabase ya no pide confirmar el correo.** Juan Pablo (configuración de Supabase). La encontró una persona (Juan Pablo, H1).
- Pasos: crear cuenta en `/signup` con un correo nuevo.
- Pasó: entró directo al paso 2 sin confirmar. En Supabase quedó confirmado 0.04 s después de crearse y sin correo enviado; igual `dacorzo2001@gmail.com` (23:24 UTC). `dsanch81@itam.mx` (22:26 UTC) sí recibió correo: el ajuste cambió hoy entre esas dos horas.
- Por qué bloquea: la empresa se verifica, o alguien se une a una existente, por el dominio del correo. Sin confirmación, cualquiera puede escribir un correo inventado de una empresa y quedar dentro, con acceso a sus vacantes y candidatos. Esta consecuencia se deduce de cómo funciona el registro; no se intentó.
- Debía: pedir la confirmación antes de dar por bueno el correo (Authentication → Email → «Confirm email»).
- Prueba: consulta de fechas en `auth.users`; sin captura.

### Importante

**F11 · El detalle de una vacante muestra datos que no son suyos.** Pantallas. Una vacante remota que cierra el 23-dic sale «Ciudad de México · Híbrido · Prácticas», «12 días, hasta el 15 dic». Un borrador y la vacante de Carla (en revisión) dicen «Scout ya está mostrando esta vacante». Las tarjetas de Mis vacantes también dicen «CDMX · Híbrido». `R03-ana-1440-detalle.png`, `R03-ana-1440-borrador.png`, `R03-carla-1440-carla-vacante.png`. **Agentes (H8):** en la vacante 22 de Rodrigo, «11 días, hasta el 15 dic» con fecha límite real 4-ene, y sin descripción, sueldo, horas ni duración. `H8-rodrigo-08`.

**F12 · El CV del registro se pierde sin avisar.** Pantallas. `POST /estudiante/documentos` → 422 en el navegador (el archivo va como `{uri,name,type}`, que sólo entiende React Native) y el registro termina como si nada (`.catch(() => null)`). Falta ver en el celular si el archivo sí sube (H3); el silencio pasa en los dos. `E04-dos-cv.png`, `r7b.log`. **Visto en iPhone (H3):** se eligió `cv-prueba.pdf` y aparecía en «Documentos»; el registro terminó bien («Hola, Prueba»), pero el backend no recibió ningún `POST /estudiante/documentos` y Perfil dice «Sube tu CV». No se preguntó si el archivo seguía en la lista justo antes del último «Terminar» (se había regresado a llenar los pasos 1 y 2). Probable causa, sin comprobar: el `FormData` con `{uri,name,type}` falla antes de salir y el `.catch(() => null)` lo calla.

**F13 · «Invitación enviada» y equipo falsos.** Pantallas. Dice «Invitación enviada» sin llamar a nada; el equipo no muestra a Beto, que sí es miembro; «Guardar cambios» del nombre sólo queda en el navegador. `R05-cuenta-invitar.png`, `R05-cuenta-guardar.png`.

**F14 · Editar empresa, perfil y documentos no se guarda.** Pantallas. La pantalla lo muestra guardado y el backend no cambia (texto de empresa; nombre del estudiante; `cv2.pdf` subido en Perfil). En otro navegador no está. `R05-empresa-guardada.png`, `E09-editar.png`, `E09-docs.png`. **Visto en iPhone (H3):** Perfil → «Subir CV (PDF)» muestra `cv-prueba.pdf`, pero el backend no recibe nada (en `DocsEditor.tsx` el archivo sólo se guarda en el teléfono; el código tiene un `TODO: upload`); al cerrar y abrir la app vuelve a decir «Sube tu CV». Con F12, hoy un estudiante no tiene manera de subir su CV.

**F15 · La sexta estrella dice que sí se mandó.** Pantallas. Backend: 422 «Ya usaste tus 5 prioridades de esta semana.». Pantalla: «Listo. Le avisamos a Prueba Scout… Te quedan **-1** esta semana.». Debía salir el mensaje del backend y no dejar abrir con 0. `E08-estrella-6.png`.

**F16 · «¿Olvidaste tu contraseña?» no manda nada.** Pantallas, las dos apps. Dice que enviará un enlace y no hay llamada (en el estudiante, por código). `R01-login-errores.png`.

**F17 · El Panel cuenta borradores y cerradas como publicadas.** Pantallas. «Tus vacantes ya están publicadas» a Carla, que sólo tiene un borrador y está en revisión; «Vacante para cerrar» (cerrada) y el borrador salen «Esperando candidatos». Una pausada se muestra como activa (código, `toVacancy`). `R03-carla-1440-panel.png`, `R03-ana-1440-panel.png`.

**F18 · «Confirma tu correo» sigue pendiente con el correo confirmado.** Pantallas. «Primeros pasos 1 de 3» para A, B y C, todos confirmados. `R04-ana-panel-al-entrar.png`.

**F19 · Terminar el registro tarda 12 a 22 s.** Los dos. El estudiante espera 12.5, 12.7, 14.6 y 21.5 s: son unas 10 a 20 llamadas en fila de ~2 s. Entrar tardó una vez 12.3 s (normal 4 a 6). Pasa del límite de 10 s.

**F20 · Si el backend falla, Descubrir dice «Viste todas las vacantes».** Pantallas. Se calla el error y no ofrece reintentar. `E15-descubrir-sin-backend.png`.

**F21 · Cada intento de publicar crea otro borrador.** Pantallas (código, `publishVacancy` siempre hace `POST /vacantes`). En Supabase, la cuenta real `dsanch81@itam.mx` tiene 2 borradores, uno «Vacante sin título»; es compatible con esto, aunque no se comprobó la causa. Además se calla si no encuentra ciudad, carrera o habilidad, o toma la primera parecida (`findOne`).

**F22 · Una postulación cerrada dice «La empresa ya vio tu interés».** Pantallas. Al abrir una rechazada, declinada o retirada: «Paso 1 de 4 · La empresa ya vio tu interés. Suelen responder en 2 días · Solicitud enviada». Una declinada por el estudiante sale igual que un rechazo («Cerrada»). Y «Suelen responder en 2 días» sale siempre, inventado. `E12-est2-abierta.png`.

**F23 · El inicio de sesión del reclutador no sirve en celular.** Pantallas. A 390 px las dos columnas quedan encimadas y cortadas. `R05-login-390.png`.

**F24 · El registro deja avanzar vacío y el error se pierde.** Pantallas. Pasos 1 y 2 vacíos se aceptan; al final el backend dice «No puede ir vacío.» (422) y en el navegador no aparece nada (`Alert` no funciona en web; en el celular sí debería). Además, el aviso no diría a qué paso regresar. `E02-terminar-faltantes.png`. **Visto en iPhone (H3):** los pasos 1 y 2 vacíos también se aceptan; al terminar sí sale «No pudimos terminar tu registro» (backend 422), pero según Juan Pablo sin ningún texto debajo: no dice qué falta.

**F25 · El aviso «Tengo 18 años» y los términos no se pueden leer.** Pantallas. «Aviso de privacidad» y «Términos» no abren nada en la app del estudiante (código), y ahí se acepta. `E01-signup.png`.
**F39 · «Descargar PDF» del candidato baja un HTML, y el CV no es el que subió el estudiante.** Pantallas. La encontró una persona (Juan Pablo, H6, cuenta de ejemplo en Chrome): «Ver CV» se ve bien, pero «Descargar PDF» baja un archivo `.html`. En el código (`DocReview.tsx`, `downloadCv`/`downloadPages`) el CV se arma en la pantalla con datos de muestra (`CV_DOC`) y se guarda como HTML; no hay manera de abrir ni bajar el PDF que subió el estudiante (ver también F03, F12, F14). Debía: bajar el PDF real del estudiante.

**F40 · Con la empresa en revisión no se puede publicar y la pantalla no lo dice.** Pantallas. (agentes H8) El backend responde 403 «Tu empresa todavía está en revisión»; el aviso del Panel es pequeño y no dice que bloquea publicar, y a la vez el Panel dice «Tus vacantes ya están publicadas» (F17) y Mis vacantes «Completa la descripción» (F31). Cambiar el sitio web para que coincida con el correo no cambia el aviso. `H8-lucia-09`, `-25`, `-26`, `-28`.

**F41 · El registro del reclutador se salta los pasos 3 y 4 si se recarga o se vuelve a entrar.** Pantallas. (agentes H8) En «Paso 3 de 4», recargar (Lucía) o salir y volver por «Iniciar sesión» (Rodrigo) lleva directo al Panel: nunca pide carreras, valores ni cultura. `H8-lucia-06`, `-09`, `-12`.

**F42 · Cerrar la app durante «Creando tu perfil…» deja la cuenta del estudiante a medias.** Pantallas. (agentes H8) A los ~6 s de «Terminar»: al volver regresa a «Cuéntanos de ti» vacío y hay que llenar todo otra vez (con F19, son 12–22 s de riesgo).

**F43 · El buscador de universidad no encuentra «UNAM».** Pantallas. (agentes H8) Escribir exactamente «UNAM» vacía la lista; «Universidad Nac» tampoco encuentra nada.

**F44 · La estrella de Descubrir abre la postulación con Super like ya marcado.** Pantallas. (agentes H8) Quien la toque pensando en «favorito» puede mandar interés y gastar un Super like sin querer.

### Detalle (todas de pantallas, salvo F36)

- **F26** · «0 h / semana» y «$0 MXN» cuando la empresa no lo puso. `E06-descubrir.png`
- **F27** · «¿Eres estudiante? Descarga la app» no lleva a nada (`#`). `R01-login.png`
- **F28** · «Vacantes para ti: completa tu perfil» aunque sí hay vacantes, hasta abrir Descubrir. `E05-est1-inicio.png`
- **F29** · «Cómo es trabajar con ustedes» del registro sale en «Sobre la empresa», y su propia sección dice que falta escribirlo. `R03-ana-1440-empresa.png`
- **F30** · Al unirse a una empresa existente dice «Tu correo coincide con el sitio web de tu empresa». `R02-beto-registro3.png`
- **F31** · Un borrador dice «Completa la descripción para publicarla» aunque lo que falta sea otra cosa (la de Carla sí tiene descripción). `R03-carla-1440-vacantes.png`
- **F38** · Arriba en el reclutador, la palabra «Scout» del logo se encima con «Empresas». La vio Juan Pablo en Chrome (H5). `H5-logo-encimado-JP.png`
- **F45** · Registro de empresa: los tamaños «11–20» y «20–50» se enciman. (agentes H8) `H8-lucia-04`
- **F46** · `localhost:3000/` con la sesión abierta muestra el inicio de sesión en vez del Panel. (agentes H8) `H8-lucia-09`
- **F47** · «Publicada 5 dic» cuando en México todavía era 4: la fecha sale en hora UTC. (agentes H8) `H8-rodrigo-07`
- **F48** · Al llegar a 3 valores, la cuarta opción no responde y no dice por qué. (agentes H8) `H8-rodrigo-03`
- **F49** · Estudiante, varios: el LinkedIn del registro no aparece en el perfil; Filtros dice «Ver 2 vacantes» y hay 1; «Ver todas» las postulaciones lleva a Guardadas; el sueldo de la tarjeta ($11,000) no coincide con el detalle ($9–11k); el contador de habilidades dice «3/3» con 4; la vacante PRUEBA con secciones vacías marca 100% de match; la tarjeta «Sube tu CV» se ve aplastada. (agentes H8) `H8-mateo-*`
- **F32** · `/success` abierta directo felicita por una vacante inventada, con «~140 estudiantes». `R03-ana-1440-exito.png`
- **F33** · Avisos en consola: hidratación en `/`, dos elementos con la misma llave en Descubrir, botón dentro de botón en Perfil → Documentos.
- **F34** · Páginas no encontradas en inglés («This page could not be found.», «Unmatched Route / Go back»). `E14-390-noexiste.png`
- **F35** · En computadora la app del estudiante se estira a todo el ancho; abrir un PDF en el navegador deja una ventana en blanco. Es app de celular: baja prioridad. `E14-1440-home.png`, `E09-abrir-doc.png`
- **F36** · **Backend.** De «Aplicó» a «Oferta»: «Esta postulación **ya no** se puede mover a Oferta.»; nunca se pudo, le falta pasar por Entrevista. Rechazar desde Oferta dice lo mismo, sin decir que primero hay que retirar la oferta.

## Lo que sí funciona

**Reclutador, en pantalla:** error de contraseña en español; registro de A (verificada sola por dominio), unión de B como miembro, C en revisión con mensaje claro; carreras, valores, ciudad, industria y tamaño llegan bien al backend, con acentos; volver a `/signup` ya registrado lleva al Panel; sin desbordes a 390 px salvo el inicio de sesión; mensaje claro sin conexión; un estudiante que entra aquí ve «Esta sección es sólo para reclutadores.». C no puede abrir la vacante de A (404). En la cuenta de ejemplo, el tablero bloquea los saltos con mensajes claros.

**Estudiante, en pantalla:** registro completo de los 4, con máximo 3 áreas y mínimo de habilidades; no-PDF y más de 5 MB rechazados con buen mensaje; Descubrir, X, deshacer dentro de 10 s y apagado después, guardar y su deshacer, ficha, vista contada, estrellas 1 a 5, «Me interesa» con mínimo de 100 caracteres, filtros (se aplican en la app, no se vio el resultado final); guardadas y estados desde el backend; un reclutador que entra aquí ve «sólo para estudiantes».

**Backend, por llamada directa (para preparar o porque la pantalla no existe):**
- Vacante: publicar incompleta dice todo lo que falta; pausar, reanudar, duplicar, cerrar, borrar borrador; C no publica (403 `empresa_en_revision`, «Tu empresa todavía está en revisión.»).
- Equipo: cambiar papel; no se puede quitar ni bajar al último administrador; un miembro no puede.
- Documentos: subir, predeterminado, liga que abre el PDF, borrar, rechazar no-PDF y grande.
- Estudiante 1 hasta contratado; 2 rechazado (ve el mensaje, no el motivo ni las notas); 3 declina; 4 se retira. Aplicar sin CV, sin carta y sin respuestas dice todo lo que falta.
- Notas: B ve la compartida y no la privada; no puede cambiar la ajena.
- **Notificaciones:** en cada paso, sólo a quien debía: invitar→estudiante, aplicar→A y B, documento con cambios→estudiante, entrevista→estudiante, agendar→estudiante, oferta→estudiante, aceptar→A y B, rechazo→estudiante, declinar y retirarse→A y B, estrellas→A y B. Leída y leer todas, bien; la ajena da 404.
- **Permisos:** sin sesión 401; rol equivocado 403; ajeno 404 (vacante, postulación, candidato, documento, notificación), también para cambiar.

## Campos que no encajaban

| Punto conocido | Hoy |
|---|---|
| Registro de estudiante: casillas | **Quedó.** Se mandan; la app las manda siempre como sí al terminar, y se exigen en `/signup` |
| Oferta con texto libre | **Sigue** (código) |
| Rechazo con un solo texto | **Sigue** (código) |
| Vacante: área de interés, catálogos, «Privada/Obligatoria» | **A medias** (código): ciudad, carreras, universidades y habilidades ya se buscan en el catálogo (con F21); no manda área de interés ni privada/obligatoria |
| «Pasó 6 min», «Desde Descubrir», guardados por vacante, visitas | **Sigue**, sólo en la cuenta de ejemplo |
| Estados distintos; rechazar desde Oferta | **A medias:** se convierten al leer en el estudiante y en vacantes; pausada se ve activa. El tablero sigue con los suyos |
| Niveles de match | **Sigue:** Alta ≥85, Media ≥70 |
| Documentos: «Carta de presentación» y «Proyecto» | **Sigue** en la revisión; el formulario ya usa «Carta de motivación» |

## Tiempos

Modo desarrollo. Reclutador: de 2.3 a 2.7 s por pantalla con sesión (la primera vez que se compila, hasta 6.6); entrar de 1.8 a 3.9 s hasta cambiar de pantalla.

| Estudiante | Tiempo |
|---|---|
| Bienvenida (primera carga) | 9.3 s |
| Entrar | 3.8 a 5.9 s; una vez 12.3 |
| Descubrir | 4.9 s |
| Terminar registro | **12.5 a 21.5 s** (F19) |
| Inicio, Guardadas, Perfil ya dentro | Menos de 2.5 s |

## Limpieza

- Borrados 7 usuarios, 2 empresas y 16 archivos. **Quedan 0** usuarios, empresas, vacantes, filas y archivos de los dos dominios, y 0 filas con sus ids en todas las tablas.
- Antes de borrar se comprobó que no había reclutadores ni postulaciones de otras personas en esas empresas.
- Las claves y sesiones de los usuarios de prueba se borraron de `C:\Scout\pruebas`.
- `C:\Scout\repo`: rama `backend`, commit `243a124`, sin commits nuevos. Sin seguir están los dos archivos que ya estaban, y este informe.
- No se cambió código ni se hizo commit.
- 4-dic, después de la lista: se borraron también las 3 cuentas de los agentes (`lucia@prueba-scout.mx`, `mateo@prueba-scout.mx`, `rodrigo@revision-scout.mx`), sus empresas 7 y 8, vacantes 20–22 y la postulación 19; verificación: 0 filas y 0 usuarios de los dos dominios. Se borraron sus claves y sesiones guardadas. Se apagaron los servidores, `docker compose down` y se quitó la copia `C:\Scout\prueba-main`. Las cuentas que creó Juan Pablo (`jpmedinae+scout1`, `+scout2`, `+scout3` @gmail.com) siguen en Supabase: decide él si las borra. La sesión de Expo (`jpmedinae`) sigue abierta en la computadora y en Expo Go.

### Cuentas de verdad en Supabase (no se tocaron)

| Correo | Qué es | Qué creó |
|---|---|---|
| `jpmedinae@gmail.com` | Administrador (30-nov) | Nada en estas pruebas |
| `dacorzo2001@gmail.com` | Estudiante (3-dic) | Su registro; sin documentos ni postulaciones |
| `jpmedinae+scout1@gmail.com` | Cuenta de prueba de Juan Pablo (H1) | «Empresa Prueba JP», en revisión |
| `jpmedinae+scout2@gmail.com` | Cuenta de prueba de Juan Pablo (H1) | Estudiante «Juan Pablo Estudiante», sin documentos |
| `dsanch81@itam.mx` | Reclutador (3-dic) | «Investment Banking Club»; borradores «Analista Jr.» y «Vacante sin título»; habilidades propuestas «DCFs» e «Inglés» |

## Lo que no se pudo probar

| Qué | Por qué |
|---|---|
| Publicar y editar vacante en pantalla (5 pasos, borrador, faltantes, mensaje a C) | F01 |
| Scout compilado y en Docker completo | F01 |
| Camino de una postulación y notificaciones en pantalla | F03, F04, F05 |
| Cuenta nueva con confirmación de correo, y entrar con Google | Necesita correo o cuenta real (H1, H2); proveedores apagados |
| App en celular de verdad, teclado, cámara, PDF nativo | H3, H6 |
| Corazón separado de guardar | El botón de la derecha guarda; el interés va dentro de la ficha |
| Guardar empresa desde la app | No existe en la pantalla |
| Arrastrar con el ratón en el tablero con datos reales | F03; con los de ejemplo sí se probaron los bloqueos |

## Lista de Juan Pablo y David

`C:\Scout\pruebas\PRUEBAS-PARA-USTEDES.md`. Juan Pablo la hizo guiado por chat el 3 y 4-dic; el resto, agentes. Juan Pablo decidió parar ahí.

| Prueba | Quién | Resultado |
|---|---|---|
| H1 Entrar de verdad | Juan Pablo | Hecha. Paso 1: salió `provider is not enabled`; confirma F08, vista también por una persona. Reclutador con correo: cuenta nueva (sin confirmación, F37), empresa «en revisión», Panel «Hola, Juan», salir y volver a entrar: **bien**. Estudiante (en navegador): cuenta nueva sin confirmación (F37) y registro completo **bien**; cerrar sesión regresa a «Hola, Juan»: **confirma F02**; volver a entrar: bien |
| H2 Entrar de verdad | David | No se hizo (Juan Pablo decidió parar) |
| H3 Celular | Juan Pablo | Hecha (iPhone, Expo Go): cuenta nueva sin confirmar correo (F37); teclado no tapa en Habilidades; elegir PDF bien; **confirma F24** (aviso sin explicación) **F12** (CV perdido sin avisar) y **F14** (el CV subido en Perfil desaparece al reabrir); al regresar se conservan las habilidades. **F02** (cierra sesión y vuelve a entrar solo). Descubrir bien: deslizar, Deshacer y corazón llegan al backend y la vacante aparece en Guardadas. Aplicar en la cuenta de ejemplo bien: «Me interesa» pide ≥100 caracteres y lo avisa; al enviar, «Listo». Teclado: no tapa en Habilidades; en «Me interesa» no se confirmó. **Hecha** |
| H4 Los dos a la vez | Los dos | Hecha **por agentes, no por personas** (4-dic): el interés de Mateo llega (postulación 19), pero Rodrigo no lo ve en ninguna pantalla ni puede invitarlo (**F03**, F05). Con personas no se hizo |
| H5 Arrastrar tarjetas | Juan Pablo | Hecha (Chrome, cuenta de ejemplo). Aplicó→Entrevista pide liga de Calendly y escribir CONFIRMAR, y queda. Bloquea con aviso claro: regresar («No puedes regresar a…»), saltar («Solo puedes avanzar una etapa a la vez») e Invitado→Aplicó («… aún no envía su postulación»). Se siente bien. Vio F38 (logo encimado) |
| H6 PDF y liga | Juan Pablo | Hecha (cuentas de ejemplo). Computadora: «Ver CV» del candidato se ve bien; «Descargar PDF» baja un `.html` (**F39**). iPhone: notificación de entrevista → «Elegir horario» abre la página (en el ejemplo es sólo `https://calendly.com/`) → «Ya agendé mi entrevista» dice que avisarán a Raíz Energía; abrir un CV en Perfil se ve bien |
| H7 Diseño | David | No se hizo (Juan Pablo decidió parar) |
| H8 Sin ayuda | Los dos | Juan Pablo empezó y se topó con F01 al publicar. Lo terminaron **agentes que simulan personas** (4-dic), sin leer código ni este informe: Lucía (reclutadora, empresa en revisión), Rodrigo (reclutador, verificado por dominio, vacante 22 publicada por API por F01) y Mateo (estudiante, web a 390 px). Confirmaron F01, F02, F03, F05, F10, F11, F12, F14, F17, F18, F31; nuevas F40–F49. Diarios: `C:\Scout\pruebas\agentes\lucia-diario.md` (incluye Rodrigo) y `mateo-diario.md`. Varias dudas de Mateo pueden ser sólo de la versión web (p. ej. «Enviar» gris sin explicar: en iPhone sí dice «Escribe al menos 100 caracteres»). No sustituye a una persona |

**Al terminar su lista:** detener Docker (`docker compose down` en `C:\Scout\prueba-main`), cerrar los servidores de los puertos 3000 y 8081, y quitar la copia (`git worktree remove --force C:\Scout\prueba-main`, desde `C:\Scout\repo`).

## Para David (pantallas)

1. F01: que compile. Sin esto no se prueba nada más.
2. F02, F10, F09, F08: sesión, cuentas de ejemplo, contraseña, Google.
3. F06, F11, F17, F21: vacantes (detalle real, borradores, pausar, cerrar, no duplicar).
4. F03: candidatos del reclutador.
5. F04, F22: aplicar, declinar, entrevista, oferta, cerrada.
6. F05: notificaciones.
7. F14, F13, F12: que lo que se guarda, se guarde, y que lo que falla se diga.
8. F07, F15, F24, F20, F16, F23, F18, F25.
9. F26 a F35.

## Para Juan Pablo (backend)

0. F37: volver a pedir confirmación de correo en Supabase.
1. Activar Google y Microsoft en Supabase, o quitar los botones con David (F08).
2. F19: ver con David si el registro del estudiante puede ir en menos llamadas.
3. F36: mensajes propios para «falta la entrevista» y «primero retira la oferta».
