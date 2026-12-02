import { useMemo, useSyncExternalStore } from "react";
import type { Vacancy } from "@/lib/mock-data";

/**
 * Which account the recruiter side is showing, until Supabase Auth is connected:
 *  - "demo": the TechWave mock data (logging in from "/" lands here)
 *  - "new":  an account just created in /signup: starts empty and uses what they entered
 *
 * Every screen reads this through useSession() instead of importing mock data directly,
 * so a new account never sees TechWave's vacancies, candidates or metrics.
 */

export type Verification = "email" | "manual";

export type NewAccount = {
  name: string;
  role: string;
  email: string;
  company: string;
  industry: string;
  size: string;
  city: string;
  web: string;
  careers: string[];
  values: string[];
  about: string;
  verification: Verification;
  /** Why it goes to manual review (null when the domain matched) */
  reason: "personal" | "domain" | null;
  createdAt: string;
};

export type Session =
  | { mode: "demo" }
  | { mode: "new"; account: NewAccount; vacancies: Vacancy[] };

const SESSION_KEY = "scout.r.session";
const VACANCIES_KEY = "scout.r.session.vacancies";
const EVENT = "scout:session";

/** Storage keys that belong to the new account, so demo edits and new-account edits never mix */
export const scopedKey = (key: string) => (readRaw(SESSION_KEY) ? `${key}.new` : key);

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage unavailable — the session only lasts for this page
  }
  window.dispatchEvent(new Event(EVENT));
}

function parse(raw: string | null, vacanciesRaw: string | null): Session {
  if (!raw) return { mode: "demo" };
  try {
    const account = JSON.parse(raw) as NewAccount;
    const vacancies = vacanciesRaw ? (JSON.parse(vacanciesRaw) as Vacancy[]) : [];
    return { mode: "new", account, vacancies };
  } catch {
    return { mode: "demo" };
  }
}

/** Read the session outside React (event handlers, storage helpers). */
export function getSession(): Session {
  return parse(readRaw(SESSION_KEY), readRaw(VACANCIES_KEY));
}

/** Called by /signup when the account is created. Clears anything left from a previous new account. */
export function startNewSession(account: Omit<NewAccount, "createdAt">) {
  for (const k of ["scout.r.company-profile.new", "scout.r.account.new", VACANCIES_KEY]) write(k, null);
  write(SESSION_KEY, JSON.stringify({ ...account, createdAt: new Date().toISOString().slice(0, 10) }));
}

/** Called on login / logout: back to the demo account. */
export function endSession() {
  write(SESSION_KEY, null);
  write(VACANCIES_KEY, null);
}

/** A vacancy published from the new account (Publicar vacante). Returns its id. */
export function addSessionVacancy(v: Pick<Vacancy, "title" | "area" | "closingDate">): string {
  const s = getSession();
  if (s.mode !== "new") return "";
  const id = `n${Date.now().toString(36)}`;
  const vacancy: Vacancy = {
    id,
    title: v.title || "Vacante sin título",
    area: v.area,
    companyId: "new",
    status: "active",
    applicants: 0,
    newApplicants: 0,
    createdAt: new Date().toISOString().slice(0, 10),
    closingDate: v.closingDate,
  };
  write(VACANCIES_KEY, JSON.stringify([...s.vacancies, vacancy]));
  return id;
}

// ─── React ───────────────────────────────────────────────────────────────────
const SSR = "\u0000ssr";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
const snapshot = () => `${readRaw(SESSION_KEY) ?? ""}\u0001${readRaw(VACANCIES_KEY) ?? ""}`;

/**
 * The current session, or null while it's unknown (server render and hydration).
 * Screens render a blank sheet for null, so a new account never flashes TechWave's data.
 * On client-side navigation it's known on the first render, so transitions measure correctly.
 */
export function useSession(): Session | null {
  const raw = useSyncExternalStore(subscribe, snapshot, () => SSR);
  return useMemo(() => {
    if (raw === SSR) return null;
    const [s, v] = raw.split("\u0001");
    return parse(s || null, v || null);
  }, [raw]);
}
