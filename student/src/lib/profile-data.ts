/**
 * The student's own profile (Perfil). Mock until Supabase is connected (tabla `estudiante`
 * + experiencia, habilidades, documentos). Counts like applications and saved vacancies
 * come from the student store, not from here.
 */

import type { Prioridad } from "@/lib/priorities";

export type SkillLevel = 1 | 2 | 3; // Básico / Intermedio / Avanzado
export const LEVELS = ["Básico", "Intermedio", "Avanzado"] as const;

export type Profile = {
  name: string;
  initials: string;
  university: string;
  major: string;
  semester: string;
  bio: string; // one line, under the name
  bioLong: string; // "Sobre mí"
  intereses: string[];
  preferences: { tipoPuesto: string; modalidad: string; ciudad: string; disponible: string };
  /** Orden de importancia de las preferencias para el match (vacío o ausente = todas pesan igual) */
  prioridades?: Prioridad[];
  /** Sueldo mínimo que busca, MXN/mes (sólo dígitos; vacío = sin preferencia de sueldo) */
  salary?: string;
  /** Versión 11: en vacantes con sueldo oculto, que el sueldo no cuente (ignora_sueldo_no_divulgado) */
  ignoreHiddenPay?: boolean;
  /** "YYYY-MM-DD": desde cuándo puede empezar (cuenta para la preferencia de disponibilidad) */
  availableFrom?: string;
  experience: Experience[];
  skills: { tecnicas: { name: string; level: SkillLevel }[]; blandas: { name: string; level: SkillLevel }[] };
  documents: ProfileDoc[];
};

/**
 * A job, internship or activity. `start` / `end` are "YYYY-MM" (no `end` and `current` = still there).
 * `kind`: real accounts keep experiencias and actividades in different tables.
 */
export type Experience = {
  id: string;
  current: boolean;
  period: string;
  company: string;
  role: string;
  desc: string;
  start?: string;
  end?: string;
  kind?: "experiencia" | "actividad";
};

const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const MONTH_NAMES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** "2024-08" → "Ago 2024" */
export const monthLabel = (ym?: string) => {
  if (!ym) return "";
  const [y, m] = ym.split("-");
  return `${MONTHS_SHORT[Number(m) - 1] ?? ""} ${y}`.trim();
};

/** The big year on Perfil's timeline: "2024—hoy", "2023–2025" or "2025" */
export const periodOf = (start?: string, end?: string, current?: boolean) => {
  if (!start) return "";
  const a = start.slice(0, 4);
  if (current || !end) return `${a}—hoy`;
  const b = end.slice(0, 4);
  return a === b ? a : `${a}–${b}`;
};

/** Ago 2024 – hoy · Ene 2025 – Jun 2025 */
export const rangeLabel = (start?: string, end?: string, current?: boolean) =>
  start ? `${monthLabel(start)} – ${current || !end ? "hoy" : monthLabel(end)}` : "";

export type LinkKind = "linkedin" | "github" | "portafolio";
export const LINK_TAGS: Record<LinkKind, string> = { linkedin: "LinkedIn", github: "GitHub", portafolio: "Portafolio" };

/** What a link is, from its address */
export const linkKind = (url: string): LinkKind => {
  const host = url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  if (/^([a-z]{2,3}\.)?linkedin\.com/.test(host) || host.startsWith("lnkd.in")) return "linkedin";
  if (host.startsWith("github.com")) return "github";
  return "portafolio";
};

/**
 * A file (CV, carta…) or a link (portafolio, LinkedIn). Files picked on the phone have a `uri`;
 * the demo's files are bundled PDFs (`asset`). Links have a `url`.
 */
export type ProfileDoc = { id: string; name: string; tag: string; type: "cv" | "doc" | "link"; isDefault?: boolean; uri?: string; asset?: number; url?: string; link?: LinkKind };

export const EMPTY_PROFILE: Profile = {
  name: "",
  initials: "",
  university: "",
  major: "",
  semester: "",
  bio: "",
  bioLong: "",
  intereses: [],
  preferences: { tipoPuesto: "", modalidad: "", ciudad: "", disponible: "" },
  experience: [],
  skills: { tecnicas: [], blandas: [] },
  documents: [],
};

export const initialsOf = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};

export const DEMO_PROFILE: Profile = {
  name: "Ana García",
  initials: "AG",
  university: "ITAM",
  major: "Ciencia de Datos",
  semester: "7.° semestre",
  bio: "Me gustan los datos que cuentan historias. Busco prácticas en finanzas sostenibles.",
  bioLong:
    "Estudio Ciencia de Datos en el ITAM y me encanta encontrar historias en los datos. He trabajado limpiando y analizando bases para investigación y construyendo dashboards para clientes de retail.\n\nMe interesa especialmente cómo las finanzas pueden acelerar la transición energética. Busco unas prácticas donde pueda aprender de un equipo exigente y aportar desde el primer día.",
  intereses: ["Finanzas", "Sostenibilidad", "Datos y analítica"],
  preferences: { tipoPuesto: "Prácticas", modalidad: "Híbrido", ciudad: "Ciudad de México", disponible: "20–30 h/sem" },
  experience: [
    { id: "e1", current: true, period: "2024—hoy", start: "2024-08", company: "ITAM Centro de Investigación", role: "Asistente de investigación", desc: "Limpio y analizo datos para un estudio sobre empleo juvenil." },
    { id: "e2", current: false, period: "2025", start: "2025-01", end: "2025-06", company: "Nopal Analytics", role: "Analista de datos", desc: "Construí dashboards de ventas para clientes de retail." },
  ],
  skills: {
    tecnicas: [
      { name: "Python", level: 3 },
      { name: "Excel", level: 3 },
      { name: "SQL", level: 2 },
      { name: "Tableau", level: 1 },
    ],
    blandas: [
      { name: "Comunicación", level: 3 },
      { name: "Trabajo en equipo", level: 3 },
      { name: "Liderazgo", level: 2 },
    ],
  },
  documents: [
    { id: "d1", name: "CV_Ana_Garcia.pdf", tag: "CV · predeterminado", type: "cv", isDefault: true, asset: require("@/assets/docs/cv-ana-garcia.pdf") },
    { id: "d2", name: "Carta_recomendacion.pdf", tag: "Carta de recomendación", type: "doc", asset: require("@/assets/docs/carta-recomendacion.pdf") },
    { id: "d3", name: "linkedin.com/in/anagarcia", tag: "LinkedIn", type: "link", url: "https://linkedin.com/in/anagarcia", link: "linkedin" },
  ],
};

/* ── Profile completion ─────────────────────────────────────────── */

/**
 * What makes a profile complete, and how much each part is worth (adds up to 100).
 * Ana's demo profile has everything except the photo and the cover → 74%.
 * `hint` reads after "Agrega …".
 */
const CHECKS: { hint: string; weight: number; done: (p: Profile, photo: string | null, cover: string | null) => boolean }[] = [
  { hint: "tu foto", weight: 16, done: (_, photo) => !!photo },
  { hint: "tu portada", weight: 10, done: (_, __, cover) => !!cover },
  { hint: "tu «Sobre mí»", weight: 10, done: (p) => p.bioLong.trim().length >= 100 },
  { hint: "al menos 3 habilidades", weight: 10, done: (p) => p.skills.tecnicas.length + p.skills.blandas.length >= 3 },
  { hint: "tu universidad y carrera", weight: 8, done: (p) => !!p.university.trim() && !!p.major.trim() },
  { hint: "una bio", weight: 8, done: (p) => !!p.bio.trim() },
  { hint: "tu experiencia", weight: 8, done: (p) => p.experience.length > 0 },
  { hint: "tu CV", weight: 8, done: (p) => p.documents.some((d) => d.type === "cv") },
  { hint: "tu nombre", weight: 6, done: (p) => !!p.name.trim() },
  { hint: "tus intereses", weight: 6, done: (p) => p.intereses.length > 0 },
  { hint: "tu modalidad y ciudad", weight: 6, done: (p) => !!p.preferences.modalidad && !!p.preferences.ciudad.trim() },
  { hint: "tu semestre", weight: 4, done: (p) => !!p.semester },
];

export function profileCompletion(p: Profile, photo: string | null, cover: string | null) {
  const missing = CHECKS.filter((c) => !c.done(p, photo, cover)); // already sorted by weight
  const pct = 100 - missing.reduce((n, c) => n + c.weight, 0);
  // "Agrega tu foto y tu portada para llegar al 100%." — or the two biggest gaps and where they get you
  const next = missing.slice(0, 2);
  const hint = !missing.length
    ? "Tu perfil está completo."
    : `Agrega ${next.map((c) => c.hint).join(" y ")} para ${missing.length <= 2 ? "llegar al 100%" : `subir a ${pct + next.reduce((n, c) => n + c.weight, 0)}%`}.`;
  return { pct, hint, missing: missing.map((c) => c.hint) };
}

/* ── From registration ──────────────────────────────────────────── */

export const JOB_TYPE_LABELS: Record<string, string> = {
  practicas_profesionales: "Prácticas",
  medio_tiempo: "Medio tiempo",
  tiempo_completo: "Tiempo completo",
  proyecto: "Proyecto",
};
const MODE_LABELS: Record<string, string> = { hibrido: "Híbrido", remoto: "Remoto", presencial: "Presencial" };

type Draft = {
  name: string;
  city: string;
  university: string;
  major: string;
  semester: string;
  areas: string[];
  jobTypes: string[];
  workModes: string[];
  hours: string;
  cities: string[];
  salary: string;
  priorities: Prioridad[];
  ignoreHiddenPay: boolean;
  tech: string[];
  soft: string[];
  cvs: { name: string; uri: string }[];
  defaultCv: string;
  letters: { name: string; uri: string }[];
  portfolio: string;
  activities: { title: string; organization: string; description: string }[];
};

/** The 4 registration steps → the profile Perfil shows (skills start at Intermedio). */
export function profileFromDraft(d: Draft): Profile {
  const cvs = [...d.cvs].sort((a, b) => Number(b.name === d.defaultCv) - Number(a.name === d.defaultCv));
  const portfolio = d.portfolio.trim();
  return {
    name: d.name.trim(),
    initials: initialsOf(d.name),
    university: d.university,
    major: d.major,
    semester: d.semester ? `${d.semester.replace("º", "°")} semestre` : "",
    bio: "",
    bioLong: "",
    intereses: d.areas,
    preferences: {
      tipoPuesto: d.jobTypes.map((t) => JOB_TYPE_LABELS[t] ?? t).join(" · "),
      modalidad: d.workModes.map((m) => MODE_LABELS[m] ?? m).join(" · "),
      ciudad: (d.cities.length ? d.cities : d.city ? [d.city] : []).join(", "),
      disponible: d.hours ? `${d.hours} h/sem` : "",
    },
    prioridades: d.priorities,
    salary: d.salary,
    ignoreHiddenPay: Number(d.salary) > 0 && d.ignoreHiddenPay,
    experience: d.activities.map((a, i) => ({ id: `e${i}`, current: false, period: "", company: a.organization, role: a.title, desc: a.description })),
    skills: {
      tecnicas: d.tech.map((name) => ({ name, level: 2 as SkillLevel })),
      blandas: d.soft.map((name) => ({ name, level: 2 as SkillLevel })),
    },
    documents: [
      ...cvs.map((f, i): ProfileDoc => ({ id: `cv${i}`, name: f.name, tag: i === 0 ? "CV · predeterminado" : "CV", type: "cv", isDefault: i === 0, uri: f.uri })),
      ...d.letters.map((f, i): ProfileDoc => ({ id: `l${i}`, name: f.name, tag: "Carta de recomendación", type: "doc", uri: f.uri })),
      ...(portfolio ? [{ id: "link", name: portfolio.replace(/^https?:\/\//, ""), tag: LINK_TAGS[linkKind(portfolio)], type: "link" as const, link: linkKind(portfolio), url: /^https?:/.test(portfolio) ? portfolio : `https://${portfolio}` }] : []),
    ],
  };
}
