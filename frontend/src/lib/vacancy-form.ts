import type { Vacancy } from "@/lib/mock-data";
import { DEFAULT_COMPANY_PROFILE } from "@/lib/company-defaults";

// ─── Types ───────────────────────────────────────────────────────────────────
export type Step = 1 | 2 | 3 | 4 | 5;
export type Mod = "Presencial" | "Remoto" | "Híbrido";
export type Contract = "Prácticas" | "Tiempo completo" | "Medio tiempo";
export type QType = "Texto libre" | "Sí / No" | "Opción múltiple";

export interface Question {
  id: string;
  text: string;
  type: QType;
  opts: string[];
}

export interface FormState {
  step: Step;
  // Step 1 — Lo básico
  title: string;
  area: string;
  mod: Mod;
  city: string;
  colonia: string;
  contract: Contract;
  hours: string;
  noSalary: boolean;
  min: string;
  max: string;
  dur: string;
  start: string;
  deadline: string;
  // Step 2 — El candidato
  ideal: string;
  unis: string[];
  uniIn: string;
  sem: number;
  carreras: string[];
  carIn: string;
  // Step 3 — Skills
  must: string[];
  nice: string[];
  mustIn: string;
  niceIn: string;
  // Step 4 — La vacante
  desc: string;
  resp: string;
  benef: string;
  vida: string;
  // Step 5 — Preguntas
  docs: string[];
  questions: Question[];
}

export const STEP_NAMES: Record<Step, string> = { 1: "Lo básico", 2: "El candidato", 3: "Skills", 4: "La vacante", 5: "Preguntas" };

/** Where edits to an existing vacancy are kept until the backend is connected. */
export const vacancyEditsKey = (id: string) => `scout.r.vacancy-edits.${id}`;

// ─── Drafts ──────────────────────────────────────────────────────────────────
/** A draft's form plus the furthest step the recruiter has reached. */
export type DraftProgress = { form: FormState; maxStep: Step };

export const draftKey = (id: string) => `scout.r.draft.${id}`;

/** Step each mock draft was left on (mock until Supabase). */
export const DRAFT_PROGRESS: Record<string, Step> = { v3: 3, v4: 2 };

export function loadDraft(id: string): DraftProgress | null {
  try {
    const raw = localStorage.getItem(draftKey(id));
    return raw ? (JSON.parse(raw) as DraftProgress) : null;
  } catch {
    return null;
  }
}

export function saveDraft(id: string, progress: DraftProgress) {
  try {
    localStorage.setItem(draftKey(id), JSON.stringify(progress));
  } catch {
    // storage unavailable — progress lives only in this session
  }
}

export function clearDraft(id: string) {
  try {
    localStorage.removeItem(draftKey(id));
  } catch {
    // ignore
  }
}

// "Así es la vida aquí" is prefilled from the company profile's "Cómo es trabajar aquí"
const COMPANY_VIDA = DEFAULT_COMPANY_PROFILE.culture;

// ─── Defaults for a brand-new vacancy (mock) ─────────────────────────────────
export const DEFAULT_FORM: FormState = {
  step: 1,
  title: "Practicante de Análisis de Datos",
  area: "Ingeniería de Datos",
  mod: "Híbrido",
  city: "Ciudad de México",
  colonia: "Roma Norte",
  contract: "Prácticas",
  hours: "20",
  noSalary: false,
  min: "12000",
  max: "14000",
  dur: "6 meses",
  start: "2027-01-12",
  deadline: "2026-12-15",
  ideal: "Alguien curioso que disfrute encontrar patrones en los datos y explicarlos con claridad.",
  unis: ["UNAM", "ITAM", "Tec de Monterrey"],
  uniIn: "",
  sem: 5,
  carreras: ["Actuaría", "Ing. en Computación", "Economía"],
  carIn: "",
  must: ["Python", "SQL", "Excel", "Comunicación escrita"],
  nice: ["Tableau", "R", "Inglés B2"],
  mustIn: "",
  niceIn: "",
  desc: "Te unirás al equipo de datos para convertir la información de nuestros clientes en reportes y tableros que guían decisiones de producto.",
  resp: "Limpiar y preparar datasets para análisis\nConstruir tableros semanales en Tableau\nPresentar hallazgos al equipo de producto",
  benef: "Apoyo para transporte\nHorario flexible en época de exámenes\nMentoría con el líder de datos",
  vida: COMPANY_VIDA,
  docs: ["CV", "Carta de motivación", "Kardex"],
  questions: [
    { id: "q1", text: "¿Qué proyecto académico te ha retado más y qué aprendiste de él?", type: "Texto libre", opts: [] },
    { id: "q2", text: "¿Puedes trabajar presencialmente en la Roma Norte tres días a la semana?", type: "Sí / No", opts: [] },
  ],
};

/** A new account's first form: nothing from the TechWave example, only sensible defaults. */
export const BLANK_FORM: FormState = {
  ...DEFAULT_FORM,
  title: "",
  area: "",
  colonia: "",
  hours: "",
  min: "",
  max: "",
  dur: "",
  start: "",
  deadline: "",
  ideal: "",
  unis: [],
  sem: 1,
  carreras: [],
  must: [],
  nice: [],
  desc: "",
  resp: "",
  benef: "",
  vida: "",
  questions: [],
};

// ─── Per-vacancy details the list mock doesn't carry (mock) ──────────────────
const VACANCY_DETAILS: Record<string, Partial<FormState>> = {
  v1: {
    mod: "Híbrido",
    contract: "Prácticas",
    hours: "30",
    dur: "6 meses",
    start: "2027-01-19",
    deadline: "2026-12-06",
    ideal: "Alguien con buen ojo para el detalle que disfrute hablar con usuarios y convertir lo que aprende en prototipos.",
    unis: ["Ibero", "UNAM", "Tec de Monterrey"],
    sem: 6,
    carreras: ["Diseño Industrial", "Diseño Gráfico", "Comunicación Visual"],
    must: ["Figma", "Prototipado", "Investigación de usuarios"],
    nice: ["Framer", "Ilustración", "Inglés B2"],
    desc: "Diseñarás flujos de la plataforma de pagos junto al equipo de producto, desde la investigación hasta el prototipo final.",
    resp: "Entrevistar usuarios y sintetizar hallazgos\nDiseñar flujos y prototipos en Figma\nMantener el sistema de diseño",
    benef: "Apoyo para transporte\nLicencias de Figma y Framer\nMentoría con la líder de diseño",
    docs: ["CV", "Portafolio"],
    questions: [
      { id: "q1", text: "Comparte un proyecto de tu portafolio del que estés orgulloso y cuéntanos tu proceso.", type: "Texto libre", opts: [] },
      { id: "q2", text: "¿Con qué herramienta de prototipado tienes más experiencia?", type: "Opción múltiple", opts: ["Figma", "Framer", "Otra"] },
    ],
  },
  v2: {
    mod: "Híbrido",
    contract: "Prácticas",
    hours: "20",
    dur: "6 meses",
    start: "2027-01-12",
    deadline: "2026-12-15",
    ideal: "Alguien curioso que disfrute encontrar patrones en los datos y explicarlos con claridad.",
    unis: ["UNAM", "ITAM", "Tec de Monterrey"],
    sem: 5,
    carreras: ["Actuaría", "Ing. en Computación", "Economía"],
    must: ["Python", "SQL", "Excel"],
    nice: ["Tableau", "Power BI", "Estadística"],
    desc: "Apoyarás al equipo de datos a medir cómo usan la plataforma nuestros clientes y a convertirlo en reportes accionables.",
    resp: "Limpiar y preparar datasets para análisis\nConstruir tableros semanales\nPresentar hallazgos al equipo de producto",
    benef: "Apoyo para transporte\nHorario flexible en época de exámenes\nMentoría con el líder de datos",
    docs: ["CV", "Carta de motivación", "Kardex"],
    questions: [
      { id: "q1", text: "¿Qué proyecto académico te ha retado más y qué aprendiste de él?", type: "Texto libre", opts: [] },
      { id: "q2", text: "¿Puedes trabajar presencialmente en la Roma Norte tres días a la semana?", type: "Sí / No", opts: [] },
    ],
  },
  v3: {
    mod: "Remoto",
    contract: "Medio tiempo",
    hours: "25",
    dur: "12 meses",
    start: "2027-02-02",
    deadline: "",
    ideal: "",
    unis: [],
    sem: 7,
    carreras: ["Ing. en Computación", "Ing. en Software"],
    must: ["Python", "APIs REST", "SQL"],
    nice: ["Docker", "AWS", "Git"],
    desc: "",
    resp: "",
    benef: "",
    docs: ["CV"],
    questions: [],
  },
  // Draft left on step 2: only "Lo básico" is complete
  v4: {
    mod: "Presencial",
    city: "Ciudad de México",
    colonia: "Santa Fe",
    contract: "Prácticas",
    hours: "20",
    noSalary: false,
    min: "10000",
    max: "12000",
    dur: "6 meses",
    start: "2027-02-01",
    deadline: "2027-01-15",
    ideal: "",
    unis: [],
    sem: 5,
    carreras: ["Finanzas", "Contaduría"],
    must: [],
    nice: [],
    desc: "",
    resp: "",
    benef: "",
    docs: ["CV"],
    questions: [],
  },
};

/** "$18,000–22,000 MXN" → ["18000", "22000"] */
function parseSalary(salary?: string): [string, string] | null {
  if (!salary) return null;
  const nums = salary.match(/\d[\d,]*/g)?.map((n) => n.replace(/,/g, "")) ?? [];
  if (!nums.length) return null;
  return [nums[0], nums[1] ?? nums[0]];
}

/** Build the 5-step form state for an existing vacancy (mock data until Supabase). */
export function vacancyToForm(v: Vacancy): FormState {
  const pay = parseSalary(v.salary);
  const details = VACANCY_DETAILS[v.id] ?? {};
  return {
    ...DEFAULT_FORM,
    ...details,
    step: 1,
    title: v.title,
    area: v.area,
    noSalary: false,
    min: pay?.[0] ?? details.min ?? "",
    max: pay?.[1] ?? details.max ?? "",
    uniIn: "",
    carIn: "",
    mustIn: "",
    niceIn: "",
  };
}
