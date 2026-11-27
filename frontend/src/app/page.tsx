"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const FONT = '"Syne", system-ui, sans-serif';
const AFTER_LOGIN = "/recruiter/dashboard";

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

function ScoutMark() {
  return (
    <svg width="30" height="26" viewBox="370 445 1190 1035" aria-hidden="true">
      <g fill="#abeb68">
        <path d="M596 596V523Q596 449 670 449H744Q818 449 818 523V596Z" />
        <path d="M1113 596V523Q1113 449 1187 449H1260Q1334 449 1334 523V596Z" />
        <rect x="891" y="670" width="148" height="370" />
        <path d="M818 670V1404Q818 1476 744 1476H449Q375 1476 375 1404V1270Q375 1155 440 1048Q490 965 497 873L515 735Q525 670 590 670Z" />
        <path d="M1113 670V1404Q1113 1476 1187 1476H1482Q1556 1476 1556 1404V1270Q1556 1155 1491 1048Q1441 965 1434 873L1416 735Q1406 670 1341 670Z" />
      </g>
    </svg>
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
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [terms, setTerms] = useState(false);
  const [heroMissing, setHeroMissing] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Mock auth until Supabase Auth is connected: valid form → straight to the Panel
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && !terms) return;
    router.push(AFTER_LOGIN);
  };

  return (
    <div style={{ height: "100vh", minHeight: 640, display: "flex", background: "#0F2410", fontFamily: FONT, overflow: "hidden" }}>
      <style>{CSS}</style>

      {/* Left panel */}
      <section style={{ flex: "1 1 520px", minWidth: 0, background: "#143417", borderRight: "1px solid rgba(245,245,240,0.08)", borderRadius: "0 24px 24px 0", padding: "48px 56px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ScoutMark />
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", color: "#abeb68" }}>scout</span>
          <span style={{ marginLeft: 6, fontSize: 13, fontWeight: 400, letterSpacing: ".16em", textTransform: "uppercase", color: "rgba(245,245,240,0.7)" }}>para empresas</span>
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20, maxWidth: 560 }}>
          <h1 style={{ margin: 0, fontSize: 56, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 0.95, color: "#f5f5f0" }}>
            Encuentra talento
            <br />
            antes que <span style={{ color: "#abeb68" }}>nadie.</span>
          </h1>
          <p style={{ margin: 0, maxWidth: 440, fontSize: 18, fontWeight: 400, lineHeight: "27px", color: "rgba(245,245,240,0.85)" }}>
            Publica vacantes, recibe estudiantes que ya mostraron interés y responde en días, no semanas.
          </p>

          {heroMissing ? (
            <div aria-hidden style={{ width: "100%", height: 240, borderRadius: 16, marginTop: 8, background: "linear-gradient(180deg, #0b2a0e 0%, #1a4a1e 70%, #3f6b43 100%)" }} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/images/scout-hero.jpg?v=2"
              alt="Tres estudiantes alrededor de una fogata en el bosque de noche"
              onError={() => setHeroMissing(true)}
              style={{ display: "block", width: "100%", height: 240, objectFit: "cover", objectPosition: "center 60%", borderRadius: 16, marginTop: 8 }}
            />
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
            <div style={{ padding: 18, borderRadius: 14, background: "#abeb68", color: "#0d0d0d" }}>
              <span style={{ display: "block", fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>12k</span>
              <span style={{ display: "block", marginTop: 8, fontSize: 13, lineHeight: "17px" }}>estudiantes activos</span>
            </div>
            <div style={{ padding: 18, borderRadius: 14, background: "#1a4a1e" }}>
              <span style={{ display: "block", fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: "#f5f5f0" }}>24</span>
              <span style={{ display: "block", marginTop: 8, fontSize: 13, fontWeight: 400, lineHeight: "17px", color: "rgba(245,245,240,0.75)" }}>universidades</span>
            </div>
            <div style={{ padding: 18, borderRadius: 14, background: "#1a4a1e" }}>
              <span style={{ display: "block", fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: "#f5f5f0" }}>7 días</span>
              <span style={{ display: "block", marginTop: 8, fontSize: 13, fontWeight: 400, lineHeight: "17px", color: "rgba(245,245,240,0.75)" }}>para tu primera contratación</span>
            </div>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.7)" }}>
          ¿Eres estudiante?{" "}
          <a href="#" className="lg-link" style={{ fontWeight: 600 }}>
            Descarga la app
          </a>
        </p>
      </section>

      {/* Right panel */}
      <section style={{ flex: "1 1 440px", minWidth: 0, background: "#0F2410", padding: "48px 32px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", overflowY: "auto" }}>
        <div className="lg-rise" style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 24 }}>
          <div role="tablist" aria-label="Acceso" style={{ display: "flex", gap: 28, borderBottom: "1px solid rgba(245,245,240,0.10)" }}>
            {(["login", "signup"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                className="lg-tab"
                aria-selected={mode === id}
                onClick={() => setMode(id)}
                style={{ height: 44, padding: 0, border: "none", borderBottom: `2px solid ${mode === id ? "#abeb68" : "transparent"}`, marginBottom: -1, boxSizing: "border-box", background: "transparent", color: mode === id ? "#f5f5f0" : "rgba(245,245,240,0.5)", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", transition: "color .15s, border-color .15s" }}
              >
                {id === "login" ? "Iniciar sesión" : "Crear cuenta"}
              </button>
            ))}
          </div>

          {mode === "login" ? (
            <form key="login" className="lg-rise" onSubmit={submit} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", color: "#f5f5f0" }}>Bienvenido de vuelta</h2>
                <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 400, color: "rgba(245,245,240,0.65)" }}>Entra para ver a tus candidatos.</p>
              </div>
              <Field label="Correo corporativo" id="l-email" type="email" placeholder="nombre@empresa.com" autoComplete="email" />
              <Field label="Contraseña" id="l-pw" type="password" autoComplete="current-password" />
              <button
                type="button"
                className="lg-link"
                onClick={() => setResetSent(true)}
                style={{ alignSelf: "flex-end", marginTop: -6, border: 0, background: "transparent", padding: 0, fontFamily: FONT, fontSize: 13, fontWeight: 400, cursor: "pointer" }}
              >
                ¿Olvidaste tu contraseña?
              </button>
              {resetSent && (
                <p role="status" className="lg-rise" style={{ margin: "-6px 0 0", padding: "10px 12px", borderRadius: 10, background: "rgba(171,235,104,0.1)", fontSize: 13, lineHeight: 1.45, color: "#d4ddd4" }}>
                  Si tu correo está registrado, te enviaremos un enlace para restablecer tu contraseña.
                </p>
              )}
              <button type="submit" className="lg-primary" style={primaryBtn(true)}>
                Iniciar sesión
              </button>
            </form>
          ) : (
            <form key="signup" className="lg-rise" onSubmit={submit} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", color: "#f5f5f0" }}>Crea la cuenta de tu empresa</h2>
                <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 400, color: "rgba(245,245,240,0.65)" }}>Verificamos cada empresa antes de publicar.</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                <Field label="Tu nombre" id="s-name" autoComplete="name" />
                <Field label="Puesto" id="s-role" placeholder="Ej. Talent Lead" autoComplete="organization-title" />
              </div>
              <Field label="Empresa" id="s-co" autoComplete="organization" />
              <Field label="Correo corporativo" id="s-email" type="email" placeholder="nombre@empresa.com" autoComplete="email" />
              <Field label="Contraseña" id="s-pw" type="password" placeholder="Mínimo 8 caracteres" autoComplete="new-password" minLength={8} />
              <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, lineHeight: "19px", color: "rgba(245,245,240,0.8)", cursor: "pointer" }}>
                <input type="checkbox" className="scout-chk" checked={terms} onChange={() => setTerms((t) => !t)} />
                <span>
                  Acepto los{" "}
                  <a href="#" className="lg-link">
                    Términos para empresas
                  </a>{" "}
                  y el{" "}
                  <a href="#" className="lg-link">
                    Aviso de privacidad
                  </a>
                  .
                </span>
              </label>
              <button type="submit" className="lg-primary" disabled={!terms} style={primaryBtn(terms)}>
                Crear cuenta
              </button>
            </form>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ flex: 1, height: 1, background: "rgba(245,245,240,0.15)" }} />
            <span style={{ fontSize: 12, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>o continúa con</span>
            <span style={{ flex: 1, height: 1, background: "rgba(245,245,240,0.15)" }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            {["Google", "Microsoft"].map((p) => (
              <button
                key={p}
                type="button"
                className="lg-sso"
                onClick={() => router.push(AFTER_LOGIN)}
                style={{ height: 48, border: "1.5px solid rgba(245,245,240,0.4)", borderRadius: 12, background: "transparent", color: "#f5f5f0", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", transition: "background .15s" }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
