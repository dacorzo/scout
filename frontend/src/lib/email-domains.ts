/**
 * Personal / free email providers. A company can only be auto-verified when the
 * recruiter's email domain matches the company website, and these domains never
 * count, so nobody can sign up with ana@outlook.com + website "outlook.com" and
 * get the verified badge.
 *
 * This is the client-side check for UX only. The backend must repeat it when it
 * sets empresa.verificada (after the email is confirmed); never trust the client.
 */

// Provider names matched on the first label, so every country TLD is covered
// (hotmail.com, hotmail.es, hotmail.com.mx, yahoo.co.uk…)
const FREE_PROVIDERS = new Set([
  "gmail", "googlemail",
  "outlook", "hotmail", "live", "msn", "passport",
  "yahoo", "ymail", "rocketmail",
  "icloud", "me", "mac",
  "aol", "aim",
  "proton", "protonmail", "pm",
  "gmx", "web", "mail", "email", "inbox",
  "zoho", "zohomail",
  "yandex", "ya",
  "tutanota", "tuta", "tutamail",
  "hey", "fastmail",
  "prodigy", "infinitum", // Telmex (MX)
]);

// "com", "es", "com.mx", "co.uk": a short public suffix, not a company subdomain
const SUFFIX_RE = /^[a-z]{2,3}(\.[a-z]{2})?$/;

export function isFreeEmailDomain(domain: string): boolean {
  const d = domain.trim().toLowerCase().replace(/\.$/, "");
  const dot = d.indexOf(".");
  if (dot < 0) return false;
  return FREE_PROVIDERS.has(d.slice(0, dot)) && SUFFIX_RE.test(d.slice(dot + 1));
}

/** Bare host from what people type as a website: "https://www.Empresa.mx/empleos" → "empresa.mx" */
export function websiteDomain(web: string): string {
  return web.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0];
}

/** Requires a TLD of 2+ letters: rejects "ana@empresa" and "ana@empresa.c". */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
