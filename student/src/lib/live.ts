import { File as FsFile } from "expo-file-system";

import type { RegisterDraft } from "@/components/register/draft";
import { api, ApiError, supabase } from "@/lib/api";
import { registerJobs, type Job, type Modality } from "@/lib/jobs";
import { EMPTY_PROFILE, initialsOf, type Profile, type ProfileDoc, type SkillLevel } from "@/lib/profile-data";

/**
 * The student app against the real backend: who is signed in, finishing registration,
 * Descubrir, "Me interesa", X and Guardar. The store keeps the UI state; this file talks to the API.
 */

// ─── Backend shapes (only what we use) ───────────────────────────────────────
type Named = { id: number; nombre: string };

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
  portafolio_url: string | null;
  registro_terminado_en: string | null;
  areas_interes: Named[];
  tipos_puesto: string[];
  modalidades: string[];
  ciudades_deseadas: Named[];
  habilidades: (Named & { tipo: "tecnica" | "blanda"; nivel: "domina" | "conoce" })[];
  experiencias: { id: number; organizacion: string; puesto: string; fecha_inicio: string; fecha_fin: string | null; descripcion: string | null }[];
  actividades: { id: number; titulo: string; organizacion: string | null; descripcion: string | null }[];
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
  porcentaje_match: number;
};

type Ficha = Omit<Tarjeta, "porcentaje_match" | "empresa"> & {
  descripcion: string | null;
  candidato_ideal: string | null;
  cultura: string | null;
  semestre_minimo: number | null;
  duracion_meses: number | null;
  fecha_inicio: string | null;
  colonia: string | null;
  empresa: { id: number; nombre: string; logo_url: string | null; industria: string | null; tamano: string | null };
  carreras: Named[];
  responsabilidades: string[];
  beneficios: string[];
  habilidades: { nombre: string; peso: "necesaria" | "suma_puntos"; la_tengo: boolean }[];
  match: { porcentaje_match: number } | null;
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

export function profileFromYo(yo: Yo): Profile {
  const skill = (h: Yo["habilidades"][number]) => ({ name: h.nombre, level: (h.nivel === "domina" ? 3 : 2) as SkillLevel });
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
    preferences: {
      tipoPuesto: yo.tipos_puesto.map((t) => TYPE[t] ?? t).join(" · "),
      modalidad: yo.modalidades.map((m) => MODE[m] ?? m).join(" · "),
      ciudad: yo.ciudades_deseadas.map((c) => c.nombre).join(", ") || (yo.ciudad?.nombre ?? ""),
      disponible: yo.horas_por_semana ? `${yo.horas_por_semana} h/sem` : "",
    },
    experience: [
      ...yo.experiencias.map((e) => ({
        id: `x${e.id}`,
        current: !e.fecha_fin,
        period: `${e.fecha_inicio.slice(0, 4)}${e.fecha_fin ? `–${e.fecha_fin.slice(0, 4)}` : "—hoy"}`,
        company: e.organizacion,
        role: e.puesto,
        desc: e.descripcion ?? "",
      })),
      ...yo.actividades.map((a) => ({ id: `a${a.id}`, current: false, period: "", company: a.organizacion ?? "", role: a.titulo, desc: a.descripcion ?? "" })),
    ],
    skills: {
      tecnicas: yo.habilidades.filter((h) => h.tipo === "tecnica").map(skill),
      blandas: yo.habilidades.filter((h) => h.tipo === "blanda").map(skill),
    },
    documents: [],
  };
}

type Documento = { id: number; tipo: string; nombre_archivo: string; es_predeterminado: boolean };

/** The student's documents as Perfil shows them (files open through a temporary link). */
export async function fetchDocuments(): Promise<ProfileDoc[]> {
  const docs = await api<Documento[] | { elementos: Documento[] }>("/estudiante/documentos");
  const list = Array.isArray(docs) ? docs : docs.elementos;
  return list.map((d) => ({
    id: `doc${d.id}`,
    name: d.nombre_archivo,
    tag: d.tipo === "cv" ? (d.es_predeterminado ? "CV · predeterminado" : "CV") : "Documento",
    type: d.tipo === "cv" ? "cv" : "doc",
    isDefault: d.es_predeterminado,
  }));
}

export async function signOut() {
  await supabase.auth.signOut().catch(() => null);
}

// ─── Catalogs ────────────────────────────────────────────────────────────────
type Item = { id: number; nombre: string; siglas?: string | null };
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

const HOURS: Record<string, number> = { "Menos de 10": 10, "10–20": 20, "20–30": 30, "30–40": 40, "40 o más": 40 };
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

const upload = (path: string, file: { uri: string; name: string; type: string }, fields: Record<string, string> = {}) => {
  const form = new FormData();
  // Expo's fetch doesn't take React Native's { uri } file parts (it throws before sending);
  // it reads any part with bytes(), so the file's contents go in directly
  const part = { name: file.name, type: file.type, bytes: () => new FsFile(file.uri).bytes() };
  form.append("archivo", part as unknown as Blob);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return api(path, { method: path.includes("imagen") ? "PUT" : "POST", form });
};

const imageType = (uri: string) => (uri.split("?")[0].split(".").pop()?.toLowerCase() === "png" ? "png" : "jpeg");

/** Profile photo or cover → the backend */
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
      portafolio_url: portfolio ? (/^https?:/.test(portfolio) ? portfolio : `https://${portfolio}`) : null,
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
        return toJob(await api<Ficha>(`/estudiante/vacantes/${t.id}`), t.porcentaje_match);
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
type Postulacion = { vacante_id: number; estado: string; es_super_like: boolean; motivo: string | null; actualizada_en: string };
type Guardadas = { vacantes: (Tarjeta & { guardada_en: string })[]; prioridades_disponibles: number };

const STAGE: Record<string, number> = { interesado: 1, invitado: 1, aplico: 2, entrevista: 3, oferta: 4, contratado: 4 };

export type Activity = {
  saved: Record<string, { priority: boolean; at: number }>;
  apps: Record<string, { stage: number; priority: boolean; text: string; at: number }>;
  closed: string[];
  accepted: string[];
  superLikesUsed: number;
};

/** Saved vacancies and applications from the backend, with each vacancy's detail registered for the screens. */
export async function fetchActivity(): Promise<Activity> {
  const [guardadas, postulaciones] = await Promise.all([
    api<Guardadas>("/estudiante/guardadas"),
    api<{ elementos: Postulacion[] }>("/estudiante/postulaciones?limite=100"),
  ]);
  const matchOf = new Map(guardadas.vacantes.map((t) => [t.id, t.porcentaje_match]));
  const ids = [...new Set([...guardadas.vacantes.map((t) => t.id), ...postulaciones.elementos.map((p) => p.vacante_id)])];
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

  const activity: Activity = { saved: {}, apps: {}, closed: [], accepted: [], superLikesUsed: Math.max(0, 5 - guardadas.prioridades_disponibles) };
  for (const t of guardadas.vacantes) {
    if (known.has(String(t.id))) activity.saved[String(t.id)] = { priority: false, at: Date.parse(t.guardada_en) };
  }
  for (const p of postulaciones.elementos) {
    const id = String(p.vacante_id);
    if (!known.has(id)) continue;
    const at = Date.parse(p.actualizada_en);
    if (p.estado === "rechazado" || p.estado === "declinado" || p.estado === "retirado") {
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
