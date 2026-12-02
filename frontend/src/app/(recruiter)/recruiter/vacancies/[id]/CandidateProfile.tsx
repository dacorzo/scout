"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { lockScroll } from "@/lib/scroll-lock";
import type { Candidate } from "@/lib/mock-data";
import { CvViewer, cvFileName, downloadCv } from "./DocReview";

interface CandidateProfileProps {
  candidate: Candidate;
  vacancyTitle: string;
  companyName?: string;
  onClose: () => void;
  saved?: boolean;
  onToggleSave?: () => void;
  /** Called after the profile has closed — parent opens the reject dialog */
  onReject?: () => void;
  /** Called after the profile has closed — parent opens the move-to-Oferta confirmation */
  onOffer?: () => void;
}

const FONT = '"Syne", system-ui, sans-serif';

const STAGE_LABEL: Partial<Record<Candidate["stage"], string>> = {
  entrevista: "Entrevista",
  oferta: "Oferta",
};

// ─── Mock data (se reemplaza al conectar Supabase) ───────────────────────────
const MOCK = {
  semester: "8vo semestre",
  city: "Ciudad de México",
  hours: 25,
  languages: "Español (nativo) · Inglés (B2)",
  skillsMatched: 4,
  skillsTotal: 4,
  responseTime: "1 día",
  tagline: "Estudiante con ganas de aprender y aportar desde el primer día.",
  whyThisRole: "Me gusta el producto de la empresa y quiero entender cómo lo usan sus clientes.",
  about:
    "Soy ordenada y curiosa; me gusta documentar todo lo que hago. Fuera de la escuela organizo torneos de ajedrez. Busco una práctica donde pueda aplicar lo que he aprendido y crecer con un equipo que me rete.",
  projects: [
    { title: "Proyecto final de carrera", year: "2025", desc: "Análisis aplicado a un caso real de una empresa local.", stack: "Python · SQL · Excel" },
    { title: "Proyecto de clase", year: "2024", desc: "Trabajo en equipo presentado ante un panel de profesores.", stack: "Power BI · Estadística" },
  ],
  extracurriculars: [
    { name: "Miembro del consejo estudiantil", org: "Tec", initials: "TE", date: "2024 – hoy" },
    { name: "Voluntariado en proyecto comunitario", org: "Techo México", initials: "TM", date: "2023" },
  ],
  domina: ["Python", "SQL", "Excel"],
  conoce: ["Power BI", "Estadística", "Inglés B2"],
  cvMeta: "1 página · actualizado el 12 nov",
  graduation: "egreso 2027",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seededRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slugify = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

const matchTier = (n: number) => (n >= 85 ? "Alta" : n >= 70 ? "Media" : "Baja");

// ─── Styles ──────────────────────────────────────────────────────────────────
const CSS = `
@keyframes cp-drIn  { from { transform: translateY(100%) } to { transform: translateY(0) } }
@keyframes cp-drOut { from { transform: translateY(0) } to { transform: translateY(100%) } }
@keyframes cp-scIn  { from { opacity: 0 } to { opacity: 1 } }
@keyframes cp-scOut { from { opacity: 1 } to { opacity: 0 } }
.cp-scrim        { animation: cp-scIn 0.3s ease both; }
.cp-scrim.is-closing { animation: cp-scOut 0.3s ease both; }
.cp-drawer       { animation: cp-drIn 0.45s cubic-bezier(0.16, 1, 0.3, 1) both; }
.cp-drawer.is-closing { animation: cp-drOut 0.3s cubic-bezier(0.7, 0, 0.84, 0) both; }
.cp-reject       { transition: border-color 150ms, color 150ms; }
.cp-reject:hover { border-color: #0d0d0d !important; color: #0d0d0d !important; }
.cp-cv-thumb     { transition: transform 200ms ease; }
.cp-cv-thumb:hover { transform: rotate(0deg) translateY(-2px) !important; }
@media (prefers-reduced-motion: reduce) {
  .cp-scrim, .cp-drawer, .cp-scrim.is-closing, .cp-drawer.is-closing { animation-duration: 1ms; }
}
`;

const label: CSSProperties = {
  margin: "0 0 14px",
  fontSize: 12,
  fontWeight: 400,
  letterSpacing: ".18em",
  textTransform: "uppercase",
  color: "#6b6b6b",
};

const pillOverlay: CSSProperties = {
  position: "absolute",
  top: 20,
  height: 40,
  borderRadius: 20,
  border: 0,
  fontFamily: FONT,
  fontSize: 14,
  fontWeight: 600,
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  cursor: "pointer",
};

// ─── Sub-components ──────────────────────────────────────────────────────────
function MountainBanner({ seed }: { seed: string }) {
  const rand = seededRandom(hashString(seed));
  const W = 1200;
  const ridge = (base: number, amp: number, step: number) => {
    const pts: string[] = [`0,260`];
    for (let x = 0; x <= W; x += step) pts.push(`${x},${Math.round(base - rand() * amp)}`);
    pts.push(`${W},260`);
    return pts.join(" ");
  };
  const far = ridge(170, 90, 120);
  const near = ridge(225, 70, 90);
  const sunX = 180 + rand() * 840;
  const sunY = 55 + rand() * 30;
  return (
    <svg viewBox={`0 0 ${W} 260`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ width: "100%", height: 260, display: "block" }}>
      <rect width={W} height="260" fill="#bfe0c8" />
      <circle cx={sunX} cy={sunY} r="30" fill="#ffffff" />
      <polygon points={far} fill="#7fae8a" />
      <polygon points={near} fill="#3f6b43" />
      <rect y="236" width={W} height="24" fill="#103713" />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

function ProjectGraphic({ variant }: { variant: number }) {
  const bars = variant === 0 ? [30, 48, 40, 62, 54] : [52, 36, 58, 44, 66];
  const line = variant === 0 ? "20,70 80,58 140,62 200,40 260,30 320,18" : "20,40 80,52 140,34 200,46 260,24 320,30";
  return (
    <svg viewBox="0 0 340 96" preserveAspectRatio="none" aria-hidden="true" style={{ width: "100%", height: 96, display: "block", background: "#103713" }}>
      {bars.map((h, i) => (
        <rect key={i} x={24 + i * 22} y={86 - h} width="12" height={h} rx="2" fill="#abeb68" opacity="0.35" />
      ))}
      <polyline points={line} fill="none" stroke="#abeb68" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Stat({ value, suffix, caption, bg, fg, border }: { value: string; suffix?: string; caption: string; bg: string; fg: string; border?: string }) {
  return (
    <div style={{ minHeight: 140, boxSizing: "border-box", borderRadius: 20, padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between", background: bg, color: fg, border: border ?? "none" }}>
      <p style={{ margin: 0, fontSize: 56, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>
        {value}
        {suffix && <span style={{ fontSize: 26, opacity: 0.55, letterSpacing: "-0.02em" }}>{suffix}</span>}
      </p>
      <p style={{ margin: "14px 0 0", fontSize: 14, lineHeight: 1.35 }}>{caption}</p>
    </div>
  );
}

function Divider() {
  return <span aria-hidden style={{ width: 1, height: 14, background: "#d4d4cd" }} />;
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function CandidateProfile({ candidate, vacancyTitle, companyName = "Nopal Analytics", onClose, saved = false, onToggleSave, onReject, onOffer }: CandidateProfileProps) {
  const [closing, setClosing] = useState(false);
  const [cvOpen, setCvOpen] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closingRef = useRef(false);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => onCloseRef.current(), 300);
  }, []);

  // Slide the profile away, then hand off to the parent's dialog
  const closeThen = (action?: () => void) => {
    if (!action || closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => {
      onCloseRef.current();
      action();
    }, 300);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    window.addEventListener("keydown", onKey);
    const releaseScroll = lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      releaseScroll();
    };
  }, [requestClose]);

  const closeCv = useCallback(() => setCvOpen(false), []);
  const firstName = candidate.name.split(" ")[0];
  const stageName = STAGE_LABEL[candidate.stage] ?? "Entrevista";
  const cvFile = cvFileName(candidate);
  const linkedin = `linkedin.com/in/${slugify(candidate.name).replace(/\s+/g, "").toLowerCase()}`;
  const gpa = candidate.gpa.toFixed(1);

  return (
    <div
      className={`cp-scrim${closing ? " is-closing" : ""}`}
      onClick={requestClose}
      style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(13,13,13,0.55)", fontFamily: FONT }}
    >
      <style>{CSS}</style>
      <div
        className={`cp-drawer${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cp-title"
        onClick={(e) => e.stopPropagation()}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: 32, background: "#f5f5f0", color: "#0d0d0d", borderRadius: "24px 24px 0 0", boxShadow: "0 -20px 60px rgba(0,0,0,0.3)", display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        {/* Drag handle */}
        <div aria-hidden style={{ flex: "none", height: 22, background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 44, height: 5, borderRadius: 3, background: "#d4d4cd" }} />
        </div>

        {/* Scrollable body */}
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", paddingBottom: 56 }}>
          {/* 3a. Cover */}
          <div style={{ position: "relative" }}>
            <MountainBanner seed={candidate.name} />
            <button type="button" onClick={requestClose} style={{ ...pillOverlay, left: 24, padding: "0 16px 0 12px", background: "rgba(13,13,13,0.55)", color: "#f5f5f0" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" /><path d="M11 6l-6 6 6 6" />
              </svg>
              {vacancyTitle}
            </button>
            <button
              type="button"
              onClick={onToggleSave}
              aria-pressed={saved}
              style={{ ...pillOverlay, right: 24, padding: "0 16px 0 14px", background: saved ? "#abeb68" : "rgba(13,13,13,0.55)", color: saved ? "#0d0d0d" : "#f5f5f0", transition: "background 150ms, color 150ms" }}
            >
              <BookmarkIcon filled={saved} />
              {saved ? "Guardado" : "Guardar"}
            </button>
          </div>

          {/* 3b. Identity */}
          <div className="m-stack m-pad" style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 32, alignItems: "end" }}>
            <div style={{ position: "relative", marginTop: -96 }}>
              <span style={{ position: "absolute", left: "50%", top: -14, zIndex: 2, transform: "translateX(-50%) rotate(-3deg)", whiteSpace: "nowrap", height: 28, padding: "0 12px", borderRadius: 6, background: "#abeb68", color: "#0d0d0d", fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center" }}>
                {candidate.match}% match · {matchTier(candidate.match)}
              </span>
              <span aria-hidden style={{ width: 176, height: 176, boxSizing: "border-box", borderRadius: 25, border: "5px solid #abeb68", background: "#103713", color: "#abeb68", fontSize: 64, fontWeight: 800, letterSpacing: "-0.05em", boxShadow: "0 16px 36px rgba(0,0,0,0.2)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {candidate.avatarInitials}
              </span>
            </div>

            <div style={{ minWidth: 0, paddingTop: 20 }}>
              <h2 id="cp-title" style={{ margin: 0, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
                <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>{candidate.name}</span>
                {candidate.superLike && (
                  <span style={{ height: 30, padding: "0 12px", borderRadius: 15, background: "#103713", color: "#abeb68", fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6, letterSpacing: 0 }}>
                    ★ Super like
                  </span>
                )}
              </h2>
              <p style={{ margin: "8px 0 0", fontSize: 19, fontWeight: 400, color: "#0d0d0d" }}>
                {candidate.career} · {candidate.university}
              </p>
              <p style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 400, color: "#4d4d4d" }}>{MOCK.tagline}</p>
            </div>

            <span style={{ marginBottom: 10, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 5, background: "#abeb68" }} />
              {stageName}
            </span>
          </div>

          {/* 3c. Meta strip */}
          <div style={{ padding: "20px 40px 0", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, fontSize: 14, fontWeight: 400, color: "#6b6b6b" }}>
            {[candidate.semester, MOCK.city, `${MOCK.hours} hrs/semana disponibles`, MOCK.languages, `Promedio ${gpa}`].map((item, i) => (
              <span key={item} style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
                {i > 0 && <Divider />}
                {item}
              </span>
            ))}
          </div>

          {/* 3d. Stat tiles */}
          <div className="m-2col m-pad" style={{ padding: "28px 40px 0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14 }}>
            <Stat value={String(candidate.match)} suffix="%" caption={`Compatibilidad con ${vacancyTitle}`} bg="#abeb68" fg="#0d0d0d" />
            <Stat value={String(MOCK.skillsMatched)} suffix={`/${MOCK.skillsTotal}`} caption="Skills indispensables que cumple" bg="#103713" fg="#f5f5f0" />
            <Stat value={String(MOCK.hours)} suffix=" h" caption="Disponibles por semana" bg="#0d0d0d" fg="#f5f5f0" />
            <Stat value={MOCK.responseTime} caption="Tiempo promedio de respuesta en Scout" bg="#ffffff" fg="#0d0d0d" border="1px solid #e8e8e3" />
          </div>

          {/* 4. Resumen */}
          <div className="m-stack m-pad" style={{ padding: "36px 40px 0", display: "grid", gridTemplateColumns: "minmax(0, 62fr) minmax(0, 38fr)", gap: 56, alignItems: "start" }}>
            {/* Left column */}
            <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
              <section>
                <h3 style={label}>¿Por qué este puesto?</h3>
                <blockquote style={{ margin: 0, padding: "4px 0 4px 18px", borderLeft: "4px solid #abeb68", fontSize: 24, fontWeight: 600, fontStyle: "italic", lineHeight: 1.4, letterSpacing: "-0.015em" }}>
                  “{MOCK.whyThisRole}”
                </blockquote>
              </section>

              <section>
                <h3 style={label}>Sobre mí</h3>
                <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, color: "#262626" }}>{MOCK.about}</p>
              </section>

              <section>
                <h3 style={label}>Proyectos académicos</h3>
                <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
                  {MOCK.projects.map((p, i) => (
                    <article key={p.title} style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 18, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                      <ProjectGraphic variant={i} />
                      <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", flex: 1 }}>
                        <p style={{ margin: 0, fontSize: 11, fontWeight: 400, letterSpacing: ".14em", textTransform: "uppercase", color: "#6b6b6b" }}>{p.year}</p>
                        <p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>{p.title}</p>
                        <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.5, color: "#4d4d4d", flex: 1 }}>{p.desc}</p>
                        <p style={{ margin: "16px 0 0", fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{p.stack}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              <section>
                <h3 style={label}>Extracurriculares</h3>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 18 }}>
                  {MOCK.extracurriculars.map((x) => (
                    <li key={x.name} style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 14, alignItems: "center" }}>
                      <span aria-hidden style={{ width: 44, height: 44, borderRadius: 12, background: "#103713", color: "#abeb68", fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {x.initials}
                      </span>
                      <div>
                        <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{x.name}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, fontWeight: 400, color: "#6b6b6b" }}>{x.org} · {x.date}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Right column */}
            <aside style={{ display: "flex", flexDirection: "column", gap: 36 }}>
              <section>
                <h3 style={label}>CV compartido contigo</h3>
                <div style={{ background: "#103713", color: "#f5f5f0", borderRadius: 22, padding: 20 }}>
                  <button
                    type="button"
                    className="cp-cv-thumb"
                    onClick={() => setCvOpen(true)}
                    aria-label={`Ver ${cvFile}`}
                    style={{ display: "block", width: "100%", height: 230, overflow: "hidden", borderRadius: 10, background: "#ffffff", color: "#0d0d0d", padding: "18px 20px", border: 0, textAlign: "left", fontFamily: FONT, transform: "rotate(-1.5deg)", boxShadow: "0 10px 24px rgba(0,0,0,0.25)", cursor: "pointer", boxSizing: "border-box" }}
                  >
                    <span style={{ display: "block", fontSize: 15, fontWeight: 800, letterSpacing: "-0.02em" }}>{candidate.name}</span>
                    <span style={{ display: "block", marginTop: 3, fontSize: 8, color: "#6b6b6b" }}>{candidate.university} · {candidate.career}</span>
                    <span style={{ display: "block", margin: "10px 0 0", height: 2, width: 36, background: "#abeb68" }} />
                    {["Experiencia", "Proyectos", "Educación"].map((h) => (
                      <span key={h} style={{ display: "block", marginTop: 12 }}>
                        <span style={{ display: "block", fontSize: 7, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "#3f7a1c" }}>{h}</span>
                        {[92, 78, 64].map((w, j) => (
                          <span key={j} style={{ display: "block", marginTop: 4, height: 4, width: `${w}%`, borderRadius: 2, background: "#e8e8e3" }} />
                        ))}
                      </span>
                    ))}
                  </button>

                  <p style={{ margin: "20px 0 0", fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cvFile}</p>
                  <p style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 400, color: "#b8c7b9" }}>{MOCK.cvMeta}</p>
                  <p style={{ margin: "12px 0 0", display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: "#d4ddd4", lineHeight: 1.4 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#abeb68" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                    {firstName} eligió esta versión para {companyName}.
                  </p>

                  <div style={{ marginTop: 18, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <button type="button" onClick={() => setCvOpen(true)} style={{ height: 46, borderRadius: 14, border: 0, background: "#abeb68", color: "#0d0d0d", fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>
                      Ver CV
                    </button>
                    <button type="button" onClick={() => downloadCv(candidate)} style={{ height: 46, borderRadius: 14, border: "1.5px solid rgba(245,245,240,0.4)", background: "transparent", color: "#f5f5f0", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
                      Descargar PDF
                    </button>
                  </div>
                </div>
              </section>

              <section>
                <h3 style={label}>Skills</h3>
                <p style={{ ...label, margin: "0 0 10px", fontSize: 11 }}>Domina</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {MOCK.domina.map((s) => (
                    <li key={s} style={{ padding: "8px 14px", borderRadius: 6, background: "#0d0d0d", color: "#f5f5f0", fontSize: 15, fontWeight: 600 }}>{s}</li>
                  ))}
                </ul>
                <p style={{ ...label, margin: "18px 0 10px", fontSize: 11 }}>Conoce</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {MOCK.conoce.map((s) => (
                    <li key={s} style={{ padding: "8px 14px", borderRadius: 6, border: "1px solid #e8e8e3", background: "#ffffff", fontSize: 15 }}>{s}</li>
                  ))}
                </ul>
              </section>

              <section>
                <h3 style={label}>Universidad</h3>
                <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{candidate.university}</p>
                <p style={{ margin: "4px 0 0", fontSize: 15, color: "#4d4d4d" }}>
                  {candidate.career} · {candidate.semester} · {MOCK.graduation}
                </p>
                <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 400, color: "#6b6b6b" }}>Promedio general: {gpa}</p>
              </section>

              <section>
                <h3 style={label}>Links</h3>
                <p style={{ margin: 0, fontSize: 15 }}>
                  <span style={{ fontWeight: 700 }}>LinkedIn</span> <span style={{ color: "#6b6b6b" }}>{linkedin}</span>
                </p>
              </section>
            </aside>
          </div>
        </div>

        {/* Bottom ribbon — sibling of the scroll area, so it never covers content */}
        <footer className="m-pad m-wrap" style={{ flex: "none", position: "sticky", bottom: 0, zIndex: 10, background: "#ffffff", borderTop: "1px solid #e8e8e3", padding: "20px 40px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <span aria-hidden style={{ width: 40, height: 40, flex: "none", borderRadius: 12, background: "#103713", color: "#abeb68", fontSize: 14, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {candidate.avatarInitials}
            </span>
            <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: "nowrap" }}>{candidate.name}</span>
            <span style={{ fontSize: 14, fontWeight: 400, color: "#6b6b6b", whiteSpace: "nowrap" }}>{stageName}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" className="cp-reject" onClick={() => closeThen(onReject)} style={{ height: 48, padding: "0 22px", border: "1px solid #e8e8e3", borderRadius: 15, background: "#ffffff", color: "#6b6b6b", fontFamily: FONT, fontSize: 15, cursor: "pointer" }}>
              Rechazar
            </button>
            {candidate.stage === "oferta" ? (
              // Same as CandidateModal: once the offer is out, wait for the student's answer
              <button type="button" disabled style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 15, background: "#e8e8e3", color: "#6b6b6b", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "not-allowed", whiteSpace: "nowrap" }}>
                Oferta enviada
              </button>
            ) : (
              <button type="button" onClick={() => closeThen(onOffer)} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 15, background: "#0d0d0d", color: "#f5f5f0", fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
                Hacer oferta →
              </button>
            )}
          </div>
        </footer>
      </div>
      {cvOpen && <CvViewer candidate={candidate} onClose={closeCv} />}
    </div>
  );
}
