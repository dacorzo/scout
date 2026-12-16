# 🧭 Scout

Scout conecta a estudiantes universitarios de la Ciudad de México con empresas que buscan practicantes y primeros empleos. El estudiante arma su perfil una vez y desliza vacantes; la empresa publica vacantes y ve a los candidatos ordenados por su match (habilidades, preferencias del estudiante y requisitos mínimos de la vacante). Proyecto final de Fuentes de Datos.

## Dónde verlo

| App | Dirección |
|---|---|
| Reclutador | https://scout-frontend-0iou.onrender.com |
| Estudiante (en el navegador; en una computadora se ve como un teléfono al centro) | *(todavía no se publica)* |
| Backend (API) | https://scout-brua.onrender.com (`/health/listo` dice si la base está al día) |

Está en el plan gratis de Render: si nadie lo ha usado en 15 minutos, **la primera visita puede tardar un minuto** mientras prende. La app avisa «Estamos prendiendo Scout».

## Cómo está hecho

| Parte | Tecnología |
|---|---|
| `frontend/` | Web del reclutador: Next.js 15, React 19, Tailwind 4 |
| `backend/` | API: FastAPI (Python 3.13), en Docker. Un agente de IA (Claude) une habilidades y carreras escritas distinto |
| `student/` | App del estudiante: Expo (React Native) para iOS, Android y navegador |
| Base de datos, sesiones y archivos | Supabase (PostgreSQL 17, Auth, Storage) |
| `db/` | Esquema, migraciones y catálogos |

Documentación: la API en `docs/api.md`, la base y la fórmula del match en `docs/erd.md`, y cómo publicar en Render en `docs/publicar.md` (`render.yaml` describe los servicios).

## Correrlo en tu computadora

Necesitas Docker y el proyecto de Supabase (pide las llaves a quien lo administra; nunca se suben a Git).

**Backend y reclutador, con Docker:**

1. Copia `backend/.env.example` a `backend/.env` y llénalo (cada variable dice de dónde sacarla). En local: `ORIGENES_PERMITIDOS=http://localhost:3000` y `ENTORNO=local`.
2. En la raíz, crea `.env` con `NEXT_PUBLIC_API_URL=http://localhost:8000`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (la llave publicable).
3. Base nueva (sólo la primera vez): `docker compose run --rm backend alembic upgrade head`.
4. `docker compose up -d --build`. El backend queda en http://localhost:8000 y el reclutador en http://localhost:3000.

**App del estudiante:**

1. `cd student`, `npm install` y copia `.env.example` a `.env` (cada variable trae su explicación).
2. En el teléfono: `npx expo start` y abre el código QR con Expo Go (en `EXPO_PUBLIC_API_URL` usa la IP de tu computadora, no `localhost`).
3. En el navegador: `npx expo start --web`, o la versión ya construida: `npx expo export -p web` y sirve la carpeta `dist` mandando cualquier ruta a `index.html`.

## Pruebas

Levantan su propio PostgreSQL con Docker (testcontainers), así que Docker tiene que estar prendido.

```
cd backend
pip install -r requirements-pruebas.txt
python -m pytest -q
```

## Licencia

[MIT](LICENSE)
