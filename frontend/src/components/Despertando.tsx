"use client";

import { useEffect, useState } from "react";
import { escucharDespertar } from "@/lib/despertar";

/** «Estamos prendiendo Scout»: sale cuando una llamada al backend tarda más de 5 s (lib/despertar.ts). */
export default function Despertando() {
  const [visible, setVisible] = useState(false);
  useEffect(() => escucharDespertar(setVisible), []);
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: "50%",
        bottom: 24,
        transform: "translateX(-50%)",
        zIndex: 9999,
        background: "#103713",
        color: "#f5f5f0",
        border: "1px solid #abeb68",
        borderRadius: 999,
        padding: "12px 20px",
        fontSize: 14,
        boxShadow: "0 12px 32px rgba(0,0,0,0.3)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      <span className="dsp-punto" style={{ width: 8, height: 8, borderRadius: 999, background: "#abeb68", flexShrink: 0 }} />
      Estamos prendiendo Scout. Puede tardar un minuto.
      <style>{`.dsp-punto{animation:dsp-latido 1.2s ease-in-out infinite}@keyframes dsp-latido{50%{opacity:.3}}`}</style>
    </div>
  );
}
