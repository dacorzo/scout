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
