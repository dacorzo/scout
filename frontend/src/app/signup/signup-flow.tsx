"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ScoutMark } from "@/components/scout-mark";
import { EMAIL_RE, isFreeEmailDomain, websiteDomain } from "@/lib/email-domains";
import { COMPANY_SIZES } from "@/lib/company-profile";
import { startNewSession } from "@/lib/session";

type Step = 1 | 2 | 3 | 4;

const LOGIN = "/";
const AFTER_SIGNUP = "/recruiter/dashboard";

const ABOUT_MAX = 500;
const MAX_VALUES = 3;

const INDUSTRIES = ["Tecnología", "Finanzas", "Consultoría", "Retail", "Manufactura", "Otro"];
const SIZES = COMPANY_SIZES; // same list as Perfil de empresa, so the value carries over
const CAREERS = ["Economía", "Actuaría", "Ciencia de Datos", "Ingeniería Industrial", "Administración", "Finanzas", "Contabilidad", "Mercadotecnia", "Derecho"];
const VALUES = ["Aprendizaje continuo", "Transparencia", "Impacto social", "Innovación", "Diversidad", "Colaboración", "Excelencia", "Autonomía"];

const STEP_TITLES: Record<Exclude<Step, 4>, { title: string; sub: string }> = {
  1: { title: "Tu cuenta", sub: "Con estos datos entrarás a Scout." },
  2: { title: "Tu empresa", sub: "Así te verán los estudiantes." },
  3: { title: "Cómo es tu empresa", sub: "Usamos esto para mostrarte a los candidatos con mejor match." },
};

const CSS = `
@keyframes stepIn { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: none } }
.su-step { animation: stepIn .4s cubic-bezier(.16,1,.3,1) both; }
.su-in { transition: border-color .15s; }
.su-in::placeholder { color: rgba(245,245,240,0.35); }
.su-in:focus { border-color: #abeb68 !important; }
.su-in[aria-invalid="true"] { border-color: #ff9b85 !important; }
.su-in option { background: #1a4a1e; color: #f5f5f0; }
.su-back:hover { background: rgba(26,74,30,0.95) !important; }
.su-back:focus-visible, .su-cta:focus-visible, .su-pw:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; }
.su-cta:not(:disabled):hover { background: #bff27f !important; }
.su-file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.su-file:focus-visible + label { outline: 2px solid #abeb68; outline-offset: 3px; }
.su-opt { transition: background .15s, border-color .15s, opacity .15s; }
.su-opt:has(input:focus-visible) { outline: 2px solid #abeb68; outline-offset: 2px; }
.su-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 860px) {
  .su-aside { display: none !important; }
  .su-main { border-radius: 0 !important; padding: 88px 16px 48px !important; }
}
@media (prefers-reduced-motion: reduce) { .su-step { animation: none; } }
`;

const fieldStyle: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  height: 48,
  padding: "0 14px",
  border: "1.5px solid transparent",
  borderRadius: 10,
  background: "#1a4a1e",
  color: "#f5f5f0",
  fontFamily: "inherit",
  fontSize: 14,
  outline: "none",
};

const labelStyle: CSSProperties = { display: "block", marginBottom: 6, fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.75)" };
const groupLabelStyle: CSSProperties = { margin: "0 0 10px", padding: 0, fontSize: 12, fontWeight: 400, letterSpacing: ".14em", textTransform: "uppercase", color: "rgba(245,245,240,0.6)" };

function Field({ label, id, error, hint, children, ...input }: { label: string; id: string; error?: string | null; hint?: ReactNode; children?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      <div style={{ position: "relative" }}>
        <input id={id} name={id} className="su-in" aria-invalid={!!error} aria-describedby={describedBy} style={{ ...fieldStyle, paddingRight: children ? 76 : 14 }} {...input} />
        {children}
      </div>
      {error ? (
        <p id={`${id}-err`} style={{ margin: "6px 0 0", fontSize: 12, color: "#ff9b85" }}>{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} style={{ margin: "6px 0 0", fontSize: 12, lineHeight: 1.45, color: "rgba(245,245,240,0.55)" }}>{hint}</p>
      ) : null}
    </div>
  );
}

function Select({ label, id, value, options, onChange }: { label: string; id: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      <select id={id} className="su-in" value={value} onChange={(e) => onChange(e.target.value)} style={{ ...fieldStyle, color: value ? "#f5f5f0" : "rgba(245,245,240,0.45)", cursor: "pointer" }}>
        <option value="" disabled>Selecciona</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function Option({ label, checked, blocked, onChange }: { label: string; checked: boolean; blocked?: boolean; onChange: () => void }) {
  return (
    <label
      className="su-opt"
      style={{
        display: "flex", alignItems: "center", gap: 10, minHeight: 40, padding: "8px 10px", boxSizing: "border-box",
        borderLeft: `2px solid ${checked ? "#abeb68" : "transparent"}`, borderRadius: "0 8px 8px 0",
        background: checked ? "rgba(171,235,104,0.06)" : "transparent",
        opacity: blocked ? 0.45 : 1, cursor: blocked ? "not-allowed" : "pointer",
        fontSize: 14, color: "#f5f5f0",
      }}
    >
      <input type="checkbox" className="scout-chk" checked={checked} disabled={blocked} onChange={onChange} />
      {label}
    </label>
  );
}

/** Text input under "Otra"/"Otro": Enter adds the typed option. */
function ExtraInput({ id, label, placeholder, value, disabled, onChange, onAdd }: { id: string; label: string; placeholder: string; value: string; disabled?: boolean; onChange: (v: string) => void; onAdd: () => void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // don't submit the step
    onAdd();
  };
  return (
    <div style={{ marginTop: 10 }}>
      <label htmlFor={id} className="su-sr">{label}</label>
      <input id={id} className="su-in" autoFocus value={value} disabled={disabled} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} style={{ ...fieldStyle, opacity: disabled ? 0.45 : 1 }} />
    </div>
  );
}

export function SignupFlow() {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const [step, setStep] = useState<Step>(1);
  const [showPw, setShowPw] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [d, setD] = useState({
    name: "", role: "", email: "", pw: "", terms: false,
    company: "", industry: "", size: "", city: "", web: "", logo: "",
    careers: [] as string[], values: [] as string[], about: "",
  });
  const [extraCareers, setExtraCareers] = useState<string[]>([]);
  const [extraValues, setExtraValues] = useState<string[]>([]);
  const [otherCareer, setOtherCareer] = useState(false);
  const [otherValue, setOtherValue] = useState(false);
  const [careerDraft, setCareerDraft] = useState("");
  const [valueDraft, setValueDraft] = useState("");

  const upd = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => {
    setD((prev) => ({ ...prev, [k]: v }));
    setTouched((prev) => ({ ...prev, [k]: true }));
  };

  // Free the logo preview's object URL when it's replaced or we leave the page
  useEffect(() => {
    const url = d.logo;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [d.logo]);

  // Each step starts at the top of the form panel
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const emailOk = EMAIL_RE.test(d.email.trim());
  const pwOk = d.pw.length >= 8;
  const emailDomain = emailOk ? d.email.trim().split("@")[1].toLowerCase() : "";
  const webDomain = websiteDomain(d.web);
  const personalEmail = !!emailDomain && isFreeEmailDomain(emailDomain);
  // Auto-verification only for a corporate email whose domain is the company's site.
  // Even then the company stays unverified until the email link is clicked.
  const matched = !!emailDomain && !!webDomain && !personalEmail && emailDomain === webDomain;

  const emailError = touched.email && d.email.length > 3 && !emailOk ? "Revisa tu correo, parece incompleto." : null;
  const pwError = touched.pw && d.pw.length > 0 && !pwOk ? "Usa al menos 8 caracteres." : null;

  const ready =
    step === 1 ? !!(d.name.trim() && d.role.trim() && emailOk && pwOk && d.terms) :
    step === 2 ? !!(d.company.trim() && d.industry && d.size && d.city.trim() && d.web.trim()) :
    step === 3 ? !!(d.careers.length > 0 && d.values.length > 0 && d.about.trim()) : true;

  const ctaStyle: CSSProperties = {
    width: "100%", height: 48, marginTop: 8, border: "none", borderRadius: 10,
    background: ready ? "#abeb68" : "#2c4a2f",
    color: ready ? "#0d0d0d" : "#7f977f",
    cursor: ready ? "pointer" : "not-allowed",
    fontFamily: "inherit", fontSize: 15, fontWeight: 700,
    transition: "background .2s, color .2s",
  };

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || step === 4) return;
    setStep((s) => (s + 1) as Step);
  };
  const back = () => (step === 1 ? router.push(LOGIN) : setStep((s) => (s - 1) as Step));

  const toggle = (k: "careers" | "values", v: string) =>
    upd(k, d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v]);

  const valuesFull = d.values.length >= MAX_VALUES;

  const addExtra = (kind: "careers" | "values") => {
    const draft = (kind === "careers" ? careerDraft : valueDraft).trim();
    if (!draft) return;
    if (kind === "values" && valuesFull) return;
    const base = kind === "careers" ? [...CAREERS, ...extraCareers] : [...VALUES, ...extraValues];
    const existing = base.find((x) => x.toLowerCase() === draft.toLowerCase());
    const label = existing ?? draft;
    if (!existing) (kind === "careers" ? setExtraCareers : setExtraValues)((prev) => [...prev, label]);
    if (!d[kind].includes(label)) upd(kind, [...d[kind], label]);
    (kind === "careers" ? setCareerDraft : setValueDraft)("");
  };

  const onLogo = (file: File | undefined) => {
    if (!file) return;
    upd("logo", URL.createObjectURL(file));
  };

  // Every recruiter screen now shows this account (empty) instead of the demo data
  const finish = () => {
    startNewSession({
      name: d.name.trim(),
      role: d.role.trim(),
      email: d.email.trim(),
      company: d.company.trim(),
      industry: d.industry,
      size: d.size,
      city: d.city.trim(),
      web: webDomain,
      careers: d.careers,
      values: d.values,
      about: d.about.trim(),
      verification: matched ? "email" : "manual",
      reason: personalEmail ? "personal" : matched ? null : "domain",
    });
    router.push(AFTER_SIGNUP);
  };

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: "#103713", color: "#f5f5f0", position: "relative" }}>
      <style>{CSS}</style>

      {step < 4 && (
        <button
          type="button"
          className="su-back"
          onClick={back}
          aria-label={step === 1 ? "Volver a iniciar sesión" : "Paso anterior"}
          style={{ position: "absolute", top: 24, left: 24, zIndex: 2, width: 44, height: 44, padding: 0, borderRadius: "50%", border: "1px solid rgba(245,245,240,0.16)", background: "rgba(11,42,14,0.85)", color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", transition: "background .15s" }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      {/* Left: hero + progress */}
      <aside className="su-aside" style={{ flex: "0 0 40%", minWidth: 0, boxSizing: "border-box", padding: "88px 48px 48px", display: "flex", flexDirection: "column", alignItems: "center", gap: 32 }}>
        {/* Hero fills whatever height is left above the progress bar, never overflowing */}
        <div style={{ flex: 1, minHeight: 0, width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/signup-hero.jpg"
            alt="Binoculares y una brújula sobre un mapa topográfico"
            width={1541}
            height={1184}
            style={{ display: "block", maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto", borderRadius: 20 }}
          />
        </div>
        <div style={{ flex: "none", width: "100%" }}>
          <p className="su-sr" aria-live="polite">Paso {step} de 4</p>
          <div aria-hidden style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {[1, 2, 3, 4].map((k) => (
              <span key={k} style={{ height: 4, borderRadius: 2, background: k < step ? "#abeb68" : k === step ? "#f5f5f0" : "rgba(255,255,255,0.2)", transition: "background 300ms ease" }} />
            ))}
          </div>
        </div>
      </aside>

      {/* Right: logo + step */}
      <main ref={mainRef} className="su-main" style={{ flex: 1, minWidth: 0, background: "#0f2410", borderRadius: "24px 0 0 24px", overflowY: "auto", padding: "48px 40px", boxSizing: "border-box" }}>
        <div style={{ width: "100%", maxWidth: 440, margin: "0 auto", display: "flex", flexDirection: "column", gap: 32 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <ScoutMark width={72} height={63} />
            <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: "#abeb68" }}>scout</span>
            <span style={{ fontSize: 13, fontWeight: 400, letterSpacing: ".16em", textTransform: "uppercase", color: "rgba(245,245,240,0.75)" }}>Para empresas</span>
          </div>

          <div key={step} className="su-step">
            {step < 4 ? (
              <form onSubmit={next} noValidate style={{ margin: 0, display: "flex", flexDirection: "column", gap: 18 }}>
                <div>
                  <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 400, letterSpacing: ".16em", textTransform: "uppercase", color: "rgba(245,245,240,0.55)" }}>Paso {step} de 4</p>
                  <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>{STEP_TITLES[step as 1 | 2 | 3].title}</h1>
                  <p style={{ margin: "6px 0 0", fontSize: 14, color: "rgba(245,245,240,0.65)" }}>{STEP_TITLES[step as 1 | 2 | 3].sub}</p>
                </div>

                {step === 1 && (
                  <>
                    <Field label="Tu nombre" id="su-name" autoComplete="name" value={d.name} onChange={(e) => upd("name", e.target.value)} />
                    <Field label="Puesto" id="su-role" placeholder="Ej. Líder de Talento" autoComplete="organization-title" value={d.role} onChange={(e) => upd("role", e.target.value)} />
                    <Field
                      label="Correo corporativo" id="su-email" type="email" inputMode="email" autoComplete="email" placeholder="nombre@empresa.com"
                      value={d.email} onChange={(e) => upd("email", e.target.value)} error={emailError}
                      hint={personalEmail
                        ? "Es un correo personal. Puedes continuar, pero tu empresa pasará a revisión manual."
                        : "Si el dominio coincide con el sitio web de tu empresa, la verificamos en cuanto confirmes tu correo."}
                    />
                    <Field
                      label="Contraseña" id="su-pw" type={showPw ? "text" : "password"} autoComplete="new-password" placeholder="Mínimo 8 caracteres"
                      value={d.pw} onChange={(e) => upd("pw", e.target.value)} error={pwError}
                    >
                      <button
                        type="button"
                        className="su-pw"
                        onClick={() => setShowPw((s) => !s)}
                        aria-pressed={showPw}
                        style={{ position: "absolute", top: 0, right: 0, height: 48, padding: "0 14px", border: 0, background: "transparent", color: "#abeb68", fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer", borderRadius: 10 }}
                      >
                        {showPw ? "Ocultar" : "Mostrar"}
                      </button>
                    </Field>
                    <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, lineHeight: "19px", color: "rgba(245,245,240,0.8)", cursor: "pointer" }}>
                      <input type="checkbox" className="scout-chk" checked={d.terms} onChange={() => upd("terms", !d.terms)} />
                      <span>Acepto los Términos para empresas y el Aviso de privacidad.</span>
                    </label>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div>
                      <span style={labelStyle}>Logo</span>
                      <input id="su-logo" type="file" accept="image/*" className="su-file" onChange={(e) => onLogo(e.target.files?.[0])} />
                      <label htmlFor="su-logo" style={{ width: 120, height: 120, borderRadius: 16, border: d.logo ? "none" : "1.5px dashed rgba(245,245,240,0.3)", background: "#1a4a1e", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", cursor: "pointer", textAlign: "center", fontSize: 12, lineHeight: 1.4, color: "rgba(245,245,240,0.6)", padding: d.logo ? 0 : 12, boxSizing: "border-box" }}>
                        {d.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.logo} alt="Vista previa del logo" style={{ width: 120, height: 120, objectFit: "cover" }} />
                        ) : (
                          "Sube tu logo (PNG o JPG)"
                        )}
                      </label>
                      {d.logo && <p style={{ margin: "6px 0 0", fontSize: 12, color: "rgba(245,245,240,0.55)" }}>Haz clic en el logo para cambiarlo.</p>}
                    </div>
                    <Field label="Nombre de la empresa" id="su-company" autoComplete="organization" value={d.company} onChange={(e) => upd("company", e.target.value)} />
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                      <Select label="Industria" id="su-industry" value={d.industry} options={INDUSTRIES} onChange={(v) => upd("industry", v)} />
                      <Select label="Tamaño" id="su-size" value={d.size} options={SIZES} onChange={(v) => upd("size", v)} />
                    </div>
                    <Field label="Ciudad" id="su-city" placeholder="Ej. Ciudad de México" autoComplete="address-level2" value={d.city} onChange={(e) => upd("city", e.target.value)} />
                    <Field
                      label="Sitio web" id="su-web" inputMode="url" autoComplete="url" placeholder="empresa.com"
                      value={d.web} onChange={(e) => upd("web", e.target.value)}
                      hint={d.web.trim() ? (
                        matched
                          ? <span style={{ color: "#abeb68" }}>✓ Tu empresa se verificará automáticamente cuando confirmes tu correo.</span>
                          : personalEmail
                          ? <span style={{ color: "rgba(245,245,240,0.65)" }}>Te registraste con un correo personal ({emailDomain}), así que revisaremos tu empresa a mano. Puedes continuar.</span>
                          : <span style={{ color: "rgba(245,245,240,0.65)" }}>Tu empresa aparecerá como “sin verificar” hasta revisión manual. Puedes continuar.</span>
                      ) : undefined}
                    />
                  </>
                )}

                {step === 3 && (
                  <>
                    <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
                      <legend style={groupLabelStyle}>Carreras que buscas</legend>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 4 }}>
                        {[...CAREERS, ...extraCareers].map((c) => (
                          <Option key={c} label={c} checked={d.careers.includes(c)} onChange={() => toggle("careers", c)} />
                        ))}
                        <Option label="Otra" checked={otherCareer} onChange={() => setOtherCareer((o) => !o)} />
                      </div>
                      {otherCareer && (
                        <ExtraInput id="su-career-extra" label="Otra carrera" placeholder="Agrega otra carrera y presiona Enter" value={careerDraft} onChange={setCareerDraft} onAdd={() => addExtra("careers")} />
                      )}
                    </fieldset>

                    <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
                      <legend style={groupLabelStyle}>Valores · elige hasta {MAX_VALUES} ({d.values.length}/{MAX_VALUES})</legend>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 4 }}>
                        {[...VALUES, ...extraValues].map((v) => {
                          const on = d.values.includes(v);
                          return <Option key={v} label={v} checked={on} blocked={valuesFull && !on} onChange={() => toggle("values", v)} />;
                        })}
                        <Option label="Otro" checked={otherValue} blocked={valuesFull && !otherValue} onChange={() => setOtherValue((o) => !o)} />
                      </div>
                      {otherValue && (
                        <ExtraInput id="su-value-extra" label="Otro valor" placeholder={valuesFull ? `Ya elegiste ${MAX_VALUES} valores` : "Agrega otro valor y presiona Enter"} value={valueDraft} disabled={valuesFull} onChange={setValueDraft} onAdd={() => addExtra("values")} />
                      )}
                    </fieldset>

                    <div>
                      <label htmlFor="su-about" style={labelStyle}>Cuéntale a los estudiantes cómo es trabajar con ustedes</label>
                      <div style={{ position: "relative" }}>
                        <textarea
                          id="su-about"
                          className="su-in"
                          rows={5}
                          maxLength={ABOUT_MAX}
                          value={d.about}
                          onChange={(e) => upd("about", e.target.value)}
                          aria-describedby="su-about-count"
                          style={{ ...fieldStyle, height: "auto", minHeight: 140, padding: "12px 14px 30px", lineHeight: 1.5, resize: "vertical", display: "block" }}
                        />
                        <span id="su-about-count" style={{ position: "absolute", right: 12, bottom: 8, fontSize: 12, color: "rgba(245,245,240,0.5)", pointerEvents: "none" }}>
                          {d.about.length} / {ABOUT_MAX}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <button type="submit" className="su-cta" disabled={!ready} style={ctaStyle}>
                  {step === 3 ? "Crear cuenta" : "Continuar"}
                </button>
              </form>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 16 }}>
                <span aria-hidden style={{ width: 72, height: 72, borderRadius: "50%", background: "#1a4a1e", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, fontWeight: 800, color: matched ? "#abeb68" : "rgba(245,245,240,0.7)" }}>
                  {matched ? "✉" : "…"}
                </span>
                <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>
                  {matched ? "Confirma tu correo" : "Cuenta creada, en revisión"}
                </h1>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "rgba(245,245,240,0.8)" }}>
                  Enviamos un correo a <strong style={{ fontWeight: 600, color: "#f5f5f0", overflowWrap: "anywhere" }}>{d.email.trim()}</strong> para confirmar tu cuenta.
                </p>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "rgba(245,245,240,0.65)" }}>
                  {matched
                    ? "En cuanto abras el enlace, tu empresa quedará verificada porque tu correo coincide con tu sitio web. Mientras tanto puedes preparar tu primera vacante."
                    : personalEmail
                    ? "Como te registraste con un correo personal, revisaremos tu empresa a mano en 1–2 días hábiles. Mientras tanto puedes preparar tu primera vacante."
                    : "Como el dominio de tu correo no coincide con tu sitio web, revisaremos tu empresa a mano en 1–2 días hábiles. Mientras tanto puedes preparar tu primera vacante."}
                </p>
                <button type="button" className="su-cta" onClick={finish} style={{ ...ctaStyle, background: "#abeb68", color: "#0d0d0d", cursor: "pointer" }}>
                  Ir a mi panel
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
