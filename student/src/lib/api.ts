import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

/**
 * Calls to the Scout backend (FastAPI) with the Supabase session token.
 * Supabase is only used to sign in; everything else goes through the backend.
 */

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL ?? "", process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "", {
  auth: {
    storage: Platform.OS === "web" && typeof window === "undefined" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh the token only while the app is in the foreground (Supabase's recommendation for RN)
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => {
    if (s === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export type FieldError = { campo: string; mensaje: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public tipo: string,
    message: string,
    public campos: FieldError[] = [],
  ) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown; form?: FormData };

export async function api<T = unknown>(path: string, { method = "GET", body, form }: Options = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${BASE}/v1${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError(0, "sin_conexion", "No pudimos conectar con Scout. Revisa tu conexión e inténtalo de nuevo.");
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error;
    throw new ApiError(res.status, e?.tipo ?? "error", e?.mensaje ?? "Algo salió mal. Inténtalo de nuevo.", Array.isArray(e?.campos) ? e.campos : []);
  }
  return json as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const fields = e.campos.map((c) => c.mensaje).filter((m) => m && m !== e.message);
    return [e.message, ...fields].join(" ");
  }
  if (e instanceof Error && e.message) return e.message;
  return "Algo salió mal. Inténtalo de nuevo.";
}
