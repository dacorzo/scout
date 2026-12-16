# Informe — Dejar Scout listo para publicarse en internet

**Rama:** `publicar` (desde `origin/main` 843cd6d) · **Fecha:** 15-dic-2026

## Para revisar primero

- **No se encontró ninguna llave** en el historial (gitleaks, todas las ramas). No hay que cambiar ninguna.
- **Los PDF de ejemplo de `student/assets/docs/`** («Ana García» y la carta de la «Dra. Laura Méndez») están marcados «Documento de ejemplo de Scout» y son inventados, pero usan el ITAM y el correo `ana.garcia@itam.mx` y `linkedin.com/in/anagarcia`, que podrían ser de personas reales. Antes de hacer público el repositorio conviene cambiarlos por un dominio de ejemplo (es carpeta de David; no se tocó).
- **La solicitud de unión no se pudo abrir desde la computadora** (no está `gh`). Liga y texto listos al final.

## Lo hecho, por etapa

| Etapa | Commit | Qué |
|---|---|---|
| 0. Ubicarse | a006131 | Rama `publicar` con 843cd6d; encargo y avance |
| 1. Estudiante en navegador | a2d97ae | Subidas con `File` en navegador; `showAlert()` + `AlertHost` en vez de todas las `Alert.alert`; columna de 430 px (`WebFrame`, `useFrameDimensions`); contraseña olvidada con Supabase y pantalla `/restablecer`; `emailRedirectTo`; `student/.env.example` |
| 2. Aviso de que está prendiendo | ab7a6e5 | Reclutador (`lib/despertar.ts`, `Despertando.tsx`) y estudiante (`lib/waking.ts`, `WakingNotice.tsx`): aviso a los 5 s, límite de 90 s |
| 3. `render.yaml` | 7ea25d9 | Tres servicios; validado contra `https://render.com/schema/render.yaml.json` (0 errores) |
| 4. Punta a punta | 1adda61 | Arreglo encontrado: recargar en una pantalla interna mostraba la cuenta de ejemplo (`restoreWebSession`) |
| 5 y 6. Historial y documentos | 3a97aa9 | `docs/publicar.md` rehecho, `README.md`, `CLAUDE.md`, `.github/workflows/student.yml` |

## Pruebas, antes y después

| | Antes | Después |
|---|---|---|
| Backend (`pytest`) | 307 pasan | 307 pasan |
| `frontend/` lint y build | sin errores | sin errores |
| `student/` `tsc --noEmit` y `expo lint` | sin errores | sin errores |
| `student/` `expo export -p web` | compila | compila |

`render.yaml`, cada comando como lo corre Render: backend con su `Dockerfile`, `ENTORNO=produccion`, `WEB_CONCURRENCY=1`, `PORT=10000` → `/health` ok y `/health/listo` = `0009_unir_catalogos_con_ia`; reclutador con `npm ci --include=dev && npm run build` y `npm start`; estudiante con `npm ci --include=dev && npx expo export -p web` y la regla «todo a `/index.html`» (`/discover` contesta 200).

## Prueba de punta a punta (navegador, contra Supabase)

Backend en Docker (puerto 8001: el 8000 lo tenía ocupado un contenedor viejo que no era de esta sesión y no se tocó) detrás de un puente local que podía tardar 20 s a propósito; apps ya construidas. Usuarios sólo `@prueba-scout.mx`. Capturas en `C:\Scout\pruebas\publicar\`.

- **Reclutador** (1280 px): entró, terminó el registro de empresa, publicó «Practicante de Análisis de Datos (prueba)» que pide Excel. ✔
- **Estudiante** (390 px): entró, registro completo **subiendo foto y CV en PDF** (201/200 del backend), vio la vacante (40 %), «Me interesa». ✔
- **Reclutador:** invitó. **Estudiante** (1280 px, columna centrada; las hojas quedan dentro): aplicó con su CV. **Reclutador:** abrió el PDF en el visor. ✔
- **Errores:** un archivo «.pdf» que no es PDF → aviso «No pudimos subir tu documento». Backend apagado y recarga → aviso «No pudimos cargar tu cuenta» y vuelve al inicio. ✔
- **Recargar** `/discover` y `/profile`: la sesión sigue. ✔ (antes del arreglo de la etapa 4 se veía la cuenta de ejemplo)
- **Aviso de «prendiendo»:** con el backend tardando 20 s, no está a los 3 s, sale a los 7 s y se quita al contestar. ✔
- **Contraseña olvidada:** sin correo escrito pide escribirlo. El enlace se pidió con la llave de servicio (sin mandar correo); la verificación de Supabase redirige a `http://localhost:8082/restablecer#access_token…`, la pantalla lo toma, quita el token de la barra, guarda la contraseña nueva; la nueva entra y la vieja ya no. ✔ El correo de verdad queda para cuando se publique.
- **La IA:** antes no había propuestas pendientes (0 habilidades, 0 carreras). El estudiante propuso «Eccel» con «Agregar»; se corrió **sólo** `python -m scripts.unir_catalogos`. Resultado: «Eccel» → Excel (`union_catalogo` 1, equivalencia `eccel`), el perfil tiene Excel y el match subió de 40 % a **100 %**. `costos_ia --dias 1`: 1 llamada, **US$0.000463**. Se quedan la equivalencia y lo anotado en `uso_ia` y `union_catalogo`.
- **Limpieza** (`prueba_supabase --solo-limpiar`): 2 usuarios, 1 empresa, 3 archivos borrados; quedan 0 usuarios, 0 empresas, 0 filas, 0 archivos. ✔

## Revisión del historial

- `gitleaks` (Docker) en las 78 revisiones de todas las ramas: **no leaks found**.
- Ningún `.env` subido nunca (sólo `.env.example`). Las URLs de base con contraseña son todas de bases locales de prueba (`localhost`, `db`).
- Imágenes: ilustraciones de la marca. PDFs: ver «Para revisar primero».

## Decidido sobre la marcha

- Sitio estático sin `plan` ni `region`: Render no los acepta ahí (va en su red de distribución).
- El aviso de «prendiendo» también sale en el celular: P7 dice «en las dos apps».
- Recarga en navegador: sin sesión se queda como antes (cuenta de ejemplo); con sesión se recarga la cuenta; si el backend falla se avisa y vuelve al inicio. Sólo en navegador.
- En `frontend/`, cancelar una llamada a propósito sigue dando el mismo error de antes (no se cambió el manejo).
- `/restablecer` acepta tanto `#access_token` como `?code=`; al terminar cierra la sesión y manda a iniciar sesión.

## Pendiente

- Abrir la solicitud de unión (abajo) y que David la una con **Create a merge commit**. Ver que GitHub quede en verde (no se pudo ver desde aquí).
- Publicar siguiendo `docs/publicar.md`: crear los servicios, poner las tres llaves, Supabase (Site URL, Redirect URLs, correo propio), probar el correo real de contraseña y confirmación.
- `scripts/unir_catalogos.py` truena al **imprimir** la flecha «→» en la consola de Windows (cp1252) después de guardar; con `PYTHONIOENCODING=utf-8` sale bien. No se cambió (fuera del encargo).
- PDFs de ejemplo con datos que parecen reales (arriba).
- La llave de la IA vence el 6-ene-2027 (`docs/publicar.md`, sección 7).

## Solicitud de unión

Abrir en: https://github.com/dacorzo/scout/compare/main...publicar?expand=1

**Título:** Publicar Scout: render.yaml y app del estudiante en navegador

**Texto:**

Deja Scout listo para publicarse en Render (encargo `docs/encargos/ENCARGO-PUBLICAR-SCOUT.md`; informe en `docs/encargos/INFORME-PUBLICAR-SCOUT.md`). **No publica nada**: crear los servicios, poner las llaves y cambiar Supabase va después de unir (`docs/publicar.md`).

## Para David: qué cambió en `student/` y por qué

En el celular todo sigue igual, **salvo «¿Olvidaste tu contraseña?»**, que ahora sí manda el correo.

- **Subir archivos en navegador** (`lib/live.ts`, `upload()`): en navegador se manda un `File` de verdad (`fetch(uri).blob()`); antes `FormData` lo convertía en texto. En el celular sigue el camino de antes.
- **Avisos** (`lib/alert.ts`, `components/AlertHost.tsx`): `showAlert()` reemplaza todas las llamadas a `Alert.alert`. En el celular llama a `Alert.alert`; en navegador muestra el aviso en pantalla (antes no salía nada).
- **Pantalla ancha** (`components/WebFrame.tsx`): en navegador con más de 500 px, la app va en una columna de 430 px con el verde a los lados; las hojas y ventanas quedan dentro. Lo que medía la ventana usa `useFrameDimensions()` (en el celular da lo mismo que `useWindowDimensions()`).
- **Contraseña olvidada** (`app/login.tsx`, `lib/auth.ts`, nueva `app/restablecer.tsx`): pide el correo, Supabase manda el enlace, y se abre `/restablecer` en la app en navegador (`EXPO_PUBLIC_WEB_URL`), también si se pidió desde el celular. Errores de Supabase sí se dicen; el mensaje no revela si el correo existe.
- **Confirmar cuenta**: `signUp` manda `emailRedirectTo` = `EXPO_PUBLIC_WEB_URL`, para que el enlace abra la app del estudiante y no la del reclutador.
- **Aviso «Estamos prendiendo Scout»** (`lib/waking.ts`, `components/WakingNotice.tsx`, también en el celular): sale si el backend tarda más de 5 s (Render gratis se duerme); ninguna llamada se corta antes de 90 s.
- **Recargar en navegador** (`restoreWebSession()` en `lib/auth.ts`, `app/_layout.tsx`): al recargar en `/discover` o `/profile` se veía la cuenta de ejemplo; ahora se vuelve a cargar la cuenta (o avisa si el backend no contesta). En el celular no hace nada.
- `student/.env.example` con las cuatro variables.

## Lo demás

- `render.yaml`: los tres servicios (Oregon, plan gratis), validado contra el esquema de Render y cada comando probado en la computadora.
- `frontend/`: el mismo aviso de «prendiendo» (`lib/despertar.ts`, `components/Despertando.tsx`).
- `docs/publicar.md` rehecho, `README.md`, `CLAUDE.md`, y `.github/workflows/student.yml` (tipos, lint y build web de `student/`).

## Pruebas

- Backend: 307 pasan antes y después. `frontend/`: lint y build. `student/`: `tsc`, `expo lint` y `expo export -p web`.
- Punta a punta en navegador contra Supabase, con usuarios `@prueba-scout.mx` (borrados al final, no quedó nada): registro con foto y CV, Me interesa, invitación, aplicar, el reclutador abre el CV, avisos de error, recarga, aviso de «prendiendo», «Eccel» → Excel por la IA y contraseña restablecida.
- `gitleaks` en todo el historial: sin hallazgos.

Unir con **Create a merge commit**.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
