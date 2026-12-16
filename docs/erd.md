# Scout — Diagrama entidad-relación (versión 11)

25-nov-2026. Sale de las pantallas «Scout MVP_Students» (estudiante, app móvil) y «Scout Recruiter Web App» (reclutador, web), de las decisiones del 24-nov-2026 (abajo) y de lo que trajo el esquema que escribió David el 25-nov-2026 (ver «Lo que se tomó del esquema de David»). El esquema completo está en [`db/schema.sql`](../db/schema.sql): 54 tablas, 21 tipos fijos, 17 reglas automáticas y 7 vistas.

Cambios: la versión 3 sale de la 2 con [`0002`](../db/migraciones/0002_pasos_publicar_vacante_y_registro.sql); la 4 sale de la 3 con [`0003`](../db/migraciones/0003_lo_que_trae_el_esquema_de_david.sql); la 5 (30-nov-2026) sale de la 4 con [`0004`](../db/migraciones/0004_lo_que_pide_el_backend_completo.sql), que sólo agrega: quién propuso un valor (`valor.propuesta_por`), quién hizo cada cambio de estado (`postulacion_historial.cambiado_por`, lo pone el backend), dos reglas para que borrar una empresa o una cuenta no falle, y cuatro índices. Las versiones 6 a 8 salen con las migraciones 0005 a 0008 (tres niveles de habilidad, mensaje de entrevista, cierres y espera). La 9 (7-dic-2026) sale de la 8 con [`0009`](../db/migraciones/0009_unir_catalogos_con_ia.sql), que sólo agrega: las equivalencias de habilidades y carreras (una escritura normalizada → la que le toca), las uniones que hace la IA (para poder deshacerlas), el uso de la IA con su costo y `revisada_por_ia_en` en habilidad y carrera. La 10 (15-dic-2026) sale de la 9 con [`0010`](../db/migraciones/0010_match_nuevo.sql): el match nuevo (abajo), con el nivel que pide la vacante por habilidad (`vacante_habilidad.nivel_requerido`), sus requisitos mínimos (`promedio_minimo`, `solo_carreras_preferidas`, `solo_universidades_preferidas`), el orden de importancia de las preferencias de cada estudiante (`estudiante_prioridad`) y con qué fórmula se calculó el match al aplicar (`postulacion.match_formula`). La 11 (15-dic-2026) sale de la 10 con [`0011`](../db/migraciones/0011_imprescindibles_y_sueldo.sql), que sólo agrega: si el semestre y el promedio mínimos son imprescindibles (`vacante.semestre_minimo_imprescindible`, `promedio_minimo_imprescindible`) y si al estudiante le da igual el sueldo no divulgado (`estudiante.ignora_sueldo_no_divulgado`). Los espacios de archivos de Supabase están en [`db/supabase/espacios_de_archivos.sql`](../db/supabase/espacios_de_archivos.sql).

GitHub dibuja el diagrama solo al abrir este archivo. Para que se lea, cada tabla muestra sus llaves y las columnas que explican la relación; las demás están en `db/schema.sql`.

```mermaid
erDiagram
    AUTH_USERS ||--|| USUARIO : "cuenta de Supabase"
    USUARIO ||--o| ESTUDIANTE : "es"
    USUARIO ||--o| RECLUTADOR : "es"
    USUARIO ||--o{ NOTIFICACION : "recibe"
    USUARIO |o--o{ HABILIDAD : "propone"
    HABILIDAD ||--o{ HABILIDAD_EQUIVALENCIA : "también se escribe"
    CARRERA ||--o{ CARRERA_EQUIVALENCIA : "también se escribe"
    UNION_CATALOGO |o--o{ HABILIDAD_EQUIVALENCIA : "la dejó"
    UNION_CATALOGO |o--o{ CARRERA_EQUIVALENCIA : "la dejó"
    USO_IA |o--o{ UNION_CATALOGO : "decidió"
    USUARIO |o--o{ UNION_CATALOGO : "deshizo"

    CIUDAD |o--o{ ESTUDIANTE : "vive en"
    UNIVERSIDAD |o--o{ ESTUDIANTE : "estudia en"
    CARRERA |o--o{ ESTUDIANTE : "cursa"

    ESTUDIANTE ||--o{ ESTUDIANTE_AREA_INTERES : "le interesa"
    AREA_INTERES ||--o{ ESTUDIANTE_AREA_INTERES : ""
    ESTUDIANTE ||--o{ ESTUDIANTE_TIPO_PUESTO : "busca"
    ESTUDIANTE ||--o{ ESTUDIANTE_MODALIDAD : "prefiere"
    ESTUDIANTE ||--o{ ESTUDIANTE_CIUDAD_DESEADA : "quiere trabajar en"
    CIUDAD ||--o{ ESTUDIANTE_CIUDAD_DESEADA : ""
    ESTUDIANTE ||--o{ ESTUDIANTE_HABILIDAD : "domina, conoce o básico"
    ESTUDIANTE ||--o{ ESTUDIANTE_PRIORIDAD : "ordena sus preferencias"
    HABILIDAD ||--o{ ESTUDIANTE_HABILIDAD : ""
    ESTUDIANTE ||--o{ ESTUDIANTE_IDIOMA : "habla"
    IDIOMA ||--o{ ESTUDIANTE_IDIOMA : ""
    ESTUDIANTE ||--o{ DOCUMENTO : "sube"
    ESTUDIANTE ||--o{ EXPERIENCIA : "trabajó en"
    ESTUDIANTE ||--o{ ACTIVIDAD_EXTRACURRICULAR : "participó en"
    ESTUDIANTE ||--o{ PROYECTO : "hizo"

    CIUDAD |o--o{ EMPRESA : "está en"
    EMPRESA ||--o{ EMPRESA_VALOR : "elige hasta 3"
    VALOR ||--o{ EMPRESA_VALOR : ""
    EMPRESA ||--o{ EMPRESA_CARRERA : "busca"
    CARRERA ||--o{ EMPRESA_CARRERA : ""
    EMPRESA ||--o{ RECLUTADOR : "emplea"
    EMPRESA ||--o{ EMPRESA_FOTO : "muestra"
    EMPRESA ||--o{ EMPRESA_BENEFICIO : "ofrece"
    EMPRESA ||--o{ VACANTE : "publica"
    RECLUTADOR |o--o{ VACANTE : "crea"

    VACANTE ||--o{ VACANTE_RESPONSABILIDAD : "pide"
    VACANTE ||--o{ VACANTE_HABILIDAD : "requiere"
    HABILIDAD ||--o{ VACANTE_HABILIDAD : ""
    VACANTE ||--o{ VACANTE_CARRERA : "es para"
    CARRERA ||--o{ VACANTE_CARRERA : ""
    VACANTE ||--o{ VACANTE_UNIVERSIDAD : "prefiere"
    UNIVERSIDAD ||--o{ VACANTE_UNIVERSIDAD : ""
    VACANTE ||--o{ VACANTE_BENEFICIO : "ofrece"
    VACANTE ||--o{ VACANTE_DOCUMENTO_REQUERIDO : "pide"
    VACANTE ||--o{ VACANTE_PREGUNTA : "pregunta"
    VACANTE_PREGUNTA ||--o{ VACANTE_PREGUNTA_OPCION : "da a elegir"
    VACANTE_PREGUNTA_OPCION |o--o{ RESPUESTA_PREGUNTA : "elegida en"
    AREA_INTERES |o--o{ VACANTE : "pertenece a"
    CIUDAD |o--o{ VACANTE : "se ubica en"

    ESTUDIANTE ||--o{ VACANTE_VISTA : "abre"
    VACANTE ||--o{ VACANTE_VISTA : ""
    ESTUDIANTE ||--o{ VACANTE_DESCARTADA : "descarta"
    VACANTE ||--o{ VACANTE_DESCARTADA : ""
    ESTUDIANTE ||--o{ VACANTE_GUARDADA : "guarda"
    VACANTE ||--o{ VACANTE_GUARDADA : ""
    ESTUDIANTE ||--o{ EMPRESA_VISTA : "visita"
    EMPRESA ||--o{ EMPRESA_VISTA : ""
    ESTUDIANTE ||--o{ EMPRESA_GUARDADA : "guarda"
    EMPRESA ||--o{ EMPRESA_GUARDADA : ""

    ESTUDIANTE ||--o{ POSTULACION : "muestra interés o es invitado"
    VACANTE ||--o{ POSTULACION : "recibe"
    RECLUTADOR |o--o{ POSTULACION : "invita"
    POSTULACION ||--|{ POSTULACION_DOCUMENTO : "envía (CV y lo que pida la vacante)"
    DOCUMENTO |o--o{ POSTULACION_DOCUMENTO : "copia de"
    RECLUTADOR |o--o{ POSTULACION_DOCUMENTO : "revisa"
    POSTULACION ||--o| OFERTA : "recibe"
    RECLUTADOR |o--o{ OFERTA : "hace"
    NOTA_CANDIDATO |o--o{ NOTA_CANDIDATO : "responde a"
    POSTULACION ||--o{ POSTULACION_HISTORIAL : "cambia de estado"
    POSTULACION ||--o{ RESPUESTA_PREGUNTA : "responde"
    VACANTE_PREGUNTA ||--o{ RESPUESTA_PREGUNTA : ""
    POSTULACION ||--o{ NOTA_CANDIDATO : "tiene notas"
    RECLUTADOR |o--o{ NOTA_CANDIDATO : "escribe"
    POSTULACION ||--o{ ENTREVISTA : "agenda"
    RECLUTADOR |o--o{ ENTREVISTA : "agenda"

    EMPRESA ||--o{ CANDIDATO_GUARDADO : "guarda"
    ESTUDIANTE ||--o{ CANDIDATO_GUARDADO : ""
    ESTUDIANTE ||--o{ VISTA_PERFIL : "es visto"
    EMPRESA ||--o{ VISTA_PERFIL : "ve"

    NOTIFICACION }o--o| VACANTE : "avisa de"
    NOTIFICACION }o--o| POSTULACION : "avisa de"
    NOTIFICACION }o--o| ENTREVISTA : "avisa de"

    AUTH_USERS {
        uuid id PK "tabla de Supabase"
    }
    USUARIO {
        uuid id PK, FK
        enum rol "estudiante, reclutador, administrador"
        bool es_mayor_de_edad
        timestamptz acepto_terminos_en
    }
    ESTUDIANTE {
        uuid usuario_id PK, FK
        varchar nombre_completo
        int ciudad_id FK
        int universidad_id FK
        int carrera_id FK
        smallint semestre
        numeric promedio
        varchar bio
        varchar sobre_mi
        text linkedin_url
        text github_url
        text portafolio_url
        smallint horas_por_semana
        bool perfil_visible
    }
    RECLUTADOR {
        uuid usuario_id PK, FK
        int empresa_id FK
        varchar nombre_completo
        varchar puesto
        enum papel "administrador, miembro"
    }
    CIUDAD {
        int id PK
        varchar nombre
    }
    UNIVERSIDAD {
        int id PK
        varchar nombre
    }
    CARRERA {
        int id PK
        varchar nombre
    }
    AREA_INTERES {
        int id PK
        varchar nombre
    }
    IDIOMA {
        int id PK
        varchar nombre
    }
    VALOR {
        int id PK
        varchar nombre UK
        bool aprobado
        uuid propuesta_por FK
    }
    HABILIDAD_EQUIVALENCIA {
        varchar texto_normalizado PK
        int habilidad_id FK
        int union_id FK
    }
    CARRERA_EQUIVALENCIA {
        varchar texto_normalizado PK
        int carrera_id FK
        int union_id FK
    }
    UNION_CATALOGO {
        int id PK
        varchar catalogo "habilidad o carrera"
        int b_id "la que desapareció"
        int a_id "la que queda"
        varchar capa "al_proponer, ia, revision_inicial"
        jsonb movido "para deshacer"
        int uso_ia_id FK
        uuid deshecha_por FK
    }
    USO_IA {
        int id PK
        timestamptz creada_en
        int tokens_entrada
        int tokens_salida
        numeric costo_usd
    }
    HABILIDAD {
        int id PK
        varchar nombre
        enum tipo "tecnica, blanda"
        bool aprobada
        uuid propuesta_por FK
    }
    ESTUDIANTE_AREA_INTERES {
        uuid estudiante_id PK, FK
        int area_interes_id PK, FK
    }
    ESTUDIANTE_TIPO_PUESTO {
        uuid estudiante_id PK, FK
        enum tipo PK
    }
    ESTUDIANTE_MODALIDAD {
        uuid estudiante_id PK, FK
        enum modalidad PK
    }
    ESTUDIANTE_CIUDAD_DESEADA {
        uuid estudiante_id PK, FK
        int ciudad_id PK, FK
    }
    ESTUDIANTE_PRIORIDAD {
        uuid estudiante_id PK, FK
        enum preferencia PK "area_interes, tipo_puesto, modalidad, ciudad, sueldo, disponibilidad"
        smallint posicion "1 = la más importante"
    }
    ESTUDIANTE_HABILIDAD {
        uuid estudiante_id PK, FK
        int habilidad_id PK, FK
        enum nivel "domina, conoce, basico"
    }
    ESTUDIANTE_IDIOMA {
        uuid estudiante_id PK, FK
        int idioma_id PK, FK
        enum nivel "nativo, A1 ... C2"
        varchar certificacion
    }
    DOCUMENTO {
        int id PK
        uuid estudiante_id FK
        enum tipo "cv, carta_recomendacion"
        text ruta "Supabase Storage"
        bool es_predeterminado
    }
    EXPERIENCIA {
        int id PK
        uuid estudiante_id FK
        varchar organizacion
        varchar puesto
    }
    ACTIVIDAD_EXTRACURRICULAR {
        int id PK
        uuid estudiante_id FK
        varchar titulo
    }
    PROYECTO {
        int id PK
        uuid estudiante_id FK
        varchar titulo
        varchar categoria
        varchar herramientas
    }
    EMPRESA {
        int id PK
        varchar nombre UK
        varchar industria
        varchar tamano
        int ciudad_id FK
        smallint anio_fundacion
        varchar dominio_correo UK
        enum estado_verificacion "en_revision, verificada, rechazada"
        enum metodo_verificacion "dominio, manual"
        smallint cupo_invitaciones_mes
    }
    EMPRESA_FOTO {
        int id PK
        int empresa_id FK
        text ruta
    }
    EMPRESA_BENEFICIO {
        int id PK
        int empresa_id FK
        varchar texto
    }
    EMPRESA_VALOR {
        int empresa_id PK, FK
        int valor_id PK, FK
    }
    EMPRESA_CARRERA {
        int empresa_id PK, FK
        int carrera_id PK, FK
    }
    VACANTE {
        int id PK
        int empresa_id FK
        uuid creada_por FK
        varchar titulo
        text candidato_ideal
        text cultura
        int area_interes_id FK
        enum modalidad
        int ciudad_id FK
        enum tipo
        numeric sueldo_minimo
        numeric sueldo_maximo
        smallint semestre_minimo
        boolean semestre_minimo_imprescindible
        numeric promedio_minimo
        boolean promedio_minimo_imprescindible
        bool solo_carreras_preferidas
        bool solo_universidades_preferidas
        date fecha_limite
        enum estado "borrador, activa, pausada, cerrada"
    }
    VACANTE_DOCUMENTO_REQUERIDO {
        int vacante_id PK, FK
        enum tipo PK
    }
    VACANTE_RESPONSABILIDAD {
        int id PK
        int vacante_id FK
    }
    VACANTE_HABILIDAD {
        int vacante_id PK, FK
        int habilidad_id PK, FK
        enum peso "necesaria, suma_puntos"
        smallint orden
        enum nivel_requerido "basico, conoce, domina"
    }
    VACANTE_UNIVERSIDAD {
        int vacante_id PK, FK
        int universidad_id PK, FK
    }
    VACANTE_BENEFICIO {
        int id PK
        int vacante_id FK
        varchar texto
    }
    VACANTE_CARRERA {
        int vacante_id PK, FK
        int carrera_id PK, FK
    }
    VACANTE_PREGUNTA {
        int id PK
        int vacante_id FK
        enum tipo "texto_libre, si_no, opcion_multiple"
        bool privada
        bool obligatoria
    }
    VACANTE_PREGUNTA_OPCION {
        int id PK
        int pregunta_id FK
        varchar texto
    }
    VACANTE_VISTA {
        bigint id PK
        int vacante_id FK
        uuid estudiante_id FK
    }
    VACANTE_DESCARTADA {
        uuid estudiante_id PK, FK
        int vacante_id PK, FK
    }
    VACANTE_GUARDADA {
        uuid estudiante_id PK, FK
        int vacante_id PK, FK
    }
    EMPRESA_VISTA {
        bigint id PK
        int empresa_id FK
        uuid estudiante_id FK
    }
    EMPRESA_GUARDADA {
        uuid estudiante_id PK, FK
        int empresa_id PK, FK
    }
    POSTULACION {
        int id PK
        uuid estudiante_id FK
        int vacante_id FK
        enum origen "estudiante, empresa"
        enum estado "interesado ... contratado"
        bool es_super_like
        timestamptz revisada_en
        uuid invitado_por FK
        timestamptz aplico_en
        smallint match_al_postular
        varchar match_formula
        varchar mensaje_rechazo
    }
    POSTULACION_DOCUMENTO {
        int postulacion_id PK, FK
        enum tipo PK
        int documento_id FK
        text ruta "copia congelada"
        enum estado_revision "pendiente, aprobado, requiere_cambios"
        uuid revisado_por FK
    }
    OFERTA {
        int id PK
        int postulacion_id FK, UK
        numeric sueldo_mensual
        date fecha_inicio
        smallint duracion_meses
        date responder_antes_de
        enum estado "pendiente, aceptada, rechazada, vencida"
    }
    POSTULACION_HISTORIAL {
        bigint id PK
        int postulacion_id FK
        enum estado_anterior
        enum estado
        varchar mensaje
        timestamptz cambiado_en
    }
    RESPUESTA_PREGUNTA {
        int postulacion_id PK, FK
        int pregunta_id PK, FK
        text texto
        bool si_no
        int opcion_id FK
    }
    NOTA_CANDIDATO {
        int id PK
        int postulacion_id FK
        uuid autor_id FK
        int respuesta_a FK
        bool compartida_con_equipo
    }
    CANDIDATO_GUARDADO {
        int empresa_id PK, FK
        uuid estudiante_id PK, FK
    }
    ENTREVISTA {
        int id PK
        int postulacion_id FK
        uuid agendada_por FK
        text enlace_agenda
        timestamptz inicia_en
        enum estado "por_agendar, agendada, realizada, cancelada"
    }
    VISTA_PERFIL {
        bigint id PK
        uuid estudiante_id FK
        int empresa_id FK
    }
    NOTIFICACION {
        bigint id PK
        uuid usuario_id FK
        enum tipo
        int vacante_id FK
        int postulacion_id FK
        int entrevista_id FK
        timestamptz leida_en
    }
```

## El camino de una postulación

Una sola fila de `postulacion` por estudiante y vacante, de principio a fin. Son las columnas del Panel del reclutador.

| Estado | Columna del reclutador | Cómo llega ahí | Lo que ve el estudiante |
|---|---|---|---|
| `interesado` | Mostró interés | El estudiante da corazón (o estrella = super like) en Descubrir, o «Me interesa» en la ficha | Enviada |
| `invitado` | Invitado a aplicar | La empresa lo invita, haya mostrado interés o no (las invitaciones directas tienen cupo mensual) | Invitación (pantalla Confirmar aplicación) |
| `aplico` | Aplicó | El estudiante manda CV, los documentos que pida la vacante y las respuestas obligatorias | En revisión |
| `entrevista` | Entrevista | La empresa manda la liga para agendar; el estudiante agenda | Entrevista |
| `oferta` | Oferta | La empresa registra la oferta con sus términos | Oferta |
| `contratado` | — | El estudiante acepta la oferta | — |
| `rechazado` | Rechazados | La empresa lo descarta | — |
| `declinado` | — | El estudiante rechaza la invitación o la oferta | — |
| `retirado` | — | El estudiante se retira | — |

Cambios permitidos: interesado → invitado, rechazado o retirado · invitado → aplicó, declinado o rechazado · aplicó → entrevista, rechazado o retirado · entrevista → oferta, rechazado, retirado o de vuelta a aplicó · oferta → contratado, declinado o de vuelta a entrevista. La base rechaza cualquier otro.

## De qué pantalla sale cada tabla

| Pantalla | Tablas |
|---|---|
| Estudiante: Crea tu cuenta, Log in · Reclutador: Acceso | `auth.users` (Supabase), `usuario` |
| Registro de empresa (4 pasos: tu cuenta, tu empresa, cómo es tu empresa, en revisión) | `usuario`, `reclutador`, `empresa` (dominio del correo y verificación), `empresa_carrera`, `valor`, `empresa_valor` |
| Registro 1 a 4 del estudiante, Editar perfil | `estudiante`, `estudiante_area_interes`, `estudiante_tipo_puesto`, `estudiante_modalidad`, `estudiante_ciudad_deseada`, `estudiante_habilidad`, `documento`, `actividad_extracurricular` |
| Inicio, Perfil del estudiante | vistas `resumen_estudiante`, `perfil_completo`, `match_estudiante_vacante`; `postulacion`, `experiencia` |
| Descubrir | `vacante`, `vacante_vista`, `vacante_descartada` (X), `postulacion` (corazón y estrella) |
| Ficha de vacante, Me interesa | `vacante`, `vacante_responsabilidad`, `vacante_habilidad`, `vacante_carrera`, `vacante_guardada`, `postulacion` |
| Confirmar aplicación | `postulacion`, `postulacion_documento`, `documento`, `vacante_documento_requerido`, `vacante_pregunta`, `vacante_pregunta_opcion`, `respuesta_pregunta` |
| Guardadas | `vacante_guardada`, `postulacion` (las prioridades son los super likes) |
| Notificaciones (las dos) | `notificacion`, `entrevista` |
| Perfil de empresa (las dos) | `empresa`, `valor`, `empresa_valor`, `empresa_carrera`, `empresa_vista`, `empresa_guardada`, vistas `resumen_empresa` y `respuesta_empresa` |
| Panel, Panel vacío | vistas `resumen_empresa`, `resumen_vacante`; `postulacion` |
| Mis vacantes | `vacante`, vista `resumen_vacante` |
| Publicar vacante 1 · Lo básico | `vacante` |
| Publicar vacante 2 · El candidato | `vacante` (candidato ideal, semestre mínimo), `vacante_universidad`, `vacante_carrera` |
| Publicar vacante 3 · Skills | `vacante_habilidad` (indispensable o deseable, en orden) |
| Publicar vacante 4 · La vacante | `vacante` (descripción, cultura), `vacante_responsabilidad`, `vacante_beneficio` |
| Publicar vacante 5 · Preguntas | `vacante_pregunta`, `vacante_pregunta_opcion`, `vacante_documento_requerido` |
| Detalle de vacante | `postulacion`, `candidato_guardado`, vistas `resumen_vacante` y `match_estudiante_vacante` |
| Perfil del candidato | `estudiante`, `estudiante_idioma`, `estudiante_habilidad`, `proyecto`, `actividad_extracurricular`, `documento`, `vista_perfil`, `candidato_guardado` |
| Revisión de documentos | `postulacion`, `postulacion_documento` (revisión de cada documento), `respuesta_pregunta`, `nota_candidato` (con respuestas) |
| Pasar a entrevista, Hacer oferta, Rechazar | `entrevista`, `oferta`, `postulacion` (motivo y mensaje de rechazo), `postulacion_historial` |

## Lo que se calcula y no se guarda

| Vista | Qué da | Dónde se ve |
|---|---|---|
| `match_estudiante_vacante` | % de match y compatibilidad alta (≥ 70 %), media (50–69 %) o baja (≤ 49 %); si cumple los requisitos mínimos y cuáles le faltan; las dos partes (habilidades y preferencias); habilidades necesarias que cumple | Descubrir, Ficha, Panel, Detalle de vacante, Perfil del candidato |
| `perfil_completo` | % de perfil completo, diez apartados de 10 % | Inicio y Perfil del estudiante |
| `resumen_estudiante` | Vistas al perfil, postulaciones activas, entrevistas, guardadas, prioridades disponibles, horas típicas de respuesta | Inicio, Perfil del estudiante, Perfil del candidato |
| `resumen_vacante` | Interesados, aplicaron, por revisar, visualizaciones, tasa de interés, días restantes, match promedio | Mis vacantes, Detalle de vacante, Panel |
| `resumen_empresa` | Candidatos activos, sin revisar, esperan más de 7 días, entrevistas de la semana, visitas al perfil, estudiantes que la guardaron, contratados | Panel, Perfil de empresa |
| `respuesta_empresa` | Tasa de respuesta y días típicos de respuesta, sobre las últimas 30 postulaciones | Perfil de empresa (las dos versiones) |

Fórmula del match (versión 11, fórmula «2026-12-15»; fuente de verdad: `backend/app/services/match.py`, y la vista da lo mismo):

```
match        = ∏ BM_i · √(habilidades · preferencias)
habilidades  = 0.8·M + 0.2·G        M = Σ min(nivel_k / nivel pedido_k, 1) / |indispensables|, G igual con las deseables
preferencias = Σ SP_j·α_j / Σ α_j   α_j = 1 − (lugar_j − 1)/n   (lugar 1 = la más importante; n = preferencias activas)
```

- **Requisitos mínimos (BM):** semestre mínimo y promedio mínimo sólo si la vacante los marcó imprescindibles (si no, se muestran pero no cuentan), carrera (sólo con «sólo carreras preferidas») y universidad (igual). Si falta uno, el match es 0 y no es elegible: no sale en Descubrir y el reclutador ve cuál le falta.
- **Niveles:** Básico 1, Intermedio 2, Avanzado 3 (`basico`, `conoce`, `domina`); sin la habilidad, 0. Sin nivel pedido, Básico.
- **Preferencias del estudiante:** área de interés, tipo de puesto, modalidad, ciudad (una vacante remota la cumple), sueldo (sueldo no visible = no la cumple; si el estudiante puso `ignora_sueldo_no_divulgado`, en esa vacante el sueldo no cuenta y los lugares de las demás se recompactan) y disponibilidad (desde cuándo y horas). Sólo cuentan las que llenó, en el orden de `estudiante_prioridad`; sin orden, pesan igual.
- **Casos:** sin deseables, habilidades = M; sin indispensables, = G; sin habilidades ni preferencias, no hay match (`NULL`); si falta un término, cuenta el otro. El super like no suma.
- **Redondeo:** floor(100·match + 0.5). Alta ≥ 70, media 50–69, baja ≤ 49.

## Reglas que pone la base de datos

- Hasta 3 áreas de interés por estudiante; hasta 3 valores por empresa; hasta 5 preguntas por vacante.
- Cada respuesta corresponde al tipo de su pregunta (texto, sí/no u opción de esa misma pregunta), y la pregunta es de la vacante de la postulación.
- Una empresa está «verificada» sólo con fecha y método (por dominio o a mano).
- Hasta 5 super likes (prioridades) en los últimos 7 días.
- Un solo CV predeterminado por estudiante; PDF de máximo 5 MB.
- Sólo se aplica con CV, con los documentos que pida la vacante y con las respuestas obligatorias. Cada documento enviado es del mismo estudiante y queda como copia: si el estudiante borra el original de su biblioteca, la copia sigue.
- El estado de una postulación sólo cambia por los caminos permitidos (arriba); no se pasa a entrevista sin entrevista registrada ni a oferta sin oferta registrada.
- Cada empresa tiene un cupo mensual de invitaciones directas (10 por omisión).
- Una vacante nueva toma la cultura de su empresa si no trae la suya.
- Una sola postulación por estudiante y vacante.
- Quien invita, agenda una entrevista o escribe una nota tiene que ser reclutador de la empresa de esa vacante.
- Un borrador puede estar incompleto; una vacante publicada tiene descripción, modalidad, tipo y, si no es remota, ciudad.
- Cada cambio de estado de una postulación se anota solo en `postulacion_historial`, con quién lo hizo (versión 5: el backend lo pone en `scout.usuario_id`; las tareas automáticas lo dejan vacío) y, si el backend lo pone, un mensaje («La oferta venció.»).
- Al borrar una postulación o una empresa, lo que cuelga de ellas se borra primero (versión 5), para que los «quién lo hizo» que se vacían no choquen con filas que también se están borrando.
- La interfaz automática de Supabase no ve ninguna tabla: todas tienen la seguridad por filas encendida y sin permisos. El backend no se ve afectado.

## Decisiones tomadas (24-nov-2026)

| # | Decisión | Queda así |
|---|---|---|
| 1.1 | Dónde vive la base | Supabase |
| 1.2 | Quién maneja las cuentas | Supabase Auth con correo, Google y Microsoft (Apple no); `usuario.id` es el identificador de Supabase |
| 1.3 | Dónde se guardan los archivos | Supabase Storage; la base guarda la ruta |
| 1.4 | Quién escribe en la base | Todo pasa por el backend; el frontend usa Supabase sólo para iniciar sesión y manda al backend el comprobante de la sesión en cada llamada |
| 1.5 | Versión de PostgreSQL | La de Supabase (17); el esquema se prueba en 17 |
| 1.6 | Cómo se crea la base | Migraciones de Alembic; la primera carga este esquema completo |
| 2.1 | Dónde vive la prioridad | En la postulación, como super like (lo resolvieron las pantallas del reclutador) |
| 2.2 | Qué hace la estrella de Descubrir | Super like |
| 2.3 | La empresa ve la prioridad | Sí («Dio super like a la vacante») |
| 2.4 | Fórmula del match | La de arriba (versión 10; antes 60/15/10/10/5) |
| 2.5 | Se puede postular sin CV | Mostrar interés, sí; aplicar, no (y también hacen falta los documentos que pida la vacante) |
| 3.1 | Reclutadores por empresa | Varios; uno es administrador |
| 3.2 | Verificación de empresa | Sola si el dominio del correo coincide con el sitio web; si no, queda en revisión y se revisa a mano en 1–2 días hábiles |
| 3.3 | Formulario de vacante | Los 5 pasos de Publicar vacante (tabla de arriba) |
| 3.4 | Tipos de pregunta | Texto libre, sí/no y opción múltiple; máximo 5 por vacante; cada una «Privada» o «Compartida» (según el esquema de David, una privada no se le muestra al estudiante y no es obligatoria) |
| 3.5 | Buscar estudiantes que no se postularon | Sí, si el estudiante tiene el perfil visible |
| 3.6 | Etapas | Las mismas para todas las empresas (tabla de arriba) |
| 3.7 | Notas y motivo de rechazo | Notas privadas (`nota_candidato`) y motivo de rechazo opcional |
| 3.8 | Entrevistas | La empresa manda una liga para agendar; cuando el estudiante agenda, se guarda la hora (esquema de David) |
| 3.9 | Mensajes | No en esta versión |
| 4.1 | Apps | La del estudiante y la del reclutador son apps distintas; comparten esta base y el mismo backend |

## Lo que se tomó del esquema de David (25-nov-2026)

Se tomó todo lo que sale de pantallas que la versión 3 no tenía: documentos que pide cada vacante, documentos enviados con copia congelada y revisión, ofertas, liga para agendar la entrevista, mensaje de rechazo para el estudiante, notas con respuestas y compartidas con el equipo, cupo de invitaciones directas, fotos y beneficios de la empresa, vacante «pausada», sueldo mínimo que busca el estudiante, foto del % de match al aplicar, historial con el estado anterior, y las reglas de qué estado puede seguir a cuál.

No se tomó, y por qué:

| Del esquema de David | Por qué no |
|---|---|
| Permisos por fila para que el frontend lea y escriba directo en Supabase, y funciones para llamar desde el frontend | Se decidió que todo pasa por el backend; se revisa en la sesión |
| Nombres en inglés | La base en Supabase ya está en español |
| Listas guardadas en una sola columna (modalidades, ciudades, intereses, opciones) | Van en tablas propias: es lo que pide una base bien normalizada y lo que se evalúa en la materia |
| Completitud del perfil y tiempo de respuesta guardados | Se calculan en vistas y nunca quedan desactualizados |
| Registro de cada deslizamiento y «Deshacer» de 10 segundos en la base | Ya están descartadas, guardadas y postulaciones; la ventana de 10 segundos la revisa el backend |
| Catálogo de tipos de documento en tabla | Es un tipo fijo con los mismos seis valores; el nombre que se ve lo pone el frontend |
| Notificaciones y alta del perfil hechas por la base | Las hace el backend |

## Pendiente de revisar con David

- **Quién habla con Supabase:** su esquema supone que el frontend lee y escribe directo; lo acordado es que todo pase por el backend.
- **La estrella de Descubrir:** en su esquema es «guardar»; en el panel del reclutador aparece «Dio super like».
- **Super likes:** él cuenta 5 por semana de lunes a domingo; la versión 4 cuenta los últimos 7 días.
- **Etiquetas que ve el estudiante:** su esquema usa «Te interesa», «Te invitaron», «Postulada», «Cerrada»; antes había dicho que sí a «Enviada» y «En revisión». No cambia la base.
- **«Privada / Compartida»:** él la interpreta como «el estudiante no la ve», pero Revisión de documentos muestra la respuesta del estudiante a una pregunta privada.
