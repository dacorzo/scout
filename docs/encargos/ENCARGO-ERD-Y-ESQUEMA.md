# Encargo — Subir el diagrama entidad-relación y el esquema de la base de datos

**Para:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 23-nov-2026
**Proyecto:** Scout (proyecto final de Fuentes de Datos, con David Corzo)

## Qué hay que hacer

Subir al repositorio de GitHub de Scout dos archivos que ya están escritos y probados:

| Archivo | Qué es |
|---|---|
| `db/schema.sql` | El esquema completo de la base de datos en PostgreSQL 16: 32 tablas, 14 tipos fijos, 5 reglas automáticas y 4 vistas con los números que muestran las pantallas. |
| `docs/erd.md` | El diagrama entidad-relación (GitHub lo dibuja solo), la tabla de qué pantalla usa cada tabla, las reglas y las decisiones abiertas. |

Los dos salen de las 18 pantallas de «Scout MVP_Students» que diseñó David. Este encargo vive en `docs/encargos/ENCARGO-ERD-Y-ESQUEMA.md` y también se sube.

## Reparto que hay que respetar

Juan Pablo hace el backend y David el frontend; cada uno trabaja en su propia rama. **Esto es backend: va en la rama de Juan Pablo.** No tocar la rama de David ni nada del frontend, y no unir nada a `main`.

## Pasos

1. **Ubicarse.** `git status` y `git branch -a`. Identificar la rama de backend de Juan Pablo. Si no es obvia cuál es, preguntarle antes de seguir. Cambiarse a ella y traer lo último (`git pull`).
2. **Revisar que no choque.** Si el repositorio ya tiene un esquema, migraciones o un modelo de datos (por ejemplo `schema.sql`, una carpeta `migrations/`, modelos de un ORM, un `docker-compose.yml` con otra base de datos que no sea PostgreSQL), **no sobrescribir ni convertir nada**: parar y avisarle a Juan Pablo qué encontró.
3. **Comprobar que los archivos estén en su lugar**: `db/schema.sql`, `docs/erd.md` y este encargo. Si `db/schema.sql` o `docs/erd.md` faltan, parar y avisar; no reescribirlos de memoria.
4. **Probar el esquema en un PostgreSQL limpio** con Docker:
   ```bash
   docker run -d --name scout-prueba -e POSTGRES_PASSWORD=prueba -p 5499:5432 postgres:16
   # esperar a que arranque (unos segundos) y luego:
   docker cp db/schema.sql scout-prueba:/schema.sql
   docker exec scout-prueba psql -U postgres -v ON_ERROR_STOP=1 -f /schema.sql
   ```
   Tiene que terminar sin errores. Después, una prueba rápida de las reglas: insertar un estudiante con 4 áreas de interés debe fallar con «Un estudiante puede elegir hasta 3 áreas de interés». Al terminar, borrar el contenedor: `docker rm -f scout-prueba`.
   Si Docker no está abierto, pedirle a Juan Pablo que lo abra; no saltarse la prueba.
5. **Guardar y subir.** Sólo esos tres archivos:
   ```bash
   git add db/schema.sql docs/erd.md docs/encargos/ENCARGO-ERD-Y-ESQUEMA.md
   git commit -m "Diagrama entidad-relación y esquema de la base de datos (pantallas del estudiante)"
   git push
   ```
6. **Revisar en GitHub** que `docs/erd.md` se vea con el diagrama dibujado (abrir el archivo en la página del repositorio, en la rama correcta).
7. **Avisarle a Juan Pablo**, en pocas líneas: en qué rama quedó, el enlace al diagrama en GitHub, y si la prueba de Docker pasó.

## Lo que no se hace

- No cambiar el contenido del esquema ni del diagrama. Si algo falla en la prueba, avisar con el error exacto en lugar de arreglarlo por su cuenta.
- No unir a `main`.
- No tocar la rama de David ni archivos del frontend.
- No subir ningún archivo con contraseñas o llaves (`.env` y parecidos).

## Para después (no es parte de este encargo)

En `docs/erd.md`, apartado «Decisiones abiertas», hay cuatro puntos que Juan Pablo tiene que cerrar con David: dónde vive la prioridad, qué hace la estrella de Descubrir, el lado del reclutador y la fórmula del match.

## Terminado quiere decir

- [ ] Los tres archivos están en la rama de backend de Juan Pablo en GitHub.
- [ ] El esquema cargó sin errores en PostgreSQL 16 dentro de Docker.
- [ ] El diagrama se ve dibujado en GitHub.
- [ ] Juan Pablo recibió el aviso con la rama y el enlace.
