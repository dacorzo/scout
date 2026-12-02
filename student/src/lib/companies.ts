/**
 * Company profiles (Perfil de empresa). Mock until Supabase is connected (tabla `empresa` +
 * vista `resumen_empresa`). Companies without an entry are built from their vacancies.
 */

import { JOBS, MORE_JOBS, type Job } from "@/lib/jobs";

export type Company = {
  name: string;
  initials: string;
  avatar: { bg: string; color: string };
  industry: string;
  size?: string;
  hq: string;
  verified: boolean;
  responseRate: number; // %
  responseTime: string; // "3 días"
  hired?: string; // students hired through Scout, e.g. "50+"
  about: string; // "Cómo es trabajar aquí"
  values: string[];
  careers: string[]; // "Carreras que buscan"
  website?: string;
  jobs: Job[]; // vacantes abiertas
};

const ALL = [...JOBS, ...MORE_JOBS];
const jobsOf = (name: string) => ALL.filter((j) => j.company === name).sort((a, b) => b.match - a.match);
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** Only what the vacancies don't already say */
const PROFILES: Record<string, Partial<Company>> = {
  "Nopal Analytics": {
    industry: "Tecnología",
    size: "20–50 personas",
    responseTime: "3 días",
    hired: "50+",
    about: "En Nopal creemos que los datos bien contados cambian decisiones. Buscamos personas curiosas, con ganas de aprender y que no le tengan miedo a los errores.",
    values: ["Aprendizaje continuo", "Transparencia", "Impacto"],
    careers: ["Economía", "Actuaría", "Ciencia de Datos", "Ingeniería Industrial"],
    website: "nopal-analytics.mx",
  },
};

export function getCompany(name: string): Company {
  const jobs = jobsOf(name);
  const first = jobs[0] ?? ALL.find((j) => j.company === name);
  const p = PROFILES[name] ?? {};
  return {
    name,
    initials: initialsOf(name),
    avatar: first?.avatar ?? { bg: "#2c5e31", color: "#abeb68" },
    industry: p.industry ?? first?.industry.split(" · ")[0] ?? "",
    size: p.size,
    hq: p.hq ?? (first?.city === "Ciudad de México" ? "CDMX" : (first?.city ?? "")),
    verified: p.verified ?? true,
    responseRate: p.responseRate ?? first?.response ?? 0,
    responseTime: p.responseTime ?? "2 días",
    hired: p.hired,
    about: p.about ?? first?.about ?? "Información de la empresa próximamente.",
    values: p.values ?? (first?.values ?? []).map((v) => v.replace(/\.$/, "")),
    careers: p.careers ?? [...new Set(jobs.flatMap((j) => j.careers))],
    website: p.website,
    jobs,
  };
}
