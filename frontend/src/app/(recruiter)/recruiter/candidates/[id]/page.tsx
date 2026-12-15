"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { api, apiAll, ApiError, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { fecha, iniciales } from "@/lib/format";
import type { PerfilDeEstudiante, VacanteEnLista } from "@/lib/types";
import { Btn, BtnLink, C, ErrorBox, Loading, Notice, Page } from "@/components/ui";
import { PasoModal } from "@/components/Pasos";
import { unaSolaExperiencia, VistaPrevia } from "@/components/VistaPrevia";

/** Nivel de habilidad como lo ve el estudiante en su app */
const NIVEL: Record<string, string> = { domina: "avanzado", conoce: "intermedio", basico: "básico" };

/** Perfil del candidato como lo ve la empresa (GET /reclutador/candidatos/{id}), con su CV real (D17). */
export default function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return (
    <Suspense fallback={null}>
      <Perfil id={id} />
    </Suspense>
  );
}

type Perfil = PerfilDeEstudiante;

function Perfil({ id }: { id: string }) {
  const s = useReady();
  const vacante = useSearchParams().get("vacante");
  const [p, setP] = useState<Perfil | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [vacantes, setVacantes] = useState<VacanteEnLista[]>([]);
  const [invitarA, setInvitarA] = useState("");
  const [invitando, setInvitando] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api<Perfil>(`/reclutador/candidatos/${id}${vacante && /^\d+$/.test(vacante) ? `?vacante_id=${vacante}` : ""}`)
      .then(setP)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? "Este estudiante no existe o ya no tiene su perfil visible para empresas." : errorMessage(e)));
  }, [id, vacante]);
  useEffect(load, [load]);
  useEffect(() => {
    apiAll<VacanteEnLista>("/reclutador/vacantes?estado=activa").then(setVacantes).catch(() => setVacantes([]));
  }, []);

  const guardar = async () => {
    if (!p) return;
    setMsg(null);
    try {
      await api(`/reclutador/candidatos/${id}/guardado`, { method: p.guardado ? "DELETE" : "PUT" });
      setP({ ...p, guardado: !p.guardado });
      setMsg({ tone: "ok", text: p.guardado ? "Lo quitaste de guardados." : "Guardado: lo encuentras en Candidatos → Guardados." });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  /** D17: liga temporal al CV predeterminado, pedida justo antes de abrir. */
  const verCV = async () => {
    setMsg(null);
    try {
      const cv = await api<{ nombre_archivo: string; liga: { url: string } }>(`/reclutador/candidatos/${id}/cv${vacante && /^\d+$/.test(vacante) ? `?vacante_id=${vacante}` : ""}`);
      const w = window.open(cv.liga.url, "_blank");
      if (w) w.opener = null;
      else window.location.href = cv.liga.url;
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  if (!s) return null;
  if (error) return <Page title="Candidato"><ErrorBox message={error} /></Page>;
  if (!p) return <Page title=""><Loading /></Page>;
  const enProceso = new Set(p.postulaciones.map((x) => x.vacante_id));
  const experiencia = unaSolaExperiencia(p);
  const invitables = vacantes.filter((v) => !enProceso.has(v.id));
  const verificada = s.empresa.estado_verificacion === "verificada";

  // Antes de que aplique a una de tus vacantes: sólo la vista previa (el backend tampoco manda lo demás)
  if (!p.perfil_completo_visible) {
    return (
      <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "32px 40px 64px", boxSizing: "border-box", minWidth: 0 }}>
        {msg && <div style={{ maxWidth: 640, margin: "0 auto 16px" }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        <VistaPrevia
          perfil={p}
          onGuardar={guardar}
          arriba={
            <Link href="/recruiter/candidates" style={{ height: 40, padding: "0 16px 0 12px", borderRadius: 20, background: "rgba(13,13,13,0.5)", color: C.off, fontSize: 14, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M11 6l-6 6 6 6" /></svg>
              Candidatos
            </Link>
          }
          abajo={
            <section>
              <h2 style={{ margin: "0 0 12px", fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: "#b8c7b9" }}>En tus vacantes</h2>
              {p.postulaciones.length === 0 ? (
                <p style={{ margin: "0 0 12px", fontSize: 14, color: "#b8c7b9" }}>No está en ninguna de tus vacantes.</p>
              ) : (
                <ul style={{ margin: "0 0 12px", padding: 0, listStyle: "none" }}>
                  {p.postulaciones.map((x) => (
                    <li key={x.id} style={{ borderBottom: "1px solid rgba(245,245,240,0.12)" }}>
                      <Link href={`/recruiter/vacancies/${x.vacante_id}?candidate=${x.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", color: C.off, textDecoration: "none", fontSize: 14 }}>
                        <span style={{ fontWeight: 600, minWidth: 0 }}>{x.vacante_titulo}{x.es_super_like && " ★"}</span>
                        <span style={{ color: "#b8c7b9", whiteSpace: "nowrap" }}>{G2[x.estado] ?? x.estado}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {verificada && invitables.length > 0 && (
                <div style={{ display: "flex", gap: 8 }}>
                  <select aria-label="Vacante para invitar" value={invitarA} onChange={(e) => setInvitarA(e.target.value)} style={{ flex: "1 1 0", minWidth: 0, width: "100%", height: 52, padding: "0 14px", borderRadius: 26, border: 0, background: "#1a4a1e", color: C.off, fontFamily: "inherit", fontSize: 14, textOverflow: "ellipsis" }}>
                    <option value="">Invitar a una vacante…</option>
                    {invitables.map((v) => <option key={v.id} value={v.id}>{v.titulo}</option>)}
                  </select>
                  <button type="button" disabled={!invitarA} onClick={() => setInvitando(true)} style={{ flex: "none", height: 52, padding: "0 22px", borderRadius: 26, border: 0, background: invitarA ? C.lime : "rgba(245,245,240,0.12)", color: invitarA ? C.ink : "rgba(245,245,240,0.55)", fontFamily: "inherit", fontSize: 15, fontWeight: 700, cursor: invitarA ? "pointer" : "not-allowed" }}>
                    Invitar a aplicar →
                  </button>
                </div>
              )}
              {!verificada && <Notice tone="warn">Podrás invitar estudiantes cuando Scout verifique tu empresa.</Notice>}
              {invitables.length === 0 && vacantes.length > 0 && verificada && <p style={{ margin: 0, fontSize: 13, color: "#b8c7b9" }}>Ya está en todas tus vacantes publicadas.</p>}
            </section>
          }
        />
        {invitando && (
          <PasoModal
            paso="invitar"
            quien={{ estudianteId: p.id, nombre: p.nombre_completo, vacanteId: Number(invitarA) }}
            onClose={() => setInvitando(false)}
            onDone={() => {
              setInvitando(false);
              setInvitarA("");
              setMsg({ tone: "ok", text: "Invitación mandada." });
              load();
            }}
          />
        )}
      </div>
    );
  }

  const label: React.CSSProperties = { margin: "0 0 14px", fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: C.muted };
  const enVacante = p.match ? p.postulaciones.find((x) => String(x.vacante_id) === vacante) : undefined;
  const meta = [p.semestre ? `${p.semestre}.º semestre` : null, p.ciudad?.nombre, p.promedio ? `Promedio ${p.promedio}` : null, p.idiomas.length ? p.idiomas.map((i) => `${i.nombre}${i.nivel ? ` ${i.nivel}` : ""}`).join(", ") : null].filter(Boolean) as string[];
  const enlaces = [
    ["LinkedIn", p.linkedin_url],
    ["GitHub", p.github_url],
    ["Portafolio", p.portafolio_url],
  ].filter(([, u]) => u) as [string, string][];

  return (
    <div className="page-sheet" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, overflow: "hidden", paddingBottom: 56, minWidth: 0 }}>
      <style>{`.cp-pill:hover { filter: brightness(1.08); } .cp-pill:focus-visible, .cp-row:focus-visible { outline: 2px solid #103713; outline-offset: 3px; } .cp-row:hover { background: #ecece6; }`}</style>
      {/* Portada con regresar y guardar */}
      <div style={{ position: "relative" }}>
        <MountainBanner seed={p.nombre_completo} />
        <Link href="/recruiter/candidates" className="cp-pill" style={{ position: "absolute", top: 20, left: 24, height: 40, padding: "0 16px 0 12px", borderRadius: 20, background: "rgba(13,13,13,0.55)", color: C.off, fontSize: 14, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" /><path d="M11 6l-6 6 6 6" />
          </svg>
          Candidatos
        </Link>
        <span style={{ position: "absolute", top: 20, right: 24, display: "flex", gap: 10 }}>
          <button type="button" className="cp-pill" onClick={verCV} style={{ height: 40, padding: "0 16px", borderRadius: 20, border: 0, background: "rgba(13,13,13,0.55)", color: C.off, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
            Ver CV
          </button>
          <button
            type="button"
            className="cp-pill"
            onClick={guardar}
            aria-pressed={p.guardado}
            style={{ height: 40, padding: "0 16px 0 14px", borderRadius: 20, border: 0, background: p.guardado ? C.lime : "rgba(13,13,13,0.55)", color: p.guardado ? C.ink : C.off, fontFamily: "inherit", fontSize: 14, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", transition: "background 150ms, color 150ms" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={p.guardado ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
            {p.guardado ? "Guardado" : "Guardar"}
          </button>
        </span>
      </div>

      {/* Foto, nombre y etapa */}
      <div className="m-stack m-pad" style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 32, alignItems: "end" }}>
        <div style={{ position: "relative", marginTop: -96 }}>
          {p.match && (
            <span style={{ position: "absolute", left: "50%", top: -14, zIndex: 2, transform: "translateX(-50%) rotate(-3deg)", whiteSpace: "nowrap", height: 28, padding: "0 12px", borderRadius: 6, background: C.lime, color: C.ink, fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center" }}>
              {p.match.porcentaje_match != null ? `${p.match.porcentaje_match}% match · ${p.match.compatibilidad === "alta" ? "Alta" : p.match.compatibilidad === "media" ? "Media" : "Baja"}` : "Sin match"}
            </span>
          )}
          <span aria-hidden style={{ width: 176, height: 176, boxSizing: "border-box", borderRadius: 25, border: `5px solid ${C.lime}`, background: C.forest, color: C.lime, fontSize: 64, fontWeight: 800, letterSpacing: "-0.05em", boxShadow: "0 16px 36px rgba(0,0,0,0.2)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.foto_url ? <img src={p.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(p.nombre_completo)}
          </span>
        </div>
        <div style={{ minWidth: 0, paddingTop: 20 }}>
          <h1 style={{ margin: 0, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
            <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1, overflowWrap: "anywhere" }}>{p.nombre_completo}</span>
            {enVacante?.es_super_like && <span style={{ height: 30, padding: "0 12px", borderRadius: 15, background: C.forest, color: C.lime, fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>★ Super like</span>}
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 19 }}>{[p.carrera?.nombre, p.universidad?.nombre].filter(Boolean).join(" · ")}</p>
          {p.bio && <p style={{ margin: "6px 0 0", fontSize: 16, color: "#4d4d4d" }}>{p.bio}</p>}
        </div>
        {enVacante && (
          <span style={{ marginBottom: 10, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>
            <span aria-hidden style={{ width: 10, height: 10, borderRadius: 5, background: C.lime }} />
            {G2[enVacante.estado] ?? enVacante.estado}
          </span>
        )}
      </div>

      {/* Datos en una línea */}
      {meta.length > 0 && (
        <div className="m-pad" style={{ padding: "20px 40px 0", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, fontSize: 14, color: C.muted }}>
          {meta.map((x, i) => (
            <span key={x} style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
              {i > 0 && <span aria-hidden style={{ width: 1, height: 14, background: "#d4d4cd" }} />}
              {x}
            </span>
          ))}
        </div>
      )}

      {msg && <div className="m-pad" style={{ padding: "20px 40px 0" }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      {/* Cifras */}
      <div className="m-2col m-pad" style={{ padding: "28px 40px 0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 14 }}>
        <Stat value={p.match?.porcentaje_match != null ? String(p.match.porcentaje_match) : "—"} suffix={p.match?.porcentaje_match != null ? "%" : undefined} caption={p.match ? "Compatibilidad con la vacante" : "Abre su perfil desde una vacante para ver su match"} bg={C.lime} fg={C.ink} />
        <Stat value={p.match?.necesarias ? String(p.match.necesarias_tiene ?? 0) : "—"} suffix={p.match?.necesarias ? `/${p.match.necesarias}` : undefined} caption="Skills indispensables que cumple" bg={C.forest} fg={C.off} />
        <Stat value={String(p.habilidades.length)} caption={p.habilidades.length === 1 ? "habilidad en su perfil" : "habilidades en su perfil"} bg={C.ink} fg={C.off} />
        <Stat value={String(p.postulaciones.length)} caption={p.postulaciones.length === 1 ? "vacante tuya en la que está" : "vacantes tuyas en las que está"} bg="#ffffff" fg={C.ink} border={`1px solid ${C.border}`} />
      </div>

      <div className="m-stack m-pad" style={{ padding: "36px 40px 0", display: "grid", gridTemplateColumns: "minmax(0, 62fr) minmax(0, 38fr)", gap: 56, alignItems: "start" }}>
        {/* Izquierda: su historia */}
        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          {(p.sobre_mi || p.bio) && (
            <section>
              <h2 style={label}>Sobre mí</h2>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, color: "#262626", whiteSpace: "pre-wrap" }}>{p.sobre_mi || p.bio}</p>
            </section>
          )}
          <section>
            <h2 style={label}>Experiencia</h2>
            {experiencia.length === 0 ? (
              <p style={{ margin: 0, color: C.muted, fontSize: 14 }}>Sin experiencia registrada.</p>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 18 }}>
                {experiencia.map((e) => (
                  <li key={e.key} style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 14, alignItems: "start" }}>
                    <span aria-hidden style={{ width: 44, height: 44, borderRadius: 12, background: C.forest, color: C.lime, fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {iniciales(e.organizacion || e.puesto)}
                    </span>
                    <div>
                      <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{e.puesto}</p>
                      <p style={{ margin: "2px 0 0", fontSize: 14, color: C.muted }}>{[e.organizacion, e.inicio ? `${fecha(e.inicio)} – ${e.fin ? fecha(e.fin) : "hoy"}` : null].filter(Boolean).join(" · ")}</p>
                      {e.descripcion && <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.5, color: "#4d4d4d" }}>{e.descripcion}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {p.proyectos.length > 0 && (
            <section>
              <h2 style={label}>Proyectos</h2>
              <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
                {p.proyectos.map((x, i) => (
                  <article key={x.id} style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 18, overflow: "hidden", display: "flex", flexDirection: "column" }}>
                    <ProjectGraphic variant={i % 2} />
                    <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", flex: 1 }}>
                      {(x.anio || x.categoria) && <p style={{ margin: 0, fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: C.muted }}>{[x.anio, x.categoria].filter(Boolean).join(" · ")}</p>}
                      <p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em" }}>{x.titulo}</p>
                      {x.descripcion && <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.5, color: "#4d4d4d", flex: 1 }}>{x.descripcion}</p>}
                      {x.herramientas && <p style={{ margin: "16px 0 0", fontSize: 13, color: C.muted }}>{x.herramientas}</p>}
                      {x.enlace && <a href={x.enlace} target="_blank" rel="noreferrer" style={{ marginTop: 8, fontSize: 13, color: C.forest, overflowWrap: "anywhere" }}>{x.enlace}</a>}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Derecha: CV, datos y tus vacantes */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 36, minWidth: 0 }}>
          <section>
            <h2 style={label}>CV</h2>
            <div style={{ background: C.forest, color: C.off, borderRadius: 22, padding: 20, display: "flex", alignItems: "center", gap: 16 }}>
              <span aria-hidden style={{ width: 56, height: 72, flex: "none", borderRadius: 8, background: "#fff", transform: "rotate(-3deg)", boxShadow: "0 8px 18px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", gap: 5, padding: "10px 8px", boxSizing: "border-box" }}>
                <span style={{ height: 4, width: "70%", background: C.ink, borderRadius: 2 }} />
                <span style={{ height: 2, width: 18, background: C.lime }} />
                {[90, 80, 85, 60].map((w) => <span key={w} style={{ height: 2, width: `${w}%`, background: "#d4d4cd", borderRadius: 1 }} />)}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, color: "#d4ddd4" }}>Su CV predeterminado, con una liga que dura 10 minutos.</span>
              <button type="button" className="cp-pill" onClick={verCV} style={{ height: 40, padding: "0 16px", borderRadius: 20, border: 0, background: C.lime, color: C.ink, fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer", flex: "none" }}>Ver CV</button>
            </div>
          </section>

          {p.habilidades.length > 0 && (
            <section>
              <h2 style={label}>Habilidades</h2>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
                {p.habilidades.map((h) => (
                  <li key={h.id} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, background: h.nivel === "domina" ? C.forest : "#fff", color: h.nivel === "domina" ? C.lime : C.ink, border: h.nivel === "domina" ? "none" : `1px solid ${C.border}` }}>
                    {h.nombre}
                    {h.nivel && <span style={{ opacity: 0.65, fontSize: 12 }}> · {NIVEL[h.nivel] ?? h.nivel}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(p.areas_interes.length > 0 || enlaces.length > 0) && (
            <section>
              <h2 style={label}>Le interesa</h2>
              {p.areas_interes.length > 0 && <p style={{ margin: "0 0 12px", fontSize: 15, lineHeight: 1.5 }}>{p.areas_interes.map((a) => a.nombre).join(" · ")}</p>}
              {enlaces.map(([l, u]) => (
                <a key={l} href={u} target="_blank" rel="noreferrer" className="cp-row" style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 8px", margin: "0 -8px", borderRadius: 10, borderBottom: `1px solid ${C.border}`, color: C.ink, textDecoration: "none", fontSize: 14 }}>
                  <span style={{ color: C.muted }}>{l}</span>
                  <span style={{ fontWeight: 600, color: C.forest, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{u.replace(/^https?:\/\/(www\.)?/, "")}</span>
                </a>
              ))}
            </section>
          )}

          <section>
            <h2 style={label}>En tus vacantes</h2>
            {p.postulaciones.length === 0 ? (
              <p style={{ margin: "0 0 12px", fontSize: 14, color: C.muted }}>No está en ninguna de tus vacantes.</p>
            ) : (
              <ul style={{ margin: "0 0 12px", padding: 0, listStyle: "none" }}>
                {p.postulaciones.map((x) => (
                  <li key={x.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                    <Link href={`/recruiter/vacancies/${x.vacante_id}?candidate=${x.id}`} className="cp-row" style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 8px", margin: "0 -8px", borderRadius: 10, color: C.ink, textDecoration: "none", fontSize: 14 }}>
                      <span style={{ fontWeight: 600, minWidth: 0 }}>{x.vacante_titulo}{x.es_super_like && " ★"}</span>
                      <span style={{ color: C.muted, whiteSpace: "nowrap" }}>{G2[x.estado] ?? x.estado}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {verificada && invitables.length > 0 && (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <select aria-label="Vacante para invitar" value={invitarA} onChange={(e) => setInvitarA(e.target.value)} style={{ flex: "1 1 0", minWidth: 0, width: "100%", height: 44, padding: "0 12px", borderRadius: 12, border: "1.5px solid #d4d4cd", background: "#fff", fontFamily: "inherit", fontSize: 14, textOverflow: "ellipsis" }}>
                  <option value="">Invitar a una vacante…</option>
                  {invitables.map((v) => <option key={v.id} value={v.id}>{v.titulo}</option>)}
                </select>
                <div style={{ flexShrink: 0 }}>
                  <Btn kind="dark" disabled={!invitarA} onClick={() => setInvitando(true)}>Invitar</Btn>
                </div>
              </div>
            )}
            {!verificada && <Notice tone="warn">Podrás invitar estudiantes cuando Scout verifique tu empresa.</Notice>}
            {invitables.length === 0 && vacantes.length > 0 && verificada && <p style={{ fontSize: 13, color: C.muted }}>Ya está en todas tus vacantes publicadas.</p>}
            {vacantes.length === 0 && verificada && <BtnLink small href="/recruiter/vacancies/new">Publica una vacante para invitarlo</BtnLink>}
          </section>
        </aside>
      </div>

      {invitando && (
        <PasoModal
          paso="invitar"
          quien={{ estudianteId: p.id, nombre: p.nombre_completo, vacanteId: Number(invitarA) }}
          onClose={() => setInvitando(false)}
          onDone={() => {
            setInvitando(false);
            setInvitarA("");
            setMsg({ tone: "ok", text: "Invitación mandada." });
            load();
          }}
        />
      )}
    </div>
  );
}

const G2: Record<string, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró" };

/** Portada de montañas del diseño original (cambia con el nombre, siempre igual para la misma persona) */
function MountainBanner({ seed }: { seed: string }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  let x = Math.abs(h) || 1;
  const rand = () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
  const W = 1200;
  const ridge = (base: number, amp: number, step: number) => {
    const pts: string[] = ["0,260"];
    for (let i = 0; i <= W; i += step) pts.push(`${i},${Math.round(base - rand() * amp)}`);
    pts.push(`${W},260`);
    return pts.join(" ");
  };
  const far = ridge(170, 90, 120);
  const near = ridge(225, 70, 90);
  const sunX = 180 + rand() * 840;
  const sunY = 55 + rand() * 30;
  return (
    <svg viewBox={`0 0 ${W} 260`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ width: "100%", height: 260, display: "block" }}>
      <rect width={W} height="260" fill="#bfe0c8" />
      <circle cx={sunX} cy={sunY} r="30" fill="#ffffff" />
      <polygon points={far} fill="#7fae8a" />
      <polygon points={near} fill="#3f6b43" />
      <rect y="236" width={W} height="24" fill="#103713" />
    </svg>
  );
}

function ProjectGraphic({ variant }: { variant: number }) {
  const bars = variant === 0 ? [30, 48, 40, 62, 54] : [52, 36, 58, 44, 66];
  const line = variant === 0 ? "20,70 80,58 140,62 200,40 260,30 320,18" : "20,40 80,52 140,34 200,46 260,24 320,30";
  return (
    <svg viewBox="0 0 340 96" preserveAspectRatio="none" aria-hidden="true" style={{ width: "100%", height: 96, display: "block", background: "#103713" }}>
      {bars.map((h, i) => (
        <rect key={i} x={24 + i * 22} y={86 - h} width="12" height={h} rx="2" fill="#abeb68" opacity="0.35" />
      ))}
      <polyline points={line} fill="none" stroke="#abeb68" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Stat({ value, suffix, caption, bg, fg, border }: { value: string; suffix?: string; caption: string; bg: string; fg: string; border?: string }) {
  return (
    <div style={{ minHeight: 140, boxSizing: "border-box", borderRadius: 20, padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between", background: bg, color: fg, border: border ?? "none" }}>
      <p style={{ margin: 0, fontSize: 56, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>
        {value}
        {suffix && <span style={{ fontSize: 26, opacity: 0.55, letterSpacing: "-0.02em" }}>{suffix}</span>}
      </p>
      <p style={{ margin: "14px 0 0", fontSize: 14, lineHeight: 1.35 }}>{caption}</p>
    </div>
  );
}
