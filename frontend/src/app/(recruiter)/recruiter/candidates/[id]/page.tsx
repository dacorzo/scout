"use client";

import { Suspense, use, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { api, apiAll, ApiError, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { fecha, iniciales } from "@/lib/format";
import type { PerfilDeEstudiante, VacanteEnLista } from "@/lib/types";
import { Badge, Btn, BtnLink, C, ErrorBox, H2, Loading, Notice, Page } from "@/components/ui";
import { PasoModal } from "@/components/Pasos";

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
      const cv = await api<{ nombre_archivo: string; liga: { url: string } }>(`/reclutador/candidatos/${id}/cv`);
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
  const invitables = vacantes.filter((v) => !enProceso.has(v.id));
  const verificada = s.empresa.estado_verificacion === "verificada";
  const fila = (l: string, x: ReactNode) =>
    x ? (
      <div key={l} className="m-stack" style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr)", gap: 12, padding: "8px 0", borderBottom: `1px solid ${C.border}`, fontSize: 14 }}>
        <dt style={{ color: C.muted }}>{l}</dt>
        <dd style={{ margin: 0 }}>{x}</dd>
      </div>
    ) : null;

  return (
    <Page
      eyebrow={<Link href="/recruiter/candidates" style={{ color: C.muted, textDecoration: "none" }}>← Candidatos</Link>}
      title={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
          <span aria-hidden style={{ width: 52, height: 52, flex: "none", borderRadius: "50%", background: C.forest, color: C.lime, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 18, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.foto_url ? <img src={p.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(p.nombre_completo)}
          </span>
          {p.nombre_completo}
        </span>
      }
      actions={
        <>
          <Btn onClick={verCV}>Ver CV</Btn>
          <Btn kind={p.guardado ? "secondary" : "dark"} onClick={guardar}>{p.guardado ? "★ Guardado" : "Guardar"}</Btn>
        </>
      }
      below={<p style={{ margin: "-12px 0 20px", fontSize: 15, color: C.muted }}>{[p.universidad?.nombre, p.carrera?.nombre, p.semestre ? `${p.semestre}.º semestre` : null, p.ciudad?.nombre].filter(Boolean).join(" · ")}</p>}
    >
      {msg && <div style={{ marginBottom: 16 }}><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {p.match && <div style={{ marginBottom: 16 }}><Badge tone={p.match.compatibilidad === "alta" ? "ok" : p.match.compatibilidad === "media" ? "warn" : "neutral"}>{p.match.porcentaje_match}% de match con la vacante</Badge></div>}
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 40, alignItems: "start" }}>
        <div>
          {(p.sobre_mi || p.bio) && (
            <section style={{ marginBottom: 24 }}>
              <H2>Sobre mí</H2>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{p.sobre_mi || p.bio}</p>
            </section>
          )}
          <section style={{ marginBottom: 24 }}>
            <H2>Experiencia</H2>
            {p.experiencias.length === 0 ? <p style={{ color: C.muted, fontSize: 14 }}>Sin experiencia registrada.</p> : p.experiencias.map((e) => (
              <div key={e.id} style={{ marginBottom: 12 }}>
                <p style={{ margin: 0, fontWeight: 700 }}>{e.puesto} · {e.organizacion}</p>
                <p style={{ margin: "2px 0 0", fontSize: 13, color: C.muted }}>{fecha(e.fecha_inicio)} – {e.fecha_fin ? fecha(e.fecha_fin) : "hoy"}</p>
                {e.descripcion && <p style={{ margin: "4px 0 0", fontSize: 14 }}>{e.descripcion}</p>}
              </div>
            ))}
          </section>
          {p.proyectos.length > 0 && (
            <section style={{ marginBottom: 24 }}>
              <H2>Proyectos</H2>
              {p.proyectos.map((x) => (
                <div key={x.id} style={{ marginBottom: 12 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>{x.titulo}{x.anio ? ` · ${x.anio}` : ""}</p>
                  {x.descripcion && <p style={{ margin: "4px 0 0", fontSize: 14 }}>{x.descripcion}</p>}
                  {x.enlace && <a href={x.enlace} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: C.forest }}>{x.enlace}</a>}
                </div>
              ))}
            </section>
          )}
          {p.actividades?.length > 0 && (
            <section style={{ marginBottom: 24 }}>
              <H2>Actividades</H2>
              {p.actividades.map((x) => (
                <p key={x.id} style={{ margin: "0 0 8px", fontSize: 14 }}><strong>{x.titulo}</strong>{x.organizacion ? ` · ${x.organizacion}` : ""}</p>
              ))}
            </section>
          )}
        </div>
        <aside>
          <dl style={{ margin: "0 0 24px" }}>
            {fila("Promedio", p.promedio)}
            {fila("Áreas de interés", p.areas_interes.map((a) => a.nombre).join(", "))}
            {fila("Habilidades", p.habilidades.map((h) => `${h.nombre}${h.nivel ? ` (${h.nivel})` : ""}`).join(", "))}
            {fila("Idiomas", p.idiomas.map((i) => `${i.nombre}${i.nivel ? ` (${i.nivel})` : ""}`).join(", "))}
            {fila("LinkedIn", p.linkedin_url && <a href={p.linkedin_url} target="_blank" rel="noreferrer" style={{ color: C.forest }}>{p.linkedin_url}</a>)}
            {fila("GitHub", p.github_url && <a href={p.github_url} target="_blank" rel="noreferrer" style={{ color: C.forest }}>{p.github_url}</a>)}
            {fila("Portafolio", p.portafolio_url && <a href={p.portafolio_url} target="_blank" rel="noreferrer" style={{ color: C.forest }}>{p.portafolio_url}</a>)}
          </dl>
          <H2>En tus vacantes</H2>
          {p.postulaciones.length === 0 ? (
            <p style={{ fontSize: 14, color: C.muted }}>No está en ninguna de tus vacantes.</p>
          ) : (
            <ul style={{ margin: "0 0 16px", padding: 0, listStyle: "none" }}>
              {p.postulaciones.map((x) => (
                <li key={x.id} style={{ padding: "8px 0", borderBottom: `1px solid ${C.border}`, fontSize: 14 }}>
                  <Link href={`/recruiter/vacancies/${x.vacante_id}?candidate=${x.id}`} style={{ color: C.ink, fontWeight: 600 }}>{x.vacante_titulo}</Link>
                  {x.es_super_like && " ★"}
                </li>
              ))}
            </ul>
          )}
          {verificada && invitables.length > 0 && (
            <div className="m-wrap" style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <select aria-label="Vacante para invitar" value={invitarA} onChange={(e) => setInvitarA(e.target.value)} style={{ flex: 1, height: 36, borderRadius: 8, border: `1px solid ${C.border}`, background: "#fff" }}>
                <option value="">Invitar a una vacante…</option>
                {invitables.map((v) => <option key={v.id} value={v.id}>{v.titulo}</option>)}
              </select>
              <Btn small kind="dark" disabled={!invitarA} onClick={() => setInvitando(true)}>Invitar</Btn>
            </div>
          )}
          {!verificada && <Notice tone="warn">Podrás invitar estudiantes cuando Scout verifique tu empresa.</Notice>}
          {invitables.length === 0 && vacantes.length > 0 && verificada && <p style={{ fontSize: 13, color: C.muted }}>Ya está en todas tus vacantes publicadas.</p>}
          {vacantes.length === 0 && verificada && <BtnLink small href="/recruiter/vacancies/new">Publica una vacante para invitarlo</BtnLink>}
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
    </Page>
  );
}
