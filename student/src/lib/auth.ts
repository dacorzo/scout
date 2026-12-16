import { Platform } from "react-native";

import { showAlert } from "@/lib/alert";
import { errorMessage, supabase } from "@/lib/api";
import { fetchActivity, fetchDocuments, fetchFeed, fetchNotifications, fetchViews, profileFromYo, signOut, whereTo, type Yo } from "@/lib/live";
import { store } from "@/lib/student-store";

/**
 * Address of the student app in a browser (EXPO_PUBLIC_WEB_URL). Links in Supabase's emails
 * (confirm the account, reset the password) always open there, also when asked from the phone.
 * Without it, a browser uses its own address and the phone leaves it to Supabase's Site URL.
 */
export const WEB_URL: string | undefined =
  process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "") || (Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : undefined);

/**
 * In a browser a reload starts the app from zero on whatever screen it was (/discover, /profile…),
 * and the store would fall back to the example account. Routes that sign in on their own are left
 * alone. With a Supabase session saved in the browser, the live account is loaded again first.
 * Returns where to send the student instead, if anywhere. Only for web: the phone always opens on "/".
 */
const OWN_START = ["/", "/login", "/signup", "/register", "/restablecer"];
export async function restoreWebSession(): Promise<"/register" | "/" | null> {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  if (OWN_START.includes(window.location.pathname.replace(/\/$/, "") || "/")) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  try {
    const where = await enterLive();
    return where === "home" ? null : where === "register" ? "/register" : "/";
  } catch (e) {
    // Never show the example account to someone signed in: say what happened and start over
    showAlert("No pudimos cargar tu cuenta", errorMessage(e));
    return "/";
  }
}

/** "¿Olvidaste tu contraseña?": Supabase emails a link that opens /restablecer */
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, WEB_URL ? { redirectTo: `${WEB_URL}/restablecer` } : undefined);
  if (error) throw new Error(authMessage(error.message));
}

/**
 * Real accounts. After Supabase signs someone in, the backend decides where they go:
 *  "home"     → registration finished: the store gets their profile from the backend
 *  "register" → the account exists but registration isn't finished
 */
export async function enterLive(): Promise<"home" | "register" | "signed_out"> {
  const { where, yo } = await whereTo();
  if (where === "home" && yo) await startLiveFrom(yo);
  return where;
}

export async function startLiveFrom(yo: Yo) {
  const profile = profileFromYo(yo);
  profile.documents = [...(await fetchDocuments().catch(() => [])), ...profile.documents]; // files, then links
  store.startLive(profile, yo.foto_url, yo.portada_url);
  await refreshAll({ feed: false });
}

/**
 * Pull to refresh, sign in and coming back to the app: what the student did and what companies
 * did since (invitations, interviews, notifications). `feed: true` also reloads Descubrir.
 * The example account has nothing to load, so it only waits a moment.
 */
export async function refreshAll({ feed = true }: { feed?: boolean } = {}) {
  if (store.get().account !== "live") return new Promise((r) => setTimeout(r, 600));
  const [activity, notifs, jobs, views] = await Promise.all([
    fetchActivity().catch(() => null),
    fetchNotifications().catch(() => null),
    feed ? fetchFeed().catch(() => null) : Promise.resolve(null),
    fetchViews().catch(() => null),
  ]);
  if (activity) store.setActivity(activity);
  if (views) store.setViews(views);
  if (notifs) store.setNotifs(notifs.notifs, notifs.read);
  if (jobs) store.setFeed(jobs);
}

/**
 * After the profile changes, the match of every vacancy can change: Descubrir loads its feed
 * again and saved vacancies / applications come back with their new match.
 */
export async function refreshMatches() {
  store.setFeed(null);
  const activity = await fetchActivity().catch(() => null);
  if (activity) store.setActivity(activity);
}

/** Supabase's error messages in Spanish, for sign in and sign up */
export function authMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("not confirmed")) return "Confirma tu correo antes de entrar: abre el enlace que te enviamos.";
  if (m.includes("invalid login") || m.includes("invalid credentials")) return "Correo o contraseña incorrectos.";
  if (m.includes("registered") || m.includes("exists")) return "Ya existe una cuenta con este correo. Inicia sesión.";
  if (m.includes("rate limit")) return "Enviamos demasiados correos seguidos. Espera unos minutos.";
  if (m.includes("password")) return "Elige una contraseña más segura (mínimo 8 caracteres, combina letras y números).";
  if (m.includes("network") || m.includes("fetch")) return "No pudimos conectar. Revisa tu conexión.";
  return "No pudimos completar esto. Inténtalo de nuevo.";
}

/** "Cerrar sesión" for every kind of account */
export async function logOut() {
  await signOut();
  store.signOut();
}

export { supabase };
