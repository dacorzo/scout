"use client";

import { useEffect, useRef } from "react";
import { lockScroll } from "@/lib/scroll-lock";
import type { Candidate } from "@/lib/mock-data";

type Stage = Candidate["stage"];

const COVER_THEMES = [
  { sky: "#cfe3ef", ground: "#3d6f8f" },
  { sky: "#f0c08a", ground: "#2c4a2f" },
  { sky: "#bfe0c8", ground: "#103713" },
];

const STAGE_LABEL: Record<Stage, string> = {
  sugerido: "Sugerido por Scout",
  mostro_interes: "Mostró interés",
  invitado_a_aplicar: "Invitado a aplicar",
  aplico: "Aplicó",
  entrevista: "Entrevista",
  oferta: "Oferta",
  rechazado: "Rechazado",
};

const STAGE_DOT: Record<Stage, string> = {
  sugerido: "#abeb68",
  mostro_interes: "#abeb68",
  invitado_a_aplicar: "#f0a500",
  aplico: "#abeb68",
  entrevista: "#abeb68",
  oferta: "#abeb68",
  rechazado: "#a3a39d",
};

const CTA: Record<Stage, { label: string; disabled: boolean }> = {
  sugerido: { label: "Invitar a aplicar →", disabled: false },
  mostro_interes: { label: "Invitar a aplicar →", disabled: false },
  invitado_a_aplicar: { label: "Esperando postulación", disabled: true },
  aplico: { label: "Mover a Entrevista →", disabled: false },
  entrevista: { label: "Mover a Oferta →", disabled: false },
  oferta: { label: "Oferta enviada", disabled: true },
  rechazado: { label: "Rechazado", disabled: true },
};

// Mock data — se reemplaza al conectar Supabase
const MOCK_SKILLS = [
  { name: "Python", matched: true },
  { name: "SQL", matched: true },
  { name: "Excel avanzado", matched: true },
  { name: "Power BI", matched: false },
  { name: "Inglés B2", matched: false },
  { name: "Trabajo en equipo", matched: false },
];
const MOCK_SKILLS_MATCHED = "3/4";
// Answer to "¿Por qué este puesto?" given when showing interest (mock, per candidate)
const WHY_THIS_ROLE: Record<string, string> = {
  cd1: "Quiero ver cómo se usan los datos para tomar decisiones reales, no solo en ejercicios de clase.",
  cd2: "Me interesa aplicar lo que sé de modelos matemáticos a problemas de negocio de verdad.",
  cd3: "Me encanta diseñar productos que la gente usa todos los días y quiero aprender de un equipo con experiencia.",
};
const DEFAULT_WHY = "Me gusta el producto de la empresa y quiero entender cómo lo usan sus clientes.";

const MOCK_BIO =
  "Me gusta resolver problemas con datos y explicar los resultados de forma simple. He trabajado en proyectos escolares de análisis y busco mis primeras prácticas para aprender en un equipo real.";

function hashString(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const KEYFRAMES = `
@keyframes cm-scrim-in { from { opacity: 0 } to { opacity: 1 } }
@keyframes cm-card-in {
  from { opacity: 0; transform: translateY(12px) scale(0.98) }
  to   { opacity: 1; transform: translateY(0) scale(1) }
}
.cm-scrim { animation: cm-scrim-in 200ms ease-out both; }
.cm-card  { animation: cm-card-in 300ms cubic-bezier(0.16,1,0.3,1) both; }
@media (prefers-reduced-motion: reduce) {
  .cm-scrim, .cm-card { animation: none; }
}
`;

const sectionLabel = {
  margin: "0 0 12px",
  fontSize: 11,
  fontWeight: 400,
  letterSpacing: "0.18em",
  textTransform: "uppercase" as const,
  color: "#b8c7b9",
};

const overlayBtn = {
  border: 0,
  background: "rgba(13,13,13,0.5)",
  color: "#f5f5f0",
  fontFamily: "inherit",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

export default function CandidateModal({ candidate, onClose, saved = false, onToggleSave, onPrimary, onReject }: { candidate: Candidate; onClose: () => void; saved?: boolean; onToggleSave?: () => void; onPrimary?: () => void; onReject?: () => void }) {
  // Lock once per open (onClose is a new function on every parent render)
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    const releaseScroll = lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      releaseScroll();
    };
  }, []);

  const theme = COVER_THEMES[hashString(candidate.name) % COVER_THEMES.length];
  const cta = CTA[candidate.stage];
  // Lime avatars need dark initials to stay legible
  const avatarFg = candidate.avatarColor.toLowerCase() === "#abeb68" ? "#0d0d0d" : "#ffffff";
  const titleId = `candidate-modal-${candidate.id}`;

  return (
    <div
      className="cm-scrim"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(13,13,13,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box" }}
    >
      <style>{KEYFRAMES}</style>
      <div
        className="cm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        style={{ width: 560, maxWidth: "100%", maxHeight: "calc(100vh - 48px)", overflowY: "auto", background: "#103713", color: "#f5f5f0", borderRadius: 28, boxShadow: "0 24px 64px rgba(0,0,0,0.4)" }}
      >
        {/* 1. Cover banner */}
        <div style={{ position: "relative", height: 210, background: theme.sky }}>
          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={saved}
            style={{ ...overlayBtn, position: "absolute", top: 16, left: 16, height: 40, padding: "0 16px", borderRadius: 20, gap: 6, fontSize: 14, fontWeight: 400, background: saved ? "#abeb68" : overlayBtn.background, color: saved ? "#0d0d0d" : overlayBtn.color, transition: "background 150ms, color 150ms" }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 3h12v18l-6-4-6 4z" />
            </svg>
            {saved ? "Guardado" : "Guardar"}
          </button>
          <button type="button" onClick={onClose} aria-label="Cerrar" style={{ ...overlayBtn, position: "absolute", top: 16, right: 16, width: 40, height: 40, borderRadius: 20, fontSize: 22, lineHeight: 1 }}>
            ×
          </button>
        </div>

        {/* 2. Avatar + match badge */}
        <div style={{ marginTop: -88, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
          <span style={{ position: "relative", zIndex: 1, marginBottom: -14, background: "#abeb68", color: "#0d0d0d", padding: "6px 14px", borderRadius: 999, fontSize: 14, fontWeight: 800, transform: "rotate(-3deg)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
            {candidate.match}% match
          </span>
          <span aria-hidden style={{ width: 128, height: 128, boxSizing: "border-box", borderRadius: "50%", border: "4px solid #abeb68", background: candidate.avatarColor, color: avatarFg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 42, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {candidate.avatarInitials}
          </span>
        </div>

        {/* 3. Header */}
        <header style={{ textAlign: "center", padding: "18px 32px" }}>
          <h2 id={titleId} style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15 }}>
            {candidate.name}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 15, fontWeight: 400, color: "#d4ddd4" }}>
            {candidate.university} · {candidate.career}
          </p>
          <p style={{ margin: "10px 0 0", display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 400, color: "#d4ddd4" }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: STAGE_DOT[candidate.stage] }} />
            {STAGE_LABEL[candidate.stage]}
          </p>
        </header>

        <div style={{ padding: "0 32px 32px", display: "flex", flexDirection: "column", gap: 28 }}>
          {/* 4. Stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div style={{ background: "#abeb68", color: "#0d0d0d", borderRadius: 20, padding: "18px 20px" }}>
              <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{candidate.match}%</p>
              <p style={{ margin: "8px 0 0", fontSize: 13, fontWeight: 400, lineHeight: 1.35 }}>Compatibilidad con la vacante</p>
            </div>
            <div style={{ background: "#1a4a1e", color: "#f5f5f0", borderRadius: 20, padding: "18px 20px" }}>
              <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{MOCK_SKILLS_MATCHED}</p>
              <p style={{ margin: "8px 0 0", fontSize: 13, fontWeight: 400, lineHeight: 1.35, color: "#d4ddd4" }}>Skills indispensables que tiene</p>
            </div>
          </div>

          {/* 4b. Why this role — answered when the student showed interest (suggested candidates haven't yet) */}
          {candidate.stage !== "sugerido" && (
            <section>
              <h3 style={sectionLabel}>¿Por qué este puesto?</h3>
              <blockquote style={{ margin: 0, padding: "2px 0 2px 16px", borderLeft: "4px solid #abeb68", fontSize: 19, fontWeight: 600, fontStyle: "italic", lineHeight: 1.4, letterSpacing: "-0.01em", color: "#f5f5f0" }}>
                “{WHY_THIS_ROLE[candidate.id] ?? DEFAULT_WHY}”
              </blockquote>
            </section>
          )}

          {/* 5. Skills */}
          <section>
            <h3 style={sectionLabel}>Habilidades</h3>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
              {MOCK_SKILLS.map((s) => (
                <li key={s.name} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, fontWeight: 400, background: s.matched ? "#abeb68" : "#1a4a1e", color: s.matched ? "#0d0d0d" : "#f5f5f0" }}>
                  {s.name}
                </li>
              ))}
            </ul>
          </section>

          {/* 6. About me */}
          <section>
            <h3 style={sectionLabel}>Sobre mí</h3>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 400, lineHeight: 1.55, color: "rgba(245,245,240,0.85)" }}>{MOCK_BIO}</p>
          </section>

          {/* 7. Actions */}
          <div style={{ display: "grid", gridTemplateColumns: candidate.stage === "rechazado" ? "1fr" : "1fr 2fr", gap: 12 }}>
            {candidate.stage !== "rechazado" && (
              <button type="button" onClick={onReject} style={{ height: 52, borderRadius: 26, background: "transparent", border: "1px solid rgba(245,245,240,0.4)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 15, fontWeight: 400, cursor: "pointer" }}>
                Rechazar
              </button>
            )}
            <button
              type="button"
              disabled={cta.disabled}
              onClick={cta.disabled ? undefined : onPrimary}
              style={{
                height: 52,
                borderRadius: 26,
                border: 0,
                fontFamily: "inherit",
                fontSize: 15,
                fontWeight: 700,
                background: cta.disabled ? "rgba(245,245,240,0.12)" : "#abeb68",
                color: cta.disabled ? "rgba(245,245,240,0.55)" : "#0d0d0d",
                cursor: cta.disabled ? "not-allowed" : "pointer",
              }}
            >
              {cta.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
