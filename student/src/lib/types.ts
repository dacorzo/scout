/**
 * Student profile, aligned with db/schema.sql (tabla `estudiante` + its child tables).
 * camelCase here; the DB column is noted where the name differs.
 * Catalog fields (city, university, major…) hold the catalog id once Supabase is
 * connected; until then the mock data uses the display name.
 */

export type JobType = "practicas_profesionales" | "medio_tiempo" | "tiempo_completo" | "proyecto"; // tipo_puesto
export type WorkMode = "hibrido" | "remoto" | "presencial"; // modalidad_trabajo
export type SkillLevel = "domina" | "conoce"; // nivel_habilidad
export type LanguageLevel = "nativo" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2"; // nivel_idioma
export type DocumentType = "cv" | "carta_recomendacion" | "carta_motivacion" | "kardex" | string; // tipo_documento

export type StudentProfile = {
  fullName: string; // nombre_completo
  photoPath?: string; // foto_ruta
  coverPath?: string; // portada_ruta
  city?: string; // ciudad_id
  university?: string; // universidad_id
  major?: string; // carrera_id
  semester?: number; // semestre, 1–14
  gpa?: number; // promedio, 0–10
  graduationDate?: string; // fecha_graduacion (YYYY-MM-01)
  bio?: string; // bio, ≤ 100
  about?: string; // sobre_mi, ≤ 600
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  hoursPerWeek?: number; // horas_por_semana, 1–48
  availableFrom?: string; // disponible_desde
  minSalary?: number; // sueldo_minimo_deseado
  profileVisible: boolean; // perfil_visible
  onboardingCompletedAt?: string; // registro_terminado_en

  interestAreas: string[]; // estudiante_area_interes
  jobTypes: JobType[]; // estudiante_tipo_puesto
  workModes: WorkMode[]; // estudiante_modalidad
  desiredCities: string[]; // estudiante_ciudad_deseada
  skills: { name: string; level: SkillLevel }[]; // estudiante_habilidad
  languages: { name: string; level: LanguageLevel; certification?: string }[]; // estudiante_idioma
  documents: { type: DocumentType; fileName: string; path: string; sizeBytes: number; pages?: number; isDefault: boolean }[]; // documento (≤ 5 MB)
  experience: { organization: string; role: string; start: string; end?: string; description?: string }[]; // experiencia (end vacío = hoy)
  activities: { title: string; organization?: string; description?: string; start?: string; end?: string }[]; // actividad_extracurricular
  projects: { title: string; category?: string; year?: number; description?: string; tools?: string; link?: string; imagePath?: string }[]; // proyecto
};

/** Limits from the schema's CHECK constraints, for form validation. */
export const LIMITS = {
  semester: { min: 1, max: 14 },
  gpa: { min: 0, max: 10 },
  bio: 100,
  about: 600,
  hoursPerWeek: { min: 1, max: 48 },
  documentBytes: 5 * 1024 * 1024,
} as const;
