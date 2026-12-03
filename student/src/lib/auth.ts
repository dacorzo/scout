import { supabase } from "@/lib/api";
import { fetchActivity, fetchDocuments, profileFromYo, signOut, whereTo, type Yo } from "@/lib/live";
import { store } from "@/lib/student-store";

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
  profile.documents = await fetchDocuments().catch(() => []);
  store.startLive(profile, yo.foto_url);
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
