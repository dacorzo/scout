import { File as FsFile } from "expo-file-system";
import { Platform } from "react-native";

import type { RegisterDraft } from "@/components/register/draft";
import { activas, type Prioridad } from "@/lib/priorities";
import { api, ApiError, supabase } from "@/lib/api";
import { findJob, registerJobs, type Job, type Modality } from "@/lib/jobs";
import type { Notif } from "@/lib/notifications";
import { EMPTY_PROFILE, LINK_TAGS, initialsOf, linkKind, periodOf, type Experience, type LinkKind, type Profile, type ProfileDoc, type SkillLevel } from "@/lib/profile-data";

/**
 * The student app against the real backend: who is signed in, finishing registration,
 * Descubrir, "Me interesa", X and Guardar. The store keeps the UI state; this file talks to the API.
 */

// ─── Backend shapes (only what we use) ───────────────────────────────────────
type Named = { id: number; nombre: string };

/** Skill levels: Básico · Intermedio · Avanzado ⇄ the backend's basico · conoce · domina */
type Nivel = "basico" | "conoce" | "domina";
const NIVEL: Record<SkillLevel, Nivel> = { 1: "basico", 2: "conoce", 3: "domina" };
const LEVEL: Record<Nivel, SkillLevel> = { basico: 1, conoce: 2, domina: 3 };

export type Yo = {
  nombre_completo: string;
  foto_url: string | null;
  ciudad: Named | null;
  universidad: (Named & { siglas: string | null }) | null;
  carrera: Named | null;
  semestre: number | null;
  bio: string | null;
  sobre_mi: string | null;
  horas_por_semana: number | null;
  linkedin_url: string | null;
  github_url: string | null;
  portafolio_url: string | null;
  portada_url: string | null;
  registro_terminado_en: string | null;
  areas_interes: Named[];
  tipos_puesto: string[];
  modalidades: string[];
  ciudades_deseadas: Named[];
  /** Versión 10: orden de importancia de sus preferencias para el match */
  prioridades?: string[];
  sueldo_minimo_deseado?: string | null;
  disponible_desde?: string | null;
  /** Versión 11: el sueldo no divulgado no le cuenta */
  ignora_sueldo_no_divulgado?: boolean;
  habilidades: (Named & { tipo: "tecnica" | "blanda"; nivel: Nivel })[];
  experiencias: { id: number; organizacion: string; puesto: string; fecha_inicio: string; fecha_fin: string | null; descripcion: string | null }[];
  actividades: { id: number; titulo: string; organizacion: string | null; descripcion: string | null; fecha_inicio: string | null; fecha_fin: string | null }[];
};

type Tarjeta = {
  id: number;
  titulo: string;
  modalidad: "hibrido" | "remoto" | "presencial" | null;
  tipo: string | null;
  ciudad: Named | null;
  horas_por_semana: number | null;
  sueldo_minimo: string | null;
  sueldo_maximo: string | null;
  sueldo_visible: boolean | null;
  empresa: { id: number; nombre: string; logo_url: string | null };
  /** null: la vacante no pide habilidades y el perfil no tiene preferencias (no hay con qué calcularlo) */
  porcentaje_match: number | null;
};

type Ficha = Omit<Tarjeta, "porcentaje_match" | "empresa"> & {
  descripcion: string | null;
  candidato_ideal: string | null;
  cultura: string | null;
  semestre_minimo: number | null;
  duracion_meses: number | null;
  fecha_inicio: string | null;
  colonia: string | null;
  empresa: { id: number; nombre: string; logo_url: string | null; industria: string | null; tamano: string | null; verificada?: boolean };
  carreras: Named[];
  responsabilidades: string[];
  beneficios: string[];
  habilidades: { nombre: string; peso: "necesaria" | "suma_puntos"; la_tengo: boolean }[];
  match: { porcentaje_match: number | null } | null;
};

// ─── Session ─────────────────────────────────────────────────────────────────
export type Where = "home" | "register" | "signed_out";

/** After signing in: where the student goes, and their profile when registration is done. */
export async function whereTo(): Promise<{ where: Where; yo: Yo | null }> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { where: "signed_out", yo: null };
  try {
    const yo = await api<Yo>("/estudiante/yo");
    return { where: yo.registro_terminado_en ? "home" : "register", yo };
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return { where: "register", yo: null };
    throw e;
  }
}

const MODE: Record<string, string> = { hibrido: "Híbrido", remoto: "Remoto", presencial: "Presencial" };
const TYPE: Record<string, string> = {
  practicas_profesionales: "Prácticas",
  medio_tiempo: "Medio tiempo",
  tiempo_completo: "Tiempo completo",
  proyecto: "Proyecto",
};

/** Las preferencias que el backend cuenta como llenas (sólo éstas se pueden ordenar). */
export function activasDeYo(yo: Yo): Prioridad[] {
  return activas({
    areas: yo.areas_interes.length, tipos: yo.tipos_puesto.length, modalidades: yo.modalidades.length,
    ciudades: yo.ciudades_deseadas.length, sueldo: yo.sueldo_minimo_deseado != null,
    disponibilidad: yo.horas_por_semana != null || yo.disponible_desde != null,
  });
}

export function profileFromYo(yo: Yo): Profile {
  const skill = (h: Yo["habilidades"][number]) => ({ name: h.nombre, level: LEVEL[h.nivel] ?? 2 });
  return {
    ...EMPTY_PROFILE,
    name: yo.nombre_completo,
    initials: initialsOf(yo.nombre_completo),
    university: yo.universidad?.siglas ?? yo.universidad?.nombre ?? "",
    major: yo.carrera?.nombre ?? "",
    semester: yo.semestre ? `${yo.semestre}.° semestre` : "",
    bio: yo.bio ?? "",
    bioLong: yo.sobre_mi ?? "",
    intereses: yo.areas_interes.map((a) => a.nombre),
    prioridades: (yo.prioridades ?? []) as Prioridad[],
    salary: yo.sueldo_minimo_deseado ? String(Math.round(Number(yo.sueldo_minimo_deseado))) : "",
    ignoreHiddenPay: yo.ignora_sueldo_no_divulgado ?? false,
    availableFrom: yo.disponible_desde ?? undefined,
    preferences: {
      tipoPuesto: yo.tipos_puesto.map((t) => TYPE[t] ?? t).join(" · "),
      modalidad: yo.modalidades.map((m) => MODE[m] ?? m).join(" · "),
      ciudad: yo.ciudades_deseadas.map((c) => c.nombre).join(", ") || (yo.ciudad?.nombre ?? ""),
      disponible: hoursLabel(yo.horas_por_semana),
    },
    experience: [
      ...yo.experiencias.map((e): Experience => {
        const start = e.fecha_inicio.slice(0, 7);
        const end = e.fecha_fin?.slice(0, 7);
        return { id: `x${e.id}`, kind: "experiencia", current: !end, start, end, period: periodOf(start, end, !end), company: e.organizacion, role: e.puesto, desc: e.descripcion ?? "" };
      }),
      ...yo.actividades.map((a): Experience => {
        const start = a.fecha_inicio?.slice(0, 7);
        const end = a.fecha_fin?.slice(0, 7);
        return { id: `a${a.id}`, kind: "actividad", current: !!start && !end, start, end, period: periodOf(start, end, !!start && !end), company: a.organizacion ?? "", role: a.titulo, desc: a.descripcion ?? "" };
      }),
    ],
    skills: {
      tecnicas: yo.habilidades.filter((h) => h.tipo === "tecnica").map(skill),
      blandas: yo.habilidades.filter((h) => h.tipo === "blanda").map(skill),
    },
    documents: linksFromYo(yo),
  };
}

const LINK_FIELD: Record<LinkKind, "linkedin_url" | "github_url" | "portafolio_url"> = { linkedin: "linkedin_url", github: "github_url", portafolio: "portafolio_url" };

/** LinkedIn, GitHub and portafolio as Perfil's link cards */
function linksFromYo(yo: Yo): ProfileDoc[] {
  return (Object.keys(LINK_FIELD) as LinkKind[]).flatMap((k) => {
    const url = yo[LINK_FIELD[k]];
    return url ? [{ id: `link-${k}`, name: url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), tag: LINK_TAGS[k], type: "link" as const, link: k, url }] : [];
  });
}

/** Backend hours → the option Editar perfil shows */
function hoursLabel(h: number | null): string {
  if (!h) return "";
  const band = h < 10 ? "Menos de 10" : h <= 20 ? "10–20" : h <= 30 ? "20–30" : h <= 40 ? "30–40" : "40 o más";
  return `${band} h/sem`;
}

type Documento = { id: number; tipo: string; nombre_archivo: string; es_predeterminado: boolean };
const DOC_TAGS: Record<string, string> = {
  carta_recomendacion: "Carta de recomendación",
  carta_motivacion: "Carta de motivación",
  kardex: "Kárdex",
  portafolio: "Portafolio",
  comprobante_inscripcion: "Comprobante de inscripción",
};

/** The student's documents as Perfil shows them (files open through a temporary link). */
export async function fetchDocuments(): Promise<ProfileDoc[]> {
  const docs = await api<Documento[] | { elementos: Documento[] }>("/estudiante/documentos");
  const list = Array.isArray(docs) ? docs : docs.elementos;
  return list.map((d) => ({
    id: `doc${d.id}`,
    name: d.nombre_archivo,
    tag: d.tipo === "cv" ? (d.es_predeterminado ? "CV · predeterminado" : "CV") : (DOC_TAGS[d.tipo] ?? "Documento"),
    type: d.tipo === "cv" ? "cv" : "doc",
    isDefault: d.es_predeterminado,
  }));
}

export async function signOut() {
  await supabase.auth.signOut().catch(() => null);
}

// ─── Catalogs ────────────────────────────────────────────────────────────────
type Item = { id: number; nombre: string; siglas?: string | null; estado?: string | null };

/** Busca en un catálogo del backend (para listas que se despliegan mientras escribes). */
export async function searchCatalog(catalog: "ciudades", q: string): Promise<{ nombre: string; detalle?: string }[]> {
  const page = await api<{ elementos: Item[] }>(`/catalogos/${catalog}?limite=20${q.trim() ? `&buscar=${encodeURIComponent(q.trim())}` : ""}`);
  return page.elementos.map((i) => ({ nombre: i.nombre, detalle: i.estado ?? undefined }));
}
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

async function findOne(catalog: string, name: string, extra = ""): Promise<Item | null> {
  const q = name.trim();
  if (!q) return null;
  const page = await api<{ elementos: Item[] }>(`/catalogos/${catalog}?buscar=${encodeURIComponent(q)}&limite=20${extra}`);
  const n = norm(q);
  return (
    page.elementos.find((i) => norm(i.nombre) === n || (i.siglas && norm(i.siglas) === n)) ??
    page.elementos.find((i) => norm(i.nombre).startsWith(n)) ??
    page.elementos[0] ??
    null
  );
}

// Common ways to write a career → the name in the backend's catalog
const CAREER_ALIASES: Record<string, string> = {
  marketing: "Mercadotecnia",
  contabilidad: "Contaduría",
  "contaduria publica": "Contaduría",
  comunicacion: "Ciencias de la Comunicación",
  "administracion de empresas": "Administración",
  "ciencias politicas": "Ciencia Política",
  "data science": "Ciencia de Datos",
  sistemas: "Ingeniería en Sistemas Computacionales",
  computacion: "Ingeniería en Computación",
  software: "Ingeniería de Software",
  mecatronica: "Ingeniería Mecatrónica",
  negocios: "Negocios Internacionales",
};
const FILLER = new Set(["licenciatura", "lic", "ingenieria", "ing", "carrera", "ciencias", "ciencia", "en", "de", "la", "y"]);

/** The catalog career for what the student typed: exact, alias, then by its most specific word */
async function findCareer(typed: string): Promise<Item | null> {
  const direct = await findOne("carreras", typed);
  if (direct) return direct;
  const alias = CAREER_ALIASES[norm(typed).replace(/^(lic(enciatura)?|ing(enieria)?)\.? (en |de )?/, "")];
  if (alias) return findOne("carreras", alias);
  for (const word of norm(typed).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !FILLER.has(w))) {
    const hit = (await findOne("carreras", word)) ?? (CAREER_ALIASES[word] ? await findOne("carreras", CAREER_ALIASES[word]) : null);
    if (hit) return hit;
  }
  return null;
}

// Registration areas → the backend's areas de interés
const AREA_NAMES: Record<string, string> = {
  Finanzas: "Finanzas",
  Tecnología: "Desarrollo de software",
  Marketing: "Mercadotecnia",
  Consultoría: "Consultoría",
  Sostenibilidad: "Sustentabilidad",
  "Datos y analítica": "Datos",
  Diseño: "Diseño",
  Operaciones: "Operaciones y logística",
  "Recursos humanos": "Recursos humanos",
  Legal: "Legal",
};

const HOURS: Record<string, number> = { "Menos de 10": 10, "10–20": 20, "20–30": 30, "30–40": 40, "40 o más": 48 };
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "Junio 2027" → "2027-06-01" */
const monthDate = (s: string) => {
  const [m, y] = s.trim().split(/\s+/);
  const i = MONTHS.indexOf((m ?? "").toLowerCase());
  return i >= 0 && /^\d{4}$/.test(y ?? "") ? `${y}-${String(i + 1).padStart(2, "0")}-01` : null;
};

async function skillId(name: string, tipo: "tecnica" | "blanda"): Promise<number | null> {
  const hit = await findOne("habilidades", name, `&tipo=${tipo}`).catch(() => null);
  if (hit && norm(hit.nombre) === norm(name)) return hit.id;
  try {
    return (await api<Item>("/catalogos/habilidades", { method: "POST", body: { nombre: name.trim(), tipo } })).id;
  } catch {
    return null;
  }
}

const upload = async (path: string, file: { uri: string; name: string; type: string }, fields: Record<string, string> = {}) => {
  const form = new FormData();
  if (Platform.OS === "web") {
    // In a browser the picked file is a local blob: / data: address; send it as a real file
    const blob = await (await fetch(file.uri)).blob();
    const type = blob.type || file.type;
    let name = file.name;
    if (type.startsWith("image/")) name = name.replace(/\.(jpe?g|png)$/i, "") + (type === "image/png" ? ".png" : ".jpg");
    form.append("archivo", new File([blob], name, { type }));
  } else {
    // Expo's fetch doesn't take React Native's { uri } file parts (it throws before sending);
    // it reads any part with bytes(), so the file's contents go in directly
    const part = { name: file.name, type: file.type, bytes: () => new FsFile(file.uri).bytes() };
    form.append("archivo", part as unknown as Blob);
  }
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return api(path, { method: path.includes("imagen") ? "PUT" : "POST", form });
};

const imageType = (uri: string) => (uri.split("?")[0].split(".").pop()?.toLowerCase() === "png" ? "png" : "jpeg");

/** Profile photo or cover → the backend (in a browser the type comes from the file itself, see upload) */
export function uploadProfileImage(cual: "foto" | "portada", uri: string) {
  const ext = imageType(uri);
  return upload(`/estudiante/perfil/imagen/${cual}`, { uri, name: `${cual}.${ext === "png" ? "png" : "jpg"}`, type: `image/${ext}` });
}

/**
 * Finish registration with everything the 4 steps collected. Problems with optional pieces
 * (a skill, a file) don't stop it; missing required data comes back as an ApiError.
 */
/** `failed`: optional files that didn't upload (the registration still finishes) */
export async function registerStudent(d: RegisterDraft): Promise<{ yo: Yo; failed: string[] }> {
  try {
    await api("/estudiante/registro", { method: "POST", body: { nombre_completo: d.name.trim(), es_mayor_de_edad: true, acepto_terminos: true } });
  } catch (e) {
    if (!(e instanceof ApiError && e.tipo === "ya_registrado")) throw e;
  }

  const [ciudad, universidad, carrera, ciudades] = await Promise.all([
    findOne("ciudades", d.city).catch(() => null),
    findOne("universidades", d.university).catch(() => null),
    findCareer(d.major).catch(() => null),
    Promise.all(d.cities.filter((c) => c !== "Otra").map((c) => findOne("ciudades", c).catch(() => null))),
  ]);
  const areas = await api<Item[]>("/catalogos/areas-interes");
  const areaIds = d.areas
    .map((a) => areas.find((x) => norm(x.nombre) === norm(AREA_NAMES[a] ?? a))?.id)
    .filter((x): x is number => !!x)
    .slice(0, 3);
  const semestre = parseInt(d.semester, 10);

  // Stop before saving anything if the backend won't accept the registration, and say what's wrong
  const missing = [
    !universidad && (d.university.trim() ? `No encontramos «${d.university.trim()}»: elige tu universidad de la lista.` : "Falta tu universidad."),
    !carrera && (d.major.trim() ? `No encontramos la carrera «${d.major.trim()}»: elígela de la lista.` : "Falta tu carrera."),
    !Number.isFinite(semestre) && "Falta tu semestre.",
    !areaIds.length && "Elige al menos un área de interés.",
  ].filter((m): m is string => !!m);
  if (missing.length) throw new ApiError(422, "validacion", "Para terminar tu registro faltan datos.", missing.map((mensaje) => ({ campo: "", mensaje })));
  const portfolio = d.portfolio.trim();

  await api("/estudiante/perfil", {
    method: "PATCH",
    body: {
      nombre_completo: d.name.trim(),
      ciudad_id: ciudad?.id ?? null,
      universidad_id: universidad?.id ?? null,
      carrera_id: carrera?.id ?? null,
      semestre: Number.isFinite(semestre) ? semestre : null,
      fecha_graduacion: monthDate(d.graduation),
      horas_por_semana: HOURS[d.hours] ?? null,
      disponible_desde: monthDate(d.availableFrom),
      sueldo_minimo_deseado: Number(d.salary) > 0 ? Number(d.salary) : null,
      ignora_sueldo_no_divulgado: Number(d.salary) > 0 && d.ignoreHiddenPay,
      ...(portfolio ? { [LINK_FIELD[linkKind(portfolio)]]: /^https?:/.test(portfolio) ? portfolio : `https://${portfolio}` } : {}),
    },
  });

  const [tech, soft] = await Promise.all([
    Promise.all(d.tech.map((n) => skillId(n, "tecnica"))),
    Promise.all(d.soft.map((n) => skillId(n, "blanda"))),
  ]);
  const habilidades = [...new Set([...tech, ...soft].filter((x): x is number => x !== null))].map((habilidad_id) => ({ habilidad_id, nivel: "conoce" }));

  await Promise.all([
    api("/estudiante/perfil/areas-interes", { method: "PUT", body: { ids: areaIds } }),
    api("/estudiante/perfil/tipos-puesto", { method: "PUT", body: { tipos: d.jobTypes } }),
    api("/estudiante/perfil/modalidades", { method: "PUT", body: { modalidades: d.workModes } }),
    api("/estudiante/perfil/ciudades-deseadas", { method: "PUT", body: { ids: [...new Set(ciudades.filter((c): c is Item => !!c).map((c) => c.id))] } }),
    api("/estudiante/perfil/habilidades", { method: "PUT", body: { habilidades } }),
  ]);

  // «¿Qué es lo más importante para ti?»: sólo lo que de verdad quedó guardado (una ciudad que no encontramos no cuenta)
  if (d.priorities.length) {
    const guardadas = activasDeYo(await api<Yo>("/estudiante/yo"));
    const orden = d.priorities.filter((k) => guardadas.includes(k));
    if (orden.length) await api("/estudiante/perfil/prioridades", { method: "PUT", body: { preferencias: orden } }).catch(() => null);
  }

  // Files and extras: best effort, one at a time (the default CV first, so it stays the default)
  const cvs = [...d.cvs].sort((a, b) => Number(b.name === d.defaultCv) - Number(a.name === d.defaultCv));
  const failed: string[] = [];
  for (const f of cvs) await upload("/estudiante/documentos", { uri: f.uri, name: f.name, type: "application/pdf" }, { tipo: "cv" }).catch(() => failed.push(f.name));
  for (const f of d.letters) await upload("/estudiante/documentos", { uri: f.uri, name: f.name, type: "application/pdf" }, { tipo: "carta_recomendacion" }).catch(() => failed.push(f.name));
  for (const a of d.activities) {
    if (!a.title.trim()) continue;
    await api("/estudiante/actividades", {
      method: "POST",
      body: { titulo: a.title.trim(), organizacion: a.organization.trim() || null, descripcion: a.description.trim() || null },
    }).catch(() => null);
  }
  if (d.photoUri) await uploadProfileImage("foto", d.photoUri).catch(() => failed.push("tu foto"));

  const yo = await api<Yo>("/estudiante/registro/terminar", { method: "POST" });
  return { yo, failed };
}

// ─── Descubrir ───────────────────────────────────────────────────────────────
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const num = (s: string | null) => (s ? Math.round(Number(s)) : 0);

function toJob(f: Ficha, match: number): Job {
  const min = num(f.sueldo_minimo);
  const max = num(f.sueldo_maximo) || min;
  const shown = f.sueldo_visible !== false;
  const k = (n: number) => `${Math.round(n / 100) / 10}`.replace(/\.0$/, "");
  const desc = (f.descripcion ?? "").trim();
  const firstBreak = desc.indexOf("\n");
  return {
    id: String(f.id),
    company: f.empresa.nombre,
    companyId: f.empresa.id,
    logo: f.empresa.logo_url ?? undefined,
    title: f.titulo,
    city: f.modalidad === "remoto" ? "Remoto" : (f.ciudad?.nombre ?? ""),
    colonia: f.colonia ?? undefined,
    mode: (MODE[f.modalidad ?? "presencial"] ?? "Presencial") as Modality,
    contract: f.tipo ? TYPE[f.tipo] : undefined,
    hours: f.horas_por_semana ?? 0,
    pay: shown ? max : 0,
    payShort: shown && min && max !== min ? `$${k(min)}–${k(max)}k` : undefined,
    match,
    industry: [f.empresa.industria, f.empresa.tamano].filter(Boolean).join(" · "),
    duration: f.duracion_meses ? `${f.duracion_meses} ${f.duracion_meses === 1 ? "mes" : "meses"}` : "—",
    start: f.fecha_inicio ? `${MESES[Number(f.fecha_inicio.slice(5, 7)) - 1]} ${f.fecha_inicio.slice(0, 4)}` : "—",
    desc: firstBreak > 0 ? desc.slice(0, firstBreak) : desc,
    more: firstBreak > 0 ? desc.slice(firstBreak + 1).trim() : undefined,
    resp: f.responsabilidades,
    need: f.habilidades.filter((h) => h.peso === "necesaria").map((h) => [h.nombre, h.la_tengo ? 1 : 0]),
    plus: f.habilidades.filter((h) => h.peso === "suma_puntos").map((h) => [h.nombre, h.la_tengo ? 1 : 0]),
    forWho: [f.semestre_minimo ? `Desde ${f.semestre_minimo}.º semestre` : "", f.carreras.map((c) => c.nombre).join(", ")].filter(Boolean).join(" · "),
    about: f.cultura ?? "",
    values: [],
    ideal: f.candidato_ideal ?? undefined,
    benefits: f.beneficios.length ? f.beneficios : undefined,
    life: f.cultura ?? undefined,
    careers: f.carreras.map((c) => c.nombre),
  };
}

/** Descubrir's feed: the cards, each with its full detail (skills and description show on the card). */
export async function fetchFeed(): Promise<Job[]> {
  const page = await api<{ elementos: Tarjeta[] }>("/estudiante/descubrir?limite=20");
  const jobs = await Promise.all(
    page.elementos.map(async (t) => {
      try {
        return toJob(await api<Ficha>(`/estudiante/vacantes/${t.id}`), t.porcentaje_match ?? 0);
      } catch {
        return null;
      }
    }),
  );
  const out = jobs.filter((j): j is Job => !!j);
  registerJobs(out);
  return out;
}

// ─── Actions (the store already updated the screen; these make it real) ──────
const isLiveId = (id: string) => /^\d+$/.test(id);
const v = (id: string) => `/estudiante/vacantes/${id}`;
const quiet = (p: Promise<unknown>) => p.catch(() => null);

export const live = {
  view: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/vista`, { method: "POST" })),
  interest: (id: string, text: string, priority: boolean) =>
    isLiveId(id) ? api(`${v(id)}/interes`, { method: "PUT", body: { super_like: priority, motivo: text.trim() || null } }) : Promise.resolve(),
  undoInterest: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/interes`, { method: "DELETE" })),
  discard: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/descartada`, { method: "PUT" })),
  undoDiscard: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/descartada`, { method: "DELETE" })),
  save: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/guardada`, { method: "PUT" })),
  unsave: (id: string) => isLiveId(id) && quiet(api(`${v(id)}/guardada`, { method: "DELETE" })),
};

// ─── What the student already did (saved, interests, applications) ───────────
type Postulacion = { id: number; vacante_id: number; estado: string; es_super_like: boolean; motivo: string | null; actualizada_en: string; invitacion_vence: string | null };
type Guardadas = { vacantes: (Tarjeta & { guardada_en: string })[]; prioridades_disponibles: number };

const STAGE: Record<string, number> = { interesado: 1, invitado: 1, aplico: 2, entrevista: 3, oferta: 4, contratado: 4 };

/** An invitation still waiting for an answer: its postulación and until when (e.g. "7 de diciembre") */
export type Invite = { pid: number; deadline: string; until: string | null };

export type Activity = {
  discarded: string[];
  declined: string[];
  invites: Record<string, Invite>;
  pids: Record<string, number>; // vacancy id → postulación id
  saved: Record<string, { priority: boolean; at: number }>;
  apps: Record<string, { stage: number; priority: boolean; text: string; at: number }>;
  closed: string[];
  accepted: string[];
  superLikesUsed: number;
};

/** Saved vacancies and applications from the backend, with each vacancy's detail registered for the screens. */
/** Profile views of the last 7 days (oldest → today), from Inicio's summary */
export async function fetchViews(): Promise<number[]> {
  const r = await api<{ resumen: { vistas_por_dia?: number[] } }>("/estudiante/inicio");
  return r.resumen.vistas_por_dia ?? [0, 0, 0, 0, 0, 0, 0];
}

export async function fetchActivity(): Promise<Activity> {
  const [guardadas, postulaciones, descartadas] = await Promise.all([
    api<Guardadas>("/estudiante/guardadas"),
    api<{ elementos: Postulacion[] }>("/estudiante/postulaciones?limite=100"),
    api<Tarjeta[]>("/estudiante/descartadas").catch(() => [] as Tarjeta[]),
  ]);
  const matchOf = new Map([...guardadas.vacantes, ...descartadas].map((t) => [t.id, t.porcentaje_match]));
  const ids = [...new Set([...guardadas.vacantes, ...descartadas].map((t) => t.id).concat(postulaciones.elementos.map((p) => p.vacante_id)))];
  const jobs = await Promise.all(
    ids.map(async (id) => {
      try {
        const f = await api<Ficha>(`/estudiante/vacantes/${id}`);
        return toJob(f, f.match?.porcentaje_match ?? matchOf.get(id) ?? 0);
      } catch {
        return null; // closed or no longer visible
      }
    }),
  );
  registerJobs(jobs.filter((j): j is Job => !!j));
  const known = new Set(jobs.filter(Boolean).map((j) => j!.id));

  const activity: Activity = {
    declined: [],
    invites: {},
    pids: {},
    discarded: descartadas.map((t) => String(t.id)).filter((id) => known.has(id)),
    saved: {},
    apps: {},
    closed: [],
    accepted: [],
    superLikesUsed: Math.max(0, 5 - guardadas.prioridades_disponibles),
  };
  for (const t of guardadas.vacantes) {
    if (known.has(String(t.id))) activity.saved[String(t.id)] = { priority: false, at: Date.parse(t.guardada_en) };
  }
  for (const p of postulaciones.elementos) {
    const id = String(p.vacante_id);
    if (!known.has(id)) continue;
    const at = Date.parse(p.actualizada_en);
    activity.pids[id] = p.id;
    if (p.estado === "declinado") {
      activity.declined.push(id);
      continue;
    }
    if (p.estado === "invitado") {
      const deadline = longDate(p.invitacion_vence);
      activity.invites[id] = { pid: p.id, deadline, until: p.invitacion_vence };
      const job = findJob(id);
      if (job) job.invited = { deadline: deadline || "que la empresa cierre la vacante" };
    }
    if (p.estado === "rechazado" || p.estado === "retirado" || p.estado === "cerrado") {
      activity.closed.push(id);
      activity.apps[id] = { stage: 1, priority: p.es_super_like, text: p.motivo ?? "", at };
      continue;
    }
    if (!(p.estado in STAGE)) continue;
    activity.apps[id] = { stage: STAGE[p.estado], priority: p.es_super_like, text: p.motivo ?? "", at };
    if (p.estado === "contratado") activity.accepted.push(id);
  }
  return activity;
}

// ─── Editar perfil → the backend ─────────────────────────────────────────────
const AREA_LABELS: Record<string, string> = Object.fromEntries(Object.entries(AREA_NAMES).map(([label, name]) => [name, label]));

/** The backend's áreas de interés (Editar perfil shows these, so any of them can be picked) */
export async function fetchAreas(): Promise<string[]> {
  const areas = await api<Item[]>("/catalogos/areas-interes");
  return areas.map((a) => a.nombre);
}
export { AREA_LABELS };

const MODE_KEYS: Record<string, string> = { Híbrido: "hibrido", Remoto: "remoto", Presencial: "presencial" };
const TYPE_KEYS: Record<string, string> = { Prácticas: "practicas_profesionales", "Medio tiempo": "medio_tiempo", "Tiempo completo": "tiempo_completo", Proyecto: "proyecto" };
const split = (v: string, sep: string | RegExp) => v.split(sep).map((x) => x.trim()).filter(Boolean);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const day1 = (ym?: string) => (ym ? `${ym}-01` : null);

/**
 * Saves what changed in Editar perfil (or in Documentos). Only the parts that changed go out.
 * Catalog fields (universidad, carrera, ciudades) are matched by name; if one isn't found it's
 * left as it was and the message comes back in `warnings`. Returns the profile as the backend has it now.
 */
export async function saveProfile(prev: Profile, next: Profile): Promise<{ profile: Profile; warnings: string[] }> {
  const warnings: string[] = [];
  const patch: Record<string, unknown> = {};

  if (next.name !== prev.name) patch.nombre_completo = next.name;
  if (next.bio !== prev.bio) patch.bio = next.bio || null;
  if (next.bioLong !== prev.bioLong) patch.sobre_mi = next.bioLong || null;
  if (next.semester !== prev.semester) {
    const n = parseInt(next.semester, 10);
    patch.semestre = Number.isFinite(n) ? n : null;
  }
  if ((next.salary ?? "") !== (prev.salary ?? "")) patch.sueldo_minimo_deseado = Number(next.salary) > 0 ? Number(next.salary) : null;
  if ((next.ignoreHiddenPay ?? false) !== (prev.ignoreHiddenPay ?? false)) patch.ignora_sueldo_no_divulgado = !!next.ignoreHiddenPay;
  if (next.preferences.disponible !== prev.preferences.disponible) patch.horas_por_semana = HOURS[next.preferences.disponible.replace(/ h\/sem$/, "")] ?? null;
  if (next.university !== prev.university) {
    const u = next.university.trim() ? await findOne("universidades", next.university).catch(() => null) : null;
    if (u) patch.universidad_id = u.id;
    else if (next.university.trim()) warnings.push(`No encontramos la universidad «${next.university.trim()}». Escribe su nombre o sus siglas.`);
  }
  if (next.major !== prev.major) {
    const c = next.major.trim() ? await findCareer(next.major).catch(() => null) : null;
    if (c) patch.carrera_id = c.id;
    else if (next.major.trim()) warnings.push(`No encontramos la carrera «${next.major.trim()}».`);
  }
  // Links: one per kind (LinkedIn, GitHub, portafolio)
  const linkOf = (p: Profile, k: LinkKind) => p.documents.find((d) => d.type === "link" && (d.link ?? linkKind(d.url ?? "")) === k)?.url ?? null;
  for (const k of Object.keys(LINK_FIELD) as LinkKind[]) {
    if (linkOf(next, k) !== linkOf(prev, k)) patch[LINK_FIELD[k]] = linkOf(next, k);
  }
  if (Object.keys(patch).length) await api("/estudiante/perfil", { method: "PATCH", body: patch });

  const puts: Promise<unknown>[] = [];
  if (!same(next.intereses, prev.intereses)) {
    const areas = await api<Item[]>("/catalogos/areas-interes");
    const ids = next.intereses
      .map((a) => areas.find((x) => norm(x.nombre) === norm(a) || norm(x.nombre) === norm(AREA_NAMES[a] ?? ""))?.id)
      .filter((x): x is number => !!x);
    puts.push(api("/estudiante/perfil/areas-interes", { method: "PUT", body: { ids: [...new Set(ids)].slice(0, 3) } }));
  }
  if (next.preferences.modalidad !== prev.preferences.modalidad)
    puts.push(api("/estudiante/perfil/modalidades", { method: "PUT", body: { modalidades: split(next.preferences.modalidad, "·").map((m) => MODE_KEYS[m]).filter(Boolean) } }));
  if (next.preferences.tipoPuesto !== prev.preferences.tipoPuesto)
    puts.push(api("/estudiante/perfil/tipos-puesto", { method: "PUT", body: { tipos: split(next.preferences.tipoPuesto, "·").map((t) => TYPE_KEYS[t]).filter(Boolean) } }));
  if (next.preferences.ciudad !== prev.preferences.ciudad) {
    const names = split(next.preferences.ciudad, /[,;]/);
    const found = await Promise.all(names.map((c) => findOne("ciudades", c).catch(() => null)));
    names.forEach((c, i) => !found[i] && warnings.push(`No encontramos la ciudad «${c}».`));
    puts.push(api("/estudiante/perfil/ciudades-deseadas", { method: "PUT", body: { ids: [...new Set(found.filter((c): c is Item => !!c).map((c) => c.id))] } }));
  }
  if (!same(next.skills, prev.skills)) {
    const all = [...next.skills.tecnicas.map((h) => ({ ...h, tipo: "tecnica" as const })), ...next.skills.blandas.map((h) => ({ ...h, tipo: "blanda" as const }))];
    const ids = await Promise.all(all.map((h) => skillId(h.name, h.tipo)));
    const seen = new Set<number>();
    const habilidades = all.flatMap((h, i) => {
      const id = ids[i];
      if (id === null || seen.has(id)) return [];
      seen.add(id);
      return [{ habilidad_id: id, nivel: NIVEL[h.level] }];
    });
    // Never drop a skill silently: say which ones didn't save
    const lost = all.filter((_, i) => ids[i] === null).map((h) => `«${h.name}»`);
    if (lost.length) warnings.push(`No pudimos guardar ${lost.length === 1 ? "la habilidad" : "las habilidades"} ${lost.join(", ")}. Intenta de nuevo.`);
    puts.push(api("/estudiante/perfil/habilidades", { method: "PUT", body: { habilidades } }));
  }
  await Promise.all(puts);
  // El orden va al final: sólo se pueden ordenar las preferencias que quedaron llenas con lo de arriba
  if (!same(next.prioridades ?? [], prev.prioridades ?? [])) {
    const guardadas = activasDeYo(await api<Yo>("/estudiante/yo"));
    await api("/estudiante/perfil/prioridades", { method: "PUT", body: { preferencias: (next.prioridades ?? []).filter((k) => guardadas.includes(k)) } });
  }

  await saveExperience(prev.experience, next.experience);
  const failed = await syncDocuments(prev.documents, next.documents);
  if (failed.length) warnings.push(`No pudimos subir ${failed.join(", ")}.`);

  const yo = await api<Yo>("/estudiante/yo");
  const profile = profileFromYo(yo);
  profile.documents = [...(await fetchDocuments().catch(() => [])), ...profile.documents];
  return { profile, warnings };
}

/** Experiencias and actividades: new ones, changed ones and removed ones */
async function saveExperience(prev: Experience[], next: Experience[]) {
  const path = (e: Experience) => (e.id.startsWith("a") && e.kind === "actividad" ? `/estudiante/actividades/${e.id.slice(1)}` : `/estudiante/experiencias/${e.id.slice(1)}`);
  const stored = (e: Experience) => /^[xa]\d+$/.test(e.id) && !!e.kind;
  const body = (e: Experience) =>
    e.kind === "actividad"
      ? { titulo: e.role, organizacion: e.company || null, descripcion: e.desc || null, fecha_inicio: day1(e.start), fecha_fin: e.current ? null : day1(e.end) }
      : { organizacion: e.company, puesto: e.role, descripcion: e.desc || null, fecha_inicio: day1(e.start), fecha_fin: e.current ? null : day1(e.end) };
  const byId = new Map(next.map((e) => [e.id, e]));
  for (const e of prev) if (stored(e) && !byId.has(e.id)) await api(path(e), { method: "DELETE" });
  for (const e of next) {
    const before = prev.find((x) => x.id === e.id);
    if (stored(e) && before) {
      if (!same(body(before), body(e))) await api(path(e), { method: "PATCH", body: body(e) });
    } else if (!before) {
      await api("/estudiante/experiencias", { method: "POST", body: body({ ...e, kind: "experiencia" }) });
    }
  }
}

/** Uploads new files, removes the ones taken out and moves the default CV. Returns the names that failed. */
async function syncDocuments(prev: ProfileDoc[], next: ProfileDoc[]): Promise<string[]> {
  const backendId = (d: ProfileDoc) => /^doc(\d+)$/.exec(d.id)?.[1];
  const files = (l: ProfileDoc[]) => l.filter((d) => d.type !== "link");
  const keep = new Set(files(next).map((d) => d.id));
  const failed: string[] = [];
  for (const d of files(prev)) {
    const id = backendId(d);
    if (id && !keep.has(d.id)) await api(`/estudiante/documentos/${id}`, { method: "DELETE" });
  }
  const newIds = new Map<string, number>();
  for (const d of files(next)) {
    if (backendId(d) || !d.uri) continue;
    try {
      const doc = (await upload("/estudiante/documentos", { uri: d.uri, name: d.name, type: "application/pdf" }, { tipo: d.type === "cv" ? "cv" : "carta_recomendacion" })) as Documento;
      newIds.set(d.id, doc.id);
    } catch {
      failed.push(d.name);
    }
  }
  const def = next.find((d) => d.type === "cv" && d.isDefault);
  const prevDef = prev.find((d) => d.type === "cv" && d.isDefault);
  const defId = def ? (backendId(def) ?? newIds.get(def.id)) : undefined;
  if (def && defId && (def.id !== prevDef?.id || newIds.has(def.id)))
    await api(`/estudiante/documentos/${defId}`, { method: "PATCH", body: { es_predeterminado: true } }).catch(() => null);
  return failed;
}

/** Perfil's Documentos sheet: only the documents and links changed */
export async function saveDocuments(prev: Profile, docs: ProfileDoc[]): Promise<{ profile: Profile; warnings: string[] }> {
  return saveProfile(prev, { ...prev, documents: docs });
}

// ─── Perfil de empresa ───────────────────────────────────────────────────────
type EmpresaPublica = {
  id: number;
  nombre: string;
  logo_url: string | null;
  portada_url: string | null;
  industria: string | null;
  tamano: string | null;
  ciudad: Named | null;
  colonia: string | null;
  descripcion: string | null;
  como_es_trabajar: string | null;
  sitio_web: string | null;
  valores: Named[];
  carreras: Named[];
  beneficios: string[];
  respuesta_empresa: { tasa_respuesta: number | null; dias_tipicos_respuesta: number | null };
  vacantes: Tarjeta[];
};

export type LiveCompany = {
  name: string;
  logo: string | null;
  cover: string | null;
  industry: string;
  size?: string;
  hq: string;
  responseRate: number | null;
  responseDays: number | null;
  about: string;
  values: string[];
  careers: string[];
  benefits: string[];
  website?: string;
  jobs: { id: string; title: string; mode: string; city: string; match: number }[];
};

/** The company's public profile, with its open vacancies (each one registered so it can open) */
export async function fetchCompany(id: number): Promise<LiveCompany> {
  const e = await api<EmpresaPublica>(`/estudiante/empresas/${id}`);
  const jobs = await Promise.all(
    e.vacantes.map(async (t) => {
      try {
        return toJob(await api<Ficha>(`/estudiante/vacantes/${t.id}`), t.porcentaje_match ?? 0);
      } catch {
        return null;
      }
    }),
  );
  registerJobs(jobs.filter((j): j is Job => !!j));
  const city = e.ciudad?.nombre ?? "";
  return {
    name: e.nombre,
    logo: e.logo_url,
    cover: e.portada_url,
    industry: e.industria ?? "",
    size: e.tamano ?? undefined,
    hq: city === "Ciudad de México" ? "CDMX" : city,
    responseRate: e.respuesta_empresa.tasa_respuesta,
    responseDays: e.respuesta_empresa.dias_tipicos_respuesta,
    about: [e.descripcion, e.como_es_trabajar].filter(Boolean).join("\n\n"),
    values: e.valores.map((v) => v.nombre),
    careers: e.carreras.map((c) => c.nombre),
    benefits: e.beneficios,
    website: e.sitio_web?.replace(/^https?:\/\//, "") ?? undefined,
    jobs: e.vacantes
      .map((t) => ({
        id: String(t.id),
        title: t.titulo,
        mode: MODE[t.modalidad ?? "presencial"] ?? "Presencial",
        city: t.modalidad === "remoto" ? "" : t.ciudad?.nombre === "Ciudad de México" ? "CDMX" : (t.ciudad?.nombre ?? ""),
        match: t.porcentaje_match ?? 0,
      }))
      .sort((a, b) => b.match - a.match),
  };
}

// ─── Dates ───────────────────────────────────────────────────────────────────
/**
 * Wall-clock time in Mexico City (UTC−6 all year since 2022) as plain numbers. Done by hand: the phone's
 * engine can't parse the text from toLocaleString back into a date.
 */
export function enCdmx(d: Date) {
  const x = new Date(d.getTime() - 6 * 3600e3);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), dow: x.getUTCDay(), h: x.getUTCHours(), min: x.getUTCMinutes() };
}
/** "2026-12-07" → "7 de diciembre" */
export function longDate(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const month = MONTHS[m - 1] ?? "";
  return `${d} de ${month}${y !== new Date().getFullYear() ? ` de ${y}` : ""}`;
}

/** "hace 5 min", "hace 3 h", "ayer", "hace 4 días" */
function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return "ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "ayer" : `hace ${days} días`;
}

// ─── Notificaciones ──────────────────────────────────────────────────────────
type Notificacion = { id: number; tipo: string; titulo: string; cuerpo: string | null; vacante_id: number | null; leida_en: string | null; creada_en: string };

const KICKER: Record<string, string> = {
  entrevista_agendada: "Entrevista",
  oferta: "Oferta",
  rechazo: "Actualización",
  cambio_de_estado: "Actualización",
  vistas_al_perfil: "Tu perfil",
  sistema: "Scout",
};

/** The student's notifications from the backend, as Notificaciones shows them, and which are already read */
export async function fetchNotifications(): Promise<{ notifs: Notif[]; read: string[] }> {
  const page = await api<{ elementos: Notificacion[] }>("/notificaciones?limite=50");
  const today = new Date().toDateString();
  const leer = (n: Notificacion): Notif => {
    const id = `live-${n.id}`;
    const created = Date.parse(n.creada_en);
    const period = new Date(created).toDateString() === today ? "hoy" : Date.now() - created < 7 * 864e5 ? "semana" : "antes";
    const jobId = n.vacante_id ? String(n.vacante_id) : undefined;
    if (n.tipo === "entrevista_agendada" && jobId) {
      // "Nopal quiere entrevistarte" / "Tu entrevista con Nopal quedó agendada" · cuerpo: "Analista · 2026-12-10T17:00:00-06:00"
      const job = findJob(jobId);
      const [rol, iso] = (n.cuerpo ?? "").split(" · ");
      const cuando = iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : null;
      const fechaDe = cuando ?? new Date(created);
      const mx = enCdmx(fechaDe);
      const company = job?.company ?? n.titulo.replace(/ quiere entrevistarte$/, "").replace(/^Tu entrevista con /, "").replace(/ quedó agendada$/, "");
      return {
        id,
        type: "entrevista",
        period,
        jobId,
        company,
        role: job?.title ?? rol.replace(/^Agenda tu entrevista para /, "").replace(/\.$/, ""),
        dayName: ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"][mx.dow],
        dayNum: mx.d,
        month: MONTHS[mx.m].slice(0, 3),
        format: cuando ? `${String(mx.h).padStart(2, "0")}:${String(mx.min).padStart(2, "0")}` : "Por agendar",
        deadline: "",
        title: cuando ? n.titulo : undefined,
      };
    }
    if (n.tipo === "oferta" && jobId) {
      // cuerpo: "Analista · responde antes del 2026-12-12" (o sólo el título si la empresa la actualizó)
      const job = findJob(jobId);
      const [rol, antes] = (n.cuerpo ?? "").split(" · responde antes del ");
      return { id, type: "oferta", period, jobId, company: job?.company ?? n.titulo.replace(/^Recibiste una oferta de /, "").replace(/ actualizó tu oferta$/, ""), role: job?.title ?? rol, respDeadline: longDate(antes ?? null) };
    }
    if (n.tipo === "invitacion" && jobId) {
      // cuerpo: "Analista de Datos · tienes hasta el 2026-12-07"
      const [role, until] = (n.cuerpo ?? "").split(" · tienes hasta el ");
      return { id, type: "invitacion", period, jobId, text: role ? `${n.titulo} a ${role}` : n.titulo, dueDate: longDate(until ?? null), ago: ago(n.creada_en) };
    }
    return { id, type: "aviso", period, jobId, kicker: KICKER[n.tipo] ?? "Aviso", title: n.titulo, body: n.cuerpo ?? "", ago: ago(n.creada_en) };
  };
  // One notification that can't be read shows as a plain card instead of emptying the whole list
  const notifs = page.elementos.map((n): Notif => {
    try {
      return leer(n);
    } catch {
      const created = Date.parse(n.creada_en);
      const period = new Date(created).toDateString() === today ? "hoy" : Date.now() - created < 7 * 864e5 ? "semana" : "antes";
      return { id: `live-${n.id}`, type: "aviso", period, jobId: n.vacante_id ? String(n.vacante_id) : undefined, kicker: KICKER[n.tipo] ?? "Aviso", title: n.titulo, body: n.cuerpo ?? "", ago: ago(n.creada_en) };
    }
  });
  return { notifs, read: page.elementos.filter((n) => n.leida_en).map((n) => `live-${n.id}`) };
}

export function markNotificationsRead(ids: string[]) {
  const nums = ids.map((i) => /^live-(\d+)$/.exec(i)?.[1]).filter((x): x is string => !!x);
  if (nums.length > 3) return quiet(api("/notificaciones/leer-todas", { method: "POST" }));
  return Promise.all(nums.map((n) => quiet(api(`/notificaciones/${n}/leida`, { method: "POST" }))));
}

// ─── Invitación: aplicar o declinar ──────────────────────────────────────────
type QueMePiden = {
  puede_aplicar: boolean;
  invitacion_vence: string | null;
  documentos_requeridos: { tipo: string; nombre: string; predeterminado_id: number | null; mis_documentos: { id: number; nombre_archivo: string; es_predeterminado: boolean }[] }[];
  preguntas: { id: number; texto: string; tipo: "texto_libre" | "si_no" | "opcion_multiple"; obligatoria: boolean; opciones: { id: number; texto: string }[] }[];
};

export type LiveQuestion = { id: number; label: string; tipo: QueMePiden["preguntas"][number]["tipo"]; required: boolean; options: { id: number; label: string }[] };
export type LiveDoc = { tipo: string; label: string; mine: { id: number; name: string }[]; defaultId: number | null };
export type LiveForm = { canApply: boolean; deadline: string; questions: LiveQuestion[]; docs: LiveDoc[] };

/** What the company asks for to apply (Confirmar aplicación) */
export async function fetchApplyForm(pid: number): Promise<LiveForm> {
  const f = await api<QueMePiden>(`/estudiante/postulaciones/${pid}/aplicar`);
  return {
    canApply: f.puede_aplicar,
    deadline: longDate(f.invitacion_vence),
    questions: f.preguntas.map((q) => ({
      id: q.id,
      label: q.texto,
      tipo: q.tipo,
      required: q.obligatoria,
      options: q.tipo === "si_no" ? [{ id: 1, label: "Sí" }, { id: 0, label: "No" }] : q.opciones.map((o) => ({ id: o.id, label: o.texto })),
    })),
    docs: f.documentos_requeridos.map((d) => ({ tipo: d.tipo, label: d.nombre, mine: d.mis_documentos.map((m) => ({ id: m.id, name: m.nombre_archivo })), defaultId: d.predeterminado_id })),
  };
}

/** A PDF for an application, into the student's documents; returns its id */
export async function uploadDocument(tipo: string, file: { uri: string; name: string }): Promise<number> {
  const doc = (await upload("/estudiante/documentos", { uri: file.uri, name: file.name, type: "application/pdf" }, { tipo })) as Documento;
  return doc.id;
}

/** answers: question id → text, "1"/"0" (sí/no) or the option id */
export function sendApplication(pid: number, form: LiveForm, answers: Record<number, string>, docs: Record<string, number>) {
  type Respuesta = { pregunta_id: number; texto?: string; si_no?: boolean; opcion_id?: number };
  const respuestas = form.questions.flatMap((q): Respuesta[] => {
    const a = (answers[q.id] ?? "").trim();
    if (!a) return [];
    if (q.tipo === "texto_libre") return [{ pregunta_id: q.id, texto: a }];
    if (q.tipo === "si_no") return [{ pregunta_id: q.id, si_no: a === "1" }];
    return [{ pregunta_id: q.id, opcion_id: Number(a) }];
  });
  const documentos = Object.fromEntries(Object.entries(docs).filter(([t]) => t !== "cv"));
  return api(`/estudiante/postulaciones/${pid}/aplicar`, { method: "POST", body: { cv_id: docs.cv ?? null, documentos, respuestas } });
}

export const declineInvite = (pid: number) => api(`/estudiante/postulaciones/${pid}/declinar`, { method: "POST" });

// ─── Entrevista y oferta ─────────────────────────────────────────────────────
type EntrevistaApi = { id: number; enlace_agenda: string | null; inicia_en: string | null; duracion_min: number | null; modalidad: "videollamada" | "presencial" | "telefono" | null; enlace: string | null; mensaje?: string | null; preparacion?: string | null; estudiante_agendo_en?: string | null; estado: "por_agendar" | "agendada" | "realizada" | "cancelada" };
type OfertaApi = { id: number; sueldo_mensual: string; frecuencia_pago: string; fecha_inicio: string; duracion_meses: number; horas_por_semana: number | null; modalidad: string | null; mensaje: string | null; responder_antes_de: string; estado: "pendiente" | "aceptada" | "rechazada" | "vencida" };
type PostulacionDetalle = { id: number; estado: string; mensaje_rechazo?: string | null; cierre?: "vacante" | "sin_respuesta" | null; actualizada_en?: string; historial?: { estado: string; mensaje: string | null; cambiado_en: string }[]; vacante: { id: number; titulo: string; empresa: { id: number; nombre: string; logo_url: string | null } }; entrevistas: EntrevistaApi[]; oferta: OfertaApi | null };

export type LiveInterview = {
  pid: number;
  company: string;
  companyId: number;
  logo: string | null;
  role: string;
  state: "pending" | "booked" | "done" | "none";
  told: boolean; // the student said "Ya agendé" (the company sets the time)
  bookingUrl: string | null; // the company's calendar (Calendly…)
  when: string | null; // "mié 10 dic · 17:00" once scheduled
  duration: string | null; // "30 min"
  platform: string | null; // "Videollamada"
  callUrl: string | null; // the video call link
  message: string | null; // what the company wrote to the student
  tips: string[]; // how to prepare, one per line (from the company)
};
export type LiveOffer = {
  pid: number;
  company: string;
  companyId: number;
  logo: string | null;
  role: string;
  state: OfertaApi["estado"];
  pay: number;
  payNote: string;
  start: string;
  duration: string;
  hours: string;
  modality: string;
  daysLeft: number;
  deadline: string;
  message: string;
};

const FORMATO: Record<string, string> = { videollamada: "Videollamada", presencial: "Presencial", telefono: "Llamada" };
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
/** "2026-12-10T23:00:00Z" → "mié 10 dic · 17:00" (hora de la Ciudad de México) */
export function whenLabel(iso: string): string {
  const mx = enCdmx(new Date(iso));
  return `${DIAS[mx.dow]} ${mx.d} ${MESES[mx.m].toLowerCase()} · ${String(mx.h).padStart(2, "0")}:${String(mx.min).padStart(2, "0")}`;
}

async function fetchApplication(pid: number) {
  return api<PostulacionDetalle>(`/estudiante/postulaciones/${pid}`);
}

/** The interview of an application: the latest one that isn't cancelled */
export async function fetchInterview(pid: number): Promise<LiveInterview> {
  const p = await fetchApplication(pid);
  const e = [...p.entrevistas].reverse().find((x) => x.estado !== "cancelada");
  return {
    pid,
    company: p.vacante.empresa.nombre,
    companyId: p.vacante.empresa.id,
    logo: p.vacante.empresa.logo_url,
    role: p.vacante.titulo,
    state: !e ? "none" : e.estado === "agendada" ? "booked" : e.estado === "realizada" ? "done" : "pending",
    told: !!e?.estudiante_agendo_en,
    bookingUrl: e?.enlace_agenda ?? null,
    when: e?.inicia_en ? whenLabel(e.inicia_en) : null,
    duration: e?.duracion_min ? `${e.duracion_min} min` : null,
    platform: e?.modalidad ? FORMATO[e.modalidad] : null,
    callUrl: e?.enlace ?? null,
    message: e?.mensaje?.trim() || null,
    tips: (e?.preparacion ?? "").split("\n").map((x) => x.replace(/^[-•*]\s*/, "").trim()).filter(Boolean),
  };
}

/** "Ya agendé": tells the company the student booked in its calendar (the company sees the time there and sets it) */
export function bookInterview(pid: number) {
  return api(`/estudiante/postulaciones/${pid}/entrevista/agendar`, { method: "POST", body: {} });
}

export async function fetchOffer(pid: number): Promise<LiveOffer | null> {
  const p = await fetchApplication(pid);
  const o = p.oferta;
  if (!o) return null;
  const hoy = enCdmx(new Date());
  const [y, m, d] = o.responder_antes_de.split("-").map(Number);
  const daysLeft = Math.max(0, Math.round((Date.UTC(y, m - 1, d) - Date.UTC(hoy.y, hoy.m, hoy.d)) / 864e5));
  const [sy, sm, sd] = o.fecha_inicio.split("-").map(Number);
  return {
    pid,
    company: p.vacante.empresa.nombre,
    companyId: p.vacante.empresa.id,
    logo: p.vacante.empresa.logo_url,
    role: p.vacante.titulo,
    state: o.estado,
    pay: Math.round(Number(o.sueldo_mensual)),
    payNote: `MXN · pago ${o.frecuencia_pago}`,
    start: `${sd} ${MESES[sm - 1].toLowerCase()} ${sy}`,
    duration: `${o.duracion_meses} ${o.duracion_meses === 1 ? "mes" : "meses"}`,
    hours: o.horas_por_semana ? `${o.horas_por_semana} h/semana` : "Por definir",
    modality: o.modalidad ? (MODE[o.modalidad] ?? o.modalidad) : "La de la vacante",
    daysLeft,
    deadline: longDate(o.responder_antes_de),
    message: o.mensaje ?? `${p.vacante.empresa.nombre} quiere que te unas al equipo.`,
  };
}

export const answerOffer = (pid: number, respuesta: "aceptar" | "rechazar") => api(`/estudiante/postulaciones/${pid}/oferta/${respuesta}`, { method: "POST" });


// ─── Postulación cerrada ─────────────────────────────────────────────────────
/** Why it ended: the company said no, closed the vacancy, didn't answer in 30 days, or the student withdrew */
export type ClosedReason = "rejected" | "vacancy" | "no_answer" | "withdrew";
export type LiveClosure = { company: string; companyId: number; logo: string | null; role: string; reason: ClosedReason; message: string | null; date: string };

export async function fetchClosure(pid: number): Promise<LiveClosure> {
  const p = await fetchApplication(pid);
  const reason: ClosedReason = p.estado === "retirado" ? "withdrew" : p.estado === "cerrado" ? (p.cierre === "sin_respuesta" ? "no_answer" : "vacancy") : "rejected";
  const last = [...(p.historial ?? [])].reverse().find((h) => h.estado === p.estado);
  const when = last?.cambiado_en ?? p.actualizada_en ?? null;
  return {
    company: p.vacante.empresa.nombre,
    companyId: p.vacante.empresa.id,
    logo: p.vacante.empresa.logo_url,
    role: p.vacante.titulo,
    reason,
    message: p.mensaje_rechazo?.trim() || null,
    date: when ? longDate(when) : "",
  };
}
