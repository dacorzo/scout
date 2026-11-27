"use client";

import { useEffect, useRef } from "react";

interface Props {
  title: string;
  detail: string;
  onClose: () => void;
}

/** Warning toast shown when a kanban move isn't allowed. Auto-dismisses after 4.5s. */
export default function MoveBlockedToast({ title, detail, onClose }: Props) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const t = window.setTimeout(() => onCloseRef.current(), 4500);
    return () => window.clearTimeout(t);
  }, [title, detail]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="mbt-toast"
      style={{ position: "fixed", left: "50%", bottom: 28, zIndex: 105, width: 460, maxWidth: "calc(100vw - 32px)", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 14, padding: "12px 14px 12px 12px", borderRadius: 18, background: "#0d0d0d", color: "#f5f5f0", boxShadow: "0 18px 44px rgba(0,0,0,0.3)", fontFamily: '"Syne", system-ui, sans-serif' }}
    >
      <style>{`
        @keyframes mbtIn { from { opacity: 0; transform: translate(-50%, 16px) } to { opacity: 1; transform: translate(-50%, 0) } }
        .mbt-toast { transform: translateX(-50%); animation: mbtIn .35s cubic-bezier(.16,1,.3,1) both; }
        @media (prefers-reduced-motion: reduce) { .mbt-toast { animation: none; } }
      `}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/warning-badge.png" alt="" width={44} height={44} style={{ flex: "none", display: "block" }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{title}</p>
        <p style={{ margin: "3px 0 0", fontSize: 13, lineHeight: 1.4, color: "rgba(245,245,240,0.7)" }}>{detail}</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar aviso" style={{ flex: "none", width: 32, height: 32, borderRadius: 16, border: 0, background: "rgba(245,245,240,0.1)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 18, lineHeight: 1, cursor: "pointer" }}>
        ×
      </button>
    </div>
  );
}
