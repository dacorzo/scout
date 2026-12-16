# Publicar Scout en Render

Scout son tres servicios en Render, plan gratis, región **Oregon** (la misma zona que la base de Supabase, `us-west-2`):

| Servicio | Carpeta | Qué es | Dirección esperada |
|---|---|---|---|
| `scout-fdd-api` | `backend/` | Backend (FastAPI + agente de IA), con su `Dockerfile` | `https://scout-fdd-api.onrender.com` |
| `scout-fdd-reclutador` | `frontend/` | App del reclutador (Next.js) | `https://scout-fdd-reclutador.onrender.com` |
| `scout-fdd-estudiante` | `student/` | App del estudiante en navegador (Expo para web, sitio estático) | `https://scout-fdd-estudiante.onrender.com` |

Todo está en `render.yaml`, en la raíz del repositorio. Se publica la rama `main`.

> **El plan gratis se duerme.** Tras 15 minutos sin visitas Render apaga cada servicio web, y la siguiente visita tarda alrededor de un minuto. Las dos apps avisan «Estamos prendiendo Scout. Puede tardar un minuto.» si el backend tarda más de 5 segundos, y ninguna llamada se corta antes de 90 segundos. Las tareas automáticas (y la IA que une catálogos) corren un minuto después de que el backend prende y luego cada hora mientras siga prendido. No se paga ni se monta nada para mantenerlo despierto.

## 1. Antes de crear los servicios

1. Con `backend/.env` apuntando a Supabase, dejar la base en la última migración:
   ```
   cd backend
   .venv\Scripts\alembic upgrade head
   ```
   La última migración del código es la que está al final de `backend/migrations/versions/` (hoy, `0009_unir_catalogos_con_ia`).
2. Tener a la mano, **sin pegarlas en ningún chat ni archivo**:
   - `DATABASE_URL`: la de Supabase tipo **Session pooler** (Connect → Connection String → URI, puerto 5432). No la «direct» (sólo IPv6) ni la del puerto 6543.
   - `SUPABASE_SERVICE_ROLE_KEY`: la llave secreta (`sb_secret_…`).
   - `ANTHROPIC_API_KEY`: la del espacio de trabajo «Scout» en console.anthropic.com.

## 2. Crear los tres servicios con `render.yaml` (lo normal)

1. En Render: **New → Blueprint**, conectar el repositorio `dacorzo/scout`, rama `main`. Render lee `render.yaml` y muestra los tres servicios.
2. Render pide las tres llaves marcadas `sync: false` del backend: `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `ANTHROPIC_API_KEY`. Se escriben ahí y no quedan en el repositorio.
3. **Apply.** La primera construcción tarda unos minutos (la del backend, más).
4. Revisar las direcciones que dio Render (sección 4).

Lo que ya va escrito en `render.yaml` (no es secreto): `SUPABASE_URL` y la llave **publicable** (`sb_publishable_…`), que de todos modos llega a cada navegador; las direcciones de los servicios; `ENTORNO=produccion`, `TAREAS_AUTOMATICAS=true` y `WEB_CONCURRENCY=1` (un solo proceso: el plan gratis tiene poca memoria y Supabase permite pocas conexiones a la vez; cada proceso abre hasta 10).

## 3. Los mismos datos, a mano (si el Blueprint no se pudiera usar)

**`scout-fdd-api`** — New → Web Service
- Runtime **Docker**, Root Directory `backend`, Branch `main`, Region Oregon, Instance Free.
- Health Check Path: `/health`. Sin comando de arranque: lo trae el `Dockerfile` (usa `PORT` y `WEB_CONCURRENCY`).
- Variables:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | secreta (ver arriba) |
| `SUPABASE_SERVICE_ROLE_KEY` | secreta |
| `ANTHROPIC_API_KEY` | secreta |
| `SUPABASE_URL` | `https://<proyecto>.supabase.co` (la misma de `render.yaml`) |
| `ORIGENES_PERMITIDOS` | `https://scout-fdd-reclutador.onrender.com,https://scout-fdd-estudiante.onrender.com` (sin diagonal final, nunca `*`) |
| `ENTORNO` | `produccion` |
| `TAREAS_AUTOMATICAS` | `true` |
| `WEB_CONCURRENCY` | `1` |

Opcionales (tienen valor por omisión; ver `backend/.env.example`): `LIMITE_CONSULTA_MS`, `IA_UNIR_CATALOGOS`, `IA_MODELO`, `IA_TOPE_DIARIO_USD` (0.10 dólares por día), `IA_PRECIO_*`. No hacen falta en Render: `SUPABASE_JWT_SECRET`, `SUPABASE_ANON_KEY`, `ADMIN_SCOUT_CORREO` (sólo los usan los scripts).

**`scout-fdd-reclutador`** — New → Web Service
- Runtime **Node**, Root Directory `frontend`, Branch `main`, Region Oregon, Instance Free.
- Build Command: `npm ci --include=dev && npm run build`. Start Command: `npm start`.
- Variables: `NODE_VERSION=22`, `NEXT_PUBLIC_API_URL=https://scout-fdd-api.onrender.com`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (la publicable).

**`scout-fdd-estudiante`** — New → Static Site
- Root Directory `student`, Branch `main`.
- Build Command: `npm ci --include=dev && npx expo export -p web`. Publish Directory: `dist`.
- **Redirects/Rewrites:** Source `/*`, Destination `/index.html`, Action **Rewrite** (sin esto, recargar `/discover` da error).
- Variables: `NODE_VERSION=22`, `EXPO_PUBLIC_API_URL=https://scout-fdd-api.onrender.com`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (la publicable), `EXPO_PUBLIC_WEB_URL=https://scout-fdd-estudiante.onrender.com`.

Los sitios estáticos no llevan plan ni región: Render los sirve desde su red de distribución.

## 4. Si Render da otra dirección

Los nombres pueden estar ocupados y Render agrega letras (p. ej. `scout-fdd-api-x1y2.onrender.com`). Entonces hay que cambiar **todas** las apariciones, en `render.yaml` (y subirlo a `main`) o en las variables de Render:

| Si cambió… | Cambiar |
|---|---|
| la del backend | `NEXT_PUBLIC_API_URL` (reclutador) y `EXPO_PUBLIC_API_URL` (estudiante) |
| la del reclutador | `ORIGENES_PERMITIDOS` (backend) y Supabase (sección 5) |
| la del estudiante | `ORIGENES_PERMITIDOS` (backend), `EXPO_PUBLIC_WEB_URL` (estudiante) y Supabase (sección 5) |

Las variables `NEXT_PUBLIC_*` y `EXPO_PUBLIC_*` se meten en la app **al construirla**: después de cambiarlas hay que volver a desplegar (Manual Deploy → Clear build cache & deploy). Las del backend sólo piden reiniciar.

## 5. Supabase

En **Authentication → URL Configuration**:

- **Site URL:** `https://scout-fdd-estudiante.onrender.com` (los correos del estudiante abren ahí).
- **Redirect URLs:** agregar
  - `https://scout-fdd-estudiante.onrender.com/**`
  - `https://scout-fdd-reclutador.onrender.com/**`

  Sin esto, los enlaces de los correos (confirmar la cuenta, restablecer la contraseña) regresan a `localhost`. La app del estudiante manda sus enlaces a `EXPO_PUBLIC_WEB_URL` (la de confirmar cuenta a la raíz; la de contraseña a `/restablecer`), también cuando se piden desde el celular. La del reclutador usa su propio `/restablecer`.

En **Authentication → Emails → SMTP Settings**: configurar un **correo propio** (Resend, Brevo, Gmail con contraseña de aplicación…). Sin él, Supabase sólo entrega correos a los miembros del proyecto, 2 por hora, y nadie más podría confirmar su cuenta ni recuperar su contraseña.

Google, Microsoft y Apple no se activan por ahora.

En **Storage** ya existen los espacios `fotos` (público) y `documentos` (privado).

## 6. Comprobar que quedó

Abrir primero el backend (la primera visita puede tardar un minuto):

- `GET https://scout-fdd-api.onrender.com/health` → `{"status":"healthy"}`.
- `GET https://scout-fdd-api.onrender.com/health/listo` → 200 con `{"base":"ok","version":"0009_unir_catalogos_con_ia"}` (la última migración del código). Si dice otra versión, falta `alembic upgrade head`.
- `GET https://scout-fdd-api.onrender.com/v1/catalogos/valores` sin sesión → 401 `sin_sesion`.
- Reclutador: entrar, ver el Panel. Estudiante: abrir en el celular y en la computadora (columna centrada), crear cuenta, confirmar con el correo, entrar; recargar en `/discover` y ver que la sesión sigue.
- «¿Olvidaste tu contraseña?» en la app del estudiante: llega el correo, el enlace abre `/restablecer` y la contraseña nueva sirve.
- En los registros del backend (Logs), una hora después: la línea de las tareas automáticas.
- Hacer administrador de Scout a quien vaya a revisar empresas: `python -m scripts.hacer_administrador <correo>` (la cuenta tiene que existir ya).

## 7. Cuando venza la llave de la IA (6 de enero de 2027)

La llave de Anthropic de hoy vence el **6 de enero de 2027**. Sin llave, el resto de Scout sigue igual: sólo deja de unir habilidades y carreras escritas distinto (lo pendiente espera, y el registro del backend lo dice una vez al día).

1. En console.anthropic.com, espacio de trabajo «Scout» → API Keys: crear una llave nueva (con el mismo tope de gasto del espacio de trabajo).
2. En Render → `scout-fdd-api` → Environment: cambiar `ANTHROPIC_API_KEY` y guardar (reinicia el backend).
3. En la computadora, cambiarla también en `backend/.env`.
4. Borrar la llave vieja en la consola.
5. Comprobar: `cd backend` y `python -m scripts.costos_ia --dias 1` después de la siguiente vuelta de las tareas (aparece una llamada si había pendientes).
