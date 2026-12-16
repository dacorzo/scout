/**
 * Lo que contesta el backend (docs/api.md y http://localhost:8000/docs), sólo los campos que usan
 * las pantallas del reclutador. Los nombres son los del backend, para que no haya que traducir nada.
 */

export type Verificacion = "en_revision" | "verificada" | "rechazada";
export type Papel = "administrador" | "miembro";
export type Ref = { id: number; nombre: string };

export type Yo = {
  usuario_id: string;
  nombre_completo: string;
  puesto: string | null;
  papel: Papel;
  empresa: { id: number; nombre: string; estado_verificacion: Verificacion };
};

export type Empresa = {
  id: number;
  nombre: string;
  logo_url: string | null;
  portada_url: string | null;
  industria: string | null;
  tamano: string | null;
  ciudad_id: number | null;
  ciudad: { id: number; nombre: string; estado: string } | null;
  colonia: string | null;
  anio_fundacion: number | null;
  descripcion: string | null;
  como_es_trabajar: string | null;
  sitio_web: string | null;
  linkedin_url: string | null;
  instagram: string | null;
  correo_contacto: string | null;
  dominio_correo: string | null;
  estado_verificacion: Verificacion;
  metodo_verificacion: "dominio" | "manual" | null;
  cupo_invitaciones_mes: number;
  creada_en: string;
  valores: { id: number; nombre: string; aprobado: boolean }[];
  carreras: Ref[];
  beneficios: string[];
  reclutadores: number;
};

export type MiembroDelEquipo = { usuario_id: string; nombre_completo: string; puesto: string | null; papel: Papel; soy_yo: boolean };

export type Panel = {
  resumen: {
    candidatos_activos: number;
    candidatos_nuevos_semana: number;
    sin_revisar: number;
    esperan_mas_de_7_dias: number;
    vacantes_activas: number;
    entrevistas_semana: number;
    visitas_perfil_semana: number;
    estudiantes_que_la_guardaron: number;
    vistas_vacantes_semana: number;
    estudiantes_contratados: number;
    tasa_respuesta: number | null;
    dias_tipicos_respuesta: number | null;
  };
  invitaciones: { usadas: number; cupo: number };
  esperan_mas_de_7_dias: {
    postulacion_id: number;
    vacante_id: number;
    vacante_titulo: string;
    estudiante_id: string;
    estudiante_nombre: string;
    es_super_like: boolean;
    interes_en: string | null;
    estado: EstadoPostulacion;
    etiqueta_reclutador: string;
    espera_desde: string;
    espera: Espera;
  }[];
  entrevistas_semana: {
    id: number;
    postulacion_id: number;
    inicia_en: string | null;
    vacante_id: number;
    vacante_titulo: string;
    estudiante_nombre: string;
  }[];
  cierran_pronto: { id: number; titulo: string; fecha_limite: string; dias_restantes: number }[];
};

// ─── Vacantes ────────────────────────────────────────────────────────────────
export type EstadoVacante = "borrador" | "activa" | "pausada" | "cerrada";
export type Modalidad = "hibrido" | "remoto" | "presencial";
export type TipoPuesto = "practicas_profesionales" | "medio_tiempo" | "tiempo_completo" | "proyecto";
export type TipoDocumento = "cv" | "carta_recomendacion" | "carta_motivacion" | "kardex" | "portafolio" | "comprobante_inscripcion";
export type TipoPregunta = "texto_libre" | "si_no" | "opcion_multiple";

export type ResumenVacante = {
  interesados: number;
  aplicaron: number;
  por_revisar: number;
  postulaciones: number;
  super_likes: number;
  visualizaciones: number;
  visualizaciones_semana: number;
  tasa_interes: number | null;
  dias_restantes: number | null;
  match_promedio: number | null;
};

export type VacanteEnLista = {
  id: number;
  empresa_id: number;
  estado: EstadoVacante;
  titulo: string;
  departamento: string | null;
  area_interes_id: number | null;
  area_interes: Ref | null;
  modalidad: Modalidad | null;
  ciudad_id: number | null;
  ciudad: { id: number; nombre: string; estado?: string } | null;
  colonia: string | null;
  tipo: TipoPuesto | null;
  horas_por_semana: number | null;
  sueldo_minimo: string | null;
  sueldo_maximo: string | null;
  sueldo_visible: boolean | null;
  moneda: string | null;
  fecha_limite: string | null;
  candidato_ideal: string | null;
  semestre_minimo: number | null;
  /** Versión 11: sólo cuenta para el match si es imprescindible. */
  semestre_minimo_imprescindible?: boolean;
  promedio_minimo?: number | null;
  promedio_minimo_imprescindible?: boolean;
  solo_carreras_preferidas?: boolean;
  solo_universidades_preferidas?: boolean;
  descripcion: string | null;
  cultura: string | null;
  duracion_meses: number | null;
  fecha_inicio: string | null;
  creada_en: string;
  publicada_en: string | null;
  cerrada_en: string | null;
  resumen: ResumenVacante | null;
};

export type Pregunta = {
  id: number;
  orden: number;
  texto: string;
  tipo: TipoPregunta;
  privada: boolean;
  obligatoria: boolean;
  opciones: { id: number; orden: number; texto: string }[];
};

/** basico = Básico, conoce = Intermedio, domina = Avanzado (como en el perfil del estudiante). */
export type NivelHabilidad = "basico" | "conoce" | "domina";

export type Vacante = VacanteEnLista & {
  carreras: Ref[];
  universidades: (Ref & { siglas: string | null })[];
  habilidades: (Ref & { tipo: "tecnica" | "blanda"; peso: "necesaria" | "suma_puntos"; orden: number; nivel_requerido?: NivelHabilidad })[];
  responsabilidades: string[];
  beneficios: string[];
  preguntas: Pregunta[];
  documentos_requeridos: TipoDocumento[];
  ya_aplicaron: boolean;
  faltan_para_publicar: string[];
};

// ─── Postulaciones ───────────────────────────────────────────────────────────
export type EstadoPostulacion =
  | "interesado"
  | "invitado"
  | "aplico"
  | "entrevista"
  | "oferta"
  | "contratado"
  | "rechazado"
  | "declinado"
  | "retirado"
  | "cerrado";
/** Versión 8: cuánto lleva esperando a la empresa (null si la siguiente jugada es del estudiante) */
export type NivelDeEspera = "atencion" | "urgente" | "por_cerrar";
export type Espera = { dias: number; nivel: NivelDeEspera | null; cierra_en_dias: number };
export type Compatibilidad = "alta" | "media" | "baja";

/** Requisito mínimo de la vacante que el estudiante no cumple (versión 10) */
export type Requisito = "semestre" | "promedio" | "carrera" | "universidad";

/**
 * El match (versión 10, fórmula en docs/erd.md). Alta ≥ 70 · media 50–69 · baja ≤ 49.
 * `porcentaje_match` null: no hay con qué calcularlo. `elegible` false: no cumple un requisito mínimo (0 %).
 */
export type Match = {
  porcentaje_match: number | null;
  compatibilidad: Compatibilidad | null;
  elegible: boolean;
  faltantes: Requisito[];
  puntaje_habilidades: number | null;
  puntaje_preferencias: number | null;
  formula: string;
};

export type EstudianteCorto = {
  id: string;
  nombre_completo: string;
  foto_url: string | null;
  semestre: number | null;
  universidad: string | null;
  carrera: string | null;
};

export type PostulacionEnLista = {
  id: number;
  vacante_id: number;
  estado: EstadoPostulacion;
  etiqueta_reclutador: string;
  origen: string;
  es_super_like: boolean;
  motivo: string | null;
  interes_en: string | null;
  invitado_en: string | null;
  invitacion_vence: string | null;
  nota_empresa: string | null;
  aplico_en: string | null;
  mensaje_rechazo: string | null;
  motivo_rechazo: string | null;
  /** «cerrado»: por la vacante cerrada o 30 días sin respuesta */
  cierre: "vacante" | "sin_respuesta" | null;
  espera: Espera | null;
  revisada_en: string | null;
  creada_en: string;
  actualizada_en: string;
  porcentaje_match: number | null;
  compatibilidad: Compatibilidad | null;
  match: Match | null;
  estudiante: EstudianteCorto;
};

export type DocumentoEnviado = {
  tipo: TipoDocumento;
  nombre: string;
  nombre_archivo: string;
  estado_revision: "pendiente" | "aprobado" | "requiere_cambios";
  revisado_en: string | null;
  revisado_por_nombre: string | null;
  liga: { url: string; caduca_en: string } | null;
};

export type Nota = {
  id: number;
  postulacion_id: number;
  autor_id: string;
  autor_nombre: string;
  respuesta_a: number | null;
  texto: string;
  compartida_con_equipo: boolean;
  creada_en: string;
  actualizada_en: string;
};

export type Entrevista = {
  id: number;
  estado: "por_agendar" | "agendada" | "realizada" | "cancelada";
  enlace_agenda: string | null;
  inicia_en: string | null;
  duracion_min: number | null;
  modalidad: string | null;
  enlace: string | null;
  mensaje?: string | null;
  preparacion?: string | null;
  estudiante_agendo_en?: string | null;
};

export type Oferta = {
  id: number;
  estado: "pendiente" | "aceptada" | "rechazada" | "vencida";
  sueldo_mensual: string;
  frecuencia_pago: string;
  fecha_inicio: string;
  duracion_meses: number;
  horas_por_semana: number | null;
  modalidad: Modalidad | null;
  mensaje: string | null;
  responder_antes_de: string;
};

export type Postulacion = PostulacionEnLista & {
  invitado_por_nombre: string | null;
  vacante: { id: number; titulo: string; estado: EstadoVacante };
  historial: {
    estado_anterior: EstadoPostulacion | null;
    estado: EstadoPostulacion;
    mensaje: string | null;
    cambiado_en: string;
    cambiado_por_nombre: string | null;
  }[];
  documentos: DocumentoEnviado[];
  respuestas: {
    pregunta_id: number;
    orden: number;
    pregunta: string;
    tipo: TipoPregunta;
    privada: boolean;
    texto: string | null;
    si_no: boolean | null;
    opcion: string | null;
  }[];
  notas: Nota[];
  entrevistas: Entrevista[];
  oferta: Oferta | null;
};

// ─── Estudiantes (sugeridos, buscar, guardados) ─────────────────────────────
export type EstudianteTarjeta = {
  id: string;
  nombre_completo: string;
  semestre: number | null;
  bio: string | null;
  foto_url: string | null;
  universidad: (Ref & { siglas: string | null }) | null;
  carrera: Ref | null;
  ciudad: Ref | null;
  porcentaje_match?: number;
  compatibilidad?: Compatibilidad;
  guardado_en?: string;
};

export type PerfilDeEstudiante = EstudianteTarjeta & {
  portada_url: string | null;
  promedio: string | number | null;
  sobre_mi: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  portafolio_url: string | null;
  areas_interes: Ref[];
  habilidades: (Ref & { tipo?: string; nivel?: string | null })[];
  idiomas: (Ref & { nivel?: string | null })[];
  experiencias: { id: number; organizacion: string; puesto: string; fecha_inicio: string; fecha_fin: string | null; descripcion: string | null }[];
  actividades: { id: number; titulo: string; organizacion: string | null; descripcion: string | null; fecha_inicio: string | null; fecha_fin: string | null }[];
  proyectos: { id: number; titulo: string; categoria: string | null; anio: number | null; descripcion: string | null; herramientas: string | null; enlace: string | null }[];
  postulaciones: { id: number; vacante_id: number; vacante_titulo: string; estado: EstadoPostulacion; es_super_like: boolean; creada_en: string }[];
  guardado: boolean;
  /** false: todavía no aplica a ninguna vacante de la empresa → vista previa (sin CV, proyectos, ligas, promedio ni idiomas) */
  perfil_completo_visible: boolean;
  match: (Match & { necesarias_tiene?: number; necesarias?: number; suman_tiene?: number; suman?: number }) | null;
};

// ─── Notificaciones ──────────────────────────────────────────────────────────
export type Notificacion = {
  id: number;
  tipo: string;
  titulo: string;
  cuerpo: string | null;
  vacante_id: number | null;
  postulacion_id: number | null;
  entrevista_id: number | null;
  leida_en: string | null;
  creada_en: string;
};

export type Page<T> = { elementos: T[]; siguiente: string | null };
