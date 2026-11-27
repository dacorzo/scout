"use client";

import { useEffect, useRef, useState } from "react";

type Kind = "advance" | "reject" | "invite";

interface Props {
  student: string;
  from: string;
  to: string;
  kind: Kind;
  msg?: string;
  onConfirm: (extra?: Record<string, string>) => void;
  onCancel: () => void;
}

export default function ConfirmMove({ student, from, to, kind, msg, onConfirm, onCancel }: Props) {
  const [typed, setTyped] = useState("");
  const [link, setLink] = useState("");
  const [offer, setOffer] = useState({ pay: "", start: "", dur: "", due: "" });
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

  const isInt = kind === "advance" && to === "Entrevista";
  const isOff = kind === "advance" && to === "Oferta";
  const isRej = kind === "reject";
  const isInv = kind === "invite";

  const linkValid = /^https?:\/\/\S+\.\S+/.test(link.trim());
  const offerComplete = Object.values(offer).every((v) => v.trim());
  const extraOk = isInt ? linkValid : isOff ? offerComplete : true;
  const typedOk = typed.trim().toUpperCase() === "CONFIRMAR";
  const confirmed = typedOk && extraOk;

  const okLabel = isRej ? "Rechazar y notificar" : isInv ? "Enviar invitación" : isInt ? "Enviar liga y mover" : isOff ? "Enviar oferta" : "Mover";
  const toPillBg = isRej ? "#fbeeec" : "#eef8e2";
  const toPillFg = isRej ? "#c0392b" : "#3f7a1c";
  const okBg = confirmed ? (isRej ? "#c0392b" : "#0d0d0d") : "#e8e8e3";
  const okFg = confirmed ? "#ffffff" : "#a3a39d";
  const title = isRej ? "Rechazar candidato" : isInv ? "Invitar a aplicar" : `Mover a ${to}`;

  const handleConfirm = () => {
    if (!confirmed) return;
    const extra: Record<string, string> = {};
    if (isInt) extra.link = link.trim();
    if (isOff) Object.assign(extra, offer);
    onConfirm(extra);
  };

  const inp = (label: string, placeholder: string, value: string, onChange: (v: string) => void) => (
    <input
      type="text"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="cm-input"
      style={{
        width: "100%",
        boxSizing: "border-box",
        height: 44,
        padding: "0 14px",
        borderRadius: 10,
        border: "1.5px solid #e8e8e3",
        background: "#fafafa",
        fontFamily: "inherit",
        fontSize: 14,
        color: "#0d0d0d",
        outline: "none",
      }}
    />
  );

  return (
    <>
      <style>{`
        @keyframes cmFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes cmPop  { from { opacity: 0; transform: translateY(12px) scale(.97) } to { opacity: 1; transform: none } }
        .cm-scrim { animation: cmFade .2s ease both }
        .cm-card  { animation: cmPop .3s cubic-bezier(.16,1,.3,1) both }
        .cm-input:focus:not(.cm-ok) { border-color: #0d0d0d !important; }
        .cm-input::placeholder { color: #a3a39d; }
        @media (prefers-reduced-motion: reduce) { .cm-scrim, .cm-card { animation: none } }
      `}</style>
      <div
        className="cm-scrim"
        onClick={onCancel}
        style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(13,13,13,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      >
        <div
          className="cm-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cm-title"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 440,
            maxWidth: "100%",
            background: "#ffffff",
            borderRadius: 20,
            padding: "28px 28px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
            fontFamily: '"Syne", system-ui, sans-serif',
            color: "#0d0d0d",
            boxSizing: "border-box",
          }}
        >
          {/* Header row */}
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/warning-badge.png" alt="" width={64} height={64} style={{ flex: "none", width: 64, height: 64, display: "block" }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div id="cm-title" style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>{title}</div>
              <div style={{ marginTop: 4, fontSize: 13, color: "#6b6b6b", lineHeight: 1.6 }}>
                {student} · {from}
                <span style={{ display: "inline-block", marginLeft: 8, padding: "2px 10px", borderRadius: 20, background: toPillBg, color: toPillFg, fontSize: 12, fontWeight: 600 }}>
                  → {isRej ? "Rechazado" : to}
                </span>
              </div>
            </div>
          </div>

          {/* Extra fields */}
          {isInt && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Liga de Calendly</span>
              {inp("Liga de Calendly", "https://calendly.com/tu-enlace", link, setLink)}
              {link.trim() && !linkValid && <span style={{ fontSize: 12, color: "#c0392b" }}>Escribe una liga completa, empezando con https://</span>}
            </div>
          )}

          {isOff && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Detalles de la oferta</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {inp("Compensación", "Compensación (ej. $18,000/mes)", offer.pay, (v) => setOffer((o) => ({ ...o, pay: v })))}
                {inp("Inicio", "Inicio (ej. 15 ene)", offer.start, (v) => setOffer((o) => ({ ...o, start: v })))}
                {inp("Duración", "Duración (ej. 6 meses)", offer.dur, (v) => setOffer((o) => ({ ...o, dur: v })))}
                {inp("Fecha límite de respuesta", "Fecha límite de respuesta", offer.due, (v) => setOffer((o) => ({ ...o, due: v })))}
              </div>
            </div>
          )}

          {isRej && msg && (
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "#fbeeec", border: "1px solid #f5c6be", fontSize: 13, color: "#6b6b6b", lineHeight: 1.5 }}>
              <span style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#c0392b", marginBottom: 4 }}>Mensaje al candidato</span>
              {msg}
            </div>
          )}

          {isInv && (
            <div style={{ padding: "12px 14px", borderRadius: 10, background: "#f0f7ea", border: "1px solid #c8e8a0", fontSize: 13, color: "#3f7a1c", fontWeight: 600 }}>
              Se usará 1 invitación de tu cupo mensual.
            </div>
          )}

          {/* Confirmation input */}
          <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: 13, color: "#6b6b6b" }}>
              Escribe <strong style={{ color: "#0d0d0d" }}>CONFIRMAR</strong> para continuar
            </span>
            <input
              ref={inputRef}
              type="text"
              placeholder="CONFIRMAR"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleConfirm();
              }}
              className={`cm-input${typedOk ? " cm-ok" : ""}`}
              style={{
                height: 44,
                padding: "0 14px",
                borderRadius: 10,
                border: `1.5px solid ${typedOk ? "#abeb68" : "#e8e8e3"}`,
                background: "#fafafa",
                fontFamily: "inherit",
                fontSize: 14,
                color: "#0d0d0d",
                outline: "none",
                transition: "border-color .15s",
              }}
            />
          </label>

          {/* Buttons */}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
            <button
              type="button"
              onClick={onCancel}
              style={{ height: 44, padding: "0 20px", borderRadius: 10, border: "1.5px solid #e8e8e3", background: "transparent", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#6b6b6b", cursor: "pointer" }}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!confirmed}
              style={{ height: 44, padding: "0 24px", borderRadius: 10, border: "none", background: okBg, color: okFg, fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: confirmed ? "pointer" : "not-allowed", transition: "background .15s, color .15s" }}
            >
              {okLabel}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
