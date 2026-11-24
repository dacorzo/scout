# Scout — Diagrama entidad-relación

Sacado de las pantallas «Scout MVP_Students» (23-nov-2026). El esquema completo, con todas las columnas, reglas y vistas, está en [`db/schema.sql`](../db/schema.sql).

GitHub dibuja el diagrama de abajo solo al abrir este archivo.

```mermaid
erDiagram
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
    ESTUDIANTE ||--o{ ESTUDIANTE_HABILIDAD : "tiene"
    HABILIDAD ||--o{ ESTUDIANTE_HABILIDAD : ""
    ESTUDIANTE ||--o{ DOCUMENTO : "sube"
    ESTUDIANTE ||--o{ ACTIVIDAD_EXTRACURRICULAR : "hizo"
    ESTUDIANTE ||--o{ EXPERIENCIA : "trabajó en"

    CIUDAD |o--o{ EMPRESA : "está en"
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
    VACANTE ||--o{ VACANTE_PREGUNTA : "pregunta"
    AREA_INTERES |o--o{ VACANTE : "pertenece a"
    CIUDAD |o--o{ VACANTE : "se ubica en"

    ESTUDIANTE ||--o{ VACANTE_DESCARTADA : "descarta"
    VACANTE ||--o{ VACANTE_DESCARTADA : ""
    ESTUDIANTE ||--o{ VACANTE_GUARDADA : "guarda"
    VACANTE ||--o{ VACANTE_GUARDADA : ""

    VACANTE ||--o{ INVITACION : "invita a"
    ESTUDIANTE ||--o{ INVITACION : "recibe"
    RECLUTADOR |o--o{ INVITACION : "envía"

    ESTUDIANTE ||--o{ POSTULACION : "se postula"
    VACANTE ||--o{ POSTULACION : "recibe"
    DOCUMENTO |o--o{ POSTULACION : "CV enviado"
    INVITACION |o--o| POSTULACION : "se vuelve"
    POSTULACION ||--o{ POSTULACION_HISTORIAL : "cambia de estado"
    POSTULACION ||--o{ RESPUESTA_PREGUNTA : "responde"
    VACANTE_PREGUNTA ||--o{ RESPUESTA_PREGUNTA : ""
    POSTULACION ||--o{ ENTREVISTA : "agenda"

    ESTUDIANTE ||--o{ VISTA_PERFIL : "es visto"
    EMPRESA ||--o{ VISTA_PERFIL : "ve"

    NOTIFICACION }o--o| POSTULACION : "avisa de"
    NOTIFICACION }o--o| INVITACION : "avisa de"
    NOTIFICACION }o--o| ENTREVISTA : "avisa de"

    USUARIO {
        int id PK
        varchar correo UK
        varchar contrasena_hash
        enum proveedor "correo, google, apple"
        enum rol "estudiante, reclutador, administrador"
        bool es_mayor_de_edad
        timestamptz acepto_terminos_en
        timestamptz correo_verificado_en
    }
    ESTUDIANTE {
        int usuario_id PK, FK
        varchar nombre_completo
        text foto_url
        text portada_url
        int ciudad_id FK
        int universidad_id FK
        int carrera_id FK
        smallint semestre
        date fecha_graduacion
        varchar bio "100"
        varchar sobre_mi "600"
        text portafolio_url
        smallint horas_por_semana
        date disponible_desde
        timestamptz registro_terminado_en
    }
    RECLUTADOR {
        int usuario_id PK, FK
        int empresa_id FK
        varchar nombre_completo
        varchar puesto
    }
    CIUDAD {
        int id PK
        varchar nombre
        varchar estado
    }
    UNIVERSIDAD {
        int id PK
        varchar nombre UK
        varchar siglas
    }
    CARRERA {
        int id PK
        varchar nombre UK
    }
    AREA_INTERES {
        int id PK
        varchar nombre UK
    }
    HABILIDAD {
        int id PK
        varchar nombre
        enum tipo "tecnica, blanda"
        bool aprobada
        int propuesta_por FK
    }
    ESTUDIANTE_AREA_INTERES {
        int estudiante_id PK, FK
        int area_interes_id PK, FK
    }
    ESTUDIANTE_TIPO_PUESTO {
        int estudiante_id PK, FK
        enum tipo PK
    }
    ESTUDIANTE_MODALIDAD {
        int estudiante_id PK, FK
        enum modalidad PK
    }
    ESTUDIANTE_CIUDAD_DESEADA {
        int estudiante_id PK, FK
        int ciudad_id PK, FK
    }
    ESTUDIANTE_HABILIDAD {
        int estudiante_id PK, FK
        int habilidad_id PK, FK
    }
    DOCUMENTO {
        int id PK
        int estudiante_id FK
        enum tipo "cv, carta_recomendacion"
        varchar nombre_archivo
        text url
        int tamano_bytes
        bool es_predeterminado
    }
    ACTIVIDAD_EXTRACURRICULAR {
        int id PK
        int estudiante_id FK
        varchar titulo
        varchar organizacion
        text descripcion
    }
    EXPERIENCIA {
        int id PK
        int estudiante_id FK
        varchar organizacion
        varchar puesto
        date fecha_inicio
        date fecha_fin
        text descripcion
    }
    EMPRESA {
        int id PK
        varchar nombre UK
        text logo_url
        varchar sector
        varchar tamano
        int ciudad_id FK
        bool verificada
        text como_es_trabajar
        varchar valores
        varchar sitio_web
    }
    EMPRESA_CARRERA {
        int empresa_id PK, FK
        int carrera_id PK, FK
    }
    VACANTE {
        int id PK
        int empresa_id FK
        int creada_por FK
        varchar titulo
        text descripcion
        int area_interes_id FK
        enum tipo
        enum modalidad
        int ciudad_id FK
        smallint horas_por_semana
        numeric pago_mensual
        char moneda
        smallint duracion_meses
        date fecha_inicio
        smallint semestre_minimo
        date fecha_limite
        enum estado "borrador, abierta, cerrada"
    }
    VACANTE_RESPONSABILIDAD {
        int id PK
        int vacante_id FK
        smallint orden
        varchar texto
    }
    VACANTE_HABILIDAD {
        int vacante_id PK, FK
        int habilidad_id PK, FK
        enum peso "necesaria, suma_puntos"
    }
    VACANTE_CARRERA {
        int vacante_id PK, FK
        int carrera_id PK, FK
    }
    VACANTE_PREGUNTA {
        int id PK
        int vacante_id FK
        smallint orden
        varchar texto
        bool obligatoria
    }
    VACANTE_DESCARTADA {
        int estudiante_id PK, FK
        int vacante_id PK, FK
        timestamptz descartada_en
    }
    VACANTE_GUARDADA {
        int estudiante_id PK, FK
        int vacante_id PK, FK
        timestamptz guardada_en
        bool es_prioridad
        timestamptz marcada_prioridad_en
    }
    INVITACION {
        int id PK
        int vacante_id FK
        int estudiante_id FK
        int reclutador_id FK
        date fecha_limite
        enum estado "pendiente, aceptada, rechazada, vencida"
    }
    POSTULACION {
        int id PK
        int estudiante_id FK
        int vacante_id FK
        int documento_id FK
        int invitacion_id FK
        enum origen "estudiante, invitacion"
        varchar motivo "500"
        varchar nota_empresa "300"
        enum estado "enviada ... contratado"
        timestamptz creada_en
    }
    POSTULACION_HISTORIAL {
        int id PK
        int postulacion_id FK
        enum estado
        timestamptz cambiado_en
        int cambiado_por FK
    }
    RESPUESTA_PREGUNTA {
        int postulacion_id PK, FK
        int pregunta_id PK, FK
        text respuesta
    }
    ENTREVISTA {
        int id PK
        int postulacion_id FK
        timestamptz inicia_en
        smallint duracion_min
        enum modalidad
        text enlace
        enum estado
    }
    VISTA_PERFIL {
        int id PK
        int estudiante_id FK
        int empresa_id FK
        timestamptz vista_en
    }
    NOTIFICACION {
        int id PK
        int usuario_id FK
        enum tipo
        varchar titulo
        varchar cuerpo
        int postulacion_id FK
        int invitacion_id FK
        int entrevista_id FK
        timestamptz leida_en
    }
```

## De qué pantalla sale cada tabla

| Pantalla | Tablas |
|---|---|
| Crea tu cuenta, Log in | `usuario` |
| Registro 1 · Datos básicos | `estudiante`, `ciudad`, `universidad`, `carrera` |
| Registro 2 · Intereses y preferencias | `estudiante_area_interes`, `estudiante_tipo_puesto`, `estudiante_modalidad`, `estudiante_ciudad_deseada`, y en `estudiante` las horas y la fecha de disponibilidad |
| Registro 3 · Habilidades | `habilidad`, `estudiante_habilidad` |
| Registro 4 · Documentos | `documento`, `actividad_extracurricular`, y en `estudiante` el portafolio |
| Inicio | vista `resumen_estudiante`, vista `perfil_completo`, `postulacion`, vista `match_estudiante_vacante` |
| Descubrir | `vacante`, `vacante_habilidad`, `vacante_descartada` (la X), `vacante_guardada` (la estrella), `postulacion` (el corazón) |
| Ficha de vacante | `vacante`, `vacante_responsabilidad`, `vacante_habilidad`, `vacante_carrera`, `postulacion_historial` |
| Me interesa | `postulacion` (motivo), `vacante_guardada` (prioridad) |
| Confirmar aplicación | `invitacion`, `postulacion`, `documento`, `vacante_pregunta`, `respuesta_pregunta` |
| Guardadas | `vacante_guardada`, `postulacion` |
| Perfil, Editar perfil | `estudiante`, `documento`, `experiencia`, `estudiante_area_interes`, vista `resumen_estudiante` |
| Notificaciones | `notificacion`, `entrevista`, `invitacion`, `vista_perfil` |
| Perfil de empresa | `empresa`, `empresa_carrera`, vista `estadisticas_empresa` |

## Lo que se calcula y no se guarda

- **% de match**: vista `match_estudiante_vacante`. Fórmula provisional: 70 % habilidades necesarias, 20 % habilidades que suman puntos, 10 % carrera.
- **% de perfil completo**: vista `perfil_completo`, diez apartados de 10 % cada uno.
- **Tasa de respuesta, días típicos de respuesta, vacantes abiertas, estudiantes contratados**: vista `estadisticas_empresa`.
- **Vistas al perfil de la semana, empresas que lo vieron, postulaciones activas, entrevistas, guardadas, prioridades disponibles**: vista `resumen_estudiante`.

## Reglas que pone la base de datos

- Hasta 3 áreas de interés por estudiante.
- Hasta 5 prioridades en los últimos 7 días.
- Un solo CV predeterminado por estudiante; PDF de máximo 5 MB.
- El CV de una postulación tiene que ser del mismo estudiante.
- Una sola postulación por estudiante y vacante; una sola invitación por estudiante y vacante.
- Cada cambio de estado de una postulación se anota solo en `postulacion_historial`.
- Una vacante que no es remota necesita ciudad.

## Decisiones abiertas

1. **Dónde vive la prioridad.** Está en `vacante_guardada` porque en Guardadas hay prioridades «Sin postular». Si la empresa debe ver que una postulación fue prioritaria, se consulta uniendo con `vacante_guardada`.
2. **La estrella de Descubrir** se tomó como «guardar». Si David la diseñó como «prioridad», basta con poner `es_prioridad = TRUE` al guardar.
3. **El lado del reclutador** no tiene pantallas todavía; `reclutador`, `invitacion` y `entrevista` tienen sólo lo que el lado del estudiante necesita.
4. **La fórmula del match** es provisional.
