# Scout — Cómo subimos cambios a `main`

Acordado entre Juan Pablo y David el 25-nov-2026.

## Ramas

| Rama | De quién | Qué lleva |
|---|---|---|
| `main` | Los dos | Lo que ya funciona. Siempre arranca con `docker compose up`. |
| `backend` | Juan Pablo | Backend, base de datos (esquema y migraciones) y su documentación |
| `dev` | David | Frontend (app del reclutador y app del estudiante) |

## Cómo entra algo a `main`

1. Trae `main` a tu rama: estando en tu rama, `git pull origin main`. Arregla los choques en tu rama.
2. Comprueba que arranca: `docker compose up`.
3. Abre en GitHub una solicitud de unión (pull request) de tu rama a `main`.
4. El otro la revisa (basta un vistazo) y la aprueba.
5. Se une con **«Create a merge commit»**, nunca con «Squash and merge»: como las ramas siguen vivas, «Squash» hace que la siguiente solicitud vuelva a mostrar todo lo ya unido.
6. Los dos traen `main` a su rama antes de seguir.

## Reglas

- Nada entra a `main` sin solicitud de unión revisada por el otro. `main` está protegida en GitHub.
- Unir seguido: cada vez que algo funciona, no al final.
- Avisar antes de cambiar archivos compartidos: `docker-compose.yml`, `README.md`, `.gitignore`, `docs/api.md`.
- La base de datos sólo cambia con una migración nueva de Alembic (`backend/migrations/versions/`), que hace Juan Pablo. Nunca se editan tablas a mano en Supabase.
- Nunca se suben `.env`, contraseñas ni llaves. Se pasan por privado.
- Commits en español que digan qué cambió.
