"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  student: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/** Rejection dialog — a reason is mandatory before the candidate is notified. */
export default function RejectCandidate({ student, onConfirm, onCancel }: Props) {
  const [reason, setReason] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancelRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const ok = reason.trim().length > 0;
  const submit = () => {
    if (ok) onConfirm(reason.trim());
  };

  return (
    <>
      <style>{`
        @keyframes rcFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes rcPop  { from { opacity: 0; transform: translateY(12px) scale(.97) } to { opacity: 1; transform: none } }
        .rc-scrim { animation: rcFade .2s ease both }
        .rc-card  { animation: rcPop .3s cubic-bezier(.16,1,.3,1) both }
        .rc-input:focus { border-color: #0d0d0d !important; }
        .rc-input::placeholder { color: #a3a39d; }
        .rc-cancel:hover { color: #0d0d0d !important; }
        @media (prefers-reduced-motion: reduce) { .rc-scrim, .rc-card { animation: none } }
      `}</style>
      <div
        className="rc-scrim"
        onClick={onCancel}
        style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(13,13,13,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      >
        <div
          className="rc-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="rc-title"
          aria-describedby="rc-desc"
          onClick={(e) => e.stopPropagation()}
          style={{ width: 460, maxWidth: "100%", boxSizing: "border-box", background: "#ffffff", borderRadius: 24, padding: "28px 28px 24px", color: "#0d0d0d", fontFamily: '"Syne", system-ui, sans-serif' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/warning-badge.png" alt="" width={56} height={56} style={{ display: "block", width: 56, height: 56 }} />

          <h2 id="rc-title" style={{ margin: "16px 0 0", fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.15 }}>
            ¿Rechazar a {student}?
          </h2>
          <p id="rc-desc" style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.55, color: "#6b6b6b" }}>
            Esta acción le enviará una notificación. Por favor comparte una razón breve.
          </p>
          <p style={{ margin: "10px 0 0", display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, lineHeight: 1.45, color: "#3f7a1c" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
              <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />
            </svg>
            Los reclutadores que explican por qué rechazan suelen ser mejor valorados por los estudiantes, y sus vacantes reciben más interés.
          </p>

          <label htmlFor="rc-reason" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
            Razón del rechazo
          </label>
          <input
            id="rc-reason"
            ref={inputRef}
            className="rc-input"
            type="text"
            maxLength={280}
            autoComplete="off"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
            placeholder="Ej. Buscamos un perfil con más experiencia en Python"
            style={{ marginTop: 20, width: "100%", boxSizing: "border-box", height: 56, padding: "0 18px", borderRadius: 12, border: "1.5px solid #e8e8e3", background: "#ffffff", fontFamily: "inherit", fontSize: 16, color: "#0d0d0d", outline: "none", transition: "border-color .15s" }}
          />

          <div style={{ marginTop: 24, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <button type="button" className="rc-cancel" onClick={onCancel} style={{ border: 0, background: "transparent", padding: "8px 0", fontFamily: "inherit", fontSize: 16, color: "#6b6b6b", cursor: "pointer", transition: "color .15s" }}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!ok}
              style={{ height: 56, padding: "0 32px", border: 0, borderRadius: 4, fontFamily: "inherit", fontSize: 16, fontWeight: 700, background: ok ? "#c0392b" : "#e8e8e3", color: ok ? "#ffffff" : "#a3a39d", cursor: ok ? "pointer" : "not-allowed", transition: "background .15s, color .15s" }}
            >
              Confirmar rechazo
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
