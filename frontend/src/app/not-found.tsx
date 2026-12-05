"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScoutMark } from "@/components/scout-mark";

/** Falla 28: la página no encontrada, en español y con forma de regresar. */
export default function NotFound() {
  const router = useRouter();
  const regresar = () => (window.history.length > 1 ? router.back() : router.push("/"));
  return (
    <div style={{ minHeight: "100dvh", background: "#103713", color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box", fontFamily: '"Syne", system-ui, sans-serif' }}>
      <div style={{ maxWidth: 460, textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 28 }}>
          <ScoutMark />
        </div>
        <p style={{ margin: "0 0 10px", fontSize: 12, letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(245,245,240,0.6)" }}>Error 404</p>
        <h1 style={{ margin: "0 0 12px", fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>No encontramos esta página</h1>
        <p style={{ margin: "0 0 28px", fontSize: 16, lineHeight: 1.5, color: "rgba(245,245,240,0.75)" }}>Puede que el enlace esté mal escrito o que la página ya no exista.</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={regresar} style={{ height: 46, padding: "0 22px", border: 0, borderRadius: 999, background: "#abeb68", color: "#103713", fontSize: 15, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
            ← Regresar
          </button>
          <Link href="/" style={{ height: 46, padding: "0 22px", borderRadius: 999, border: "1.5px solid rgba(245,245,240,0.35)", color: "#f5f5f0", fontSize: 15, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            Ir al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
