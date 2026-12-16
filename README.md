# 🧭 Scout

Scout conecta a estudiantes universitarios de la Ciudad de México con empresas que buscan practicantes y primeros empleos. El estudiante arma su perfil una vez y desliza vacantes; la empresa publica vacantes y ve a los candidatos ordenados por su match (habilidades, carrera, modalidad y semestre). Proyecto final de Fuentes de Datos.

## Dónde verlo

| App | Dirección |
|---|---|
| Estudiante (en el navegador; en una computadora se ve como un teléfono al centro) | https://scout-fdd-estudiante.onrender.com *(por confirmar)* |
| Reclutador | https://scout-fdd-reclutador.onrender.com *(por confirmar)* |
| Backend (API) | https://scout-fdd-api.onrender.com *(por confirmar)* |

Está en el plan gratis de Render: si nadie lo ha usado en 15 minutos, **la primera visita puede tardar un minuto** mientras prende. La app avisa «Estamos prendiendo Scout».

## Cómo está hecho

- `backend/` — FastAPI (Python), en Docker. Base PostgreSQL en Supabase, archivos en Supabase Storage. Un agente de IA (Claude) une habilidades y carreras escritas distinto. API en `docs/api.md`.
- `frontend/` — app del reclutador: Next.js 15.
- `student/` — app del estudiante: Expo (React Native) para iOS, Android y navegador.
- `db/` — esquema y catálogos. `render.yaml` — los tres servicios de Render (`docs/publicar.md`).

## Correrlo en tu computadora

Necesitas el proyecto de Supabase (pide las llaves a quien lo administra; nunca se suben a Git).

**Backend y reclutador, con Docker:**

1. Copia `backend/.env.example` a `backend/.env` y llénalo.
2. En la raíz, crea `.env` con `NEXT_PUBLIC_API_URL=http://localhost:8000`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (la llave publicable).
3. `docker compose up -d --build`. El backend queda en http://localhost:8000 (`/health/listo` dice si la base está al día) y el reclutador en http://localhost:3000.

**App del estudiante:**

1. `cd student`, `npm install` y copia `.env.example` a `.env` (cada variable trae su explicación).
2. En el teléfono: `npx expo start` y abre el código QR con Expo Go (en `EXPO_PUBLIC_API_URL` usa la IP de tu computadora, no `localhost`).
3. En el navegador: `npx expo start --web`, o la versión ya construida: `npx expo export -p web` y sirve la carpeta `dist` mandando cualquier ruta a `index.html`.

Pruebas del backend: `cd backend`, `python -m pytest -q` (necesita Docker prendido: crea una base PostgreSQL de usar y tirar).
