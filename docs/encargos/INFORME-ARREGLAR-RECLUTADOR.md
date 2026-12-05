# Informe — Encargo «Arreglar la app del reclutador»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 5-dic-2026
**Estado:** terminado. **33 de las 34 fallas quedaron arregladas y comprobadas en el navegador.** La 27 quedó casi completa: la app no escribe nada en la consola, pero el propio navegador anota los 404, 409 y 422 que contesta el servidor a propósito. Quedan dos pendientes que necesitan a Juan Pablo: revisar GitHub Actions y, si un día se activan, los proveedores de Google y Microsoft (ver «Pendiente»).

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| Las 34 fallas están arregladas, o la que no, anotada con su motivo | 33 arregladas; la 27, con lo que queda explicado (tabla abajo) |
| Ninguna pantalla del reclutador usa datos de muestra | Hecho: `mock-data.ts` y todos los componentes de muestra se borraron; `lib/company-defaults.ts` sólo conserva los tamaños de empresa; no queda ninguna importación de datos de muestra en `frontend/src` |
| `npm run lint` y `npm run build` pasan, también en GitHub; `docker compose up --build` levanta todo | En la computadora: lint y build pasan en cada etapa. `docker compose build` construye las dos imágenes; backend `/health/listo` 200 y la imagen del frontend 200 en `/` y 404 en español en una ruta que no existe. En GitHub: **no se pudo ver** (ver «Pendiente») |
| Todas las pruebas del backend pasan, en la computadora y en GitHub | En la computadora: **259 de 259** en cada etapa. En GitHub: igual que arriba |
| El camino de punta a punta funcionó en las pantallas, en computadora y en celular | Hecho, desde cero, con 0 fallas (abajo) |
| En Supabase no quedó nada de los dominios de prueba | Hecho: 0 usuarios, 0 empresas, 0 vacantes, 0 filas y 0 archivos |
| La rama `reclutador` está en GitHub, el informe en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Rama:** `reclutador`, creada desde `origin/main` = **`98dc729`** (Merge de la solicitud 11). No se unió nada a `main`, no se abrió solicitud de unión y no se usó `git push --force`. No se tocó `student/` ni la rama de David.
- No se cambió la base ni se corrieron migraciones. No se cambió ningún ajuste de Supabase. No se subió `.env` ni llaves, ni se mostraron ni se pidieron.
- No se entró con cuentas reales. Las de Juan Pablo y David salen en «Sugeridos» y en «Buscar estudiantes»; nunca se abrieron sus perfiles ni se les invitó.
- No se mandaron correos reales: todas las cuentas de prueba se crearon por la administración de Supabase, con el correo ya confirmado.
- El avance etapa por etapa quedó en `docs/encargos/AVANCE-RECLUTADOR.md`.

## Lo hecho por etapa

| Etapa | Commit | Qué |
|---|---|---|
| 0. Ubicarse | (en `AVANCE`) | Inventario de pantallas, llamadas y datos de muestra. Desde lo probado (`9856038`), David ya había arreglado a medias la 8 y la 16 en `main` |
| 1. Que compile | `8363c6a` | `import "client-only"` en `session.ts`, `api.ts` y `supabase/client.ts`; `.github/workflows/frontend.yml` (lint y build en cada push); `reclutador` en `backend.yml`; `NEXT_PUBLIC_PROVEEDORES` en Dockerfile y docker-compose. Mensajes propios de la falla 29 en el backend, con sus pruebas |
| 2. Sesión y cuenta | `d2176f8` | Sesión real (Supabase + `GET /yo`), guardia del reclutador, campana, Mi cuenta real, olvidé mi contraseña + `/restablecer`, botones de Google/Microsoft según la variable, login a 390 px |
| 3. Registro y perfil de empresa | `54cf721` | Perfil de empresa con el backend (datos, cultura, beneficios, logo y portada), sólo el administrador edita, cifras de `GET /panel`, aviso de «en revisión» |
| 4. Vacantes | `160b8b8` | Formulario de 5 pasos sobre un solo borrador, listas con buscador, Mis vacantes, detalle, Panel por estado, éxito, pausar/reanudar/cerrar/duplicar/borrar |
| 5. Candidatos y tablero | `5207e78` | Tablero por estados del backend, ficha del candidato, documentos reales, notas, entrevista, oferta, rechazo, sugeridos, buscar y guardados |
| 6. Notificaciones | `4ceadb7` | Cada notificación lleva a su pantalla; comprobadas con notificaciones reales |
| 7. Lo que queda | `9bc9ac5` | 404 en español, consola, logo; `frontend/.env.example` |
| 8. Comprobación completa | `f7da4fe` | Punta a punta desde cero, recorrido de todas las pantallas a 1440 y 390 px, dos arreglos que salieron ahí, `CLAUDE.md` al día, limpieza |
| 9. Informe | (commit de este informe) | Este informe |

## Las 34 fallas

| # | Falla | Qué se hizo | Quedó |
|---|---|---|---|
| 1 | La app no compila | El build ya pasaba en `main` (David). Se agregó `client-only` para que, si algo del servidor importa la sesión, el build lo diga claro, y lint + build en GitHub en cada push. Build y Docker pasan | Arreglada |
| 2 | No puede ver ni mover candidatos | Tablero con `GET /vacantes/{id}/postulaciones`; mover = invitar, entrevista, oferta o rechazar; ficha con documentos, notas, entrevistas, oferta e historial; sugeridos; buscar estudiantes y guardados | Arreglada |
| 3 | No se puede guardar ni administrar una vacante | El borrador queda en Mis vacantes; Editar abre vacantes reales y guarda en el backend; pausar, reanudar, cerrar, duplicar y borrar | Arreglada |
| 4 | Las notificaciones no llegan | Campana con `no-leidas` (al abrir cada pantalla y cada minuto) y lista real; abrir, «Leída» y «Leer todas» llaman al backend | Arreglada |
| 5 | Google y Microsoft dan un error técnico | Los botones sólo salen si su proveedor está en `NEXT_PUBLIC_PROVEEDORES` (D5). Hoy está vacía: sólo correo y contraseña | Arreglada (activarlos: ver «Pendiente») |
| 6 | «Contraseña actualizada» sin cambiarla | Primero se comprueba la actual; si está mal: «La contraseña actual no es correcta.» (D6) | Arreglada |
| 7 | Pantallas internas con la cuenta de ejemplo | Ya no hay cuenta demo; sin sesión → iniciar sesión y regresa a donde iba; registro a medias → su paso | Arreglada |
| 8 | Las fotos del registro no se guardan | El logo del registro se sube al backend; comprobado de punta a punta (`logo_url` guardado) | Arreglada |
| 9 | El detalle muestra datos que no son suyos | Todo sale de la vacante: modalidad, ciudad, fechas y el aviso según su estado | Arreglada |
| 10 | El Panel no distingue estados | Vacantes agrupadas por estado, con su número | Arreglada |
| 11 | «Invitación enviada» y equipo falsos | En vez de «Invitar», el texto de D8 con el dominio; el equipo sale de `GET /equipo`; cambiar papel y quitar sólo para el administrador; el nombre se guarda con `PATCH /yo` | Arreglada |
| 12 | Editar el perfil de la empresa no se guarda | `PATCH /empresa`, `PUT cultura`, `PUT beneficios`, `PUT imagen` | Arreglada |
| 13 | No se actualiza cuántos guardaron la empresa | La cifra sale de `GET /panel`; comprobada 0 → 1 cuando un estudiante la guarda | Arreglada |
| 14 | «¿Olvidaste tu contraseña?» no manda nada | Manda el enlace de Supabase y `/restablecer` pide la nueva (D7). Supabase acepta `http://localhost:3000/restablecer` como regreso | Arreglada |
| 15 | «Confirma tu correo» sigue pendiente | Primeros pasos usa la confirmación real del correo | Arreglada |
| 16 | Cada intento de publicar crea otro borrador | Se crea una vez; reintentar y publicar son sobre el mismo; catálogos de listas, nunca «la primera parecida» | Arreglada |
| 17 | Iniciar sesión no sirve en celular | Una columna a 390 px | Arreglada |
| 18 | «Descargar PDF» baja un HTML de muestra | «Ver» y «Descargar» abren el PDF real con una liga temporal nueva cada vez (D17) | Arreglada |
| 19 | No dice que una empresa en revisión no puede publicar | Aviso claro en Panel, Mis vacantes, formulario, detalle y Perfil de empresa; «Publicar» deshabilitado con explicación | Arreglada |
| 20 | El registro se salta los pasos 3 y 4 | El paso sale del backend: al volver a entrar, sigue donde se quedó | Arreglada |
| 21 | La pantalla de éxito tiene números fijos | Sólo con `?id=`, con los datos de esa vacante; sin id → Mis vacantes (D20) | Arreglada |
| 22 | La vista previa de «Preguntas» muestra otra cosa | El paso 5 muestra los documentos y las preguntas que se piden al aplicar | Arreglada |
| 23 | «Descarga la app» no lleva a nada | «¿Eres estudiante? Conoce la app» abre `/estudiantes`, que explica que la app todavía no está en las tiendas | Arreglada (los enlaces de las tiendas, cuando existan) |
| 24 | «Cómo es trabajar con ustedes» en otro lado | Tiene su propia sección | Arreglada |
| 25 | Al unirse dice «Tu correo coincide…» | Al unirse dice «Ya eres parte de {empresa}» con su propio texto | Arreglada |
| 26 | El borrador sólo dice que falta la descripción | Dice todo lo que falta y marca cada campo en su paso | Arreglada |
| 27 | Avisos en la consola | La app no escribe nada en la consola en ninguna pantalla (A, B y C, a 1440 y 390, más iniciar sesión, registro y restablecer). Lo único que aparece es la línea «Failed to load resource» que pone el propio navegador cuando el servidor contesta con un error que la pantalla sí maneja: el 404 de la página no encontrada, el 409 de `GET /yo` mientras el registro está a medias y los 422 de las reglas del backend (29). Quitarlas obligaría a cambiar esos códigos en el backend, que también usa la app del estudiante | Casi completa: queda lo que pone el navegador |
| 28 | Páginas no encontradas en inglés | `app/not-found.tsx`: «No encontramos esta página», «← Regresar» e «Ir al inicio»; también para ids mal formados | Arreglada |
| 29 | Backend: mensajes que no corresponden | «…todavía no puede pasar a Oferta: primero tiene que pasar por Entrevista.» y «…primero retira la oferta.», con sus pruebas; `docs/api.md` al día | Arreglada |
| 30 | El logo se encima con «Empresas» | Medido a 390, 600, 761, 820, 900, 1024, 1180, 1280 y 1440 px: nada se encima | Arreglada |
| 31 | Los tamaños se enciman | Rangos sin encimarse («11–20», «21–50», «51–200»…), los mismos en el registro y en Perfil de empresa; el elegido se guarda tal cual («201–1,000 personas» comprobado) | Arreglada |
| 32 | Con sesión, la principal muestra iniciar sesión | Con sesión, `/` lleva al Panel (o al paso del registro) | Arreglada |
| 33 | Fecha en hora universal | Todas las fechas en hora de México (D18) | Arreglada |
| 34 | El cuarto valor no responde ni dice por qué | «Puedes elegir hasta 3 valores. Quita uno para elegir otro.»; «Otro» cuenta como uno | Arreglada |

**«Hay un error al dar clic en…» (nota sin terminar de David).** Durante el trabajo salieron dos errores que no estaban en la lista; pueden ser esa nota:

- al seguir un borrador, lo que se escribía en el paso 1 justo después de abrirlo se perdía (una carga vieja del formulario lo pisaba);
- en el celular, el menú centrado cortaba «Panel» y no se podía deslizar hasta él.

Los dos quedaron arreglados en la etapa 8.

## Las mejoras de David (D12, D13, D14)

- **D12, nivel de cada habilidad: no se hizo.** `vacante_habilidad` sólo guarda `peso` y `orden`, no el nivel. Hace falta cambiar la base: queda para la plática de Juan Pablo y David.
- **D13, universidad nueva: no se hizo.** La lista con buscador sí está. El backend no tiene llamada para proponer universidades (sí para habilidades y valores) y agregarla pide cambiar la base o el backend de forma que conviene platicar.
- **D14, habilidades compartidas: no se tocó**, como dice el encargo.

## Pruebas

- **Backend:** 259 de 259 en cada etapa. Para la 29 se cambiaron 2 pruebas que pedían el mensaje viejo (ahora piden el nuevo, exacto) y se agregaron casos. No se quitó ni se debilitó ninguna.
- **Frontend:** `npm run lint` y `npm run build` sin errores en cada etapa.
- **En el navegador** (Playwright, en `C:\Scout\pruebas\reclutador\`, fuera del repositorio), un guion por etapa, todos con 0 fallas al final:
  - `e2`, `e2b`: sesión, cuenta y restablecer;
  - `e3`, `e3b`: perfil de empresa;
  - `e4`, `e4b`: vacantes;
  - `e5`: tablero y candidatos (26 comprobaciones);
  - `e6`: notificaciones (13);
  - `e7`: 404, consola y logo (18);
  - `e8a`, `e8b`, `e8c`: punta a punta y recorrido de pantallas.

## Camino de punta a punta (etapa 8)

Se borró todo lo de prueba y se empezó de cero. Las cuentas se crearon por la administración de Supabase. Lo de los estudiantes se hizo llamando al backend; todo lo de las reclutadoras, en las pantallas.

1. A registra **Prueba Scout** por la pantalla:
   - con logo (8) y tamaño «201–1,000 personas» (31);
   - con 2 valores más «Otro», y el cuarto se bloquea con su aviso (34);
   - queda verificada por dominio y edita el perfil.

   B se une. C se registra **en el celular (390 px)** y queda en revisión, con el aviso.
2. A guarda un borrador, sale, lo sigue, lo publica, lo pausa, lo reanuda y lo duplica.
3. El estudiante 1 da prioridad y la campana de A sube (a B también le llega).
4. A lo ve en el detalle y el tablero y lo invita arrastrando la tarjeta. El estudiante aplica con su CV.
5. A abre el CV real (PDF con liga temporal) y deja una nota compartida y otra privada. **B, en el celular, sólo ve la compartida.** A manda la liga de entrevista y hace la oferta; el estudiante la acepta: **contratado**.
6. El estudiante 2 aplica y A lo rechaza con motivo y mensaje. El estudiante ve el mensaje y no el motivo.
7. A intenta pasar al estudiante 2 de «Aplicó» a «Oferta» y ve «…primero tiene que pasar por Entrevista.».
8. A cierra la vacante.

**Las notificaciones llegaron a quien debían:**

- A y B: prioridad, «aplicó» (×2) y «aceptó tu oferta»;
- estudiante 1: invitación, entrevista y oferta;
- estudiante 2: invitación y rechazo.

**Resultado: 0 fallas.** Después se recorrieron todas las pantallas del reclutador con A (administradora), B (miembro) y C (en revisión), a 1440 y 390 px. La consola estuvo limpia y ninguna pantalla se ensancha en el celular.

**Limpieza:**

- **0** usuarios, **0** empresas, **0** vacantes, **0** filas y **0** archivos de `@prueba-scout.mx` y `@revision-scout.mx`;
- también se borró el valor «Curiosidad sin miedo» (id 17), que propuso el registro de A y nadie usaba;
- `claves.json` (las contraseñas de prueba) se borró.

No se borró ni cambió nada que no hubiera creado este encargo. Las 7 habilidades sin aprobar que hay en la base las propuso otra cuenta y se dejaron.

## Lo que se decidió sobre la marcha

- **Una sola fuente:** `lib/session.ts` = sesión de Supabase + `GET /yo` + `GET /reclutador/empresa`. Cada pantalla pide lo suyo con `api()` / `apiAll()`. Se borraron la cuenta demo y todos los componentes viejos: `CandidateModal`, `DocReview`, `CandidateProfile`, `PipelineBoard`, `PanelSwitch`, `EmptyState`, `mock-data.ts`, etc.
- **`window.history.replaceState` hace que Next vuelva a montar la pantalla.** Por eso, al crear el borrador, el formulario pasa con `router.replace` a `/vacancies/{id}/edit?paso=N`. Si «Publicar» falló sobre un borrador recién creado, se agrega `&publicar=1` para volver a marcar lo que falta.
- **Títulos que el backend no da:** las columnas vacías del tablero y las etiquetas del historial usan la tabla G2 del backend copiada en la pantalla, porque `etiqueta_reclutador` sólo viene en las postulaciones que existen.
- **Preferencias de notificaciones:** se quitaron de Mi cuenta porque el backend no las guarda.
- **Portada:** no hay «Quitar portada», porque el backend no tiene llamada para quitarla (sí para cambiarla).
- **Abrir documentos:** se abre la ventana sin `noopener`, porque con él `window.open` siempre regresa `null` y no se puede saber si el navegador la bloqueó. A la ventana nueva se le quita `opener`. Si el navegador la bloquea, aparece un enlace para abrirla a mano.
- **Tipos de notificación que sólo crean las tareas programadas** (`entrevista_hoy`, `cierra_pronto`, `nuevos_interesados`, `recordatorio_borrador`): no se dispararon, porque correr las tareas tocaría datos reales. Su liga sigue la misma regla, ya comprobada:
  - con vacante → su detalle;
  - borrador → editar.
- **Avisos de verificación** (`sistema` sin vacante): llevan a Perfil de empresa.
- **Pruebas y super likes:** la base cuenta 5 prioridades por estudiante en 7 días. El guion del tablero usa el primer estudiante de prueba que tenga prioridades libres y, si no hay, crea otro de `@prueba-scout.mx`. Todos se borraron al final.

## Pendiente

- **GitHub Actions (Juan Pablo):** no se pudo ver si los flujos pasaron en GitHub. El repositorio es privado, aquí no está `gh` y el navegador no tiene sesión en GitHub. Hay que revisarlo en la pestaña Actions de la rama `reclutador`, con los flujos `frontend.yml` (nuevo) y `backend.yml`.
- **Google y Microsoft (Juan Pablo):** para mostrar sus botones hay que activarlos en Supabase, con sus llaves, y poner `NEXT_PUBLIC_PROVEEDORES=google,azure` (ver `frontend/.env.example`). No se cambió ningún ajuste.
- **Al publicar la web:** agregar la dirección pública de `/restablecer` a las direcciones de regreso de Supabase. Hoy está aceptada `http://localhost:3000/restablecer`.
- **Plática Juan Pablo y David:**
  - D12, nivel por habilidad: cambia la base;
  - D13, universidades nuevas;
  - D14;
  - el algoritmo de match.
- **Enlaces reales** de la app del estudiante en las tiendas, y de Términos y Aviso de privacidad.
- **Falla 27:** si se quiere que la consola quede en blanco incluso con esos errores, el backend tendría que contestar 200 con una marca en vez de 409 o 422. Se decide con David porque cambia la forma de las llamadas para las dos apps.

## Lo que David tiene que saber

**Archivos compartidos que cambiaron:**

- `docker-compose.yml` y `frontend/Dockerfile`: la variable `NEXT_PUBLIC_PROVEEDORES` (vacía = sólo correo).
- `.github/workflows/frontend.yml` (**nuevo**): `npm ci`, lint y build del frontend en cada push.
- `.github/workflows/backend.yml`: también corre en la rama `reclutador`.
- `docs/api.md`: los mensajes nuevos de los cambios de estado que no se permiten (falla 29).
- `CLAUDE.md`: se actualizaron **sólo** las partes del reclutador (rutas, sesión, datos, reglas y pantallas). La sección de `student/` quedó igual.
- `frontend/.env.example` (**nuevo**) y `frontend/.gitignore` (ahora deja subir `.env.example`).

**Backend:**

- **No hay llamadas nuevas.** La forma de las respuestas no cambió.
- Lo único que cambió son los mensajes de 422 `regla_de_negocio` al mover una postulación (`app/estados.py`, `mensaje_de_cambio`):
  - si se salta un paso hacia adelante: «Esta postulación todavía no puede pasar a {X}: primero tiene que pasar por {Y}.»;
  - si se quiere rechazar con una oferta pendiente: «No se puede rechazar a alguien con una oferta pendiente: primero retira la oferta.»;
  - lo demás sigue igual («Esta postulación ya no se puede mover a {X}.»).

  Si la app del estudiante compara el texto del mensaje, hay que revisarla.
- La base no cambió.
