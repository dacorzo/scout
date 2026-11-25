# Scout — Diagrama entidad-relación (versión 3)

24-nov-2026. Sale de las pantallas «Scout MVP_Students» (estudiante, app móvil) y «Scout Recruiter Web App» (reclutador, web, con los 5 pasos de Publicar vacante y los 4 del Registro de empresa), y de las decisiones del 24-nov-2026 (abajo). El esquema completo, con todas las columnas, reglas y vistas, está en [`db/schema.sql`](../db/schema.sql): 44 tablas, 18 tipos fijos, 11 reglas automáticas y 6 vistas.

La versión 3 cambia a la 2 con [`db/migraciones/0002_pasos_publicar_vacante_y_registro.sql`](../db/migraciones/0002_pasos_publicar_vacante_y_registro.sql).

GitHub dibuja el diagrama solo al abrir este archivo. Para que se lea, cada tabla muestra sus llaves y las columnas que explican la relación; las demás están en `db/schema.sql`.

```mermaid
erDiagram
    AUTH_USERS ||--|| USUARIO : "cuenta de Supabase"
    USUARIO ||--o| ESTUDIANTE : "es"
    USUARIO ||--o| RECLUTADOR : "es"
    USUARIO ||--o{ NOTIFICACION : "recibe"
    USUARIO |o--o{ HABILIDAD : "propone"

    CIUDAD |o--o{ ESTUDIANTE : "vive en"
    UNIVERSIDAD |o--o{ ESTUDIANTE : "estudia en"
    CARRERA |o--o{ ESTUDIANTE : "cursa"

    ESTUDIANTE ||--o{ ESTUDIANTE_AREA_INTERES : "le interesa"
    AREA_INTERES ||--o{ ESTUDIANTE_AREA_INTERES : ""
    ESTUDIANTE ||--o{ ESTUDIANTE_TIPO_PUESTO : "busca"
    ESTUDIANTE ||--o{ ESTUDIANTE_MODALIDAD : "prefiere"
    ESTUDIANTE ||--o{ ESTUDIANTE_CIUDAD_DESEADA : "quiere trabajar en"
    CIUDAD ||--o{ ESTUDIANTE_CIUDAD_DESEADA : ""
    ESTUDIANTE ||--o{ ESTUDIANTE_HABILIDAD : "domina o conoce"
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
    DOCUMENTO |o--o{ POSTULACION : "CV enviado"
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
    ESTUDIANTE_HABILIDAD {
        uuid estudiante_id PK, FK
        int habilidad_id PK, FK
        enum nivel "domina, conoce"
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
        date fecha_limite
        enum estado "borrador, activa, cerrada"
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
        int documento_id FK
        timestamptz aplico_en
    }
    POSTULACION_HISTORIAL {
        bigint id PK
        int postulacion_id FK
        enum estado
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
    }
    CANDIDATO_GUARDADO {
        int empresa_id PK, FK
        uuid estudiante_id PK, FK
    }
    ENTREVISTA {
        int id PK
        int postulacion_id FK
        uuid agendada_por FK
        timestamptz inicia_en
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
| `invitado` | Invitado a aplicar | La empresa lo invita, haya mostrado interés o no | Invitación (pantalla Confirmar aplicación) |
| `aplico` | Aplicó | El estudiante elige CV, responde las preguntas y envía | En revisión |
| `entrevista` | Entrevista | La empresa agenda la entrevista | Entrevista |
| `oferta` | Oferta | La empresa hace la oferta | Oferta |
| `contratado` | — | El estudiante acepta la oferta | — |
| `rechazado` | Rechazados | La empresa lo descarta | — |
| `declinado` | — | El estudiante rechaza la invitación o la oferta | — |
| `retirado` | — | El estudiante se retira | — |

## De qué pantalla sale cada tabla

| Pantalla | Tablas |
|---|---|
| Estudiante: Crea tu cuenta, Log in · Reclutador: Acceso | `auth.users` (Supabase), `usuario` |
| Registro de empresa (4 pasos: tu cuenta, tu empresa, cómo es tu empresa, en revisión) | `usuario`, `reclutador`, `empresa` (dominio del correo y verificación), `empresa_carrera`, `valor`, `empresa_valor` |
| Registro 1 a 4 del estudiante, Editar perfil | `estudiante`, `estudiante_area_interes`, `estudiante_tipo_puesto`, `estudiante_modalidad`, `estudiante_ciudad_deseada`, `estudiante_habilidad`, `documento`, `actividad_extracurricular` |
| Inicio, Perfil del estudiante | vistas `resumen_estudiante`, `perfil_completo`, `match_estudiante_vacante`; `postulacion`, `experiencia` |
| Descubrir | `vacante`, `vacante_vista`, `vacante_descartada` (X), `postulacion` (corazón y estrella) |
| Ficha de vacante, Me interesa | `vacante`, `vacante_responsabilidad`, `vacante_habilidad`, `vacante_carrera`, `vacante_guardada`, `postulacion` |
| Confirmar aplicación | `postulacion`, `documento`, `vacante_pregunta`, `vacante_pregunta_opcion`, `respuesta_pregunta` |
| Guardadas | `vacante_guardada`, `postulacion` (las prioridades son los super likes) |
| Notificaciones (las dos) | `notificacion`, `entrevista` |
| Perfil de empresa (las dos) | `empresa`, `valor`, `empresa_valor`, `empresa_carrera`, `empresa_vista`, `empresa_guardada`, vistas `resumen_empresa` y `respuesta_empresa` |
| Panel, Panel vacío | vistas `resumen_empresa`, `resumen_vacante`; `postulacion` |
| Mis vacantes | `vacante`, vista `resumen_vacante` |
| Publicar vacante 1 · Lo básico | `vacante` |
| Publicar vacante 2 · El candidato | `vacante` (candidato ideal, semestre mínimo), `vacante_universidad`, `vacante_carrera` |
| Publicar vacante 3 · Skills | `vacante_habilidad` (indispensable o deseable, en orden) |
| Publicar vacante 4 · La vacante | `vacante` (descripción, cultura), `vacante_responsabilidad`, `vacante_beneficio` |
| Publicar vacante 5 · Preguntas | `vacante_pregunta`, `vacante_pregunta_opcion` |
| Detalle de vacante | `postulacion`, `candidato_guardado`, vistas `resumen_vacante` y `match_estudiante_vacante` |
| Perfil del candidato | `estudiante`, `estudiante_idioma`, `estudiante_habilidad`, `proyecto`, `actividad_extracurricular`, `documento`, `vista_perfil`, `candidato_guardado` |
| Revisión de documentos | `postulacion`, `documento`, `respuesta_pregunta`, `nota_candidato` |

## Lo que se calcula y no se guarda

| Vista | Qué da | Dónde se ve |
|---|---|---|
| `match_estudiante_vacante` | % de match y compatibilidad alta (≥ 70 %), media (51–69 %) o baja (≤ 50 %); habilidades necesarias que cumple | Descubrir, Ficha, Panel, Detalle de vacante, Perfil del candidato |
| `perfil_completo` | % de perfil completo, diez apartados de 10 % | Inicio y Perfil del estudiante |
| `resumen_estudiante` | Vistas al perfil, postulaciones activas, entrevistas, guardadas, prioridades disponibles, horas típicas de respuesta | Inicio, Perfil del estudiante, Perfil del candidato |
| `resumen_vacante` | Interesados, aplicaron, por revisar, visualizaciones, tasa de interés, días restantes, match promedio | Mis vacantes, Detalle de vacante, Panel |
| `resumen_empresa` | Candidatos activos, sin revisar, esperan más de 7 días, entrevistas de la semana, visitas al perfil, estudiantes que la guardaron, contratados | Panel, Perfil de empresa |
| `respuesta_empresa` | Tasa de respuesta y días típicos de respuesta, sobre las últimas 30 postulaciones | Perfil de empresa (las dos versiones) |

Fórmula del match: 60 % habilidades necesarias + 15 % habilidades que suman + 10 % carrera + 10 % modalidad + 5 % semestre mínimo.

## Reglas que pone la base de datos

- Hasta 3 áreas de interés por estudiante; hasta 3 valores por empresa; hasta 5 preguntas por vacante.
- Cada respuesta corresponde al tipo de su pregunta (texto, sí/no u opción de esa misma pregunta), y la pregunta es de la vacante de la postulación.
- Una empresa está «verificada» sólo con fecha y método (por dominio o a mano).
- Hasta 5 super likes (prioridades) en los últimos 7 días.
- Un solo CV predeterminado por estudiante; PDF de máximo 5 MB.
- Desde «aplicó» en adelante, la postulación tiene CV y fecha de aplicación; el CV es del mismo estudiante y no se puede borrar mientras esté en una postulación.
- Una sola postulación por estudiante y vacante.
- Quien invita, agenda una entrevista o escribe una nota tiene que ser reclutador de la empresa de esa vacante.
- Un borrador puede estar incompleto; una vacante publicada tiene descripción, modalidad, tipo y, si no es remota, ciudad.
- Cada cambio de estado de una postulación se anota solo en `postulacion_historial`.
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
| 2.4 | Fórmula del match | La de arriba |
| 2.5 | Se puede postular sin CV | Mostrar interés, sí; aplicar, no |
| 3.1 | Reclutadores por empresa | Varios; uno es administrador |
| 3.2 | Verificación de empresa | Sola si el dominio del correo coincide con el sitio web; si no, queda en revisión y se revisa a mano en 1–2 días hábiles |
| 3.3 | Formulario de vacante | Los 5 pasos de Publicar vacante (tabla de arriba) |
| 3.4 | Tipos de pregunta | Texto libre, sí/no y opción múltiple; máximo 5 por vacante; cada una «Privada» o «Compartida» |
| 3.5 | Buscar estudiantes que no se postularon | Sí, si el estudiante tiene el perfil visible |
| 3.6 | Etapas | Las mismas para todas las empresas (tabla de arriba) |
| 3.7 | Notas y motivo de rechazo | Notas privadas (`nota_candidato`) y motivo de rechazo opcional |
| 3.8 | Entrevistas | El reclutador fija la hora |
| 3.9 | Mensajes | No en esta versión |
| 4.1 | Apps | La del estudiante y la del reclutador son apps distintas; comparten esta base y el mismo backend |

## Pendiente de revisar con David

- **«Privada / Compartida»** en las preguntas (paso 5): la columna `vacante_pregunta.privada` ya existe, pero falta saber qué hace. El ojo tachado de Revisión de documentos no significa nada, según David.
- **Duración e inicio:** la Ficha de vacante muestra «6 meses» y «Ene 2027», pero Publicar vacante no los pide. Las columnas `duracion_meses` y `fecha_inicio` existen y pueden quedar vacías.
- **Paso 4 de Publicar vacante:** los cuadros de texto muestran «[object Object]» en el prototipo; es un error de la pantalla, no del esquema.
