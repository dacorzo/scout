import { DEFAULT_COMPANY_PROFILE, type CompanyProfile } from "@/lib/company-defaults";
import { getSession, scopedKey, type NewAccount } from "@/lib/legacy-session";

/**
 * Editable company profile ("Perfil de empresa"). Name, verification and metrics are
 * not part of it on purpose — those aren't editable by the recruiter.
 * Kept in localStorage until Supabase is connected (tabla `empresa`).
 */

export { COMPANY_SIZES, DEFAULT_COMPANY_PROFILE, type CompanyProfile } from "@/lib/company-defaults";

const KEY = "scout.r.company-profile";

/** Starting profile for an account created in /signup: what they entered, nothing invented. */
export function profileFromSignup(a: NewAccount): CompanyProfile {
  return {
    about: a.about,
    culture: "",
    cultureTags: a.values,
    careers: a.careers,
    website: a.web,
    industry: a.industry,
    size: a.size,
    city: a.city,
    founded: "",
    linkedin: "",
    instagram: "",
    email: a.email,
    logo: a.logo ?? "",
    cover: a.cover ?? "",
  };
}

/** The profile to show: saved edits, else (new account) the signup data, else null (demo defaults). */
export function loadCompanyProfile(): CompanyProfile | null {
  const session = getSession();
  const base = session.mode === "new" ? profileFromSignup(session.account) : DEFAULT_COMPANY_PROFILE;
  try {
    const raw = localStorage.getItem(scopedKey(KEY));
    if (raw) {
      const saved = JSON.parse(raw) as Partial<CompanyProfile>;
      // An image saved empty here shouldn't hide the one stored in the backend
      return { ...base, ...saved, logo: saved.logo || base.logo, cover: saved.cover || base.cover };
    }
  } catch {
    // ignore unavailable / corrupt storage
  }
  return session.mode === "new" ? base : null;
}

/** True once the recruiter has saved the profile at least once (Panel checklist). */
export function hasSavedCompanyProfile(): boolean {
  try {
    return !!localStorage.getItem(scopedKey(KEY));
  } catch {
    return false;
  }
}

/** Returns false if the browser refused to store it (e.g. images too large for localStorage). */
export function saveCompanyProfile(p: CompanyProfile): boolean {
  try {
    localStorage.setItem(scopedKey(KEY), JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

// ─── Validation ──────────────────────────────────────────────────────────────
export type ProfileErrors = Partial<Record<keyof CompanyProfile, string>>;

export function validateProfile(p: CompanyProfile): ProfileErrors {
  const e: ProfileErrors = {};
  if (!p.about.trim()) e.about = "Cuéntales a los estudiantes qué hace tu empresa.";
  if (!p.culture.trim()) e.culture = "Describe brevemente cómo es trabajar con ustedes.";
  if (!p.city.trim()) e.city = "Escribe la ciudad.";
  if (!p.industry.trim()) e.industry = "Escribe la industria.";
  if (p.website.trim() && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(p.website.trim())) e.website = "Escribe un sitio válido, ej. techwave.mx";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) e.email = "Escribe un correo válido.";
  const year = Number(p.founded);
  if (p.founded.trim() && (!/^\d{4}$/.test(p.founded.trim()) || year < 1800 || year > new Date().getFullYear())) e.founded = "Escribe un año válido.";
  return e;
}
