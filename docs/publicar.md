# Publicar el backend en Render

Guía corta. **Todavía no se ha publicado nada**: esto es lo que hay que hacer cuando se decida.

## 1. Crear el servicio

1. En Render: **New → Web Service**, conectar el repositorio `dacorzo/scout` y elegir la rama que se vaya a publicar (la que tenga el backend unido; hoy, `backend`).
2. **Root Directory:** `backend`. **Runtime:** Docker (usa `backend/Dockerfile`).
3. **Region:** la misma región que el proyecto de Supabase (Project Settings → General). Importa: cada petición hace unas 15 consultas, y desde lejos cada una tarda ~70 ms; en la misma región, casi nada.
4. **Health Check Path:** `/health` (contesta 200 si el backend está prendido, sin tocar la base).
   - Para saber si además hay base y tiene la última migración: `GET /health/listo` → `{"base": "ok", "version": "0004_lo_que_pide_el_backend_completo"}`. Si dice otra versión, falta correr las migraciones.
5. El `Dockerfile` ya está listo: sin recarga automática, con **2 procesos** (`WEB_CONCURRENCY=2`) y en el puerto que diga Render (`PORT`). No hay que poner comando de arranque.

## 2. Variables de entorno

En **Environment** (nunca en el repositorio):

| Variable | Valor |
|---|---|
| `DATABASE_URL` | La de Supabase, tipo **Session pooler** (Connect → Connection String → URI). No la del puerto 6543 |
| `SUPABASE_URL` | `https://<proyecto>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | La llave secreta (`sb_secret_…`). Sólo vive en el servidor |
| `ORIGENES_PERMITIDOS` | Las direcciones de las dos apps, separadas por comas, p. ej. `https://scout-reclutador.onrender.com,https://scout.vercel.app`. Nunca `*` |
| `ENTORNO` | `produccion` |
| `TAREAS_AUTOMATICAS` | `true` (cierra vacantes y ofertas vencidas, y manda los recordatorios cada hora; con 2 procesos o varios servicios, un candado de la base hace que corran una sola vez) |
| `LIMITE_CONSULTA_MS` | Opcional (5000) |
| `ANTHROPIC_API_KEY` | La llave de la API de Anthropic del espacio de trabajo «Scout» (console.anthropic.com → API Keys). Sin ella, la tarea que une habilidades y carreras escritas distinto no hace nada (y lo dice una vez al día en el registro); lo demás funciona igual |
| `IA_UNIR_CATALOGOS` | Opcional (`true`). `false` apaga esa tarea |
| `IA_MODELO` | Opcional (`claude-haiku-5-5`, el más barato) |
| `IA_TOPE_DIARIO_USD` | Opcional (`0.10`). Lo más que se gasta en la IA por día, en hora de México; al llegar, lo pendiente queda para el día siguiente. El espacio de trabajo tiene además un tope de 3 dólares al mes en la consola de Anthropic |
| `IA_PRECIO_ENTRADA`, `IA_PRECIO_SALIDA`, `IA_PRECIO_CACHE_LECTURA`, `IA_PRECIO_CACHE_ESCRITURA` | Opcionales (0.10, 0.50, 0.01 y 0.125 dólares por millón de tokens, al 7-dic-2026). Sólo sirven para calcular el costo que ve el administrador; si Anthropic cambia sus precios, se cambian aquí |

No hacen falta en Render: `SUPABASE_JWT_SECRET` (el proyecto firma con llaves públicas ES256), `SUPABASE_ANON_KEY` y `ADMIN_SCOUT_CORREO` (sólo los usan los scripts).

## 3. Base de datos

Antes del primer despliegue, y cada vez que haya una migración nueva, desde la computadora y con `backend/.env` apuntando a Supabase:

```
cd backend
.venv\Scripts\alembic upgrade head
```

Los catálogos ya están cargados. Si se cargan en otro proyecto: correr `db/datos/catalogos.sql` (no repite nada).

## 4. Supabase

En **Authentication → URL Configuration**:

- **Site URL:** la dirección de la app del estudiante (o la principal).
- **Redirect URLs:** agregar las direcciones de las dos apps publicadas, con su ruta de regreso del inicio de sesión (p. ej. `https://scout.vercel.app/**` y `https://scout-reclutador.onrender.com/**`). Sin esto, los correos de confirmación y el inicio de sesión con Google o Microsoft regresan a `localhost`.

En **Storage** ya existen los espacios `fotos` (público) y `documentos` (privado), de `db/supabase/espacios_de_archivos.sql`.

## 5. Después de publicar

- `GET https://<servicio>.onrender.com/health/listo` → 200 con la versión `0004_…`.
- `GET https://<servicio>.onrender.com/v1/catalogos/valores` sin sesión → 401 `sin_sesion` (el backend contesta y revisa sesiones).
- En el frontend, `NEXT_PUBLIC_API_URL` = la dirección del servicio.
- Hacer administrador de Scout a quien vaya a revisar empresas: `python -m scripts.hacer_administrador <correo>` (la cuenta tiene que existir ya en Supabase).
