import { MOCK_RECRUITER } from "@/lib/mock-data";
import { getSession, scopedKey } from "@/lib/legacy-session";

/**
 * Recruiter account settings (Mi cuenta).
 * Kept in localStorage until Supabase is connected (tablas `reclutador` + Supabase Auth).
 */

export type TeamRole = "admin" | "reclutador";
export type TeamMember = { email: string; name?: string; role: TeamRole; pending?: boolean };

export type NotifPrefs = {
  newApplications: boolean;
  superLikes: boolean;
  closingSoon: boolean;
  weeklyDigest: boolean;
};

export type Account = {
  name: string;
  role: string;
  email: string;
  notifs: NotifPrefs;
  team: TeamMember[];
};

const KEY = "scout.r.account";

export const DEFAULT_ACCOUNT: Account = {
  name: MOCK_RECRUITER.name,
  role: MOCK_RECRUITER.role,
  email: MOCK_RECRUITER.email,
  notifs: { newApplications: true, superLikes: true, closingSoon: true, weeklyDigest: false },
  team: [
    { email: MOCK_RECRUITER.email, name: MOCK_RECRUITER.name, role: "admin" },
    { email: "diego@techwave.mx", name: "Diego Lara", role: "reclutador" },
  ],
};

/** Defaults for the current session: the demo recruiter, or (new account) the signup data with an empty team. */
export function accountDefaults(): Account {
  const s = getSession();
  if (s.mode !== "new") return DEFAULT_ACCOUNT;
  const { name, role, email } = s.account;
  return { name, role, email, notifs: DEFAULT_ACCOUNT.notifs, team: [{ email, name, role: "admin" }] };
}

/** Saved settings, else (new account) its defaults, else null (demo defaults). */
export function loadAccount(): Account | null {
  const base = accountDefaults();
  try {
    const raw = localStorage.getItem(scopedKey(KEY));
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Account>) };
  } catch {
    // ignore unavailable / corrupt storage
  }
  return getSession().mode === "new" ? base : null;
}

export function saveAccount(a: Account): boolean {
  try {
    localStorage.setItem(scopedKey(KEY), JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

/** Initials for the header avatar, from the saved name (falls back to the mock). */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || MOCK_RECRUITER.avatarInitials;
}
