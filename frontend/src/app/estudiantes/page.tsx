import Link from "next/link";
import { ScoutMark } from "@/components/scout-mark";

/** «¿Eres estudiante?» (falla 23): la app del estudiante todavía no está en las tiendas. */
export default function EstudiantesPage() {
  return (
    <div style={{ minHeight: "100vh", background: "#0F2410", color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ScoutMark />
          <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", color: "#abeb68" }}>scout</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>La app para estudiantes viene pronto</h1>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: "rgba(245,245,240,0.8)" }}>
          Scout para estudiantes es una app de celular. Todavía no está en la App Store ni en Google Play. Cuando esté lista, aquí vas a encontrar los enlaces para descargarla.
        </p>
        <p style={{ margin: 0, fontSize: 14, color: "rgba(245,245,240,0.6)" }}>Esta página web es para empresas que buscan practicantes.</p>
        <Link href="/" style={{ color: "#abeb68", fontWeight: 700 }}>← Regresar</Link>
      </div>
    </div>
  );
}
