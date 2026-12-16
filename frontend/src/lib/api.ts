import "client-only";
import { createClient } from "@/lib/supabase/client";
import { fetchConAviso } from "@/lib/despertar";

/**
 * Calls to the Scout backend (FastAPI). Every call carries the Supabase session token;
 * Supabase is only used to sign in, everything else goes through the backend.
 * Errors come back as ApiError with the backend's `tipo`, message and per-field problems.
 */

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

let client: ReturnType<typeof createClient> | null = null;
/** One Supabase browser client for the whole app. */
export function supabase() {
  if (!client) client = createClient();
  return client;
}

export type FieldError = { campo: string; mensaje: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public tipo: string,
    message: string,
    public campos: FieldError[] = [],
    public peticion?: string,
  ) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal };

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  try {
    return await call<T>(path, opts);
  } catch (e) {
    // El comprobante caducó: se renueva con Supabase y se repite una vez (docs/api.md, «Errores»)
    if (e instanceof ApiError && e.tipo === "sesion_caducada") {
      const { data } = await supabase().auth.refreshSession();
      if (data.session) return call<T>(path, opts);
    }
    throw e;
  }
}

async function call<T>(path: string, { method = "GET", body, form, signal }: Options): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetchConAviso(`${BASE}/v1${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal,
    });
  } catch {
    throw new ApiError(0, "sin_conexion", "No pudimos conectar con Scout. Revisa tu conexión e inténtalo de nuevo.");
  }

  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error;
    throw new ApiError(
      res.status,
      e?.tipo ?? "error",
      e?.mensaje ?? "Algo salió mal. Inténtalo de nuevo.",
      Array.isArray(e?.campos) ? e.campos : [],
      e?.peticion,
    );
  }
  return json as T;
}

export type Page<T> = { elementos: T[]; siguiente: string | null };

/** Every page of a paginated list (small lists only). */
export async function apiAll<T>(path: string, max = 5): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = null;
  for (let i = 0; i < max; i++) {
    const sep = path.includes("?") ? "&" : "?";
    const page: Page<T> = await api<Page<T>>(`${path}${sep}limite=100${next ? `&despues=${encodeURIComponent(next)}` : ""}`);
    out.push(...page.elementos);
    next = page.siguiente;
    if (!next) break;
  }
  return out;
}

/** El mensaje del backend tal cual (D4); con error interno, también el número de petición. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const msg = e.tipo === "error_interno" && e.peticion ? `${e.message} (petición ${e.peticion})` : e.message;
    return msg;
  }
  if (e instanceof Aviso) return e.message;
  // Cualquier otro error (p. ej. de Supabase) puede venir en inglés o con nombres internos: nunca se muestra tal cual
  return "Algo salió mal. Inténtalo de nuevo.";
}

/** Un error con un mensaje ya escrito para la persona (en español y claro). */
export class Aviso extends Error {}

/** Los errores por campo (`campos`) como { campo: mensaje }, para marcar cada uno junto a su campo. */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError)) return {};
  return Object.fromEntries(e.campos.map((c) => [c.campo, c.mensaje]));
}
