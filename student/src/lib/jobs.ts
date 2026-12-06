/**
 * Vacancies for Descubrir. Mock until Supabase is connected (tabla `vacante` +
 * vista `match_estudiante_vacante` for the student's match and skills).
 */

export type Modality = "Presencial" | "Híbrido" | "Remoto";
export type Skill = [name: string, has: 0 | 1]; // has = the student lists this skill

export type Job = {
  id: string;
  company: string;
  title: string;
  city: string;
  colonia?: string;
  mode: Modality;
  contract?: string; // default "Prácticas"
  hours: number; // per week
  pay: number; // monthly support, MXN
  payShort?: string; // tile label when it's a range, e.g. "$12–14k"
  match: number;
  industry: string;
  response?: number; // % of applications the company answers (not known yet for live vacancies)
  duration: string;
  start: string;
  desc: string; // short, shown on the card
  more?: string; // rest of the description, detail only
  resp: string[]; // responsabilidades
  need: Skill[]; // necesitas (shown on the cards)
  plus: Skill[]; // suman puntos
  forWho: string;
  about: string;
  values: string[];
  ideal?: string;
  benefits?: string[];
  life?: string;
  invited?: { deadline: string };
  careers: string[]; // carreras the vacancy is open to (Filtros)
  avatar?: { bg: string; color: string }; // company logo placeholder (letter on a colour)
  companyId?: number; // live vacancies: the company's id in the backend (its profile)
  logo?: string; // live vacancies: the company's logo (public URL)
};

// Sorted by match, as the feed will be.
export const JOBS: Job[] = [
  {
    id: "v1", company: "Grupo Cenote", title: "Practicante de Finanzas Corporativas", city: "Ciudad de México", colonia: "Polanco", mode: "Híbrido", hours: 20, pay: 12000, match: 92,
    industry: "Servicios financieros · Corporativo", response: 89, duration: "6 meses", start: "Feb 2027",
    desc: "Apoyarás al equipo de tesorería con modelos de flujo de caja y reportes mensuales para dirección.",
    more: "También participarás en el cierre mensual y en la preparación del presupuesto anual.",
    resp: ["Actualizar el modelo de flujo de caja semanal en Excel.", "Preparar el reporte mensual de tesorería para dirección.", "Conciliar saldos bancarios y apoyar en el cierre de mes."],
    need: [["Excel", 1], ["Modelado financiero", 1], ["Power BI", 0], ["Inglés avanzado", 1]],
    plus: [["Contabilidad", 1], ["Python", 0], ["Bloomberg", 0]],
    forWho: "Desde 6.º semestre · Finanzas, Economía, Contaduría",
    about: "Somos un grupo de inversión con operaciones en hotelería e inmobiliario en todo México. El equipo de finanzas es pequeño y los practicantes trabajan directo con la directora.",
    values: ["Rigor.", "Confianza.", "Largo plazo."],
    ideal: "Buscamos a alguien ordenado, que disfrute los números y no tenga miedo de preguntar.",
    benefits: ["Apoyo mensual de $12,000 MXN", "Home office dos días a la semana", "Horario flexible en semana de exámenes", "Mentoría con la directora de finanzas"],
    careers: ["Finanzas", "Economía"],
  },
  {
    id: "v3", avatar: { bg: "#2f5e5a", color: "#f5f5f0" }, company: "Nopal Analytics", title: "Analista de Datos", city: "Ciudad de México", colonia: "Roma Norte", mode: "Presencial", hours: 20, pay: 14000, payShort: "$12–14k", match: 88,
    industry: "Software · Logística", response: 94, duration: "6 meses", start: "Ene 2027",
    desc: "Ayudarás al equipo de datos a entender cómo usan la app nuestros clientes y a convertir esos hallazgos en decisiones de producto.",
    more: "Trabajarás junto a una analista senior y presentarás tus hallazgos al equipo de producto cada dos semanas.",
    resp: ["Limpiar y preparar datasets de uso de la app con SQL y Python.", "Construir y mantener dashboards en Looker Studio.", "Analizar experimentos A/B y resumir resultados para producto."],
    need: [["SQL", 1], ["Python", 1], ["Excel", 1], ["Estadística básica", 0]],
    plus: [["Looker Studio", 0], ["Inglés B2", 1], ["Git", 0]],
    forWho: "Desde 6.º semestre · Ciencia de Datos, Actuaría, Economía",
    about: "Somos 60 personas construyendo software para que las pymes mexicanas gestionen sus envíos. Los practicantes trabajan en problemas reales desde la primera semana.",
    values: ["Curiosidad.", "Datos antes que opiniones.", "Aprender en público."],
    ideal: "Buscamos a alguien curioso, que disfrute hacer preguntas a los datos y tenga bases de SQL o Python.",
    benefits: ["Apoyo mensual de $14,000 MXN", "Horario flexible en semana de exámenes", "Comida los viernes con todo el equipo", "Mentoría uno a uno con una analista senior", "Posibilidad de contratación al terminar"],
    life: "Trabajamos en una casa en la Roma con terraza y mucha luz. Los jueves hacemos demos de lo que cada quien aprendió en la semana, y los practicantes también presentan. Nadie manda correos después de las 7 pm.",
    careers: ["Ciencia de Datos", "Economía"],
  },
  {
    id: "v2", avatar: { bg: "#2c5e31", color: "#abeb68" }, company: "Fondo Ceiba", title: "Asistente de Inversión de Impacto", city: "Ciudad de México", mode: "Remoto", hours: 25, pay: 14000, match: 87,
    industry: "Capital de riesgo · Clima", response: 81, duration: "4 meses", start: "Mar 2027",
    desc: "Analizarás startups climáticas y prepararás memos de inversión junto al equipo de portafolio.",
    more: "Al final del periodo presentarás una tesis de inversión propia al comité.",
    resp: ["Investigar startups climáticas de México y Latinoamérica.", "Preparar memos de inversión con el equipo de portafolio.", "Dar seguimiento a métricas de impacto de las empresas del fondo."],
    need: [["Análisis de datos", 1], ["Sostenibilidad", 1], ["Python", 1], ["Tableau", 0]],
    plus: [["Finanzas corporativas", 1], ["Inglés avanzado", 1], ["Valuación", 0]],
    forWho: "Desde 7.º semestre · Finanzas, Economía, Ingeniería Ambiental",
    about: "Invertimos en startups que reducen emisiones en América Latina. Somos un equipo remoto de 12 personas entre CDMX, Bogotá y Santiago.",
    values: ["Impacto medible.", "Transparencia.", "Optimismo con datos."],
    life: "Trabajamos 100 % remoto y nos vemos en persona una vez por trimestre. Cada viernes por la tarde es libre para leer e investigar.",
    careers: ["Finanzas", "Economía"],
  },
  {
    id: "v4", avatar: { bg: "#c4a882", color: "#0d0d0d" }, company: "Raíz Energía", title: "Becario de Sostenibilidad", city: "Monterrey", colonia: "San Pedro", mode: "Presencial", hours: 20, pay: 10000, match: 78,
    industry: "Energía · Manufactura", response: 72, duration: "6 meses", start: "Ene 2027",
    desc: "Medirás indicadores ambientales de las plantas y ayudarás a preparar el reporte anual de sostenibilidad.",
    resp: ["Recopilar datos de consumo de agua y energía de tres plantas.", "Calcular indicadores ambientales con la metodología GRI.", "Apoyar en la redacción del reporte anual de sostenibilidad."],
    need: [["Comunicación", 1], ["Excel", 1], ["Reportes ESG", 0]],
    plus: [["Inglés avanzado", 1], ["Power BI", 0]],
    forWho: "Desde 5.º semestre · Ingeniería, Economía, Ciencias Ambientales",
    about: "Producimos energía solar para la industria del norte del país. Tenemos 400 personas y tres plantas en Nuevo León y Coahuila.",
    values: ["Seguridad primero.", "Hacer más con menos.", "Comunidad."],
    careers: ["Ingeniería", "Economía"],
  },
  {
    id: "v5", avatar: { bg: "#b5573b", color: "#f5f5f0" }, company: "Colibrí Studio", title: "Practicante de Marketing Digital", city: "Ciudad de México", colonia: "Condesa", mode: "Híbrido", hours: 20, pay: 9000, match: 74,
    industry: "Agencia creativa · Marketing", response: 66, duration: "3 meses", start: "Ene 2027",
    desc: "Crearás contenido para redes y medirás el desempeño de campañas digitales para clientes de la agencia.",
    resp: ["Proponer y producir contenido para redes de tres clientes.", "Medir el desempeño de campañas y preparar reportes semanales.", "Participar en las sesiones creativas del equipo."],
    need: [["Google Analytics", 0], ["SEO", 0], ["Creatividad", 1], ["Comunicación", 1]],
    plus: [["Canva", 1], ["Edición de video", 0]],
    forWho: "Desde 4.º semestre · Marketing, Comunicación, Diseño",
    about: "Somos una agencia de 25 personas que hace campañas para marcas mexicanas independientes.",
    values: ["Ideas primero.", "Sin ego.", "Entregar a tiempo."],
    careers: ["Marketing"],
  },
  {
    id: "v12", avatar: { bg: "#7a4b8f", color: "#f5f5f0" }, company: "Jacaranda Café", title: "Practicante de Contenido Digital", city: "Ciudad de México", colonia: "Juárez", mode: "Híbrido", hours: 20, pay: 9500, match: 79,
    industry: "Alimentos · Retail", response: 76, duration: "4 meses", start: "Feb 2027",
    desc: "Llevarás las redes de nuestras seis cafeterías: fotos, reels y campañas de temporada.",
    more: "Trabajarás con la gerente de marca y medirás qué contenido trae más gente a las tiendas.",
    resp: ["Planear y producir contenido semanal para Instagram y TikTok.", "Coordinar sesiones de foto en las cafeterías.", "Reportar alcance y visitas de cada campaña."],
    need: [["Redes sociales", 1], ["Fotografía", 1], ["Canva", 1], ["Google Analytics", 0]],
    plus: [["Edición de video", 0], ["Inglés avanzado", 1]],
    forWho: "Desde 4.º semestre · Marketing, Comunicación, Diseño",
    about: "Somos una cadena mexicana de cafeterías de especialidad con seis sucursales en la CDMX.",
    values: ["Hospitalidad.", "Café de origen.", "Barrio."],
    careers: ["Marketing"],
  },
];

/**
 * Vacancies outside the Descubrir feed (Guardadas demo, invitations, company pages). Only the card fields are real;
 * the rest of the detail is generic placeholder copy (Guardadas spec, `mapToJobDetail`).
 */
const placeholder = (j: Pick<Job, "id" | "company" | "title" | "industry" | "match" | "avatar">): Job => ({
  ...j,
  city: "Ciudad de México",
  mode: "Híbrido",
  contract: "Prácticas",
  hours: 20,
  pay: 10000,
  response: 72,
  duration: "6 meses",
  start: "Feb 2027",
  desc: "Únete a nuestro equipo para trabajar en proyectos de alto impacto y desarrollar tus habilidades profesionales.",
  resp: ["Apoyar al equipo en análisis y reportes.", "Participar en reuniones de proyecto.", "Proponer mejoras a procesos existentes."],
  need: [["Excel", 1], ["PowerPoint", 1], ["Python", 0]],
  plus: [["SQL", 0], ["Tableau", 0]],
  forWho: "Estudiantes de los últimos semestres con ganas de aprender y aportar desde el primer día.",
  about: "Somos una empresa comprometida con el desarrollo del talento joven en México.",
  values: ["Innovación.", "Colaboración.", "Impacto."],
  careers: [],
});

export const MORE_JOBS: Job[] = [
  placeholder({ id: "v6", company: "Volcán Capital", title: "Practicante de Banca de Inversión", industry: "Servicios financieros", match: 87, avatar: { bg: "#7b1a2e", color: "#f5f5f0" } }),
  placeholder({ id: "v7", company: "Grupo Cenit", title: "Practicante de Planeación Financiera", industry: "Manufactura", match: 92, avatar: { bg: "#4f5f8f", color: "#f5f5f0" } }),
  placeholder({ id: "v8", company: "Raíz Energía", title: "Becario de Comercio Electrónico", industry: "Energía · Retail", match: 78, avatar: { bg: "#c4a882", color: "#0d0d0d" } }),
  placeholder({ id: "v9", company: "Fondo Ceiba", title: "Analista Jr. de Sostenibilidad", industry: "Finanzas · ESG", match: 87, avatar: { bg: "#2c5e31", color: "#abeb68" } }),  // Nopal's second open vacancy (Perfil de empresa); low match, so the feed skips it
  { ...placeholder({ id: "v11", company: "Nopal Analytics", title: "Practicante de Producto de Datos", industry: "Software · Logística", match: 58, avatar: { bg: "#2f5e5a", color: "#f5f5f0" } }), mode: "Remoto", response: 94 },
  // Invitation (Notificaciones): Grupo Cenit invited the student to apply
  { ...placeholder({ id: "v10", company: "Grupo Cenit", title: "Practicante de Finanzas Corporativas", industry: "Manufactura", match: 90, avatar: { bg: "#4f5f8f", color: "#f5f5f0" } }), invited: { deadline: "30 de noviembre" } },
];

const BY_ID = new Map([...JOBS, ...MORE_JOBS].map((j) => [j.id, j]));
/** Vacancies loaded from the backend (live accounts), by id */
const LIVE = new Map<string, Job>();
export const registerJobs = (jobs: Job[]) => jobs.forEach((j) => LIVE.set(j.id, j));
export const findJob = (id: string) => LIVE.get(id) ?? BY_ID.get(id);


/** "Roma Norte, Ciudad de México · Presencial · Prácticas · 20 hrs/semana" */
export const jobMeta = (j: Job) =>
  [
    j.mode !== "Remoto" ? (j.mode === "Presencial" && j.colonia ? `${j.colonia}, ` : "") + (j.city === "Ciudad de México" ? "CDMX" : j.city) : "",
    j.mode,
    j.contract || "Prácticas",
    j.hours ? `${j.hours} hrs/semana` : "",
  ]
    .filter(Boolean)
    .join(" · ");

/** 12000 → "$12,000" */
export const money = (n: number) => "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/* ── Filters ─────────────────────────────────────────────────────── */

export const MODALITIES: Modality[] = ["Presencial", "Híbrido", "Remoto"];
export const CITIES = ["CDMX", "Guadalajara", "Monterrey"] as const;
export const CAREERS = ["Ciencia de Datos", "Economía", "Finanzas", "Ingeniería", "Marketing"] as const;
const CITY_NAME: Record<string, string> = { CDMX: "Ciudad de México", Guadalajara: "Guadalajara", Monterrey: "Monterrey" };

export type Filters = { mod: string[]; city: string[]; career: string[]; min: number };
export const NO_FILTERS: Filters = { mod: [], city: [], career: [], min: 0 };

export const filterJobs = (jobs: Job[], f: Filters) =>
  jobs.filter(
    (j) =>
      (!f.mod.length || f.mod.includes(j.mode)) &&
      (!f.city.length || f.city.some((c) => CITY_NAME[c] === j.city)) &&
      (!f.career.length || f.career.some((c) => j.careers.includes(c))) &&
      j.pay >= f.min,
  );

/** Number shown on the Filtros badge */
export const filterCount = (f: Filters) => f.mod.length + f.city.length + f.career.length + (f.min > 0 ? 1 : 0);
