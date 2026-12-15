"use client";

import type { CSSProperties, ReactNode } from "react";
import { fecha, iniciales } from "@/lib/format";
import type { PerfilDeEstudiante } from "@/lib/types";

/**
 * Lo que la empresa ve de un estudiante antes de que le aplique (mostró interés, invitado, sugerido, buscado,
 * guardado): la tarjeta verde del diseño original con su portada, foto, match, habilidades, «Sobre mí» y
 * experiencia. El CV, los proyectos, las ligas, el promedio y los idiomas llegan cuando aplica (el backend
 * tampoco los manda antes).
 */

export type Experiencia = { key: string; puesto: string; organizacion: string | null; inicio: string | null; fin: string | null; descripcion: string | null };

/** Experiencia y actividades en una sola lista: las actuales arriba y luego de la más reciente a la más vieja */
export function unaSolaExperiencia(p: Pick<PerfilDeEstudiante, "experiencias" | "actividades">): Experiencia[] {
  const todas: Experiencia[] = [
    ...p.experiencias.map((e) => ({ key: `x${e.id}`, puesto: e.puesto, organizacion: e.organizacion, inicio: e.fecha_inicio, fin: e.fecha_fin, descripcion: e.descripcion })),
    ...(p.actividades ?? []).map((a) => ({ key: `a${a.id}`, puesto: a.titulo, organizacion: a.organizacion, inicio: a.fecha_inicio, fin: a.fecha_fin, descripcion: a.descripcion })),
  ];
  const orden = (e: Experiencia) => (e.inicio && !e.fin ? "9999" : (e.fin ?? e.inicio ?? ""));
  return todas.sort((a, b) => orden(b).localeCompare(orden(a)));
}

/** La experiencia en el estilo del diseño original (cuadro verde con iniciales) */
export function ListaDeExperiencia({ items, tema = "dark" }: { items: Experiencia[]; tema?: "dark" | "light" }) {
  const muted = tema === "dark" ? "#b8c7b9" : "#6b6b6b";
  const soft = tema === "dark" ? "rgba(245,245,240,0.85)" : "#4d4d4d";
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 16 }}>
      {items.map((e) => (
        <li key={e.key} style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 14, alignItems: "start" }}>
          <span aria-hidden style={{ width: 44, height: 44, borderRadius: 12, background: tema === "dark" ? "#1a4a1e" : "#103713", color: "#abeb68", fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {iniciales(e.organizacion || e.puesto)}
          </span>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{e.puesto}</p>
            <p style={{ margin: "2px 0 0", fontSize: 13, color: muted }}>{[e.organizacion, e.inicio ? `${fecha(e.inicio)} – ${e.fin ? fecha(e.fin) : "hoy"}` : null].filter(Boolean).join(" · ")}</p>
            {e.descripcion && <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5, color: soft, whiteSpace: "pre-wrap" }}>{e.descripcion}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

const label: CSSProperties = { margin: "0 0 12px", fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: "#b8c7b9" };
const overlayBtn: CSSProperties = { border: 0, background: "rgba(13,13,13,0.5)", color: "#f5f5f0", fontFamily: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", height: 40, borderRadius: 20, fontSize: 14 };

/** La tarjeta verde de vista previa. `arriba`: botones sobre la portada (regresar); `abajo`: invitar, avisos. */
export function VistaPrevia({ perfil, onGuardar, arriba, abajo }: { perfil: PerfilDeEstudiante; onGuardar: () => void; arriba?: ReactNode; abajo?: ReactNode }) {
  const experiencia = unaSolaExperiencia(perfil);
  const necesarias = perfil.match?.necesarias;
  return (
    <div style={{ width: 640, maxWidth: "100%", margin: "0 auto", background: "#103713", color: "#f5f5f0", borderRadius: 28, boxShadow: "0 24px 64px rgba(0,0,0,0.25)", overflow: "hidden" }}>
      <div style={{ position: "relative", height: 210, background: "#bfe0c8", overflow: "hidden" }}>
        {perfil.portada_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={perfil.portada_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        ) : (
          <svg viewBox="0 0 1200 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ width: "100%", height: 210, display: "block" }}>
            <rect width="1200" height="260" fill="#bfe0c8" />
            <circle cx="260" cy="70" r="30" fill="#ffffff" />
            <polygon points="0,260 0,140 160,90 340,130 520,70 700,120 880,80 1060,125 1200,95 1200,260" fill="#7fae8a" />
            <polygon points="0,260 0,190 180,150 360,180 560,140 760,175 960,145 1200,170 1200,260" fill="#3f6b43" />
            <rect y="236" width="1200" height="24" fill="#103713" />
          </svg>
        )}
        <span style={{ position: "absolute", top: 16, left: 16, display: "flex", gap: 8 }}>{arriba}</span>
        <button type="button" onClick={onGuardar} aria-pressed={perfil.guardado} style={{ ...overlayBtn, position: "absolute", top: 16, right: 16, padding: "0 16px", gap: 6, background: perfil.guardado ? "#abeb68" : (overlayBtn.background as string), color: perfil.guardado ? "#0d0d0d" : "#f5f5f0", transition: "background 150ms, color 150ms" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill={perfil.guardado ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
          {perfil.guardado ? "Guardado" : "Guardar"}
        </button>
      </div>

      <div style={{ marginTop: -88, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
        {perfil.match?.porcentaje_match != null && (
          <span style={{ position: "relative", zIndex: 1, marginBottom: -14, background: "#abeb68", color: "#0d0d0d", padding: "6px 14px", borderRadius: 999, fontSize: 14, fontWeight: 800, transform: "rotate(-3deg)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
            {perfil.match.porcentaje_match}% match
          </span>
        )}
        <span aria-hidden style={{ width: 128, height: 128, boxSizing: "border-box", borderRadius: "50%", border: "4px solid #abeb68", background: "#1a4a1e", color: "#abeb68", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 42, fontWeight: 800, overflow: "hidden" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {perfil.foto_url ? <img src={perfil.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(perfil.nombre_completo)}
        </span>
      </div>

      <header style={{ textAlign: "center", padding: "18px 32px 8px" }}>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15 }}>{perfil.nombre_completo}</h1>
        <p style={{ margin: "6px 0 0", fontSize: 15, color: "#d4ddd4" }}>{[perfil.universidad?.siglas || perfil.universidad?.nombre, perfil.carrera?.nombre, perfil.semestre ? `${perfil.semestre}.º semestre` : null].filter(Boolean).join(" · ")}</p>
        {perfil.ciudad && <p style={{ margin: "4px 0 0", fontSize: 13, color: "#b8c7b9" }}>{perfil.ciudad.nombre}</p>}
        {perfil.bio && <p style={{ margin: "10px 0 0", fontSize: 15, color: "#f5f5f0" }}>{perfil.bio}</p>}
      </header>

      <div style={{ padding: "16px 32px 32px", display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ background: "#abeb68", color: "#0d0d0d", borderRadius: 20, padding: "18px 20px" }}>
            <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{perfil.match?.porcentaje_match != null ? `${perfil.match.porcentaje_match}%` : "—"}</p>
            <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.35 }}>{perfil.match ? "Compatibilidad con la vacante" : "Ábrelo desde una vacante para ver su match"}</p>
          </div>
          <div style={{ background: "#1a4a1e", borderRadius: 20, padding: "18px 20px" }}>
            <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{necesarias ? `${perfil.match?.necesarias_tiene ?? 0}/${necesarias}` : perfil.habilidades.length}</p>
            <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.35, color: "#d4ddd4" }}>{necesarias ? "Skills indispensables que tiene" : perfil.habilidades.length === 1 ? "habilidad en su perfil" : "habilidades en su perfil"}</p>
          </div>
        </div>

        {perfil.habilidades.length > 0 && (
          <section>
            <h2 style={label}>Habilidades</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
              {perfil.habilidades.map((h) => (
                <li key={h.id} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, background: h.nivel === "domina" ? "#abeb68" : "#1a4a1e", color: h.nivel === "domina" ? "#0d0d0d" : "#f5f5f0" }}>{h.nombre}</li>
              ))}
            </ul>
          </section>
        )}

        {perfil.sobre_mi && (
          <section>
            <h2 style={label}>Sobre mí</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "rgba(245,245,240,0.85)", whiteSpace: "pre-wrap" }}>{perfil.sobre_mi}</p>
          </section>
        )}

        <section>
          <h2 style={label}>Experiencia</h2>
          {experiencia.length ? <ListaDeExperiencia items={experiencia} /> : <p style={{ margin: 0, fontSize: 14, color: "#b8c7b9" }}>Sin experiencia registrada.</p>}
        </section>

        <p style={{ margin: 0, padding: "12px 16px", borderRadius: 14, background: "rgba(245,245,240,0.06)", fontSize: 13, lineHeight: 1.5, color: "#d4ddd4" }}>
          Su CV, proyectos y ligas los ves cuando aplique a esta vacante (o a cualquiera de las tuyas, si lo abres desde Candidatos).
        </p>

        {abajo}
      </div>
    </div>
  );
}
