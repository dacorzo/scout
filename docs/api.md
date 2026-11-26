# Scout — Cómo usar la API del backend

Para David (frontend). Corta a propósito: el detalle de cada llamada está en la página automática **`/docs`** (ver abajo).

## Cómo llamar

- **Dirección:** en local, `http://localhost:8000` (la que ya está en `NEXT_PUBLIC_API_URL` de `docker-compose.yml`).
- **Todo va bajo `/v1`:**
  - lo del reclutador, en `/v1/reclutador/...`;
  - lo del estudiante, en `/v1/estudiante/...`;
  - lo común (catálogos), en `/v1/...`.
- **Cada llamada lleva el comprobante de la sesión de Supabase:**

  ```
  Authorization: Bearer <session.access_token>
  ```

  En el frontend sale de `supabase.auth.getSession()`. Supabase se usa **sólo para iniciar sesión**; todo lo demás pasa por el backend.
- Lo que se manda va en JSON (`Content-Type: application/json`), salvo los archivos (`multipart/form-data`).
- **Número de petición:** cada respuesta trae el encabezado `X-Peticion`, que también va dentro de cada error. Si algo falla, con ese número se encuentra en el registro («falló la petición c1f2…»). El frontend puede mandar el suyo en `X-Peticion` (8 a 64 letras, números, `-` o `_`).
- Tamaño máximo de una petición: 6 MB. Archivos: 5 MB, por su contenido real: PDF para documentos; JPG, PNG o WebP para fotos.
- Sólo pueden llamar desde el navegador los orígenes de `ORIGENES_PERMITIDOS` (en local, `http://localhost:3000`).

### Al iniciar sesión en la app del reclutador

Llamar `GET /v1/reclutador/yo`:

| Respuesta | A dónde mandarlo |
|---|---|
| 409 `registro_incompleto` | Registro de empresa |
| 200 y `empresa.estado_verificacion` distinto de `verificada` | «En revisión» |
| 200 y `verificada` | Panel |

## Errores

Todos los errores, sin excepción (también el 401, 403, 404, 405, 413, 422 y 500), tienen este formato:

```json
{
  "error": {
    "tipo": "regla_de_negocio",
    "mensaje": "Una empresa puede elegir hasta 3 valores.",
    "campos": [{ "campo": "valores", "mensaje": "Elige máximo 3." }],
    "peticion": "c1f2a9…"
  }
}
```

- `tipo` es una palabra fija. **La app decide qué hacer con `tipo`**, nunca con el texto.
- `mensaje` está listo para mostrarse al usuario.
- `campos` sólo aparece en los errores de validación; cada uno va junto a su campo del formulario.

| Estado | `tipo` | Qué significa | Qué debería hacer la app |
|---|---|---|---|
| 401 | `sin_sesion` | No hay comprobante, está mal formado o su firma no es válida | Mandar a iniciar sesión |
| 401 | `sesion_caducada` | El comprobante caducó | Renovar la sesión con Supabase y repetir; si no se puede, iniciar sesión |
| 403 | `solo_reclutadores` | La llamada es de la app del reclutador y quien llama no lo es | Mostrar el mensaje; no reintentar |
| 403 | `solo_estudiantes` | La llamada es de la app del estudiante y quien llama no lo es | Mostrar el mensaje; no reintentar |
| 403 | `solo_administrador` | Sólo el administrador de la empresa puede hacerlo | Mostrar el mensaje o esconder la opción |
| 403 | `empresa_en_revision` | La empresa todavía no está verificada | Mandar a «En revisión» |
| 404 | `no_encontrado` | No existe, **o no es tuyo** (la respuesta es la misma a propósito) o la ruta no existe | Mostrar «no encontrado» |
| 405 | `metodo_no_permitido` | La ruta no acepta ese método | Es un error del frontend |
| 409 | `registro_incompleto` | Tiene cuenta de Supabase pero no terminó su registro | Mandar al registro |
| 409 | `ya_existe` | Algo repetido (p. ej. «Ya existe una postulación para esta vacante.») | Mostrar el mensaje |
| 409 | `intenta_de_nuevo` | Dos cambios chocaron al mismo tiempo | Repetir la llamada una vez |
| 413 | `peticion_muy_grande` | La petición pesa más de 6 MB | Mostrar el mensaje |
| 422 | `validacion` | Los datos no pasaron la revisión; ver `campos` | Marcar cada campo con su mensaje |
| 422 | `regla_de_negocio` | Una regla de Scout no lo permite (p. ej. máximo 3 valores) | Mostrar el mensaje |
| 422 | `dato_invalido` | La base rechazó un valor (fuera de rango, falta un dato, valor no permitido) | Mostrar el mensaje |
| 422 | `referencia_invalida` | Se mandó el id de algo que no existe (o que todavía se usa) | Recargar los catálogos y volver a intentar |
| 422 | `archivo_invalido` | El archivo no es del tipo pedido o pesa más de 5 MB | Mostrar el mensaje |
| 500 | `error_interno` | Falla nuestra | Mostrar el mensaje y el número de petición |
| 503 | `tiempo_agotado` | La consulta tardó demasiado | Ofrecer reintentar |
| 503 | `base_no_disponible` | No hay conexión con la base | Ofrecer reintentar más tarde |
| 503 | `servicio_no_disponible` | No se pudo revisar la sesión con Supabase | Ofrecer reintentar más tarde |
| 503 | `almacenamiento_no_disponible` | No se pudo usar Supabase Storage | Ofrecer reintentar más tarde |
| 503 | `version_distinta` | Sólo en `/health/listo`: la base no tiene la última migración | Avisar a Juan Pablo |

## Listas por páginas

Las llamadas que devuelven listas aceptan:

- `limite`: cuántos elementos (20 por omisión, máximo 100).
- `despues`: la marca `siguiente` de la página anterior.

Y contestan:

```json
{ "elementos": [ ... ], "siguiente": "WyIyMDI2LTExLTI2…" }
```

- Para la siguiente página, mandar `?despues=<siguiente>`. En la última página, `siguiente` vale `null`.
- La marca guarda dónde quedó la última fila, no «sáltate N filas»: si entran filas nuevas mientras se pasa de página, no se repite ni se brinca ninguna.
- La marca no se arma ni se cambia en el frontend: se manda tal cual. Si llega alterada, la respuesta es 422.

## La página automática: `/docs`

En `http://localhost:8000/docs` están todas las llamadas, cada una con su descripción en español, lo que recibe, un ejemplo de respuesta y los errores que puede dar. Ahí mismo se pueden probar (botón «Authorize» para pegar el comprobante).

Otras dos direcciones, sin `/v1`:

- `GET /health`: ¿está prendido el backend? No toca la base.
- `GET /health/listo`: ¿hay base y tiene la última migración? Contesta `{"base": "ok", "version": "0003_…"}` o 503.

## Permisos (regla para todas las llamadas)

El backend entra a la base con el usuario dueño de las tablas, así que la seguridad por filas de Supabase **no lo frena**. **El backend es lo único que impide que alguien vea o cambie lo ajeno.** Por eso:

1. **El rol nunca sale del comprobante.** El usuario puede cambiar su `user_metadata`. El rol sale de `usuario.rol` en la base.
2. Cada llamada pide la pieza de permiso que necesita: `usuario_registrado`, `reclutador_actual`, `reclutador_administrador`, `empresa_verificada` o `estudiante_actual` (`backend/app/permisos.py`).
3. **Toda consulta del reclutador filtra por su `empresa_id` dentro del SQL**, no después en Python. **Toda consulta del estudiante filtra por su id** dentro del SQL.
4. Si algo no existe **o es de otra empresa**, la respuesta es exactamente la misma: 404 `no_encontrado`. Así nadie puede adivinar qué existe en otras empresas (`vacante_de_mi_empresa`, `postulacion_de_mi_empresa`).
5. Las rutas no escriben SQL: lo llaman de `backend/app/consultas/`. El SQL va escrito a mano y siempre con parámetros; nunca se arma texto de SQL con lo que manda el usuario.
