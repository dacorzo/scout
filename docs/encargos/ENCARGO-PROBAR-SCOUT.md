# Encargo — Probar Scout completo

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 3-dic-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Qué se prueba:** la rama `main`, que ya tiene el frontend de David y el backend de Juan Pablo.

## Qué es

Probar Scout de punta a punta **como lo usaría una persona**: las pantallas de las dos apps (reclutador y estudiante), hablando con el backend, con la base y el inicio de sesión de Supabase de verdad.

La prueba se reparte:

- **Claude Code hace la mayor parte:** todo lo que se puede recorrer con el navegador automático y los usuarios de prueba (etapas 0 a 6).
- **Juan Pablo y David prueban lo que sólo una persona puede probar:** entrar con sus cuentas de verdad, usarlo en su celular, decir si se entiende y si se ve como se diseñó. Claude Code les deja la lista con los pasos y les pide hacerlo (parte «Pruebas para Juan Pablo y David»).

El resultado es **un informe de fallas** que junta lo de los tres. Este encargo **no arregla nada**: no cambia código, no hace commits y no sube nada. Juan Pablo decide después qué se arregla y quién lo arregla.

Antes de empezar, leer:

- `docs/encargos/INFORME-BACKEND-COMPLETO.md`, sobre todo «Campos de las pantallas de David que no encajan» y «Lo que David tiene que saber»;
- `docs/api.md`;
- `backend/scripts/prueba_supabase.py`, que ya sabe crear usuarios de prueba, iniciar sesión con ellos y borrar todo al final.

## Cómo trabajar para no detenerse

Juan Pablo pidió que este encargo **termine completo sin pararse a preguntar.** Por eso:

1. **Si aparece algo no previsto,** se elige lo más conservador: lo que no cambia código, no borra datos y no toca nada de nadie más. Se anota en el informe y se sigue.
2. **Si una pantalla falla,** se anota la falla, se toma la captura y se sigue con lo demás. Si esa falla impide seguir un recorrido, se intenta llegar al mismo punto por otro camino (otra pantalla, o la llamada directa al backend sólo para preparar los datos) y se anota que se hizo así. Lo que de plano no se pueda probar queda como «no se pudo probar», con su motivo.
3. **Supabase:** Juan Pablo autorizó, sin preguntar:
   - crear usuarios de prueba, empresas, vacantes, documentos y todo lo que haga falta para los recorridos, **sólo con correos de los dominios de prueba** (`@prueba-scout.mx` y `@revision-scout.mx`);
   - borrarlos al final, con todo lo que crearon.

   No se borra ni se cambia ningún dato que no haya creado este encargo.
4. **Si falta una llave,** se salta sólo lo que la necesita, se anota y se sigue. Nunca se piden llaves en el chat ni se muestran sus valores.
5. **Avance:** al terminar cada etapa se actualiza `C:\Scout\pruebas\AVANCE-PRUEBAS.md` con lo hecho, las fallas encontradas hasta ahí y qué usuarios de prueba existen. Si la sesión se corta o se llena la memoria de la conversación, **lo primero es leer ese archivo y seguir desde donde quedó**, sin repetir lo hecho.
6. **Pedirles pruebas no detiene el trabajo.** Claude Code les manda la lista y sigue con lo suyo sin esperar. Si a media prueba aparece algo que sólo una persona puede comprobar, se agrega a la lista, se les avisa en una línea y se sigue.
7. **Sólo se detiene** si para seguir habría que hacer algo de «Lo que no se hace». En ese caso, se salta esa parte, se anota y se sigue.

## Dónde se trabaja

- **No se cambia de rama en `C:\Scout\repo`** (ahí está el trabajo de Juan Pablo en `backend`). Se hace una copia aparte de `main` con `git worktree add C:\Scout\prueba-main origin/main` (después de `git fetch`).
- Los archivos `.env` no viajan con Git: se copian a la copia aparte desde `C:\Scout\repo` (`backend/.env`). Para el frontend hacen falta `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: si no existen, se toman de `SUPABASE_URL` y `SUPABASE_ANON_KEY` del `backend/.env` (son las públicas). Nunca se muestran sus valores.
- Todo lo que produzca la prueba vive **fuera del repositorio**, en `C:\Scout\pruebas\`:
  - `recorridos\` — los guiones del navegador (Playwright, instalado ahí mismo, no en el repositorio);
  - `capturas\` — una captura por pantalla visitada y una por cada falla, con nombre que diga recorrido, paso y pantalla (`C03-aplicar-sin-cv.png`);
  - `AVANCE-PRUEBAS.md`.
- Al final se quita la copia aparte (`git worktree remove`) y se detiene Docker.

## Usuarios de prueba

Se crean con la interfaz de administración de Supabase, con correo ya confirmado, como en `prueba_supabase.py`:

| Quién | Correo | Para qué |
|---|---|---|
| Reclutadora A | `ana@prueba-scout.mx` | Registra la empresa «Prueba Scout» (sitio `prueba-scout.mx`; se verifica sola por dominio) |
| Reclutador B | `beto@prueba-scout.mx` | Se une a la misma empresa |
| Reclutadora C | `carla@revision-scout.mx` | Registra otra empresa cuyo sitio no coincide con el correo, para que quede **en revisión** |
| Estudiante 1 | `est1@prueba-scout.mx` | Llega hasta contratado |
| Estudiante 2 | `est2@prueba-scout.mx` | Lo rechazan |
| Estudiante 3 | `est3@prueba-scout.mx` | Declina la invitación |
| Estudiante 4 | `est4@prueba-scout.mx` | Aplica y se retira |

**Inicio de sesión:** las pantallas ofrecen entrar con Google (y otros). Con cuentas inventadas no se puede pasar por Google, así que:

- se revisa que cada botón de inicio de sesión **abra la página del proveedor** (sin entrar con ninguna cuenta real de nadie);
- para los recorridos, se inicia sesión con correo y contraseña de los usuarios de prueba y se pone esa sesión en el navegador, como la dejaría Supabase al regresar del proveedor;
- si las pantallas no aceptan una sesión puesta así, se anota como «no se pudo probar» y se prueba lo demás llamando al backend con esos usuarios, para separar qué falla es de las pantallas y cuál del backend.

Para los documentos, se usan PDF pequeños hechos para la prueba (un CV, una carta de motivación, y uno de más de 5 MB para el caso de error).

## Etapas

0. **Ubicarse.**
   - `git fetch`, copia aparte de `main`, `.env` en su lugar. Anotar en `AVANCE` el commit de `main` que se prueba.
   - **Revisar qué trae `main`:** qué pantallas hay de cada app y cuáles ya hablan con el backend. La última vez que se vio `main` desde aquí (30-nov, `c25327f`), el reclutador todavía usaba datos de muestra (`mock-data.ts`) y no había app del estudiante. Si `main` sigue así en alguna parte, **esas pantallas no se prueban como si funcionaran**: se anotan en el informe como «todavía con datos de muestra» o «no existe», y se prueba lo que sí está conectado.
   - Hacer una tabla de todas las pantallas de las dos apps, con su dirección y si están conectadas. Es la lista que se recorre en las etapas 2 a 5.
1. **Que arranque y las pruebas automáticas.**
   - `docker compose up --build`: las dos partes arrancan, `/health/listo` contesta con la versión `0004_…`, y la página principal abre en `http://localhost:3000`.
   - `ORIGENES_PERMITIDOS` del backend trae `http://localhost:3000`; si no, anotarlo (y, sólo para esta prueba, ponerlo en el `.env` de la copia aparte).
   - Backend: las 259 pruebas (`pytest`) pasan en `main`.
   - Frontend: `npm run lint` y `npm run build` sin errores. Anotar los avisos.
   - **Ya que arranca, escribir `C:\Scout\pruebas\PRUEBAS-PARA-USTEDES.md`** (parte «Pruebas para Juan Pablo y David») y mandarle a Juan Pablo en el chat un mensaje corto: que ya pueden probar, dónde está la lista y cuánto tiempo les toma más o menos. Después seguir con la etapa 2 sin esperar.
2. **Recorrido del reclutador** (con A, B y C).
   - Registro de empresa (A se verifica sola; C queda en revisión), unión de B, equipo (cambiar papel, no poder quitar al último administrador), perfil de la empresa.
   - Vacante en sus 5 pasos: guardar borrador, salir y volver, publicar con datos faltantes (tiene que decir **todo** lo que falta), publicar bien. Mis vacantes con sus números. Pausar, reanudar, duplicar, cerrar, borrar un borrador.
   - C intenta publicar: tiene que salir un mensaje claro de que su empresa está en revisión.
   - Panel.
3. **Recorrido del estudiante** (con los 4 estudiantes).
   - Registro con las casillas de mayor de edad y términos, perfil paso a paso, terminar registro (y tratar de terminarlo con algo faltante).
   - Documentos: subir CV, subir otro, cambiar el predeterminado, borrar, abrir la liga. Subir algo que no es PDF y uno de más de 5 MB.
   - Inicio, Descubrir con filtros, X y «deshacer» (dentro de los 10 segundos y después), corazón, estrella, ficha de la vacante con su match, guardar vacante y empresa, perfil de la empresa, guardadas.
   - Sexta estrella de la semana: tiene que salir «Ya usaste tus 5 prioridades de esta semana.».
4. **El camino de una postulación entre las dos apps.**
   - Estudiante 1: corazón → A lo ve como interesado → lo invita → el estudiante aplica con CV, carta y respuestas (primero intentar sin CV y sin una respuesta obligatoria) → A revisa documentos y deja notas (una compartida, una privada; B sólo ve la compartida) → entrevista con liga → el estudiante agenda la hora → oferta → el estudiante acepta → contratado.
   - Estudiante 2: invitación directa → aplica → lo rechazan con motivo y mensaje (el estudiante ve el mensaje, nunca el motivo ni las notas).
   - Estudiante 3: lo invitan y declina.
   - Estudiante 4: aplica y se retira.
   - En el tablero de candidatos, intentar un movimiento que no se permite (por ejemplo de «Aplicó» a «Oferta», o rechazar desde Oferta): tiene que salir el mensaje propio, nunca uno técnico.
   - Candidatos sugeridos, buscar estudiantes, guardar candidatos, ver el perfil y el CV del candidato.
5. **Notificaciones, permisos y lo de siempre.**
   - **Notificaciones:** en cada paso de la etapa 4, la campanita de quien debe sube y la notificación lleva a la pantalla correcta. Nadie más recibe nada. Marcar leída y leer todas.
   - **Permisos desde el navegador:** sin sesión, abrir directo la dirección de una pantalla interna; un estudiante abre una dirección del reclutador; C abre por dirección una vacante o un candidato de la empresa de A; un estudiante abre la postulación de otro. Nada ajeno se tiene que ver ni cambiar.
   - **En cada pantalla visitada:**
     - errores en la consola del navegador y llamadas al backend que fallan;
     - mensajes de error claros y en español (ninguno crudo, en inglés o con nombres internos);
     - pantalla vacía, «cargando» y error, que se vean bien;
     - botones o ligas que no hacen nada o llevan a una página rota;
     - textos con acentos y ñ bien escritos;
     - que se vea bien en computadora (1440 px de ancho) y en celular (390 px).
   - **Lo que ya se sabía:** por cada punto de «Campos de las pantallas de David que no encajan» del informe del backend, decir si **sigue pasando** o ya quedó.
   - **Tiempos:** anotar cuánto tarda cada pantalla en mostrarse. Desde la computadora, cada llamada a Supabase tarda alrededor de 2 s (está en el informe del backend), así que eso **no** cuenta como falla. Sí cuenta si una pantalla tarda más de 10 s o se queda cargando.
6. **Limpieza y cierre.**
   - Borrar todo lo creado: archivos en Storage, las empresas y los usuarios de Supabase (lo demás se va en cascada). Se puede reusar la limpieza de `prueba_supabase.py`, ampliada a los dos dominios de prueba, **en `C:\Scout\pruebas\`, no en el repositorio**.
   - Comprobar que quedaron **0** usuarios, empresas, filas y archivos de `@prueba-scout.mx` y `@revision-scout.mx`. Si algo queda, volver a correr la limpieza.
   - **No se borran** las cuentas que Juan Pablo o David crearon con su correo de verdad, ni lo que hicieron con ellas: se listan en el informe (correo y qué crearon) y Juan Pablo decide.
   - Confirmar con `git status` que `C:\Scout\repo` quedó igual que al empezar (misma rama y sin cambios nuevos).
7. **Juntar lo de Juan Pablo y David y cerrar.**
   - Preguntarle a Juan Pablo en el chat cómo les fue con su lista (o leer lo que anotaron en `PRUEBAS-PARA-USTEDES.md`).
   - Pasar cada cosa que encontraron al informe como falla, con el mismo formato, y marcar que la encontró una persona. Si algo que reportan no se entiende, preguntar una sola vez; si no contestan, anotarlo tal como lo dijeron.
   - Si todavía no han probado, el informe sale igual, con su lista marcada como «pendiente», y se agrega lo suyo cuando lo manden.
   - Quitar la copia aparte y detener Docker **cuando ya no la necesiten** para su lista.
   - Escribir el informe.

## Pruebas para Juan Pablo y David

Claude Code escribe esta lista en `C:\Scout\pruebas\PRUEBAS-PARA-USTEDES.md`, **en palabras normales y con pasos cortos**, para que la sigan sin leer este encargo. Cada prueba lleva: quién la hace, dónde (dirección o pantalla), los pasos, qué debería pasar, y una casilla con espacio para anotar «bien» o qué vieron (con captura si se puede).

Al principio de la lista va cómo entrar: en la computadora de Juan Pablo, `http://localhost:3000` mientras Claude Code tenga Scout corriendo. David, desde su computadora, levanta `main` con `docker compose up` y las llaves que Juan Pablo le pase por privado; si no puede, sus pruebas las hace Juan Pablo.

Lo que les toca, porque Claude Code no lo puede comprobar bien solo:

| # | Quién | Qué |
|---|---|---|
| H1 | Juan Pablo | **Entrar de verdad con Google** (y con cada proveedor que ofrezca la pantalla) en la app del estudiante y en la del reclutador: cuenta nueva, salir, volver a entrar. Que regrese a Scout y no a una página de error |
| H2 | David | Lo mismo que H1 con su cuenta, para ver qué pasa con una segunda persona de verdad |
| H3 | Juan Pablo | **En su celular de verdad**, como estudiante: registro, subir un CV desde el celular, Descubrir (deslizar, X, corazón, deshacer), aplicar. Que nada quede tapado por el teclado ni se salga de la pantalla |
| H4 | Los dos a la vez | Juan Pablo como reclutador y David como estudiante (o al revés): el estudiante da corazón, el reclutador lo invita, el estudiante aplica. Que la notificación le llegue al otro y diga lo que pasó |
| H5 | Juan Pablo | En el tablero de candidatos, **arrastrar tarjetas con el ratón** entre columnas: que se sienta bien y que lo que no se permite se explique |
| H6 | Juan Pablo | Abrir los PDF (CV y documentos de la postulación) y la liga para agendar entrevista, en computadora y celular |
| H7 | David | **Que las pantallas se vean como las diseñó**: colores, letras, espacios, imágenes. Anotar lo que no quedó igual |
| H8 | Los dos | Hacer el camino completo de su lado **sin ayuda** y anotar dónde dudaron, qué no se entendió o qué esperaban que pasara y no pasó |

Si Claude Code encuentra en sus recorridos algo más que sólo una persona puede decidir (por ejemplo, si un texto se entiende o si algo «se siente lento»), lo agrega al final de la lista como H9, H10… y les avisa.

## Cómo se anota cada falla

| Campo | Qué lleva |
|---|---|
| Número | F01, F02… |
| Gravedad | **Bloquea** (no deja terminar algo que una persona necesita hacer) · **Importante** (funciona mal o muestra algo indebido, pero se puede seguir) · **Detalle** (texto, diseño, algo que confunde) |
| Dónde | App, pantalla y dirección |
| Pasos | Qué se hizo, en orden, para que alguien más lo repita |
| Qué pasó y qué debía pasar | En palabras normales |
| De quién es | **Pantallas** (David), **Backend** (Juan Pablo) o **Los dos** (no se ponen de acuerdo). Para decidirlo se mira la llamada al backend: si el backend contestó bien y la pantalla lo mostró mal, es de pantallas; si el backend contestó mal, es del backend |
| Prueba | Nombre de la captura y, si aplica, la llamada que falló con su respuesta (sin comprobantes ni llaves) |

**Cualquier cosa que deje ver o cambiar algo ajeno es siempre «Bloquea»**, aunque parezca menor.

## Informe final

En `C:\Scout\repo\docs\encargos\INFORME-PROBAR-SCOUT.md`, **sin commit** (lo sube Juan Pablo si quiere), con el formato de los anteriores:

- qué commit de `main` se probó;
- resumen: cuántas fallas hay de cada gravedad y de quién son;
- la tabla de pantallas de la etapa 0, con su estado (funciona · funciona con fallas · todavía con datos de muestra · no existe · no se pudo probar);
- resultado de la etapa 1 (arranque, pruebas del backend, lint y build);
- todas las fallas, ordenadas de más grave a menos;
- lo que sí funciona, por recorrido;
- qué pasó con cada punto ya conocido de «Campos de las pantallas de David que no encajan»;
- los tiempos de cada pantalla;
- resultado de la limpieza;
- lo que no se pudo probar y por qué;
- cómo les fue a Juan Pablo y David con su lista, prueba por prueba (o «pendiente»), y las cuentas de verdad que quedaron en Supabase;
- al final, **dos listas cortas**: «Para David (pantallas)» y «Para Juan Pablo (backend)», cada una con sus fallas en el orden en que conviene arreglarlas.

Avisarle a Juan Pablo en pocas líneas: cuántas fallas hay, cuántas bloquean, y dónde está el informe.

## Lo que no se hace

- **No cambiar código** de ninguna parte (ni pantallas, ni backend, ni base, ni pruebas), aunque la falla sea obvia y el arreglo de una línea.
- No hacer commits, no `git push`, no cambiar de rama en `C:\Scout\repo`, no unir nada y no abrir solicitudes de unión.
- No correr migraciones ni cambiar tablas en Supabase.
- No correr las tareas automáticas contra Supabase (cerrarían o vencerían datos que no son de la prueba).
- No borrar ni cambiar en Supabase datos que no haya creado este encargo.
- Claude Code no entra con cuentas reales de nadie (Google, correo); eso lo hacen Juan Pablo y David.
- No borrar las cuentas de verdad de Juan Pablo o David ni lo que hicieron con ellas.
- No subir `.env` ni llaves, no mostrarlas y no pedirlas en el chat. Los registros y capturas no llevan comprobantes ni llaves.
- No publicar nada en ningún servicio.

## Terminado quiere decir

- [ ] Se probó el commit más reciente de `main`, y está anotado cuál fue.
- [ ] Cada pantalla de las dos apps está en la tabla con su estado.
- [ ] Las etapas 0 a 7 están hechas, o lo que no se pudo está anotado con su motivo.
- [ ] Juan Pablo y David recibieron su lista, y lo que encontraron está en el informe (o marcado como pendiente).
- [ ] Cada falla tiene gravedad, pasos, de quién es y su captura.
- [ ] En Supabase no quedó nada de los dominios de prueba.
- [ ] `C:\Scout\repo` quedó igual que al empezar: misma rama, sin cambios y sin commits nuevos.
- [ ] El informe está en `docs/encargos/` y Juan Pablo recibió el aviso.
