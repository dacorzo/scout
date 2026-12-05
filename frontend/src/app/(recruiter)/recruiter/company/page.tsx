"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { MOCK_COMPANY, MOCK_VACANCIES } from "@/lib/mock-data";
import { api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/legacy-session";
import {
  COMPANY_SIZES,
  DEFAULT_COMPANY_PROFILE,
  loadCompanyProfile,
  saveCompanyProfile,
  validateProfile,
  type CompanyProfile,
} from "@/lib/company-profile";

// Not editable: metrics are computed by Scout
const METRICS = [
  { label: "Visitas al perfil", value: "847", unit: "esta semana", delta: "+12% vs semana anterior" },
  { label: "Estudiantes que guardaron tu empresa", value: "203", unit: "en total", delta: "+18 esta semana" },
  { label: "Vistas a tus vacantes", value: "1,240", unit: "esta semana", delta: "+9% vs semana anterior" },
  { label: "Tasa de aplicación", value: "34%", unit: "de quienes ven tus vacantes", delta: "+3 pts vs mes anterior", highlight: true },
];

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

const CSS = `
.cp-in { width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px; border: 1px solid #e8e8e3; border-radius: 6px; background: #ffffff; font-family: inherit; font-size: 15px; color: #0d0d0d; outline: none; transition: border-color 150ms; }
.cp-in:focus { border-color: #0d0d0d; }
.cp-in::placeholder { color: #a3a39d; }
.cp-in.has-error { border-color: #c0392b; }
textarea.cp-in { height: auto; padding: 12px 14px; line-height: 1.6; resize: vertical; font-size: 16px; }
select.cp-in { appearance: none; -webkit-appearance: none; padding-right: 32px; cursor: pointer; }
.cp-ghost:hover { background: rgba(13,13,13,0.06) !important; }
.cp-img-btn:hover { background: rgba(13,13,13,0.75) !important; }
@keyframes cpBar { from { transform: translateY(100%) } to { transform: none } }
.cp-bar { animation: cpBar .35s cubic-bezier(.16,1,.3,1) both; }
@keyframes cpFade { from { opacity: 0 } to { opacity: 1 } }
.cp-fade { animation: cpFade .25s ease both; }
@media (prefers-reduced-motion: reduce) { .cp-bar, .cp-fade { animation: none; } }
`;

const sectionTitle: CSSProperties = { margin: "0 0 14px", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "#3f7a1c" };
const errorText: CSSProperties = { margin: "6px 0 0", fontSize: 12, color: "#c0392b" };

function LockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function Tag({ label, onRemove }: { label: string; onRemove?: () => void }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: onRemove ? "0 6px 0 12px" : "0 12px", background: "#f5f5f0", border: "1px solid #e8e8e3", borderRadius: 4, fontSize: 15, color: "#0d0d0d" }}>
      {label}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Quitar ${label}`} className="cp-ghost" style={{ width: 22, height: 22, border: 0, borderRadius: 4, background: "transparent", fontSize: 16, lineHeight: 1, color: "#6b6b6b", cursor: "pointer" }}>
          ×
        </button>
      )}
    </span>
  );
}

function TagEditor({ tags, editing, onChange, placeholder, label }: { tags: string[]; editing: boolean; onChange: (t: string[]) => void; placeholder: string; label: string }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const commit = () => {
    const t = value.trim();
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...tags, t]);
    setValue("");
  };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      {tags.map((t) => (
        <Tag key={t} label={t} onRemove={editing ? () => onChange(tags.filter((x) => x !== t)) : undefined} />
      ))}
      {editing &&
        (adding ? (
          <input
            autoFocus
            aria-label={label}
            className="cp-in"
            style={{ width: 200, height: 34 }}
            value={value}
            placeholder={placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "Escape") {
                setValue("");
                setAdding(false);
              }
            }}
            onBlur={() => {
              commit();
              setAdding(false);
            }}
          />
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="cp-ghost" style={{ height: 34, border: "1px dashed #c9c9c3", borderRadius: 4, background: "transparent", padding: "0 12px", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "#0d0d0d", cursor: "pointer" }}>
            + Agregar
          </button>
        ))}
      {!editing && tags.length === 0 && <span style={{ fontSize: 14, color: "#a3a39d" }}>Sin etiquetas</span>}
    </div>
  );
}

function Row({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <div style={{ borderBottom: "1px solid #e8e8e3", padding: "6px 0" }}>
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr)", gap: 16, alignItems: "center", minHeight: 36 }}>
        <dt style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6b6b6b" }}>{label}</dt>
        <dd style={{ margin: 0, fontSize: 15, fontWeight: 600, color: children === "" || children == null ? "#a3a39d" : "#0d0d0d", textAlign: "right" }}>{children === "" || children == null ? "—" : children}</dd>
      </div>
      {error && <p style={{ ...errorText, textAlign: "right" }}>{error}</p>}
    </div>
  );
}

export default function CompanyPage() {
  const session = useSession();
  const isNew = session?.mode === "new";
  // New account: its own name, vacancies and an honest verification status (never "verificada" yet)
  const activeVacancies = (session?.mode === "new" ? session.vacancies : MOCK_VACANCIES).filter((v) => v.status === "active");
  const company = { name: session?.mode === "new" ? session.account.company || "Tu empresa" : MOCK_COMPANY.name };
  const badge =
    session?.mode === "new"
      ? session.account.verification === "verified"
        ? { text: "✓ Empresa verificada", color: "#3f7a1c" }
        : session.account.verification === "email"
        ? { text: "Verificación pendiente · confirma tu correo", color: "#b07a00" }
        : { text: "En revisión · 1–2 días hábiles", color: "#b07a00" }
      : { text: "✓ Empresa verificada", color: "#3f7a1c" };
  const metrics = isNew ? METRICS.map((m) => ({ ...m, value: "0", delta: "Aún sin datos", highlight: false })) : METRICS;
  const [loaded, setLoaded] = useState(false);
  const logoIni = company.name.split(/\s+/).slice(0, 2).map((w: string) => w[0]).join("").toUpperCase();

  const [profile, setProfile] = useState<CompanyProfile>(DEFAULT_COMPANY_PROFILE);
  const [draft, setDraft] = useState<CompanyProfile>(DEFAULT_COMPANY_PROFILE);
  const [editing, setEditing] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  // Restore saved profile after mount (avoids hydration mismatch)
  useEffect(() => {
    if (!session) return;
    const saved = loadCompanyProfile();
    if (saved) {
      setProfile(saved);
      setDraft(saved);
    }
    setLoaded(true);
  }, [session]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const p = editing ? draft : profile;
  const errors = validateProfile(draft);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const err = (k: keyof CompanyProfile) => (editing && showErrors ? errors[k] : undefined);
  const set = <K extends keyof CompanyProfile>(k: K, v: CompanyProfile[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const startEditing = () => {
    setDraft(profile);
    setShowErrors(false);
    setEditing(true);
  };
  const cancel = () => {
    setDraft(profile);
    setEditing(false);
    setShowErrors(false);
  };
  const save = () => {
    if (hasErrors) {
      setShowErrors(true);
      return;
    }
    const stored = saveCompanyProfile(draft);
    setProfile(draft);
    setEditing(false);
    setShowErrors(false);
    setNotice(
      stored
        ? { text: "Perfil actualizado. Así lo verán los estudiantes.", tone: "ok" }
        : { text: "Se actualizó, pero las imágenes son muy pesadas para guardarse en este navegador.", tone: "warn" },
    );
  };

  const pickImage = (key: "logo" | "cover") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice({ text: "Sube una imagen (JPG, PNG o WebP).", tone: "warn" });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setNotice({ text: "La imagen pesa más de 1.5 MB. Prueba con una más ligera.", tone: "warn" });
      return;
    }
    // Real accounts: the image goes to the backend and the page shows its public link
    if (session?.mode === "new" && session.account.live) {
      const form = new FormData();
      form.append("archivo", file);
      setNotice({ text: "Subiendo imagen…", tone: "ok" });
      api<{ logo_url: string | null; portada_url: string | null }>(`/reclutador/empresa/imagen/${key === "logo" ? "logo" : "portada"}`, { method: "PUT", form })
        .then((e) => {
          const url = (key === "logo" ? e.logo_url : e.portada_url) ?? "";
          // Already saved in the backend, so "Cancelar" shouldn't undo it
          set(key, url);
          setProfile((p) => ({ ...p, [key]: url }));
          setNotice({ text: key === "logo" ? "Logo actualizado." : "Portada actualizada.", tone: "ok" });
        })
        .catch((err) => setNotice({ text: errorMessage(err), tone: "warn" }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set(key, String(reader.result));
    reader.readAsDataURL(file);
  };

  const imgButton: CSSProperties = { height: 34, padding: "0 14px", border: 0, borderRadius: 17, background: "rgba(13,13,13,0.6)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 };

  // Until the right account's profile is loaded, a blank sheet (never a flash of TechWave)
  if (!loaded) return <div className="page-sheet" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)" }} />;

  return (
    <div className="page-sheet" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", overflow: "clip", display: "flex", flexDirection: "column" }}>
      <style>{CSS}</style>
      <input ref={logoInput} type="file" accept="image/*" hidden onChange={pickImage("logo")} />
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={pickImage("cover")} />

      {/* Hero cover */}
      <div style={{ position: "relative", height: 220, background: "#103713", overflow: "hidden" }}>
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.cover} alt="" style={{ width: "100%", height: 220, objectFit: "cover", display: "block" }} />
        ) : (
          <svg viewBox="0 0 1440 220" preserveAspectRatio="xMidYMid slice" width="100%" height="220" aria-hidden="true" style={{ display: "block", opacity: 0.55 }}>
            <rect width="1440" height="220" fill="#bfe0c8" />
            <circle cx="200" cy="60" r="28" fill="#f5f5f0" />
            <polygon points="0,165 200,80 400,120 600,70 800,110 1000,60 1200,100 1440,75 1440,165" fill="#7fae8a" />
            <polygon points="0,165 180,110 350,140 550,100 750,130 950,90 1150,120 1350,95 1440,105 1440,165" fill="#3f6b43" />
            <rect x="0" y="165" width="1440" height="60" fill="#103713" />
          </svg>
        )}
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: p.cover ? "linear-gradient(90deg, rgba(16,55,19,0.55) 0%, rgba(16,55,19,0) 60%)" : "linear-gradient(90deg, #103713 0%, rgba(16,55,19,0.85) 35%, rgba(16,55,19,0.15) 100%)" }} />
        {editing && (
          <div className="cp-fade" style={{ position: "absolute", right: 24, bottom: 20, display: "flex", gap: 8 }}>
            {p.cover && (
              <button type="button" className="cp-img-btn" onClick={() => set("cover", "")} style={imgButton}>
                Quitar portada
              </button>
            )}
            <button type="button" className="cp-img-btn" onClick={() => coverInput.current?.click()} style={imgButton}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></svg>
              Cambiar portada
            </button>
          </div>
        )}
      </div>

      {/* Logo + name row */}
      <div className="m-stack m-pad" style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 24, alignItems: "end" }}>
        <div style={{ position: "relative", zIndex: 2, marginTop: -56 }}>
          <div style={{ width: 112, height: 112, boxSizing: "border-box", borderRadius: 25, border: "4px solid #f5f5f0", background: "#abeb68", color: "#103713", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 800, letterSpacing: "-0.05em", boxShadow: "0 12px 28px rgba(0,0,0,0.15)", overflow: "hidden" }}>
            {p.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.logo} alt={`Logo de ${company.name}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : (
              logoIni
            )}
          </div>
          {editing && (
            <button type="button" className="cp-img-btn cp-fade" onClick={() => logoInput.current?.click()} aria-label="Cambiar logo" style={{ ...imgButton, position: "absolute", right: -8, bottom: -8, width: 34, padding: 0, justifyContent: "center", background: "#0d0d0d" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
            </button>
          )}
        </div>
        <div style={{ paddingTop: 18, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <span style={{ fontSize: 38, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1.1, color: "#0d0d0d" }}>{company.name}</span>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: badge.color }}>{badge.text}</span>
            {editing && (
              <span className="cp-fade" title="Para cambiar el nombre o la verificación, escríbenos a soporte." style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6b6b6b" }}>
                <LockIcon size={12} /> El nombre y la verificación los gestiona Scout
              </span>
            )}
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 400, color: "#4d4d4d" }}>
            {[p.industry.split("·")[0].trim(), p.size, p.city].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div style={{ paddingBottom: 6 }}>
          {!editing && (
            <button type="button" onClick={startEditing} style={{ height: 44, padding: "0 20px", border: 0, borderRadius: 15, background: "#0d0d0d", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
              Editar perfil
            </button>
          )}
        </div>
      </div>

      {/* Metrics strip — solo tú ves esto (not editable) */}
      <div className="m-2col m-pad" style={{ marginTop: 28, background: "#f0ece0", padding: "20px 40px", display: "grid", gridTemplateColumns: "auto repeat(4, minmax(0,1fr))", alignItems: "center", opacity: editing ? 0.6 : 1, transition: "opacity 200ms" }}>
        <p style={{ margin: 0, paddingRight: 28, display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6b6b6b" }}>
          {editing ? (
            <LockIcon size={16} />
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.7" /><path d="M6.6 6.6C4.4 8 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
          )}
          Solo tú ves esto
        </p>
        {metrics.map((m) => (
          <div key={m.label} style={{ padding: "2px 24px", borderLeft: "1px solid #ddd8c8" }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "#4d4d4d" }}>{m.label}</p>
            <p style={{ margin: "4px 0 0", display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: m.highlight ? "#3f7a1c" : "#0d0d0d" }}>{m.value}</span>
              <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{m.unit}</span>
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 12, fontWeight: 600, color: "#103713" }}>{m.delta}</p>
          </div>
        ))}
      </div>

      {/* Main content */}
      <div className="m-stack m-pad" style={{ flex: 1, padding: "40px 40px 64px", display: "grid", gridTemplateColumns: "minmax(0,60fr) minmax(0,40fr)", gap: 56, alignItems: "start" }}>
        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 44 }}>
          <section>
            <h2 style={sectionTitle}>Sobre la empresa</h2>
            {editing ? (
              <>
                <textarea aria-label="Sobre la empresa" className={`cp-in${err("about") ? " has-error" : ""}`} rows={4} value={draft.about} onChange={(e) => set("about", e.target.value)} placeholder="Qué hace tu empresa y a quién ayuda, en dos o tres frases." />
                {err("about") && <p style={errorText}>{err("about")}</p>}
              </>
            ) : (
              p.about.trim() ? (
                <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: "#262626", whiteSpace: "pre-wrap" }}>{p.about}</p>
              ) : (
                <p style={{ margin: 0, fontSize: 15, color: "#6b6b6b" }}>Cuéntales a los estudiantes qué hace tu empresa.</p>
              )
            )}
          </section>

          <section style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 16, padding: 24 }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>Cómo es trabajar aquí</h2>
            {editing ? (
              <>
                <textarea aria-label="Cómo es trabajar aquí" className={`cp-in${err("culture") ? " has-error" : ""}`} rows={4} value={draft.culture} onChange={(e) => set("culture", e.target.value)} placeholder="Cómo es un día normal, cómo trabaja el equipo, qué celebran." />
                {err("culture") && <p style={errorText}>{err("culture")}</p>}
                <p style={{ margin: "8px 0 0", fontSize: 12, color: "#6b6b6b" }}>Este texto se usa para prellenar “Así es la vida aquí” en tus vacantes nuevas.</p>
              </>
            ) : (
              p.culture.trim() ? (
                <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "#262626", whiteSpace: "pre-wrap" }}>{p.culture}</p>
              ) : (
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "#6b6b6b" }}>
                  Todavía no lo cuentas. Es lo que más leen los estudiantes antes de mostrar interés.{" "}
                  <button type="button" onClick={startEditing} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "#103713", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>
                    Escribirlo
                  </button>
                </p>
              )
            )}
            <div style={{ marginTop: 18 }}>
              <TagEditor tags={p.cultureTags} editing={editing} onChange={(t) => set("cultureTags", t)} placeholder="Ej. Horario flexible" label="Agregar valor de la cultura" />
            </div>
          </section>

          <section>
            <h2 style={sectionTitle}>Carreras que buscan</h2>
            <TagEditor tags={p.careers} editing={editing} onChange={(t) => set("careers", t)} placeholder="Ej. Ingeniería en Software" label="Agregar carrera" />
          </section>

          {/* Vacantes abiertas — managed from Mis vacantes, not here */}
          <section>
            <h2 style={{ ...sectionTitle, display: "flex", alignItems: "baseline", gap: 10 }}>
              Vacantes abiertas <span style={{ fontSize: 14, fontWeight: 400, letterSpacing: 0, textTransform: "none", color: "#6b6b6b" }}>{activeVacancies.length} activas</span>
            </h2>
            {activeVacancies.length === 0 && (
              <p style={{ margin: 0, padding: "16px 0", borderTop: "1px solid #e8e8e3", borderBottom: "1px solid #e8e8e3", fontSize: 15, color: "#6b6b6b" }}>
                Aún no publicas vacantes.{" "}
                <Link href="/recruiter/vacancies/new" style={{ fontWeight: 600, color: "#103713" }}>Publicar la primera</Link>
              </p>
            )}
            <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: activeVacancies.length ? "1px solid #e8e8e3" : "none" }}>
              {activeVacancies.map((v) => (
                <li key={v.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 24, alignItems: "center", padding: "16px 0", borderBottom: "1px solid #e8e8e3" }}>
                  <span>
                    <span style={{ display: "block", fontSize: 17, fontWeight: 700 }}>{v.title}</span>
                    <span style={{ display: "block", marginTop: 3, fontSize: 14, fontWeight: 400, color: "#6b6b6b" }}>{v.area} · CDMX · Híbrido</span>
                  </span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: "#a3a39d" }}>— %</span>
                  <Link href={`/recruiter/vacancies/${v.id}`} style={{ fontSize: 15, fontWeight: 600, color: "#0d0d0d", textDecoration: "none" }}>Ver vacante →</Link>
                </li>
              ))}
            </ul>
            {editing && <p style={{ margin: "10px 0 0", fontSize: 12, color: "#6b6b6b" }}>Las vacantes se editan desde Mis vacantes.</p>}
          </section>
        </div>

        {/* Right column */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          <section>
            <h2 style={sectionTitle}>Información general</h2>
            <dl style={{ margin: 0 }}>
              <Row label="Sitio web" error={err("website")}>
                {editing ? <input aria-label="Sitio web" className={`cp-in${err("website") ? " has-error" : ""}`} value={draft.website} onChange={(e) => set("website", e.target.value)} placeholder="tuempresa.mx" style={{ textAlign: "right" }} /> : p.website || "—"}
              </Row>
              <Row label="Industria" error={err("industry")}>
                {editing ? <input aria-label="Industria" className={`cp-in${err("industry") ? " has-error" : ""}`} value={draft.industry} onChange={(e) => set("industry", e.target.value)} placeholder="Ej. Tecnología · Software" style={{ textAlign: "right" }} /> : p.industry}
              </Row>
              <Row label="Tamaño">
                {editing ? (
                  <span style={{ position: "relative", display: "block" }}>
                    <select aria-label="Tamaño" className="cp-in" value={draft.size} onChange={(e) => set("size", e.target.value)} style={{ textAlign: "right", textAlignLast: "right" }}>
                      {COMPANY_SIZES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: 12, top: 14, pointerEvents: "none" }}><path d="M6 9l6 6 6-6" /></svg>
                  </span>
                ) : p.size}
              </Row>
              <Row label="Ciudad" error={err("city")}>
                {editing ? <input aria-label="Ciudad" className={`cp-in${err("city") ? " has-error" : ""}`} value={draft.city} onChange={(e) => set("city", e.target.value)} placeholder="Ej. Ciudad de México" style={{ textAlign: "right" }} /> : p.city}
              </Row>
              <Row label="Fundación" error={err("founded")}>
                {editing ? <input aria-label="Año de fundación" inputMode="numeric" maxLength={4} className={`cp-in${err("founded") ? " has-error" : ""}`} value={draft.founded} onChange={(e) => set("founded", e.target.value.replace(/\D/g, ""))} placeholder="Ej. 2019" style={{ textAlign: "right" }} /> : p.founded || "—"}
              </Row>
            </dl>
          </section>

          <section>
            <h2 style={sectionTitle}>Redes y contacto</h2>
            <dl style={{ margin: 0 }}>
              <Row label="LinkedIn">
                {editing ? <input aria-label="LinkedIn" className="cp-in" value={draft.linkedin} onChange={(e) => set("linkedin", e.target.value)} placeholder="linkedin.com/company/…" style={{ textAlign: "right" }} /> : p.linkedin || "—"}
              </Row>
              <Row label="Instagram">
                {editing ? <input aria-label="Instagram" className="cp-in" value={draft.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="@tuempresa" style={{ textAlign: "right" }} /> : p.instagram || "—"}
              </Row>
              <Row label="Correo" error={err("email")}>
                {editing ? <input aria-label="Correo de contacto" type="email" className={`cp-in${err("email") ? " has-error" : ""}`} value={draft.email} onChange={(e) => set("email", e.target.value)} placeholder="talento@tuempresa.mx" style={{ textAlign: "right" }} /> : p.email}
              </Row>
            </dl>
          </section>

          {/* Not editable: computed by Scout */}
          <section style={{ background: "#103713", color: "#f5f5f0", borderRadius: 16, padding: 24, opacity: editing ? 0.6 : 1, transition: "opacity 200ms" }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: 8 }}>
              Así te ven los estudiantes {editing && <LockIcon size={14} />}
            </h2>
            <div className="m-stack" style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div style={{ padding: 18, borderRadius: 12, background: "#abeb68", color: "#0d0d0d" }}>
                <span style={{ display: "block", fontSize: 40, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>{isNew ? "—" : "92%"}</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, fontWeight: 400 }}>Tasa de respuesta</span>
              </div>
              <div style={{ padding: 18, borderRadius: 12, background: "#1a4a1e" }}>
                <span style={{ display: "block", fontSize: 40, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>{isNew ? "—" : "2.3 días"}</span>
                <span style={{ display: "block", marginTop: 8, fontSize: 14, fontWeight: 400, color: "#d4ddd4" }}>Tiempo típico de respuesta</span>
              </div>
            </div>
            <p style={{ margin: "14px 0 0", fontSize: 13, fontWeight: 400, lineHeight: 1.5, color: "#b8c7b9" }}>{isNew ? "Aparecen cuando respondas a tus primeros candidatos. Los estudiantes ven estas cifras en tu perfil." : "Basado en tus últimas 30 interacciones. Los estudiantes ven estas cifras en tu perfil."}</p>
          </section>
        </aside>
      </div>

      {/* Save bar (edit mode) */}
      {editing && (
        <div className="cp-bar" style={{ position: "sticky", bottom: 0, zIndex: 20, background: "#0d0d0d", color: "#f5f5f0", padding: "14px 40px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, boxShadow: "0 -10px 30px rgba(0,0,0,0.2)" }}>
          <span style={{ fontSize: 14, color: showErrors && hasErrors ? "#ff9b8a" : "rgba(245,245,240,0.7)" }}>
            {showErrors && hasErrors ? "Revisa los campos marcados en rojo." : dirty ? "Tienes cambios sin guardar." : "Editando tu perfil de empresa."}
          </span>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={cancel} style={{ height: 44, padding: "0 20px", border: "1px solid rgba(245,245,240,0.3)", borderRadius: 15, background: "transparent", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
              Cancelar
            </button>
            <button type="button" onClick={save} disabled={!dirty} style={{ height: 44, padding: "0 22px", border: 0, borderRadius: 15, background: dirty ? "#abeb68" : "rgba(245,245,240,0.15)", color: dirty ? "#0d0d0d" : "rgba(245,245,240,0.5)", fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: dirty ? "pointer" : "not-allowed" }}>
              Guardar cambios
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="cp-fade" style={{ position: "fixed", left: "50%", bottom: 28, transform: "translateX(-50%)", zIndex: 60, padding: "12px 18px", borderRadius: 14, background: notice.tone === "ok" ? "#103713" : "#0d0d0d", color: notice.tone === "ok" ? "#abeb68" : "#ffd666", fontSize: 14, fontWeight: 600, boxShadow: "0 14px 34px rgba(0,0,0,0.25)" }}>
          {notice.tone === "ok" ? "✓ " : ""}
          {notice.text}
        </div>
      )}
    </div>
  );
}
