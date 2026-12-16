# 🧭 Scout

Plataforma que conecta a estudiantes universitarios de CDMX con empleadores. Un algoritmo de match compara el perfil de cada estudiante con los requisitos de cada vacante. Hoy está lista la web del reclutador. La app del estudiante (móvil) es un prototipo.

**Demo:** https://TODO-url-de-render

## Arquitectura

| Parte | Tecnología |
|---|---|
| `frontend/` | Web del reclutador: Next.js 15, React 19, Tailwind 4 |
| `backend/` | API: FastAPI (Python 3.13) |
| Base de datos, sesiones y archivos | Supabase (PostgreSQL 17, Auth, Storage) |
| `student/` | App del estudiante: Expo (React Native), prototipo con datos en memoria |

La documentación de la API está en `docs/api.md` y la de la base en `docs/erd.md`.

## Correrlo con Docker

Necesitas Docker y un proyecto de Supabase.

1. **Backend:** copia `backend/.env.example` como `backend/.env` y llena `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ORIGENES_PERMITIDOS=http://localhost:3000` y `ENTORNO=local`. Cada variable dice en el archivo de dónde sacarla.
2. **Frontend:** crea un `.env` en la raíz del repo con:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<tu-proyecto>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. **Base nueva** (sólo la primera vez): `docker compose run --rm backend alembic upgrade head`
4. Levántalo:
   ```
   docker compose up --build
   ```
5. Abre http://localhost:3000. La API queda en http://localhost:8000 (`/health` responde si está viva).

## Pruebas

Levantan su propio Postgres con Docker (testcontainers), así que Docker tiene que estar prendido.

```
cd backend
pip install -r requirements-pruebas.txt
pytest
```

## App del estudiante (opcional)

```
cd student
npm install
npx expo start
```

Ábrela con Expo Go en el teléfono.

## Licencia

[MIT](LICENSE)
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
