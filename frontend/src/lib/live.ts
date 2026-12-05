import { api, apiAll, ApiError, supabase } from "@/lib/api";
import { isFreeEmailDomain } from "@/lib/email-domains";
import type { Vacancy } from "@/lib/mock-data";
import { endSession, getSession, setLiveSession, setSessionVacancies, type NewAccount } from "@/lib/legacy-session";
import { vacancyEditsKey, type FormState } from "@/lib/vacancy-form";

/**
 * The recruiter side against the real backend: who is signed in, their company and vacancies,
 * and publishing a vacancy. Screens keep reading useSession(); a live account is a "new"-mode
 * session whose data comes from here.
 */

// ─── Backend shapes (only the fields we use) ─────────────────────────────────
export type Verificacion = "en_revision" | "verificada" | "rechazada";

export type Yo = {
  usuario_id: string;
  nombre_completo: string;
  puesto: string | null;
  papel: "administrador" | "miembro";
  empresa: { id: number; nombre: string; estado_verificacion: Verificacion };
};

export type Empresa = {
  id: number;
  nombre: string;
  industria: string | null;
  tamano: string | null;
  ciudad: { id: number; nombre: string } | null;
  sitio_web: string | null;
  como_es_trabajar: string | null;
  estado_verificacion: Verificacion;
  logo_url: string | null;
  portada_url: string | null;
  creada_en: string;
  valores: { id: number; nombre: string }[];
  carreras: { id: number; nombre: string }[];
};

export type ApiVacante = {
  id: number;
  empresa_id: number;
  estado: "borrador" | "activa" | "pausada" | "cerrada";
  titulo: string;
  departamento: string | null;
  area_interes: { id: number; nombre: string } | null;
  sueldo_minimo: string | null;
  sueldo_maximo: string | null;
  sueldo_visible: boolean | null;
  fecha_limite: string | null;
  creada_en: string;
  resumen: { interesados: number; por_revisar: number } | null;
};

// ─── Session ─────────────────────────────────────────────────────────────────
/** GET /reclutador/yo, or null when the account exists but registration isn't finished. */
export async function fetchYo(): Promise<Yo | null> {
  try {
    return await api<Yo>("/reclutador/yo");
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return null;
    throw e;
  }
}

const money = (n: string | null) => (n ? Number(n).toLocaleString("es-MX", { maximumFractionDigits: 0 }) : "");

export function toVacancy(v: ApiVacante): Vacancy {
  const min = money(v.sueldo_minimo);
  const max = money(v.sueldo_maximo);
  return {
    id: String(v.id),
    title: v.titulo,
    area: v.departamento ?? v.area_interes?.nombre ?? "",
    companyId: String(v.empresa_id),
    status: v.estado === "borrador" ? "draft" : v.estado === "cerrada" ? "closed" : "active",
    applicants: v.resumen?.interesados ?? 0,
    newApplicants: v.resumen?.por_revisar ?? 0,
    createdAt: v.creada_en.slice(0, 10),
    salary: v.sueldo_visible === false || !min ? undefined : `$${min}${max && max !== min ? `–${max}` : ""} MXN`,
    closingDate: v.fecha_limite ?? undefined,
  };
}

export async function fetchVacancies(): Promise<Vacancy[]> {
  return (await apiAll<ApiVacante>("/reclutador/vacantes")).map(toVacancy);
}

function accountFrom(yo: Yo, empresa: Empresa, email: string): NewAccount {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const estado = empresa.estado_verificacion;
  return {
    name: yo.nombre_completo,
    role: yo.puesto ?? "",
    email,
    company: empresa.nombre,
    industry: empresa.industria ?? "",
    size: empresa.tamano ?? "",
    city: empresa.ciudad?.nombre ?? "",
    web: empresa.sitio_web ?? "",
    careers: empresa.carreras.map((c) => c.nombre),
    values: empresa.valores.map((v) => v.nombre),
    about: empresa.como_es_trabajar ?? "",
    verification: estado === "verificada" ? "verified" : estado === "rechazada" ? "rejected" : "manual",
    reason: estado === "verificada" ? null : isFreeEmailDomain(domain) ? "personal" : "domain",
    createdAt: empresa.creada_en.slice(0, 10),
    live: true,
    logo: empresa.logo_url ?? "",
    cover: empresa.portada_url ?? "",
  };
}

/**
 * Load the signed-in recruiter into the session.
 *  "ok"         → account, company and vacancies loaded
 *  "incomplete" → signed in, but the company registration isn't finished (go to /signup)
 *  "signed_out" → no Supabase session
 */
export async function loadLiveSession(): Promise<"ok" | "incomplete" | "signed_out"> {
  const { data } = await supabase().auth.getSession();
  if (!data.session) return "signed_out";
  const yo = await fetchYo();
  if (!yo) return "incomplete";
  const [empresa, vacancies] = await Promise.all([api<Empresa>("/reclutador/empresa"), fetchVacancies()]);
  setLiveSession(accountFrom(yo, empresa, data.session.user.email ?? ""), vacancies);
  return "ok";
}

/** True when this browser's session is a real account. */
export const isLive = () => {
  const s = getSession();
  return s.mode === "new" && !!s.account.live;
};

/** Refresh a live session from the backend. Signs out locally if the Supabase session is gone. */
export async function refreshLiveSession(): Promise<void> {
  if (!isLive()) return;
  try {
    const r = await loadLiveSession();
    if (r === "signed_out") endSession();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) endSession();
    // otherwise keep showing what we had
  }
}

export async function refreshLiveVacancies(): Promise<void> {
  if (!isLive()) return;
  setSessionVacancies(await fetchVacancies());
}

export async function signOut(): Promise<void> {
  await supabase().auth.signOut().catch(() => null);
  endSession();
}

// ─── Catalogs ────────────────────────────────────────────────────────────────
type Item = { id: number; nombre: string; siglas?: string | null; aprobada?: boolean };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Best catalog match for a name: exact (name or acronym), then starts-with, then the first hit. */
async function findOne(catalog: string, name: string, extra = ""): Promise<Item | null> {
  const q = name.trim();
  if (!q) return null;
  const page = await api<{ elementos: Item[] }>(`/catalogos/${catalog}?buscar=${encodeURIComponent(q)}&limite=20${extra}`);
  const n = norm(q);
  const items = page.elementos;
  return (
    items.find((i) => norm(i.nombre) === n || (i.siglas && norm(i.siglas) === n)) ??
    items.find((i) => norm(i.nombre).startsWith(n)) ??
    items[0] ??
    null
  );
}

export async function findCityId(name: string): Promise<number | null> {
  return (await findOne("ciudades", name))?.id ?? null;
}

export async function cityOptions(text: string): Promise<string[]> {
  const page = await api<{ elementos: Item[] }>(`/catalogos/ciudades?buscar=${encodeURIComponent(text.trim())}&limite=8`);
  return page.elementos.map((c) => c.nombre);
}

async function findIds(catalog: string, names: string[]): Promise<number[]> {
  const found = await Promise.all(names.map((n) => findOne(catalog, n).catch(() => null)));
  return [...new Set(found.filter((x): x is Item => !!x).map((x) => x.id))];
}

export const findCareerIds = (names: string[]) => findIds("carreras", names);
export const findUniversityIds = (names: string[]) => findIds("universidades", names);

/** A skill's id; proposes it (pending review) when the catalog doesn't have it. */
async function skillId(name: string): Promise<number | null> {
  const hit = await findOne("habilidades", name).catch(() => null);
  if (hit && norm(hit.nombre) === norm(name)) return hit.id;
  try {
    const nueva = await api<Item>("/catalogos/habilidades", { method: "POST", body: { nombre: name.trim(), tipo: "tecnica" } });
    return nueva.id;
  } catch {
    return hit?.id ?? null;
  }
}

// ─── Publicar vacante ────────────────────────────────────────────────────────
const MODALIDAD = { Presencial: "presencial", Remoto: "remoto", Híbrido: "hibrido" } as const;
const TIPO = { Prácticas: "practicas_profesionales", "Tiempo completo": "tiempo_completo", "Medio tiempo": "medio_tiempo" } as const;
const PREGUNTA = { "Texto libre": "texto_libre", "Sí / No": "si_no", "Opción múltiple": "opcion_multiple" } as const;
const DOCUMENTO: Record<string, string> = {
  "Carta de motivación": "carta_motivacion",
  "Carta de recomendación": "carta_recomendacion",
  Kardex: "kardex",
  Portafolio: "portafolio",
  "Comprobante de inscripción": "comprobante_inscripcion",
};

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const int = (s: string) => {
  const n = parseInt(s.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export type PublishResult =
  | { ok: true; id: string }
  | { ok: false; id: string | null; message: string };

/** Create the vacancy with all 5 steps and publish it. If publishing fails, it stays as a draft. */
/** `retryId`: the draft a previous failed attempt left behind, so retrying updates it instead of creating another */
export async function publishVacancy(f: FormState, retryId?: string | null): Promise<PublishResult> {
  let id: number | null = retryId ? Number(retryId) : null;
  try {
    const remote = f.mod === "Remoto";
    const ciudad_id = remote ? null : await findCityId(f.city).catch(() => null);
    const min = int(f.min);
    const max = int(f.max);
    const datos = {
      titulo: f.title.trim() || "Vacante sin título",
      departamento: f.area.trim() || null,
      modalidad: MODALIDAD[f.mod],
      ciudad_id,
      colonia: remote ? null : f.colonia.trim() || null,
      tipo: TIPO[f.contract],
      horas_por_semana: int(f.hours),
      sueldo_minimo: f.noSalary ? null : min,
      sueldo_maximo: f.noSalary ? null : (max ?? min),
      sueldo_visible: !f.noSalary,
      moneda: "MXN",
      fecha_limite: f.deadline || null,
      candidato_ideal: f.ideal.trim() || null,
      semestre_minimo: f.sem >= 1 ? f.sem : null,
      descripcion: f.desc.trim() || null,
      cultura: f.vida.trim() || null,
      duracion_meses: int(f.dur),
      fecha_inicio: f.start || null,
    };
    if (id === null) id = (await api<{ id: number }>("/reclutador/vacantes", { method: "POST", body: datos })).id;
    else await api(`/reclutador/vacantes/${id}`, { method: "PATCH", body: datos });
    const base = `/reclutador/vacantes/${id}`;

    const [carreras, universidades, must, nice] = await Promise.all([
      findCareerIds(f.carreras),
      findUniversityIds(f.unis),
      Promise.all(f.must.map(skillId)),
      Promise.all(f.nice.map(skillId)),
    ]);
    const seen = new Set<number>();
    const habilidades = [
      ...must.map((h) => ({ habilidad_id: h, peso: "necesaria" as const })),
      ...nice.map((h) => ({ habilidad_id: h, peso: "suma_puntos" as const })),
    ].filter((h): h is { habilidad_id: number; peso: "necesaria" | "suma_puntos" } => {
      if (h.habilidad_id === null || seen.has(h.habilidad_id)) return false;
      seen.add(h.habilidad_id);
      return true;
    });

    const steps: [string, unknown][] = [
      ["carreras", { ids: carreras }],
      ["universidades", { ids: universidades }],
      ["habilidades", { habilidades }],
      ["responsabilidades", { textos: lines(f.resp) }],
      ["beneficios", { textos: lines(f.benef) }],
      [
        "preguntas",
        {
          preguntas: f.questions
            .filter((q) => q.text.trim())
            .map((q) => ({
              texto: q.text.trim(),
              tipo: PREGUNTA[q.type],
              opciones: q.type === "Opción múltiple" ? q.opts.map((o) => o.trim()).filter(Boolean) : [],
            })),
        },
      ],
      ["documentos-requeridos", { documentos: f.docs.map((d) => DOCUMENTO[d]).filter(Boolean) }],
    ];
    // One at a time: each step locks the vacancy row, so sending them together makes them
    // queue in the database until the last ones hit the statement timeout
    for (const [path, body] of steps) await api(`${base}/${path}`, { method: "PUT", body });

    await api(`${base}/publicar`, { method: "POST" });
    rememberForm(String(id), f);
    await refreshLiveVacancies().catch(() => null);
    return { ok: true, id: String(id) };
  } catch (e) {
    if (id !== null) {
      rememberForm(String(id), f);
      await refreshLiveVacancies().catch(() => null);
    }
    const message =
      e instanceof ApiError && e.tipo === "empresa_en_revision"
        ? "Tu empresa todavía está en revisión: guardamos la vacante como borrador y podrás publicarla en cuanto la verifiquemos."
        : e instanceof ApiError
          ? [e.message, ...e.campos.map((c) => c.mensaje)].join(" ")
          : "No pudimos publicar la vacante. Inténtalo de nuevo.";
    return { ok: false, id: id === null ? null : String(id), message };
  }
}

/** The detail page shows the form as it was sent (until it reads GET /vacantes/{id}). */
function rememberForm(id: string, f: FormState) {
  try {
    localStorage.setItem(vacancyEditsKey(id), JSON.stringify({ ...f, step: 1 }));
  } catch {
    // storage unavailable — the detail page falls back to the basics
  }
}
