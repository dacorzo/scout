"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { loadCompanyProfile } from "@/lib/company-profile";

/** Written by /signup when the account is created; removed when the card is dismissed. */
const KEY = "scout.r.newAccount";

type NewAccount = { verification: "email" | "manual"; reason?: "personal" | "domain" | null };

const VERIFICATION_NOTE: Record<string, string> = {
  email: "Tu empresa quedará verificada en cuanto confirmes tu correo.",
  personal: "Como te registraste con un correo personal, revisaremos tu empresa a mano en 1–2 días hábiles.",
  domain: "Como tu correo no coincide con tu sitio web, revisaremos tu empresa a mano en 1–2 días hábiles.",
};

export default function WelcomeCard() {
  const [account, setAccount] = useState<NewAccount | null>(null);
  const [profileDone, setProfileDone] = useState(false);
  const [vacancyDone, setVacancyDone] = useState(false);

  // After mount: only new accounts see this (storage isn't available on the server)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      // Older signups stored "1"
      const parsed = raw === "1" ? { verification: "manual" } : (JSON.parse(raw) as NewAccount);
      setAccount(parsed as NewAccount);
      setProfileDone(!!loadCompanyProfile());
      setVacancyDone(!!sessionStorage.getItem("scout.published"));
    } catch {
      // unavailable or corrupt storage — skip the card
    }
  }, []);

  if (!account) return null;

  const dismiss = () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // nothing to clean up
    }
    setAccount(null);
  };

  const note = account.verification === "email" ? VERIFICATION_NOTE.email : VERIFICATION_NOTE[account.reason ?? "domain"];
  const steps = [
    { title: "Confirma tu correo", detail: "Abre el enlace que te enviamos para activar tu cuenta.", done: false },
    { title: "Completa el perfil de tu empresa", detail: "Logo, portada y cultura: es lo primero que ven los estudiantes.", done: profileDone, href: "/recruiter/company", cta: "Ir al perfil" },
    { title: "Publica tu primera vacante", detail: "Te mostramos candidatos con match en cuanto se publique.", done: vacancyDone, href: "/recruiter/vacancies/new", cta: "Publicar vacante" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <section aria-labelledby="wc-title" className="wc" style={{ marginBottom: 36, background: "#103713", color: "#f5f5f0", borderRadius: 20, padding: "28px 32px", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 40, position: "relative" }}>
      <style>{`
        .wc-step-link { transition: background 150ms; }
        .wc-step-link:hover { background: #bff27f !important; }
        .wc-step-link:focus-visible, .wc-dismiss:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; }
        .wc-dismiss:hover { color: #f5f5f0 !important; }
        @media (max-width: 760px) { .wc { grid-template-columns: minmax(0, 1fr) !important; gap: 24px !important; padding: 24px 20px !important; } }
      `}</style>
      <button type="button" className="wc-dismiss" onClick={dismiss} style={{ position: "absolute", top: 16, right: 20, border: 0, background: "transparent", padding: 4, fontFamily: "inherit", fontSize: 13, color: "rgba(245,245,240,0.6)", cursor: "pointer" }}>
        Ocultar
      </button>
      <div>
        <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68" }}>Primeros pasos · {doneCount} de {steps.length}</p>
        <h2 id="wc-title" style={{ margin: "10px 0 0", fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Bienvenido a Scout</h2>
        <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.5, color: "rgba(245,245,240,0.75)" }}>{note}</p>
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
        {steps.map((s, i) => (
          <li key={s.title} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 0", borderTop: i ? "1px solid rgba(245,245,240,0.12)" : "none" }}>
            <span aria-hidden style={{ width: 28, height: 28, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, background: s.done ? "#abeb68" : "transparent", color: s.done ? "#103713" : "rgba(245,245,240,0.7)", border: s.done ? "none" : "1.5px solid rgba(245,245,240,0.3)" }}>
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
              <Link href={s.href} className="wc-step-link" style={{ flex: "none", height: 36, padding: "0 14px", borderRadius: 12, background: "#abeb68", color: "#0d0d0d", fontSize: 13, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
