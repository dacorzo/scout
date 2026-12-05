import "client-only";
import { useSyncExternalStore } from "react";
import { api, ApiError, supabase } from "@/lib/api";
import type { Empresa, Yo } from "@/lib/types";

/**
 * La sesión del reclutador, de verdad: la de Supabase más lo que contesta el backend.
 * No hay cuenta de ejemplo (D1): sin sesión, cada pantalla manda a iniciar sesión (D2).
 *
 *  loading     → todavía no se sabe (render del servidor e hidratación)
 *  signed_out  → no hay sesión de Supabase
 *  incomplete  → hay cuenta, pero falta el registro de empresa (GET /yo da 409)
 *  culture     → registró la empresa pero no hizo el paso 3 «Cómo es tu empresa»
 *  forbidden   → la cuenta no es de reclutador (p. ej. un estudiante)
 *  error       → no se pudo hablar con el backend
 *  ready       → todo cargado
 */
export type Usuario = { email: string; emailConfirmed: boolean; provider: string };

export type SessionState =
  | { status: "loading" }
  | { status: "signed_out" }
  | { status: "incomplete"; user: Usuario }
  | { status: "culture"; user: Usuario; yo: Yo; empresa: Empresa }
  | { status: "forbidden"; message: string }
  | { status: "error"; message: string }
  | { status: "ready"; user: Usuario; yo: Yo; empresa: Empresa };

const LOADING: SessionState = { status: "loading" };
let state: SessionState = LOADING;
let pending: Promise<SessionState> | null = null;
const listeners = new Set<() => void>();

function set(next: SessionState) {
  state = next;
  listeners.forEach((l) => l());
}

/** Paso 3 sin hacer: un administrador cuya empresa no tiene carreras, valores ni «cómo es trabajar». */
export const cultureMissing = (yo: Yo, e: Empresa) =>
  yo.papel === "administrador" && e.carreras.length === 0 && e.valores.length === 0 && !e.como_es_trabajar;

async function fetchState(): Promise<SessionState> {
  const { data } = await supabase().auth.getSession();
  const s = data.session;
  if (!s) return { status: "signed_out" };
  const user: Usuario = {
    email: s.user.email ?? "",
    emailConfirmed: !!s.user.email_confirmed_at,
    provider: String(s.user.app_metadata?.provider ?? "email"),
  };
  try {
    const yo = await api<Yo>("/reclutador/yo");
    const empresa = await api<Empresa>("/reclutador/empresa");
    return cultureMissing(yo, empresa) ? { status: "culture", user, yo, empresa } : { status: "ready", user, yo, empresa };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409 && e.tipo === "registro_incompleto") return { status: "incomplete", user };
      if (e.status === 401) return { status: "signed_out" };
      if (e.status === 403) return { status: "forbidden", message: e.message };
    }
    return { status: "error", message: e instanceof Error ? e.message : "No pudimos cargar tu cuenta." };
  }
}

/** Carga (o vuelve a cargar) la sesión. Si ya hay una carga en curso, la reusa. */
export function loadSession(): Promise<SessionState> {
  if (!pending) {
    pending = fetchState()
      .then((s) => {
        set(s);
        return s;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export function getSessionState() {
  return state;
}

/** Después de un PATCH: actualizar lo que se muestra sin volver a pedir todo. */
export function setEmpresa(empresa: Empresa) {
  if (state.status === "ready" || state.status === "culture") set({ ...state, empresa });
}
export function setYo(yo: Yo) {
  if (state.status === "ready" || state.status === "culture") set({ ...state, yo });
}

export async function signOut() {
  await supabase().auth.signOut().catch(() => null);
  set({ status: "signed_out" });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state, () => LOADING);
}

/** La sesión lista, para las pantallas internas (el layout ya garantiza que exista). */
export function useReady() {
  const s = useSession();
  return s.status === "ready" ? s : null;
}
