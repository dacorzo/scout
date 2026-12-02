// ─── Types ──────────────────────────────────────────────────────────────────

export type PipelineStage =
  | "mostro_interes"
  | "invitado_a_aplicar"
  | "aplico"
  | "entrevista"
  | "oferta"
  | "rechazado";

export type QuestionType = "texto_libre" | "si_no" | "opcion_multiple";

export interface Recruiter {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarInitials: string;
  photo?: string; // URL — falls back to initials
  companyId: string;
}

export interface Company {
  id: string;
  name: string;
  industry: string;
  size: string;
  location: string;
  website: string;
  description: string;
}

export interface Vacancy {
  id: string;
  title: string;
  area: string;
  companyId: string;
  status: "active" | "draft" | "closed";
  applicants: number;
  newApplicants: number;
  createdAt: string;
  salary?: string;
  closingDate?: string; // vacante.fecha_limite
}

export type Candidate = {
  id: string;
  name: string;
  university: string;
  career: string;
  semester: string;     // estudiante.semestre, e.g. "8vo semestre"
  gpa: number;
  avatarInitials: string;
  avatarColor: string;
  match: number;
  superLike?: boolean;
  stage: "sugerido" | "mostro_interes" | "invitado_a_aplicar" | "aplico" | "entrevista" | "oferta" | "rechazado";
};

export interface KanbanCard {
  id: string;
  candidateId: string;
  vacancyId: string;
  stage: PipelineStage;
  movedAt: string;
}

// ─── Mock data ───────────────────────────────────────────────────────────────

export const MOCK_RECRUITER: Recruiter = {
  id: "r1",
  name: "Sofía Ramírez",
  email: "sofia@techwave.mx",
  role: "Head of Talent",
  avatarInitials: "SR",
  companyId: "c1",
};

export const MOCK_COMPANY: Company = {
  id: "c1",
  name: "TechWave",
  industry: "Tecnología",
  size: "50–200 empleados",
  location: "Ciudad de México",
  website: "techwave.mx",
  description:
    "Plataforma de pagos B2B para Latinoamérica. Ayudamos a empresas a cobrar y pagar en múltiples monedas.",
};

export const MOCK_VACANCIES: Vacancy[] = [
  {
    id: "v1",
    title: "Product Designer",
    area: "Diseño",
    companyId: "c1",
    status: "active",
    applicants: 24,
    newApplicants: 5,
    createdAt: "2026-11-01",
    salary: "$18,000–22,000 MXN",
  },
  {
    id: "v2",
    title: "Data Analyst",
    area: "Datos",
    companyId: "c1",
    status: "active",
    applicants: 18,
    newApplicants: 2,
    createdAt: "2026-11-08",
    salary: "$16,000–20,000 MXN",
  },
  {
    id: "v3",
    title: "Backend Engineer",
    area: "Ingeniería",
    companyId: "c1",
    status: "draft",
    applicants: 0,
    newApplicants: 0,
    createdAt: "2026-11-20",
  },
  {
    id: "v4",
    title: "Pasante de Finanzas",
    area: "Finanzas",
    companyId: "c1",
    status: "draft",
    applicants: 0,
    newApplicants: 0,
    createdAt: "2026-11-24",
  },
];

export const MOCK_CANDIDATES: Candidate[] = [
  { id: "cd1", name: "Ana Torres",     university: "ITAM",  career: "Ing. en Computación",   semester: "8vo semestre", gpa: 9.2, avatarInitials: "AT", avatarColor: "#abeb68", match: 91, superLike: true,  stage: "mostro_interes" },
  { id: "cd2", name: "Luis Mendoza",   university: "UNAM",  career: "Matemáticas Aplicadas",  semester: "6to semestre", gpa: 8.8, avatarInitials: "LM", avatarColor: "#103713", match: 72,                   stage: "mostro_interes" },
  { id: "cd3", name: "Valeria Ortiz",  university: "Tec",   career: "Diseño Industrial",      semester: "7mo semestre", gpa: 9.5, avatarInitials: "VO", avatarColor: "#0d0d0d", match: 84, superLike: true,  stage: "invitado_a_aplicar" },
  { id: "cd4", name: "Diego Fuentes",  university: "ITAM",  career: "Ciencia de Datos",       semester: "9no semestre", gpa: 9.0, avatarInitials: "DF", avatarColor: "#6b6b6b", match: 89, superLike: true,  stage: "aplico" },
  { id: "cd5", name: "Camila Rosas",   university: "Ibero", career: "Comunicación",           semester: "5to semestre", gpa: 8.5, avatarInitials: "CR", avatarColor: "#abeb68", match: 90, superLike: true,  stage: "sugerido" },
  { id: "cd6", name: "Sebastián Vega", university: "UP",    career: "Ing. Industrial",        semester: "8vo semestre", gpa: 8.9, avatarInitials: "SV", avatarColor: "#103713", match: 76,                   stage: "entrevista" },
  { id: "cd7", name: "Fernanda Gil",   university: "UNAM",  career: "Administración",         semester: "6to semestre", gpa: 8.1, avatarInitials: "FG", avatarColor: "#6b6b6b", match: 61,                   stage: "rechazado" },
];

export const MOCK_KANBAN_CARDS: KanbanCard[] = [
  { id: "k1", candidateId: "cd1", vacancyId: "v1", stage: "mostro_interes",    movedAt: "2026-11-10" },
  { id: "k2", candidateId: "cd2", vacancyId: "v1", stage: "aplico",            movedAt: "2026-11-12" },
  { id: "k3", candidateId: "cd3", vacancyId: "v1", stage: "entrevista",        movedAt: "2026-11-15" },
  { id: "k4", candidateId: "cd4", vacancyId: "v1", stage: "oferta",            movedAt: "2026-11-18" },
  { id: "k5", candidateId: "cd5", vacancyId: "v1", stage: "invitado_a_aplicar",movedAt: "2026-11-11" },
  { id: "k6", candidateId: "cd6", vacancyId: "v1", stage: "rechazado",         movedAt: "2026-11-19" },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

export const STAGE_LABELS: Record<PipelineStage, string> = {
  mostro_interes:     "Mostró interés",
  invitado_a_aplicar: "Invitado a aplicar",
  aplico:             "Aplicó",
  entrevista:         "Entrevista",
  oferta:             "Oferta",
  rechazado:          "Rechazado",
};

export const PIPELINE_STAGES: PipelineStage[] = [
  "mostro_interes",
  "invitado_a_aplicar",
  "aplico",
  "entrevista",
  "oferta",
];

export function getCardsByStage(stage: PipelineStage): KanbanCard[] {
  return MOCK_KANBAN_CARDS.filter((c) => c.stage === stage);
}

export function getRejected(): KanbanCard[] {
  return MOCK_KANBAN_CARDS.filter((c) => c.stage === "rechazado");
}

export function getCandidateById(id: string): Candidate | undefined {
  return MOCK_CANDIDATES.find((c) => c.id === id);
}
