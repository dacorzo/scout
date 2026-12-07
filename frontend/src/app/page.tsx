"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScoutMark } from "@/components/scout-mark";
import { api, errorMessage, supabase } from "@/lib/api";
import { loadSession, signOut, type SessionState } from "@/lib/session";

const FONT = '"Syne", system-ui, sans-serif';
const AFTER_LOGIN = "/recruiter/dashboard";

/** Proveedores activados en Supabase (D5): sólo esos muestran su botón. Ej. "google,azure". */
const PROVEEDORES = (process.env.NEXT_PUBLIC_PROVEEDORES ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is "google" | "azure" => p === "google" || p === "azure");
const NOMBRE_PROVEEDOR = { google: "Google", azure: "Microsoft" } as const;

/** A dónde ir después de entrar: la pantalla que pedía (sólo del reclutador) o el Panel. */
function destino(): string {
  const s = new URLSearchParams(window.location.search).get("siguiente") ?? "";
  return s.startsWith("/recruiter/") && !s.startsWith("//") ? s : AFTER_LOGIN;
}

/** A dónde mandar según la sesión cargada; null si hay que quedarse aquí. */
/** Una cuenta que no es de reclutador puede ser del equipo de Scout: ésa va a /admin */
const esAdmin = () => api("/admin/yo").then(() => true, () => false);

function ruta(s: SessionState): string | null {
  if (s.status === "ready") return destino();
  if (s.status === "incomplete" || s.status === "culture") return "/signup";
  return null;
}

function Field({ label, id, type = "text", placeholder = "", autoComplete, minLength }: { label: string; id: string; type?: string; placeholder?: string; autoComplete?: string; minLength?: number }) {
  return (
    <div>
      <label htmlFor={id} style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.75)" }}>
        {label}
      </label>
      <input id={id} name={id} type={type} placeholder={placeholder} autoComplete={autoComplete} minLength={minLength} required className="lg-in" />
    </div>
  );
}

const CSS = `
@keyframes rise { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
.lg-rise { animation: rise .45s cubic-bezier(.16,1,.3,1) backwards; }
.lg-in { box-sizing: border-box; width: 100%; height: 48px; padding: 0 14px; border-radius: 12px; border: 1.5px solid #3f6b43; background: #0b2a0e; color: #f5f5f0; font-family: ${FONT}; font-size: 15px; outline: none; transition: border-color .15s; }
.lg-in::placeholder { color: rgba(245,245,240,0.35); }
.lg-in:focus { border-color: #abeb68; }
.lg-link { color: #abeb68; text-decoration: none; }
.lg-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.lg-primary { transition: background .15s, transform .15s; }
.lg-primary:hover:not(:disabled) { background: #bff27f !important; }
.lg-sso:hover { background: rgba(245,245,240,0.08) !important; }
.lg-tab:focus-visible, .lg-sso:focus-visible, .lg-primary:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .lg-rise { animation: none; } }
/* Celular (falla 17): una sola columna, el formulario primero */
@media (max-width: 860px) {
  .lg-root { flex-direction: column-reverse !important; height: auto !important; min-height: 100vh !important; overflow: visible !important; }
  .lg-left { flex: none !important; border-radius: 24px 24px 0 0 !important; border-right: 0 !important; padding: 28px 16px 32px !important; gap: 20px !important; }
  .lg-right { flex: none !important; padding: 32px 16px 40px !important; overflow: visible !important; }
  .lg-hero { display: none !important; }
  .lg-h1 { font-size: 36px !important; }
  .lg-points { grid-template-columns: minmax(0, 1fr) !important; }
}
`;

const primaryBtn = (enabled: boolean) => ({
  height: 52,
  border: "none",
  borderRadius: 14,
  background: enabled ? "#abeb68" : "#2c4a2f",
  color: enabled ? "#0d0d0d" : "#7f977f",
  fontFamily: FONT,
  fontSize: 16,
  fontWeight: 700,
  cursor: enabled ? "pointer" : "not-allowed",
  transition: "background .2s, color .2s",
});

export default function AccessPage() {
  const router = useRouter();
  const [heroMissing, setHeroMissing] = useState(false);
  const [resetSent, setResetSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);

  // Con la sesión abierta, esta pantalla lleva directo al Panel (falla 32) o al registro sin terminar.
  // Si llega aquí el enlace de «olvidé mi contraseña» (Supabase regresa a la dirección principal
  // cuando /restablecer no está en su lista), se manda a escribir la contraseña nueva.
  useEffect(() => {
    let alive = true;
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        alive = false;
        router.replace("/restablecer");
      }
    });
    if (/type=recovery/.test(window.location.hash)) {
      router.replace(`/restablecer${window.location.hash}`);
      return () => sub.subscription.unsubscribe();
    }
    loadSession().then((s) => {
      if (!alive) return;
      const r = ruta(s);
      if (r) router.replace(r);
      else if (s.status === "forbidden") {
        esAdmin().then((admin) => {
          if (!alive) return;
          if (admin) router.replace("/admin");
          else {
            setError(s.message);
            setChecking(false);
          }
        });
      } else setChecking(false);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  // «¿Olvidaste tu contraseña?» (D7): Supabase manda el enlace, que abre /restablecer
  const forgot = async () => {
    setError(null);
    setResetSent(null);
    const email = String(new FormData(formRef.current ?? undefined).get("l-email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Escribe tu correo arriba y vuelve a presionar «¿Olvidaste tu contraseña?».");
      return;
    }
    setBusy(true);
    const { error: e } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/restablecer` });
    setBusy(false);
    if (e) {
      const m = e.message.toLowerCase();
      setError(m.includes("rate") || e.status === 429 ? "Enviamos demasiados correos seguidos. Espera unos minutos e inténtalo de nuevo." : "No pudimos enviar el enlace. Inténtalo de nuevo en unos minutos.");
      return;
    }
    setResetSent(email);
  };

  // Real sign-in with Supabase, then the backend says where to go:
  // registration not finished → /signup (it resumes at "Tu empresa"); otherwise → the Panel
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("l-email") ?? "").trim();
    const password = String(form.get("l-pw") ?? "");
    setBusy(true);
    setError(null);
    try {
      const { error: authError } = await supabase().auth.signInWithPassword({ email, password });
      if (authError) {
        const msg = authError.message.toLowerCase();
        setError(
          msg.includes("not confirmed")
            ? "Confirma tu correo antes de entrar: abre el enlace que te enviamos."
            : msg.includes("invalid")
              ? "Correo o contraseña incorrectos."
              : "No pudimos iniciar sesión. Inténtalo de nuevo.",
        );
        return;
      }
      const s = await loadSession();
      const r = ruta(s);
      if (r) router.push(r);
      else if (s.status === "forbidden") {
        if (await esAdmin()) {
          router.push("/admin");
          return;
        }
        // Una cuenta de estudiante: el mensaje del backend y fuera
        setError(s.message);
        await signOut();
      } else setError(s.status === "error" ? s.message : "No pudimos iniciar sesión. Inténtalo de nuevo.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Google / Microsoft por Supabase: sólo aparecen si están en NEXT_PUBLIC_PROVEEDORES (D5)
  const sso = async (provider: "google" | "azure") => {
    setError(null);
    const { error: authError } = await supabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/signup`, scopes: provider === "azure" ? "email" : undefined },
    });
    if (authError) setError(`${NOMBRE_PROVEEDOR[provider]} todavía no está disponible. Entra con tu correo.`);
  };

  if (checking) return <div aria-busy="true" style={{ minHeight: "100vh", background: "#0F2410" }} />;

  return (
    <div className="lg-root" style={{ height: "100vh", minHeight: 640, display: "flex", background: "#0F2410", fontFamily: FONT, overflow: "hidden" }}>
      <style>{CSS}</style>

      {/* Left panel */}
      <section className="lg-left" style={{ flex: "1 1 520px", minWidth: 0, background: "#143417", borderRight: "1px solid rgba(245,245,240,0.08)", borderRadius: "0 24px 24px 0", padding: "48px 56px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ScoutMark />
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", color: "#abeb68" }}>scout</span>
          <span style={{ marginLeft: 6, fontSize: 13, fontWeight: 400, letterSpacing: ".16em", textTransform: "uppercase", color: "rgba(245,245,240,0.7)" }}>para empresas</span>
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20, maxWidth: 560 }}>
          <h1 className="lg-h1" style={{ margin: 0, fontSize: 56, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 0.95, color: "#f5f5f0" }}>
            Encuentra talento
            <br />
            antes que <span style={{ color: "#abeb68" }}>nadie.</span>
          </h1>
          <p style={{ margin: 0, maxWidth: 440, fontSize: 18, fontWeight: 400, lineHeight: "27px", color: "rgba(245,245,240,0.85)" }}>
            Publica vacantes, recibe estudiantes que ya mostraron interés y responde en días, no semanas.
          </p>

          {heroMissing ? (
            <div aria-hidden className="lg-hero" style={{ width: "100%", height: 240, borderRadius: 16, marginTop: 8, background: "linear-gradient(180deg, #0b2a0e 0%, #1a4a1e 70%, #3f6b43 100%)" }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/images/scout-hero.jpg?v=2"
              alt="Tres estudiantes alrededor de una fogata en el bosque de noche"
              onError={() => setHeroMissing(true)}
              className="lg-hero"
              style={{ display: "block", width: "100%", height: 240, objectFit: "cover", objectPosition: "center 60%", borderRadius: 16, marginTop: 8 }}
            />
          )}

          <ul className="lg-points" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
            {["Estudiantes que ya mostraron interés en tu vacante", "Match por habilidades, carrera y modalidad", "Todo el proceso en un solo tablero"].map((t, i) => (
              <li key={t} style={{ padding: 18, borderRadius: 14, background: i === 0 ? "#abeb68" : "#1a4a1e", color: i === 0 ? "#0d0d0d" : "rgba(245,245,240,0.85)", fontSize: 14, fontWeight: 600, lineHeight: "19px" }}>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <p style={{ margin: 0, fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.7)" }}>
          ¿Eres estudiante?{" "}
          <Link href="/estudiantes" className="lg-link" style={{ fontWeight: 600 }}>
            Conoce la app
          </Link>
        </p>
      </section>

      {/* Right panel */}
      <section className="lg-right" style={{ flex: "1 1 440px", minWidth: 0, background: "#0F2410", padding: "48px 32px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", overflowY: "auto" }}>
        <div className="lg-rise" style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 24 }}>
          <div role="tablist" aria-label="Acceso" style={{ display: "flex", gap: 28, borderBottom: "1px solid rgba(245,245,240,0.10)" }}>
            {(["login", "signup"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                className="lg-tab"
                aria-selected={id === "login"}
                onClick={() => id === "signup" && router.push("/signup")}
                style={{ height: 44, padding: 0, border: "none", borderBottom: `2px solid ${id === "login" ? "#abeb68" : "transparent"}`, marginBottom: -1, boxSizing: "border-box", background: "transparent", color: id === "login" ? "#f5f5f0" : "rgba(245,245,240,0.5)", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", transition: "color .15s, border-color .15s" }}
              >
                {id === "login" ? "Iniciar sesión" : "Crear cuenta"}
              </button>
            ))}
          </div>

            <form key="login" ref={formRef} className="lg-rise" onSubmit={submit} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", color: "#f5f5f0" }}>Bienvenido de vuelta</h2>
                <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 400, color: "rgba(245,245,240,0.65)" }}>Entra para ver a tus candidatos.</p>
              </div>
              <Field label="Correo corporativo" id="l-email" type="email" placeholder="nombre@empresa.com" autoComplete="email" />
              <Field label="Contraseña" id="l-pw" type="password" autoComplete="current-password" />
              <button
                type="button"
                className="lg-link"
                onClick={forgot}
                disabled={busy}
                style={{ alignSelf: "flex-end", marginTop: -6, border: 0, background: "transparent", padding: 0, fontFamily: FONT, fontSize: 13, fontWeight: 400, cursor: "pointer" }}
              >
                ¿Olvidaste tu contraseña?
              </button>
              {resetSent && (
                <p role="status" className="lg-rise" style={{ margin: "-6px 0 0", padding: "10px 12px", borderRadius: 10, background: "rgba(171,235,104,0.1)", fontSize: 13, lineHeight: 1.45, color: "#d4ddd4" }}>
                  Si <strong style={{ overflowWrap: "anywhere" }}>{resetSent}</strong> tiene una cuenta, te enviamos un enlace para escribir una contraseña nueva. Revisa tu correo (y la carpeta de spam).
                </p>
              )}
              {error && (
                <p role="alert" style={{ margin: "-4px 0 0", padding: "10px 12px", borderRadius: 10, background: "rgba(255,155,133,0.12)", fontSize: 13, lineHeight: 1.45, color: "#ffb4a3" }}>
                  {error}
                </p>
              )}
              <button type="submit" className="lg-primary" disabled={busy} style={primaryBtn(!busy)}>
                {busy ? "Entrando…" : "Iniciar sesión"}
              </button>
            </form>

          {PROVEEDORES.length > 0 && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ flex: 1, height: 1, background: "rgba(245,245,240,0.15)" }} />
                <span style={{ fontSize: 12, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>o continúa con</span>
                <span style={{ flex: 1, height: 1, background: "rgba(245,245,240,0.15)" }} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${PROVEEDORES.length}, minmax(0, 1fr))`, gap: 10 }}>
                {PROVEEDORES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="lg-sso"
                    onClick={() => sso(p)}
                    style={{ height: 48, border: "1.5px solid rgba(245,245,240,0.4)", borderRadius: 12, background: "transparent", color: "#f5f5f0", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", transition: "background .15s" }}
                  >
                    {NOMBRE_PROVEEDOR[p]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
