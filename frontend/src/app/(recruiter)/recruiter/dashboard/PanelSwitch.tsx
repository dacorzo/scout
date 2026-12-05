"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import { hasSavedCompanyProfile } from "@/lib/company-profile";
import { scopedKey, useSession, type NewAccount } from "@/lib/legacy-session";
import type { Vacancy } from "@/lib/mock-data";

const sheet = { flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "40px 40px 64px", boxSizing: "border-box" as const };

const VERIFICATION: Record<string, { dot: string; text: string }> = {
  email: { dot: "#f0a500", text: "Confirma tu correo para verificar tu empresa" },
  personal: { dot: "#f0a500", text: "Empresa en revisión · te registraste con un correo personal (1–2 días hábiles)" },
  domain: { dot: "#f0a500", text: "Empresa en revisión · tu correo no coincide con tu sitio web (1–2 días hábiles)" },
  verified: { dot: "#3f7a1c", text: "Empresa verificada" },
  rejected: { dot: "#c0392b", text: "No pudimos verificar tu empresa · escríbenos para revisarlo" },
};

/** Demo account → the TechWave Panel; new account → NewPanel; unknown yet → blank sheet. */
export default function PanelSwitch({ demo }: { demo: ReactNode }) {
  const session = useSession();
  if (!session) return <div className="page-sheet m-pad" style={sheet} />;
  if (session.mode === "demo") return <>{demo}</>;
  return <NewPanel account={session.account} vacancies={session.vacancies} />;
}

function NewPanel({ account, vacancies }: { account: NewAccount; vacancies: Vacancy[] }) {
  const firstName = account.name.split(" ")[0] || "de nuevo";
  const v = VERIFICATION[account.verification === "verified" || account.verification === "rejected" || account.verification === "email" ? account.verification : account.reason ?? "domain"];
  const empty = vacancies.length === 0;

  return (
    <div className="page-sheet m-pad" style={sheet}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Hola, {firstName}</h1>
          <p style={{ margin: "8px 0 0", fontSize: 15, color: "#4d4d4d" }}>
            {empty ? "Tu panel está listo. Solo falta una cosa." : "Tus vacantes ya están publicadas. Te avisamos cuando lleguen candidatos."}
          </p>
        </div>
        <p style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#6b6b6b" }}>
          <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: v.dot }} />
          {v.text}
        </p>
      </div>

      {empty ? (
        <div style={{ marginTop: 24 }}>
          <EmptyState
            size="lg"
            title="Publica tu primera vacante"
            body="En cuanto publiques, Scout la muestra a los estudiantes que ya encajan con lo que buscas. No tienes que buscarlos tú."
            cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante ahora" }}
            points={[
              "Scout la muestra a estudiantes compatibles de forma automática.",
              "Recibes una notificación cuando alguien muestre interés.",
              "Tú decides a quién invitar. Sin intermediarios.",
            ]}
          />
        </div>
      ) : (
        <>
          <Checklist hasVacancy />

          <section aria-labelledby="np-pipeline" style={{ marginTop: 40 }}>
            <h2 id="np-pipeline" style={{ margin: "0 0 16px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em" }}>Pipeline de candidatos</h2>
            <div style={{ border: "1px dashed #c9c9c3", borderRadius: 10, padding: "28px 24px", display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/empty-lookout.jpg" alt="" width={72} height={72} style={{ borderRadius: "50%", flex: "none" }} />
              <p style={{ margin: 0, flex: "1 1 260px", fontSize: 14, lineHeight: 1.55, color: "#4d4d4d" }}>
                <strong style={{ display: "block", fontSize: 16, color: "#0d0d0d" }}>Todavía no hay candidatos</strong>
                Scout ya está mostrando tus vacantes a estudiantes con match. Cuando alguien muestre interés, aparece aquí y te llega una notificación.
              </p>
            </div>
          </section>

          <section aria-labelledby="np-vacancies" style={{ marginTop: 40 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 id="np-vacancies" style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em" }}>Tus vacantes</h2>
              <Link href="/recruiter/vacancies/new" style={{ fontSize: 12, fontWeight: 600, color: "#3f7a1c", textDecoration: "none" }}>+ Nueva vacante</Link>
            </div>
            <style>{`
              .np-card { transition: transform 150ms ease, box-shadow 150ms ease; }
              .np-link:hover .np-card { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.18); }
              .np-link:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
            `}</style>
            <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
              {vacancies.map((vac) => (
                <Link key={vac.id} href={`/recruiter/vacancies/${vac.id}`} className="np-link" aria-label={`Ver ${vac.title}`} style={{ display: "block", textDecoration: "none", color: "inherit", borderRadius: 16 }}>
                  <article className="np-card" style={{ height: "100%", boxSizing: "border-box", background: "#103713", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8, minHeight: 170 }}>
                    <span style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68" }}>{vac.area || "Vacante"}</span>
                    <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, color: "#f5f5f0" }}>{vac.title}</span>
                    <div style={{ flex: 1 }} />
                    <div style={{ borderTop: "1px solid rgba(245,245,240,0.12)", paddingTop: 14, display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                      <span style={{ color: "rgba(245,245,240,0.6)" }}>Esperando candidatos</span>
                      <span style={{ fontWeight: 600, color: "#f5f5f0" }}>0</span>
                    </div>
                  </article>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/** First steps after the first vacancy. Dismissible; hidden once everything is done. */
function Checklist({ hasVacancy }: { hasVacancy: boolean }) {
  const key = scopedKey("scout.r.checklist-dismissed");
  const [profileDone, setProfileDone] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setProfileDone(hasSavedCompanyProfile());
    try {
      setHidden(!!localStorage.getItem(key));
    } catch {
      setHidden(false);
    }
  }, [key]);

  const steps = [
    { title: "Confirma tu correo", detail: "Abre el enlace que te enviamos para activar tu cuenta.", done: false },
    { title: "Completa el perfil de tu empresa", detail: "Portada y cultura: es lo primero que ven los estudiantes.", done: profileDone, href: "/recruiter/company", cta: "Ir al perfil" },
    { title: "Publica tu primera vacante", detail: "Listo: ya la están viendo estudiantes con match.", done: hasVacancy },
  ];
  if (hidden || steps.every((s) => s.done)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      // can't remember it — hide for now
    }
    setHidden(true);
  };

  return (
    <section aria-labelledby="np-steps" className="m-stack" style={{ marginTop: 32, background: "#103713", color: "#f5f5f0", borderRadius: 20, padding: "24px 28px", display: "grid", gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1.4fr)", gap: 32, position: "relative" }}>
      <style>{`
        .np-step-link { transition: background 150ms; }
        .np-step-link:hover { background: #bff27f !important; }
        .np-step-link:focus-visible, .np-dismiss:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; }
        .np-dismiss:hover { color: #f5f5f0 !important; }
      `}</style>
      <button type="button" className="np-dismiss" onClick={dismiss} style={{ position: "absolute", top: 14, right: 18, border: 0, background: "transparent", padding: 4, fontFamily: "inherit", fontSize: 13, color: "rgba(245,245,240,0.6)", cursor: "pointer" }}>
        Ocultar
      </button>
      <div>
        <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68" }}>
          Primeros pasos · {steps.filter((s) => s.done).length} de {steps.length}
        </p>
        <h2 id="np-steps" style={{ margin: "10px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Termina de preparar tu cuenta</h2>
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {steps.map((s, i) => (
          <li key={s.title} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderTop: i ? "1px solid rgba(245,245,240,0.12)" : "none" }}>
            <span aria-hidden style={{ width: 26, height: 26, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: s.done ? "#abeb68" : "transparent", color: s.done ? "#103713" : "rgba(245,245,240,0.7)", border: s.done ? "none" : "1.5px solid rgba(245,245,240,0.3)" }}>
              {s.done ? "✓" : i + 1}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 600, textDecoration: s.done ? "line-through" : "none", color: s.done ? "rgba(245,245,240,0.55)" : "#f5f5f0" }}>
                {s.title}
                {s.done && <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}> (listo)</span>}
              </span>
              <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "rgba(245,245,240,0.6)" }}>{s.detail}</span>
            </span>
            {s.href && !s.done && (
              <Link href={s.href} className="np-step-link" style={{ flex: "none", height: 36, padding: "0 14px", borderRadius: 12, background: "#abeb68", color: "#0d0d0d", fontSize: 13, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
