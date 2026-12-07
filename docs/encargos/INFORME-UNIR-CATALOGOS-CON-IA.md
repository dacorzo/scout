# Informe — Encargo «Unir con IA lo que está escrito distinto en los catálogos del match»

**De:** Claude Code, en la computadora de Juan Pablo
**Fecha:** 7-dic-2026
**Estado:** terminado. Las etapas 0 a 8 están hechas. La migración está en Supabase (versión 9), la prueba de calidad dio **cero uniones equivocadas** y la revisión inicial del catálogo real no encontró nada que unir. Queda un pendiente que necesita a Juan Pablo: ver que GitHub Actions esté en verde (ver «Pendiente»).

## Resultado

| Lo que pedía el encargo | Estado |
|---|---|
| Etapas 0 a 8 hechas, o lo que no, anotado con su motivo | Hechas todas (tabla abajo) |
| La migración está en Supabase y la base va en la versión 6 | En Supabase. Es la **0009 / versión 9**: `main` ya traía hasta la 0008 cuando se escribió el encargo (ver «Decidido sobre la marcha») |
| Proponer «Eccel» cuando existe Excel termina, a más tardar en la siguiente hora, con el estudiante y las vacantes usando Excel y el match contándolo | Hecho y probado (`test_eccel_se_une_con_excel_y_el_estudiante_y_la_vacante_lo_usan`, `test_el_match_cuenta_la_unida`). En Supabase no se probó con datos de verdad: habría que crear una propuesta, y eso no lo autoriza el encargo. En producción hace falta `TAREAS_AUTOMATICAS=true` y `ANTHROPIC_API_KEY` |
| El administrador ve el costo de cada día en tokens y en dólares | `GET /v1/admin/ia/costos` y `python -m scripts.costos_ia --dias 7` |
| La prueba de calidad dio cero uniones equivocadas | Sí, desde la vuelta 2 (abajo) |
| Todas las pruebas pasan en la computadora y en GitHub | En la computadora: **307 de 307** (eran 263 al partir; 44 nuevas). En GitHub: **no se pudo ver** |
| El informe está en `docs/encargos/` y Juan Pablo recibió el aviso | Hecho |

- **Rama:** `catalogos-ia`, creada desde `origin/main` = **`25b1499`** (Merge de la solicitud 14), porque `origin/reclutador` ya estaba unida a `main`. No se unió nada a `main`, no se abrió solicitud de unión, no se usó `git push --force` y no se tocó `dev`, `frontend/` ni la rama `frontend`.
- En Supabase sólo se hizo lo autorizado: aplicar la migración y la revisión inicial (que no unió nada; dejó 168 términos con `revisada_por_ia_en` y 4 filas en `uso_ia`). No se borró ni se renombró nada.
- La llave de la IA estaba en `backend/.env`; nunca se mostró, ni sale en ningún registro, prueba o commit.
- Las pruebas automáticas nunca llaman a la IA: usan un cliente falso.
- El avance etapa por etapa quedó en `docs/encargos/AVANCE-CATALOGOS-IA.md`.

## Lo hecho por etapa

| Etapa | Commit | Qué |
|---|---|---|
| 0. Ubicarse | `94ff214` | Rama, variables nuevas en `.env.example` con su comentario, `catalogos-ia` en `backend.yml`. 263 pruebas al partir |
| 1. Migración | `b1d6c87` | `db/migraciones/0009_unir_catalogos_con_ia.sql`, su migración de Alembic, `db/schema.sql` versión 9, `docs/erd.md`. Sólo agrega: `habilidad_equivalencia`, `carrera_equivalencia`, `union_catalogo`, `uso_ia`, `revisada_por_ia_en`. Firmas iguales (abajo). Aplicada en Supabase |
| 2. Capa 1 | `a0003fb` | `app/normalizar.py`; proponer regresa la existente (200) o crea con `parecidas` (201); buscar en equivalencias |
| 3. Unir y deshacer | `3f3af19` | `app/consultas/unir.py`: une B dentro de A con todo anotado, y lo deshace |
| 4. La IA | `76f3db5` | `app/ia.py`: configuración, cliente (`anthropic==2.18.0`), instrucciones, revisión de respuestas, tarea de cada hora dentro del mismo candado, `uso_ia`, tope diario, sin llave, fallas |
| 5. Administrador | `2dd6882` | `GET /v1/admin/ia/costos`, `GET /v1/admin/ia/uniones`, `POST /v1/admin/ia/uniones/{id}/deshacer`; `scripts/costos_ia.py` |
| 6. Prueba de calidad | `5e27a5d` | `scripts/prueba_ia.py` y `backend/tests/datos/casos_ia.json`; la IA contesta también el nombre con el que une |
| 7. Revisión inicial | `25e53b8` | `scripts/unir_catalogos.py --todo [--solo-ver]`; instrucciones más claras sobre niveles («Excel avanzado» no es Excel) |
| 8. Cierre | (este commit) | `docs/api.md`, `docs/publicar.md` y este informe |

**Firmas de la estructura** (`db/pruebas/firma_estructura.sql`, en PostgreSQL 17 local): 0008 → 0009 → bajar a 0008 da la misma firma que 0008 desde cero; volver a subir da la misma que la primera subida; `schema.sql` versión 9 desde cero da la misma que las migraciones. Para eso se corrigió en `schema.sql` el orden del tipo `tipo_notificacion` (ver abajo).

## Pruebas

**307 pruebas, todas pasan** en la computadora (PostgreSQL 17 local; Docker no estaba prendido). Las nuevas:

- `test_esquema_v9.py`: tablas nuevas con seguridad por filas y sin permisos; borrar una habilidad o carrera borra sus equivalencias.
- `test_unir_capa1.py`: normalizar (acentos, mayúsculas, espacios; C, C++ y C# distintas), escrito igual o con equivalencia regresa la existente sin crear, sin parecido crea con `parecidas`, las parecidas nunca se unen, buscar «eccel» trae Excel.
- `test_unir.py`: estudiante con las dos (gana «domina»), vacante con las dos (gana «necesaria», `orden` sin huecos ni repetidos), el match cambia y `match_al_postular` no, dos aprobadas (queda la más usada y su nombre), dos propuestas (la más antigua, con nombre corregido si no choca), carreras (estudiante, vacante y empresa sin repetidos), deshacer regresa todo igual, si algo cambió no se deshace, rechazar (R18) borra las equivalencias, fusionar a mano deja la equivalencia.
- `test_ia.py`: costo con cada tipo de token; sin pendientes no llama; 120 pendientes son 3 llamadas; correrla dos veces no repite; el candado deja correr una sola; respuestas malas (números que no existen, de otro catálogo, que no venían, consigo misma, en cadena, en círculo, número que no corresponde al nombre) se ignoran y lo bueno se aplica; lo deshecho no se vuelve a unir; tope diario; sin llave no llama ni falla y lo dice una vez al día; un error de la API o al aplicar no deja nada a medias; ningún registro contiene la llave.
- `test_admin_ia.py`: costos por día en hora de México (una llamada a las 23:30 cuenta para ese día) con ceros en los días vacíos, límites del periodo, uniones por páginas, deshacer por la ruta (200, 422, 404, 403), las rutas nuevas sí están en la prueba general de seguridad, el script de costos.

## Prueba de calidad con la IA de verdad

`python -m scripts.prueba_ia`: el catálogo real de `db/datos/catalogos.sql` (121 habilidades, 40 carreras) y los casos de `casos_ia.json`, una llamada por catálogo, con las mismas instrucciones y la misma revisión que la tarea. No toca la base.

| Vuelta | Casos | Aciertos | Uniones equivocadas | Faltaron | Costo habilidades / carreras (US$) | Qué cambió antes |
|---|---|---|---|---|---|---|
| 1 | 35 | 31 | **2** («exel» → SQL, «tableu» → JavaScript) | 1 (Tableau / tableu) + 1 sin respuesta válida | 0.000838 / 0.000336 | — |
| 2 | 35 | 35 | 0 | 0 | 0.001010 / 0.000401 | La IA contesta también `unir_con_nombre`; la revisión exige que número y nombre coincidan |
| 3 | 35 | 35 | 0 | 0 | 0.000635 / 0.000183 (leyó la caché) | Nada: repetida para ver que sea estable |
| 4 | 37 | 37 | 0 | 0 | 0.001063 / 0.000420 | Instrucciones: un nivel o adjetivo agregado no es lo mismo, en las dos direcciones; casos «Excel Avanzado» y «Python para análisis de datos» |

En la vuelta 1 la IA acertaba la idea pero copiaba mal el número (por ejemplo, «Eccel» → el número de R). Con el nombre de vuelta y la revisión, un número equivocado ya no puede unir nada: se corrige por el nombre o se ignora. «duckdb» quedó como nueva pero sin corregir a «DuckDB» (no es error: el administrador la puede corregir al aprobarla).

Los casos se adaptaron al catálogo real: no hay PowerPoint, «Aprendizaje de máquina» ni «Ciencias de la Computación», y `dbt`, `pandas`, Java, C, C++, C#, R, MySQL y Tableau sí existen. Para probar que no se une con lo parecido, a cada caso se le quita del catálogo su propio nombre (así llega una propuesta de verdad). Sustituciones: «PowerBI» por «Power point», «Aprendizaje automático» por «Machine learning» (ese ya lo resuelve la capa 1), «duckdb» por «dbt». «Computer Science» se espera `nueva`.

## Revisión inicial (Supabase)

`python -m scripts.unir_catalogos --todo --solo-ver` y luego sin `--solo-ver`.

1. Primera vista: **uniría Excel (3) con «Excel Avanzado» (125)**. Choca con I4, así que no se aplicó y se volvió a la etapa 6 (vuelta 4).
2. Segunda vista: no uniría nada (4 llamadas, 168 términos, US$ 0.004598; no queda en `uso_ia` porque se deshace).
3. Aplicada: **no unió nada.** 168 términos quedaron revisados. 4 llamadas, 2,645 tokens de entrada, 6,092 de salida, 10,307 leídos de la caché: **US$ 0.003414**, anotados en `uso_ia`.

El catálogo de Supabase no tenía repetidos escritos distinto.

## Cuánto costaría

Sale de lo anotado en `uso_ia` y de la prueba de calidad: el catálogo de habilidades son unos 3,300 tokens (instrucciones incluidas), el de carreras unos 2,000, y cada término revisado cuesta unos 15 tokens de entrada y 37 de salida.

| Volumen | Llamadas al día | Tokens al día | Dólares al día | Al mes |
|---|---|---|---|---|
| Hoy (casi no hay propuestas: 0 a 2 al día) | 0 a 2 | 0 a ~8,000 | **0 a ~0.001** | menos de 3 centavos |
| 100 propuestas diarias (repartidas en ~15 horas) | ~15 | ~15 × (3,300 de caché escrita + 400 de entrada + 260 de salida) ≈ 60,000 | **~0.009** | ~0.27 |

Las horas sin propuestas no cuestan nada, y una escritura que ya se vio se resuelve gratis en la capa 1. Con 100 diarias se queda muy lejos del tope de 0.10 al día y de los 3 dólares al mes del espacio de trabajo. Observación: como la tarea corre cada hora y la caché dura 5 minutos, en la tarea normal la caché casi siempre se **escribe** y no se lee (escribirla cuesta 1.25 veces la entrada normal). Sólo ahorra cuando hay varias llamadas seguidas (más de 50 pendientes, o la revisión inicial: la tercera vuelta y la revisión aplicada leyeron la caché). Se dejó porque el encargo la pide (I8); la diferencia es de centavos al año.

## Decidido sobre la marcha

- **Migración 0009 y versión 9** en vez de 0005 y versión 6: `main` ya tenía de la 0005 a la 0008. Se bajó a la 0008 para las firmas.
- **Orden de `tipo_notificacion` en `schema.sql`:** la 0007 agrega `candidatos_en_espera` al final, y `schema.sql` lo tenía antes de `sistema`, así que la firma no coincidía desde antes. Se movió al final en `schema.sql`. Los md5 de las funciones sólo difieren si `schema.sql` se carga con saltos CRLF (checkout de Windows).
- **Pendientes = habilidades sin aprobar y sin `revisada_por_ia_en`.** Con «todas las sin aprobar», la IA volvería a preguntar cada hora por las nuevas hasta que el administrador las aprobara.
- **Carreras: queda a la que la IA dijo «unir con»**, no la más usada: si no, «Actuaria» con más estudiantes le ganaría a «Actuaría». En habilidades se sigue la regla del encargo.
- **La IA contesta el nombre además del número**, y la revisión exige que coincidan (lo pidió la vuelta 1 de la prueba de calidad).
- **Formato de la respuesta:** salida JSON con esquema (`output_config.format`), esfuerzo `low` (el más bajo), sin pensamiento, `max_tokens` 4096. «Nueva» es `unir_con: 0` y `nombre_corregido: ""`.
- Carreras: el «catálogo» de cada llamada son todas las demás carreras (al principio ninguna estaba revisada).
- Un pendiente sin decisión válida se queda sin revisar y se vuelve a preguntar la siguiente hora.
- Proponer resuelto por una equivalencia deja una fila en `union_catalogo` con capa `al_proponer` y sin `b_id` (no se movió nada; deshacerla da 422). El mismo nombre con otras mayúsculas o acentos no deja fila.
- Deshacer vuelve a crear B **con su mismo número**, la marca como revisada y la pareja queda bloqueada. Si cambió algo de lo que se movió (un estudiante, una vacante, una empresa, el nombre), no se deshace: 422 con el motivo.
- Vacante con las dos: si los pesos difieren, queda el peso y el lugar de la más fuerte; si son iguales, el lugar más alto; luego se renumera.
- Una corrección de nombre (I5) sólo se acepta si se parece a lo escrito y no choca.
- Fusionar a mano ahora también guarda la equivalencia.
- La configuración de la IA va aparte (`ConfiguracionIA`), para que los scripts no necesiten la del backend completo. La llave también se tacha del registro.
- La tabla de costos trae además `errores` por día.
- `catalogos-ia` se agregó a las ramas de `backend.yml` para que GitHub corra las pruebas en cada push.
- En el commit de la etapa 1 entraron también tres documentos de encargos anteriores que estaban sin subir (`ENCARGO-PROBAR-SCOUT.md`, `INFORME-PROBAR-SCOUT.md`, `INFORME-ERD-Y-ESQUEMA.md`).

## Pendiente

- **GitHub Actions:** el repositorio es privado y no hay `gh` ni sesión de GitHub en el navegador, así que no se pudo ver si las pruebas quedaron en verde allá. La rama ya está en el workflow. Lo revisa Juan Pablo en la pestaña Actions de la rama `catalogos-ia`.
- **Probar «Eccel» de punta a punta en Supabase:** no se hizo, porque crear una propuesta de prueba cambia datos y el encargo no lo autoriza. Está cubierto por las pruebas automáticas.
- **Producción:** cuando se publique el backend, poner `ANTHROPIC_API_KEY` (y `TAREAS_AUTOMATICAS=true`) en el servicio (`docs/publicar.md`).

## Lo que David tiene que saber

- **Proponer una habilidad puede regresar una que ya existía.** `POST /v1/catalogos/habilidades` contesta **200** con la existente si lo escrito, ya normalizado, es su nombre o una escritura que se unió antes («comunicacion» → Comunicación, «Eccel» → Excel), aunque se haya pedido otro tipo. **Hay que usar siempre el `id` que regresa**, no suponer que se creó una nueva.
- **La respuesta trae `parecidas`:** hasta 3 habilidades aprobadas con letras parecidas, para mostrar «¿Quisiste decir Excel?». Viene `[]` cuando no hay y en los 200. Si la persona elige una, se usa esa; si no, la propuesta sigue como siempre.
- `GET /v1/catalogos/habilidades?buscar=eccel` ya trae Excel.
- El administrador tiene llamadas nuevas en `/v1/admin/ia/...` (costos, uniones y deshacer) para cuando se quiera una pantalla en `/admin`. Todo está en `docs/api.md`.
