# Informe — Encargo «Subir el diagrama entidad-relación y el esquema de la base de datos»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 24-nov-2026
**Estado:** terminado

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| Los tres archivos en la rama de backend de Juan Pablo en GitHub | Hecho |
| El esquema cargado sin errores en PostgreSQL 16 dentro de Docker | Hecho |
| El diagrama dibujado en GitHub | Hecho (lo confirmó Juan Pablo) |
| Aviso a Juan Pablo con la rama y el enlace | Hecho |

- **Repositorio:** https://github.com/dacorzo/scout (privado)
- **Rama:** `backend`, nueva. Juan Pablo todavía no tenía rama de backend, así que se creó a partir de `main`.
- **Commit:** `923e851`, «Diagrama entidad-relación y esquema de la base de datos (pantallas del estudiante)». Incluye solo los tres archivos: `db/schema.sql`, `docs/erd.md` y `docs/encargos/ENCARGO-ERD-Y-ESQUEMA.md`.
- **Diagrama:** https://github.com/dacorzo/scout/blob/backend/docs/erd.md
- No se unió nada a `main`. No se tocó la rama `dev` ni el frontend. No se subió ningún `.env` ni ninguna llave. No se abrió ningún pull request.

## Paso por paso

1. **Ubicarse.** Al principio `C:\Scout` no era un repositorio de Git. Juan Pablo dio la dirección del repositorio y se clonó en `C:\Scout\repo`. Las ramas que había en GitHub eran `main` y `dev`, y `dev` ya estaba unida a `main`. Como no existía rama de backend, se creó `backend`.
2. **Revisar que no choque.** No había esquema, carpeta `migrations/` ni modelos de ningún ORM, así que no fue necesario parar. Se encontraron dos cosas que hay que tomar en cuenta (ver «Puntos de atención»).
3. **Archivos en su lugar.** Los tres estaban en `C:\Scout\encargo` y se copiaron a la rama tal cual, sin cambiar nada.
4. **Prueba en Docker.** Docker no estaba instalado. Juan Pablo instaló Docker Desktop y WSL, y luego se hizo la prueba:
   - El esquema cargó sin errores (`ON_ERROR_STOP=1`) en PostgreSQL 16.16.
   - Se contaron 32 tablas, 14 tipos fijos, 5 reglas automáticas y 4 vistas, igual que dice el encargo.
   - La regla de áreas de interés funciona: con 3 áreas el estudiante se guarda, y al agregar una cuarta la base la rechaza con «Un estudiante puede elegir hasta 3 áreas de interés». La prueba se hizo dentro de una transacción y luego se deshizo.
   - Al terminar se borró el contenedor `scout-prueba`.
5. **Guardar y subir.** Se hizo el commit y se subió la rama con `git push -u origin backend`.
6. **Revisar en GitHub.** Como el repositorio es privado, Claude no pudo abrirlo desde su navegador. Juan Pablo lo abrió y confirmó que el diagrama se ve dibujado.

## Puntos de atención

- **Versión de PostgreSQL.** El `docker-compose.yml` del repositorio usa `postgres:17-alpine`, pero el esquema se probó en la 16, como pedía el encargo. Conviene probarlo también en la 17 o decidir qué versión se va a usar.
- **Dónde va a vivir la base de datos.** El frontend ya se conecta a Supabase (`frontend/src/lib/supabase/`). El backend tiene SQLAlchemy y Alembic instalados, pero todavía sin modelos ni migraciones. Hay que decidir con David si la base va en Supabase o en el PostgreSQL del `docker-compose`, y si el esquema pasará a ser una migración de Alembic.

## Pendiente (no era parte de este encargo)

Juan Pablo tiene que cerrar con David las cuatro «Decisiones abiertas» de `docs/erd.md`:

- dónde vive la prioridad
- qué hace la estrella de Descubrir
- el lado del reclutador
- la fórmula del match
