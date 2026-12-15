# Encargo — Dejar Scout listo para publicarse en internet

**Para:** Claude Code, en la computadora de Juan Pablo, abierto en `C:\Scout\repo`
**Fecha:** 15-dic-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)
**Rama:** `publicar`, nueva, desde `origin/main` recién traído (`git fetch`). Debe incluir el commit `843cd6d` (unión de la solicitud 15, la del agente de IA).

## Qué es

Hoy Scout sólo funciona en las computadoras de Juan Pablo y David. Se va a publicar en **Render** (gratis) para que cualquiera lo use desde un navegador:

| Servicio en Render | Carpeta | Qué es | Dirección esperada |
|---|---|---|---|
| `scout-fdd-api` | `backend/` | El backend, con el agente de IA | `https://scout-fdd-api.onrender.com` |
| `scout-fdd-reclutador` | `frontend/` | La app del reclutador | `https://scout-fdd-reclutador.onrender.com` |
| `scout-fdd-estudiante` | `student/` | La app del estudiante, en su versión para navegador | `https://scout-fdd-estudiante.onrender.com` |

Este encargo deja el código listo y abre la solicitud de unión. **No publica nada:** crear los servicios, poner las llaves y cambiar Supabase lo hacen Juan Pablo y Claude (en el chat) después de que David una.

## Lo que ya se comprobó (15-dic-2026)

- Las dos apps compilan: `npm run build` en `frontend/` y `npx expo export -p web` en `student/` (sale en `student/dist`).
- La app del estudiante abre en navegador: inicio, iniciar sesión y crear cuenta se ven bien a 390 px, sin errores en la consola. No se probó con sesión iniciada.
- Fallas que sólo salen en el navegador:
  1. **No se pueden subir archivos** (CV, carta, foto, portada). `upload()` en `student/src/lib/live.ts` arma la parte del archivo con `{ name, type, bytes }`, que sirve en el celular; en un navegador, `FormData` la convierte en texto.
  2. **Los avisos de error no aparecen.** `Alert.alert` no hace nada en `react-native-web`. Se usa en `(tabs)/_layout`, `(tabs)/discover`, `(tabs)/profile`, `apply`, `interview`, `offer` y `register`.
  3. **En una pantalla ancha todo se estira** (el botón «Crear cuenta» ocupa todo el ancho y en iniciar sesión sólo se ve la ilustración).
- Falla que también sale en el celular: **«¿Olvidaste tu contraseña?» de la app del estudiante dice que mandará un correo, pero no manda nada** (`student/src/app/login.tsx`, sólo hace `setResetSent(true)`).
- `docs/publicar.md` está atrasado: habla de la migración 0004 y de la rama `backend`.

## Cómo trabajar para no detenerse

1. **Las decisiones ya están tomadas** (abajo). Si algo no está previsto, se elige lo más conservador, se anota y se sigue. Se termina completo sin parar a preguntar.
2. **Se trabaja por etapas.** Al terminar cada una: pruebas en verde, commit, `git push` y `docs/encargos/AVANCE-PUBLICAR.md` al día (qué está hecho, en qué commit y qué falta).
3. **Si la sesión se corta,** primero se lee `AVANCE-PUBLICAR.md` y se sigue desde ahí.
4. **Llaves:** nunca se muestran, se piden en el chat ni se suben. De `backend/.env` y `.env` sólo se lee lo necesario, sin imprimir valores.
5. **`student/` es de David.** Los cambios ahí son sólo los de este encargo, lo más chicos posible, y **en el celular todo se queda igual** (salvo la recuperación de contraseña). Si `origin/main` ya trae alguno arreglado, no se rehace.
6. **Si una prueba de antes se rompe,** se arregla. Nunca se borra ni se debilita.

## Decisiones

| # | Tema | Queda así |
|---|---|---|
| P1 | Dónde | Todo en Render, plan gratis, región **Oregon** (la base de Supabase está en `us-west-2`, que es la misma zona). |
| P2 | Cómo se crean los servicios | Con un archivo `render.yaml` en la raíz, que crea los tres de una vez. `docs/publicar.md` trae además los mismos datos para crearlos a mano, por si el archivo no se pudiera usar. |
| P3 | Llaves | En `render.yaml` van con `sync: false` (Render las pide al crear y no quedan en el repositorio): `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `ANTHROPIC_API_KEY`. |
| P4 | Datos que no son secretos | Van escritos en `render.yaml`: las direcciones, `SUPABASE_URL` y la llave **publicable** de Supabase (`sb_publishable_…`), que de todos modos llega a cada navegador. Si el valor que hay en `.env` no empieza con `sb_publishable_`, no se escribe: va con `sync: false`. |
| P5 | Un solo proceso | `WEB_CONCURRENCY=1` en Render: el plan gratis tiene poca memoria y Supabase permite pocas conexiones a la vez (cada proceso abre hasta 10). |
| P6 | El plan gratis se duerme | Tras 15 minutos sin visitas se apaga, y la siguiente visita tarda alrededor de un minuto. No se paga ni se monta nada para mantenerlo despierto. Las tareas automáticas ya corren un minuto después de prender y luego cada hora: **la IA une lo pendiente cada vez que alguien despierta el backend**. Eso basta. |
| P7 | Que no parezca descompuesto al despertar | En las dos apps, si una llamada tarda más de 5 segundos, se muestra «Estamos prendiendo Scout. Puede tardar un minuto.» y se quita al contestar. Ninguna llamada se corta antes de 90 segundos. |
| P8 | App del estudiante en computadora | En navegador y con la ventana de más de 500 px de ancho, la app se ve en una columna centrada de 430 px, con el fondo verde de la marca a los lados. Ventanas, hojas y avisos quedan dentro de la columna. |
| P9 | Google, Microsoft y Apple | No se activan. Se quedan como están. |
| P10 | Repositorio público y licencia | **No se toca:** los deciden Juan Pablo y David. Sólo se revisa que se pueda hacer público sin riesgo (etapa 5). |

## Etapas

### 0. Ubicarse
- `git fetch`, rama `publicar` desde `origin/main`, confirmar que incluye `843cd6d`.
- Correr las pruebas del backend, `npm run lint` y `npm run build` en `frontend/`, y `npx tsc --noEmit` y `npx expo lint` en `student/`. Anotar cómo estaban **antes** de cambiar nada.
- Este encargo entra en el primer commit.

### 1. App del estudiante en navegador
- **Archivos:** en `upload()`, si es navegador, se lee la dirección local con `fetch(uri)` → `blob()` y se agrega como archivo de verdad con su nombre. El tipo de una foto sale del `blob`, no de la terminación de la dirección (en navegador es `blob:…` y no tiene). En el celular no cambia nada.
- **Avisos:** una función propia en `student/src/lib/` que en celular llama a `Alert.alert` y en navegador muestra el aviso en pantalla (si trae botones para elegir, también funcionan). Se cambian **todas** las llamadas a `Alert.alert`.
- **Ancho:** P8. Cuidado con lo que se calcula con el ancho de la ventana (`useWindowDimensions`, `Dimensions`): debe usar el de la columna.
- **Contraseña olvidada:** pide el correo, manda el enlace de Supabase y lleva a una pantalla nueva `/restablecer` de la app del estudiante en navegador, donde se escribe la contraseña nueva. El enlace siempre apunta a `EXPO_PUBLIC_WEB_URL` (variable nueva), también si se pidió desde el celular. Si Supabase falla (por ejemplo, demasiados correos), se dice. Para probarla no se manda correo: hoy Supabase sólo se los entrega a los miembros del proyecto, 2 por hora. Se pide el enlace con la llave de servicio, como en `scripts/prueba_supabase.py`, y se abre. El correo de verdad se prueba al publicar. El mensaje no revela si el correo existe.
- **Confirmar el correo:** al crear la cuenta se manda `emailRedirectTo` con `EXPO_PUBLIC_WEB_URL`, para que el enlace abra la app del estudiante y no la del reclutador.
- Crear `student/.env.example` con `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` y `EXPO_PUBLIC_WEB_URL`, cada una con su comentario.

### 2. Aviso de que está prendiendo
P7 en `frontend/src/lib/api.ts` y `student/src/lib/api.ts`, con un componente por app. Probarlo con un backend que tarde 20 segundos a propósito.

### 3. `render.yaml`
Revisar los nombres de los campos en la documentación de Render (`render.com/docs/blueprint-spec`) y validar el archivo contra su esquema.

- **`scout-fdd-api`:** `type: web`, `runtime: docker`, `plan: free`, `region: oregon`, `branch: main`, `rootDir: backend`, `healthCheckPath: /health`. Variables: las tres de P3, `SUPABASE_URL`, `ORIGENES_PERMITIDOS` (las direcciones de las dos apps, sin diagonal final), `ENTORNO=produccion`, `TAREAS_AUTOMATICAS=true`, `WEB_CONCURRENCY=1`.
- **`scout-fdd-reclutador`:** `type: web`, `runtime: node`, `plan: free`, `region: oregon`, `rootDir: frontend`, construir con `npm ci --include=dev && npm run build`, arrancar con `npm start`. Variables: `NODE_VERSION` (22), `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- **`scout-fdd-estudiante`:** `type: web`, `runtime: static`, `rootDir: student`, construir con `npm ci --include=dev && npx expo export -p web`, publicar `dist`, y una regla que mande cualquier ruta a `/index.html` (si no, recargar `/discover` da error). Variables: `NODE_VERSION` (22) y las cuatro `EXPO_PUBLIC_…`.

Comprobar en la computadora cada comando tal como lo va a correr Render: el backend con su `Dockerfile` (si Docker está prendido; si no, se anota), con `ENTORNO=produccion`, un proceso y `PORT` distinto de 8000.

### 4. Prueba de punta a punta en navegador
Con el backend y las dos apps ya construidas (no en modo de desarrollo) corriendo en la computadora, contra Supabase. Se autoriza crear usuarios de prueba **sólo** del dominio inventado `@prueba-scout.mx`, como hace `scripts/prueba_supabase.py`, y **al final se borra todo lo que se creó**, comprobando que no quedó nada.

- Reclutador: entrar, publicar una vacante que pida Excel.
- Estudiante en navegador, a 390 px y a 1280 px: entrar, completar el registro **subiendo un CV en PDF y una foto**, ver la vacante, «Me interesa».
- Reclutador: invitar. Estudiante: aplicar con documentos. Reclutador: abrir el PDF.
- Provocar un error (un archivo que no es PDF, backend apagado) y ver que el aviso sí aparece.
- Recargar la página en `/discover` y `/profile`: no da error y la sesión sigue.
- **La IA:** el estudiante propone «Eccel» con «Otra»; se corre **sólo la tarea que une catálogos**, no `python -m scripts.tareas` completo, porque ése también cierra postulaciones y manda avisos de cuentas reales; su perfil y el match usan Excel. Anotar el costo con `python -m scripts.costos_ia --dias 1`. Antes de correr la tarea se revisa que no haya otras propuestas pendientes; si las hay, esta parte se salta y se anota. La equivalencia «eccel» → Excel y lo anotado en `uso_ia` y `union_catalogo` se quedan.

Guardar capturas de las pantallas principales fuera del repositorio, en `C:\Scout\pruebas\publicar\`.

### 5. Que se pueda hacer público
Revisar **todo el historial** de Git (todas las ramas) con `gitleaks` o algo equivalente, buscando llaves, contraseñas y archivos `.env`. Revisar también que los PDF y las fotos de ejemplo no sean de personas reales. Una revisión rápida del 15-dic no encontró llaves reales. Si aparece algo, **no se reescribe el historial**: se pone al principio del informe qué es y qué llave hay que cambiar, sin copiarla.

### 6. Documentos
- **`docs/publicar.md`,** rehecho: pasos en orden para crear los servicios con `render.yaml`, los mismos datos para hacerlo a mano, qué cambiar si Render da otra dirección (los nombres pueden estar ocupados), Supabase (Site URL, Redirect URLs y correo propio para mandar los enlaces), cómo comprobar que quedó y qué hacer cuando venza la llave de la IA (**6 de enero de 2027**). La versión de la base que debe salir en `/health/listo` es la última migración del código.
- **`README.md`:** qué es, las tres direcciones (marcadas «por confirmar» hasta publicar), que la primera visita puede tardar un minuto, y cómo correrlo en una computadora: backend y reclutador con Docker, y la app del estudiante con Expo o en navegador.
- **`CLAUDE.md`:** la parte de la app del estudiante, si cambió algo.
- **GitHub Actions:** un archivo que compile y revise `student/` en cada solicitud de unión que la toque, como ya existe para `frontend/`.

### 7. Solicitud de unión
- `git push` y abrir la solicitud de `publicar` a `main`, con un resumen para David: qué cambió en `student/` y por qué, y que en el celular todo sigue igual salvo la recuperación de contraseña.
- Si no se puede abrir desde la computadora, dejar en el aviso final la liga para abrirla y el texto listo.
- Comprobar que GitHub queda en verde, si se puede ver. **No se une:** la une David, con «Create a merge commit».

## Informe final

En `docs/encargos/INFORME-PUBLICAR-SCOUT.md`: lo hecho por etapa con su commit, pruebas antes y después, qué pasó en la prueba de punta a punta, el resultado de la revisión del historial, lo decidido sobre la marcha y lo pendiente. A Juan Pablo se le avisa en pocas líneas, con la liga de la solicitud.

## Lo que no se hace

- No crear cuentas ni servicios en Render, ni cambiar ajustes de Supabase.
- No unir a `main`, no usar `git push --force` y no reescribir el historial.
- No hacer público el repositorio ni elegir licencia.
- No cambiar la base de datos ni agregar migraciones. No tocar en Supabase más datos que los de prueba de la etapa 4.
- No cambiar el match, el agente de IA ni sus instrucciones.
- No subir `.env` ni llaves secretas, ni pedirlas en el chat.
- No rediseñar pantallas.

## Terminado quiere decir

- [ ] `render.yaml` es válido y cada comando suyo se probó en la computadora.
- [ ] En navegador, un estudiante se registra, sube su CV, aplica, y el reclutador abre ese CV.
- [ ] Los errores se ven en navegador y la app se ve bien a 390 px y a 1280 px.
- [ ] «¿Olvidaste tu contraseña?» del estudiante le pide el correo a Supabase, y con el enlace se puede cambiar la contraseña.
- [ ] Todas las pruebas pasan.
- [ ] No quedó ningún usuario ni archivo de prueba en Supabase.
- [ ] La solicitud de unión está abierta (o la liga y el texto, listos) y el informe está en `docs/encargos/`.
