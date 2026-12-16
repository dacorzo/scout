import { activas, type Prioridad } from "@/lib/priorities";
import type { JobType, WorkMode } from "@/lib/types";

/** Everything the registration steps collect. Maps onto StudentProfile when Supabase is connected. */
export type UploadedFile = { name: string; uri: string; size: number };
export type Activity = { title: string; organization: string; description: string };

export type RegisterDraft = {
  photoUri?: string;
  name: string;
  city: string;
  university: string;
  major: string;
  semester: string; // "1.º" … "10.º o más"
  graduation: string; // "Junio 2027"
  areas: string[]; // max 3
  jobTypes: JobType[];
  workModes: WorkMode[];
  hours: string;
  availableFrom: string;
  cities: string[];
  salary: string; // sueldo mínimo que busca, MXN/mes (sólo dígitos; vacío = no le importa)
  /** «¿Qué es lo más importante para ti?»: orden de sus preferencias (sólo las que llenó) */
  priorities: Prioridad[];
  ignoreHiddenPay: boolean; // ignora_sueldo_no_divulgado
  tech: string[]; // min 3
  soft: string[]; // min 3
  cvs: UploadedFile[];
  defaultCv: string; // file name of the default CV
  letters: UploadedFile[];
  portfolio: string;
  activities: Activity[];
};

export const EMPTY_DRAFT: RegisterDraft = {
  name: "",
  city: "",
  university: "",
  major: "",
  semester: "",
  graduation: "",
  areas: [],
  jobTypes: [],
  workModes: [],
  hours: "",
  availableFrom: "",
  cities: [],
  salary: "",
  priorities: [],
  ignoreHiddenPay: false,
  tech: [],
  soft: [],
  cvs: [],
  defaultCv: "",
  letters: [],
  portfolio: "",
  activities: [],
};

/** Las preferencias que llenó en el registro (para el paso de ordenarlas). */
export function draftActivas(d: RegisterDraft): Prioridad[] {
  return activas({
    areas: d.areas.length, tipos: d.jobTypes.length, modalidades: d.workModes.length,
    ciudades: d.cities.filter((c) => c !== "Otra").length, sueldo: Number(d.salary) > 0, disponibilidad: !!(d.hours || d.availableFrom),
  });
}

export type StepProps = {
  draft: RegisterDraft;
  set: <K extends keyof RegisterDraft>(key: K, value: RegisterDraft[K]) => void;
  onNext: () => void;
};

// ─── Options ─────────────────────────────────────────────────────────────────
export const CITIES = ["Ciudad de México", "Guadalajara", "Monterrey", "Puebla", "Querétaro", "Mérida", "Otra"];
/** Same as the backend's `carrera` catalog: registration only accepts these */
export const CAREERS = [
  "Actuaría",
  "Administración",
  "Administración Pública",
  "Arquitectura",
  "Biología",
  "Ciencia de Datos",
  "Ciencia Política",
  "Ciencias de la Comunicación",
  "Contaduría",
  "Derecho",
  "Diseño",
  "Diseño Gráfico",
  "Economía",
  "Enfermería",
  "Finanzas",
  "Física",
  "Ingeniería Ambiental",
  "Ingeniería Biomédica",
  "Ingeniería Civil",
  "Ingeniería de Software",
  "Ingeniería Eléctrica",
  "Ingeniería Electrónica",
  "Ingeniería en Computación",
  "Ingeniería en Sistemas Computacionales",
  "Ingeniería en Telecomunicaciones",
  "Ingeniería Industrial",
  "Ingeniería Mecánica",
  "Ingeniería Mecatrónica",
  "Ingeniería Química",
  "Matemáticas",
  "Matemáticas Aplicadas",
  "Medicina",
  "Mercadotecnia",
  "Negocios Internacionales",
  "Pedagogía",
  "Psicología",
  "Química",
  "Relaciones Internacionales",
  "Sociología",
  "Turismo",
];
export const UNIVERSITIES = ["UNAM", "IPN", "ITAM", "Universidad Iberoamericana", "Tec de Monterrey", "UAM", "Universidad Anáhuac", "Universidad La Salle"];
export const SEMESTERS = ["1.º", "2.º", "3.º", "4.º", "5.º", "6.º", "7.º", "8.º", "9.º", "10.º o más"];
export const AREAS = ["Finanzas", "Tecnología", "Marketing", "Consultoría", "Sostenibilidad", "Datos y analítica", "Diseño", "Operaciones", "Recursos humanos", "Legal"];
export const JOB_TYPES: { value: JobType; label: string }[] = [
  { value: "practicas_profesionales", label: "Prácticas profesionales" },
  { value: "medio_tiempo", label: "Medio tiempo" },
  { value: "tiempo_completo", label: "Tiempo completo" },
  { value: "proyecto", label: "Proyecto" },
];
export const WORK_MODES: { value: WorkMode; label: string }[] = [
  { value: "hibrido", label: "Híbrido" },
  { value: "remoto", label: "Remoto" },
  { value: "presencial", label: "Presencial" },
];
export const HOURS = ["Menos de 10", "10–20", "20–30", "30–40", "40 o más"];
export const TECH_POOL = [
  "Excel", "Python", "SQL", "R", "Power BI", "Tableau", "Figma", "JavaScript", "React", "Java", "C++", "Git",
  "Modelado financiero", "Análisis de datos", "Machine learning", "Google Analytics", "SEO", "Contabilidad",
  "AutoCAD", "Adobe Photoshop", "Inglés avanzado",
];
export const SOFT_POOL = [
  "Comunicación", "Trabajo en equipo", "Liderazgo", "Resolución de problemas", "Pensamiento crítico", "Adaptabilidad",
  "Gestión del tiempo", "Creatividad", "Negociación", "Empatía", "Organización", "Hablar en público", "Proactividad",
];

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
/** "Junio 2027"-style options for the next `count` months, starting this month. */
export function monthOptions(count: number): string[] {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  });
}

export const MAX_AREAS = 3;
export const MIN_SKILLS = 3;
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
