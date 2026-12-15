"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { conZonaMx, DOCUMENTO, dinero, fecha, fechaHora, hace, iniciales, MODALIDAD } from "@/lib/format";
import type { DocumentoEnviado, Entrevista, EstadoPostulacion, Match, Nota, PerfilDeEstudiante, Postulacion, Vacante } from "@/lib/types";
import { REQUISITO } from "@/components/Tablero";
import { ErrorBox, Notice } from "@/components/ui";
import { PasoModal, type Paso } from "@/components/Pasos";
import { textoDeEspera } from "@/components/Espera";
import { ListaDeExperiencia, unaSolaExperiencia } from "@/components/VistaPrevia";

/**
 * Ficha de una postulación con el diseño original:
 *  - Antes de aplicar (mostró interés, invitado, sugerido): la tarjeta verde al centro, con la portada del
 *    estudiante, su foto y el match, cifras, «¿Por qué este puesto?», habilidades y «Sobre mí».
 *  - Ya aplicó (aplicó, entrevista, oferta, contratado): la hoja que sube desde abajo con sus documentos a la
 *    izquierda, sus respuestas, notas e historial a la derecha y la barra verde para moverlo.
 * Todo sale de GET /reclutador/postulaciones/{id} (D15–D17); el perfil del estudiante (portada, habilidades,
 * «Sobre mí», Guardar) de GET /reclutador/candidatos/{id}, y las habilidades que pide la vacante de su detalle.
 * Los documentos usan la liga temporal del backend (dura 10 minutos; se pide otra si ya caducó).
 */

const APLICADOS: EstadoPostulacion[] = ["aplico", "entrevista", "oferta", "contratado"];
const G2: Record<string, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró" };
const etiqueta = (e: string) => G2[e] ?? e;

type Tema = "dark" | "light";
const T = {
  dark: { text: "#f5f5f0", muted: "#b8c7b9", soft: "rgba(245,245,240,0.85)", card: "#1a4a1e", border: "transparent", label: "#b8c7b9", link: "#abeb68", danger: "#ffb4a8" },
  light: { text: "#0d0d0d", muted: "#6b6b6b", soft: "#262626", card: "#ffffff", border: "#e8e8e3", label: "#3f7a1c", link: "#103713", danger: "#c0392b" },
};

const CSS = `
@keyframes cpFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes cpPop { from { opacity: 0; transform: translateY(12px) scale(0.98) } to { opacity: 1; transform: none } }
@keyframes cpUp { from { transform: translateY(100%) } to { transform: translateY(0) } }
@keyframes cpDown { from { transform: translateY(0) } to { transform: translateY(100%) } }
@keyframes cpOut { from { opacity: 1 } to { opacity: 0 } }
.cp-scrim { animation: cpFade 250ms ease-out both; }
.cp-scrim.is-closing { animation: cpOut 300ms ease both; }
.cp-card { animation: cpPop 300ms cubic-bezier(0.16,1,0.3,1) both; }
.cp-sheet { animation: cpUp 450ms cubic-bezier(0.16,1,0.3,1) both; }
.cp-sheet.is-closing { animation: cpDown 300ms cubic-bezier(0.7,0,0.84,0) both; }
.cp-pill { transition: background 150ms, color 150ms, border-color 150ms, filter 150ms; font-family: inherit; }
.cp-pill:hover:not(:disabled) { filter: brightness(1.08); }
.cp-pill:focus-visible, .cp-link:focus-visible, .cp-tab:focus-visible { outline: 2px solid #abeb68; outline-offset: 2px; }
.cp-round:hover:not(:disabled) { border-color: #0d0d0d !important; }
.cp-x:hover { background: #0d0d0d !important; color: #f5f5f0 !important; border-color: #0d0d0d !important; }
.cp-tab { transition: opacity 150ms ease, transform 150ms ease; }
.cp-tab.is-inactive { opacity: 0.55; }
.cp-tab.is-inactive:hover { opacity: 1; transform: translateY(-2px); }
.cp-viewer-btn:hover { color: #abeb68 !important; }
.cp-in { box-sizing: border-box; width: 100%; padding: 12px 14px; border-radius: 10px; font-family: inherit; font-size: 15px; outline: none; resize: vertical; }
.cp-in.dark { border: 1.5px solid rgba(245,245,240,0.18); background: #1a4a1e; color: #f5f5f0; }
.cp-in.dark:focus { border-color: #abeb68; }
.cp-in.dark::placeholder { color: rgba(245,245,240,0.45); }
.cp-in.light { border: 1px solid #e8e8e3; background: #ffffff; color: #0d0d0d; }
.cp-in.light:focus { border-color: #0d0d0d; }
.cp-in.light::placeholder { color: #a3a39d; }
@media (max-width: 900px) { .cp-body { grid-template-columns: minmax(0, 1fr) !important; overflow-y: auto; } .cp-viewer { min-height: 70vh; } .cp-bar { grid-template-columns: 1fr !important; } .cp-top { grid-template-columns: 1fr auto !important; } .cp-top-stage { display: none !important; } }
@media (prefers-reduced-motion: reduce) { .cp-scrim, .cp-card, .cp-sheet, .cp-sheet.is-closing, .cp-scrim.is-closing { animation-duration: 1ms; } }
`;

type PillKind = "primary" | "outline" | "danger" | "quiet" | "ink";
function Pill({ kind = "outline", tema = "dark", children, small, style, ...rest }: { kind?: PillKind; tema?: Tema; small?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const t = T[tema];
  const look: Record<PillKind, CSSProperties> = {
    primary: { background: "#abeb68", color: "#0d0d0d", border: "1px solid transparent", fontWeight: 700 },
    ink: { background: "#0d0d0d", color: "#f5f5f0", border: "1px solid transparent", fontWeight: 700 },
    outline: { background: "transparent", color: t.text, border: `1px solid ${tema === "dark" ? "rgba(245,245,240,0.4)" : "#d4d4cd"}`, fontWeight: tema === "dark" ? 400 : 600 },
    danger: { background: "transparent", color: t.danger, border: `1px solid ${tema === "dark" ? "rgba(255,180,168,0.5)" : "#f3c7c1"}`, fontWeight: 600 },
    quiet: { background: tema === "dark" ? "rgba(245,245,240,0.08)" : "#f1f1ec", color: t.text, border: "1px solid transparent", fontWeight: 600 },
  };
  return (
    <button type="button" className="cp-pill" {...rest} style={{ height: small ? 34 : 52, padding: small ? "0 14px" : "0 22px", borderRadius: small ? 17 : 26, fontSize: small ? 13 : 15, cursor: rest.disabled ? "not-allowed" : "pointer", opacity: rest.disabled ? 0.5 : 1, whiteSpace: "nowrap", ...look[kind], ...style }}>
      {children}
    </button>
  );
}

export default function CandidatoPanel({ postulacionId, onClose, onChanged, lista, onNavigate }: { postulacionId: number; onClose: () => void; onChanged: () => void; lista?: number[]; onNavigate?: (id: number) => void }) {
  const s = useReady();
  const [p, setP] = useState<Postulacion | null>(null);
  const [perfil, setPerfil] = useState<PerfilDeEstudiante | null>(null);
  const [pide, setPide] = useState<Vacante["habilidades"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [paso, setPaso] = useState<Paso | null>(null);
  const [respaldo, setRespaldo] = useState<{ url: string; nombre: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const load = useCallback(() => {
    setError(null);
    return api<Postulacion>(`/reclutador/postulaciones/${postulacionId}`)
      .then((x) => {
        setP(x);
        return x;
      })
      .catch((e) => {
        setError(errorMessage(e));
        return null;
      });
  }, [postulacionId]);
  useEffect(() => {
    setP(null);
    setPerfil(null);
    setMsg(null);
    setRespaldo(null);
    load();
  }, [load]);

  // Perfil del estudiante (portada, habilidades, «Sobre mí», guardado, match) y lo que pide la vacante
  const estudianteId = p?.estudiante.id;
  const vacanteId = p?.vacante_id;
  useEffect(() => {
    if (!estudianteId || !vacanteId) return;
    api<PerfilDeEstudiante>(`/reclutador/candidatos/${estudianteId}?vacante_id=${vacanteId}`).then(setPerfil).catch(() => null);
    api<Vacante>(`/reclutador/vacantes/${vacanteId}`).then((v) => setPide(v.habilidades)).catch(() => null);
  }, [estudianteId, vacanteId]);

  const aplicada = !!p && (APLICADOS.includes(p.estado) || !!p.aplico_en);

  // La hoja sale deslizándose hacia abajo; la tarjeta se cierra de inmediato
  const cerrar = useCallback(() => {
    if (!aplicada) return onClose();
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(onClose, 300);
  }, [aplicada, onClose]);

  const idx = lista?.indexOf(postulacionId) ?? -1;
  const anterior = lista && idx > 0 ? lista[idx - 1] : null;
  const siguiente = lista && idx >= 0 && idx < lista.length - 1 ? lista[idx + 1] : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paso) return;
      const t = e.target as HTMLElement;
      const escribiendo = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if (e.key === "Escape") cerrar();
      else if (!escribiendo && e.key === "ArrowLeft" && anterior !== null) onNavigate?.(anterior);
      else if (!escribiendo && e.key === "ArrowRight" && siguiente !== null) onNavigate?.(siguiente);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [cerrar, paso, anterior, siguiente, onNavigate]);

  const accion = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    try {
      await fn();
      await load();
      onChanged();
      if (ok) setMsg({ tone: "ok", text: ok });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  /** D17: la liga dura 10 minutos, así que se pide de nuevo justo antes de abrir. */
  const abrir = async (doc: DocumentoEnviado, descargar: boolean) => {
    setMsg(null);
    setRespaldo(null);
    try {
      const fresca = await api<Postulacion>(`/reclutador/postulaciones/${postulacionId}`);
      const liga = fresca.documentos.find((d) => d.tipo === doc.tipo)?.liga?.url;
      if (!liga) return setMsg({ tone: "error", text: "No pudimos abrir el documento. Inténtalo de nuevo." });
      const url = descargar ? `${liga}${liga.includes("?") ? "&" : "?"}download=${encodeURIComponent(doc.nombre_archivo)}` : liga;
      // Si el navegador bloquea la ventana, queda un enlace para abrirlo a mano
      const w = window.open(url, "_blank");
      if (w) w.opener = null;
      else setRespaldo({ url, nombre: doc.nombre_archivo });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  const guardar = async () => {
    if (!perfil) return;
    try {
      await api(`/reclutador/candidatos/${perfil.id}/guardado`, { method: perfil.guardado ? "DELETE" : "PUT" });
      setPerfil({ ...perfil, guardado: !perfil.guardado });
    } catch (e) {
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  const est = p?.estado;
  const botones: [Paso, string][] = !p
    ? []
    : est === "interesado"
      ? [["invitar", "Invitar a aplicar"], ["rechazar", "Rechazar"]]
      : est === "invitado"
        ? [["rechazar", "Rechazar"]]
        : est === "aplico"
          ? [["entrevista", "Entrevista"], ["rechazar", "Rechazar"]]
          : est === "entrevista"
            ? [["oferta", "Oferta"], ["entrevista", "Otra entrevista"], ["rechazar", "Rechazar"]]
            : est === "oferta" && p.oferta?.estado === "pendiente"
              ? [["retirar_oferta", "Retirar oferta"]]
              : [];
  const espera = est === "invitado" ? "Esperando su aplicación" : est === "oferta" && p?.oferta?.estado === "pendiente" ? "Oferta enviada" : est === "contratado" ? "Contratado" : est && ["rechazado", "declinado", "retirado", "cerrado"].includes(est) ? p?.etiqueta_reclutador : p?.espera?.nivel ? textoDeEspera(p.espera) : null;

  const pasoModal = paso && p && (
    <PasoModal
      paso={paso}
      quien={{ postulacionId: p.id, estudianteId: p.estudiante.id, nombre: p.estudiante.nombre_completo, vacanteId: p.vacante_id, ofertaId: p.oferta?.id }}
      onClose={() => setPaso(null)}
      onDone={(nueva) => {
        setPaso(null);
        if (nueva) setP(nueva);
        load();
        onChanged();
        setMsg({ tone: "ok", text: "Listo." });
      }}
    />
  );

  const avisos = (
    <>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {respaldo && (
        <Notice>
          Tu navegador bloqueó la ventana.{" "}
          <a href={respaldo.url} target="_blank" rel="noreferrer" style={{ color: "#103713", fontWeight: 700 }}>Abrir {respaldo.nombre}</a> (la liga dura 10 minutos)
        </Notice>
      )}
    </>
  );

  // Mientras carga: sólo el fondo y «Cargando…»
  if (!p || !s) {
    return (
      <div className="cp-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(13,13,13,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <style>{CSS}</style>
        <div style={{ background: "#103713", color: "#f5f5f0", borderRadius: 20, padding: 24, minWidth: 260, textAlign: "center" }}>
          {error ? <ErrorBox message={error} onRetry={load} /> : <p role="status" style={{ margin: 0 }}>Cargando…</p>}
        </div>
      </div>
    );
  }

  const compartido = { p, perfil, pide, s, accion, abrir, guardar, botones, espera, setPaso, avisos, load };
  return (
    <>
      {aplicada ? (
        <Hoja {...compartido} closing={closing} cerrar={cerrar} anterior={anterior} siguiente={siguiente} onNavigate={onNavigate} posicion={idx >= 0 && lista ? { n: idx + 1, de: lista.length } : null} />
      ) : (
        <Tarjeta {...compartido} cerrar={cerrar} />
      )}
      {pasoModal}
    </>
  );
}

type Compartido = {
  p: Postulacion;
  perfil: PerfilDeEstudiante | null;
  pide: Vacante["habilidades"];
  s: NonNullable<ReturnType<typeof useReady>>;
  accion: (fn: () => Promise<unknown>, ok?: string) => Promise<void>;
  abrir: (doc: DocumentoEnviado, descargar: boolean) => Promise<void>;
  guardar: () => Promise<void>;
  botones: [Paso, string][];
  espera: string | null | undefined;
  setPaso: (p: Paso) => void;
  avisos: ReactNode;
  load: () => Promise<Postulacion | null>;
  cerrar: () => void;
};

/* ─── Antes de aplicar: la tarjeta verde ───────────────────────────────────── */

const overlayBtn: CSSProperties = { border: 0, background: "rgba(13,13,13,0.5)", color: "#f5f5f0", fontFamily: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" };

function Tarjeta({ p, perfil, pide, s, accion, guardar, botones, espera, setPaso, avisos, load, cerrar }: Compartido) {
  const t = T.dark;
  const pideIds = new Set(pide.map((h) => h.id));
  const necesarias = perfil?.match?.necesarias;
  const fuera = ["rechazado", "declinado", "retirado", "cerrado"].includes(p.estado);
  return (
    <div className="cp-scrim" onMouseDown={(e) => e.target === e.currentTarget && cerrar()} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(13,13,13,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box" }}>
      <style>{CSS}</style>
      <div className="cp-card" role="dialog" aria-modal="true" aria-label={`Candidato: ${p.estudiante.nombre_completo}`} style={{ width: 640, maxWidth: "100%", maxHeight: "calc(100vh - 48px)", overflowY: "auto", background: "#103713", color: t.text, borderRadius: 28, boxShadow: "0 24px 64px rgba(0,0,0,0.4)" }}>
        {/* Portada del estudiante (la de su perfil); si no tiene, las montañas */}
        <div style={{ position: "relative", height: 210, background: "#bfe0c8", overflow: "hidden" }}>
          {perfil?.portada_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={perfil.portada_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          ) : (
            <Montanas seed={p.estudiante.nombre_completo} height={210} />
          )}
          {perfil && (
            <button
              type="button"
              onClick={guardar}
              aria-pressed={perfil.guardado}
              style={{ ...overlayBtn, position: "absolute", top: 16, left: 16, height: 40, padding: "0 16px", borderRadius: 20, gap: 6, fontSize: 14, background: perfil.guardado ? "#abeb68" : (overlayBtn.background as string), color: perfil.guardado ? "#0d0d0d" : "#f5f5f0", transition: "background 150ms, color 150ms" }}
            >
              <Marcador lleno={perfil.guardado} />
              {perfil.guardado ? "Guardado" : "Guardar"}
            </button>
          )}
          <button type="button" onClick={cerrar} aria-label="Cerrar" style={{ ...overlayBtn, position: "absolute", top: 16, right: 16, width: 40, height: 40, borderRadius: 20, fontSize: 22, lineHeight: 1 }}>×</button>
        </div>

        <div style={{ marginTop: -88, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
          {p.porcentaje_match != null && (
            <span style={{ position: "relative", zIndex: 1, marginBottom: -14, background: "#abeb68", color: "#0d0d0d", padding: "6px 14px", borderRadius: 999, fontSize: 14, fontWeight: 800, transform: "rotate(-3deg)", boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
              {p.porcentaje_match}% match
            </span>
          )}
          <Foto p={p} size={128} radius="50%" border={4} />
        </div>

        <header style={{ textAlign: "center", padding: "18px 32px 8px" }}>
          <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15 }}>{p.estudiante.nombre_completo}</h2>
          <p style={{ margin: "6px 0 0", fontSize: 15, color: "#d4ddd4" }}>{[p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º semestre` : null].filter(Boolean).join(" · ")}</p>
          <p style={{ margin: "10px 0 0", display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#d4ddd4", flexWrap: "wrap", justifyContent: "center" }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: fuera ? "#a3a39d" : p.estado === "invitado" ? "#f0a500" : "#abeb68" }} />
            {p.etiqueta_reclutador} · {p.vacante.titulo}
            {p.es_super_like && <span style={{ color: "#abeb68", fontWeight: 600 }}>· ★ Super like</span>}
            {!p.revisada_en && <span style={{ color: "#abeb68", fontWeight: 600 }}>· Sin revisar</span>}
          </p>
          <p style={{ margin: "6px 0 0", fontSize: 12, color: t.muted }}>
            En el proceso desde {fecha(p.creada_en)}
            {p.estado === "invitado" && p.invitacion_vence && <> · la invitación vence el {fecha(p.invitacion_vence)}</>}
            {p.invitado_por_nombre && <> · invitado por {p.invitado_por_nombre}</>}
          </p>
        </header>

        <div style={{ padding: "16px 32px 32px", display: "flex", flexDirection: "column", gap: 28 }}>
          {avisos}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div style={{ background: "#abeb68", color: "#0d0d0d", borderRadius: 20, padding: "18px 20px" }}>
              <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{p.porcentaje_match != null ? `${p.porcentaje_match}%` : "—"}</p>
              <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.35 }}>Compatibilidad con la vacante</p>
              <MatchDesglose m={p.match} />
            </div>
            <div style={{ background: "#1a4a1e", borderRadius: 20, padding: "18px 20px" }}>
              <p style={{ margin: 0, fontSize: 52, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1 }}>{necesarias ? `${perfil?.match?.necesarias_tiene ?? 0}/${necesarias}` : "—"}</p>
              <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.35, color: "#d4ddd4" }}>{necesarias ? "Skills indispensables que tiene" : "La vacante no pide skills indispensables"}</p>
            </div>
          </div>

          {p.motivo && (
            <Seccion titulo={`¿Por qué este puesto?${p.es_super_like ? " · super like" : ""}`} tema="dark">
              <blockquote style={{ margin: 0, padding: "2px 0 2px 16px", borderLeft: "4px solid #abeb68", fontSize: 19, fontWeight: 600, fontStyle: "italic", lineHeight: 1.4, letterSpacing: "-0.01em", whiteSpace: "pre-wrap" }}>“{p.motivo}”</blockquote>
            </Seccion>
          )}

          {perfil && perfil.habilidades.length > 0 && (
            <Seccion titulo="Habilidades" tema="dark">
              <Chips perfil={perfil} pideIds={pideIds} tema="dark" />
            </Seccion>
          )}
          {perfil && (perfil.sobre_mi || perfil.bio) && (
            <Seccion titulo="Sobre mí" tema="dark">
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: t.soft, whiteSpace: "pre-wrap" }}>{perfil.sobre_mi || perfil.bio}</p>
            </Seccion>
          )}
          {perfil && (
            <Seccion titulo="Experiencia" tema="dark">
              {unaSolaExperiencia(perfil).length ? <ListaDeExperiencia items={unaSolaExperiencia(perfil)} /> : <p style={{ margin: 0, fontSize: 14, color: t.muted }}>Sin experiencia registrada.</p>}
            </Seccion>
          )}
          {/* La tarjeta es de quien no ha aplicado a esta vacante: el perfil completo llega cuando aplique */}
          {(
            <p style={{ margin: 0, padding: "12px 16px", borderRadius: 14, background: "rgba(245,245,240,0.06)", fontSize: 13, lineHeight: 1.5, color: "#d4ddd4" }}>
              Su CV, proyectos y ligas los ves cuando aplique a esta vacante.
            </p>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            {botones.map(([k, texto]) => (
              <Pill key={k + texto} kind={k === "rechazar" ? "outline" : k === "retirar_oferta" ? "danger" : "primary"} onClick={() => setPaso(k)} style={{ flex: k === "rechazar" ? "1 1 140px" : "2 1 240px" }}>
                {k === "rechazar" || k === "retirar_oferta" ? texto : `${texto} →`}
              </Pill>
            ))}
            {espera && <Pill disabled style={{ flex: "2 1 240px", background: "rgba(245,245,240,0.12)", color: "rgba(245,245,240,0.55)", border: "1px solid transparent", fontWeight: 700 }}>{espera}</Pill>}
          </div>
          <Enlaces p={p} accion={accion} tema="dark" completo={false} />

          {p.estado === "cerrado" && p.mensaje_rechazo && (
            <Seccion titulo={p.cierre === "sin_respuesta" ? "Se cerró sola: 30 días sin respuesta" : "Se cerró con la vacante"} tema="dark">
              <Cita label="Mensaje que recibió" texto={p.mensaje_rechazo} tema="dark" />
            </Seccion>
          )}
          {p.estado === "rechazado" && (p.motivo_rechazo || p.mensaje_rechazo) && (
            <Seccion titulo="Rechazo" tema="dark">
              {p.motivo_rechazo && <Cita label="Motivo (interno)" texto={p.motivo_rechazo} tema="dark" />}
              {p.mensaje_rechazo && <Cita label="Mensaje que recibió" texto={p.mensaje_rechazo} tema="dark" />}
            </Seccion>
          )}
          <Notas p={p} yo={s.yo.usuario_id} onChanged={load} tema="dark" />
          <Historial p={p} tema="dark" />
        </div>
      </div>
    </div>
  );
}

/* ─── Ya aplicó: la hoja con documentos ───────────────────────────────────── */

const roundBtn: CSSProperties = { width: 36, height: 36, borderRadius: 18, border: "1px solid #e8e8e3", background: "#ffffff", color: "#0d0d0d", fontFamily: "inherit", fontSize: 16, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: "border-color 150ms" };
const barLabel: CSSProperties = { display: "block", marginBottom: 8, fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: "#abeb68" };

function Hoja({
  p,
  perfil,
  pide,
  s,
  accion,
  abrir,
  guardar,
  botones,
  espera,
  setPaso,
  avisos,
  load,
  cerrar,
  closing,
  anterior,
  siguiente,
  onNavigate,
  posicion,
}: Compartido & { closing: boolean; anterior: number | null; siguiente: number | null; onNavigate?: (id: number) => void; posicion: { n: number; de: number } | null }) {
  const t = T.light;
  const [activo, setActivo] = useState(0);
  const [mover, setMover] = useState<Paso | "">(botones[0]?.[0] ?? "");
  const pideIds = new Set(pide.map((h) => h.id));
  const doc = p.documentos[activo] ?? null;
  const etapa = p.etiqueta_reclutador;
  const vigente = doc?.liga && Date.parse(doc.liga.caduca_en) - Date.now() > 30_000 ? doc.liga.url : null;

  // Si la liga del documento ya caducó, se pide otra (la ficha trae ligas nuevas)
  useEffect(() => {
    if (doc && !vigente) load();
  }, [doc, vigente, load]);
  useEffect(() => {
    if (!botones.some(([k]) => k === mover)) setMover(botones[0]?.[0] ?? "");
  }, [botones, mover]);

  return (
    <div className={`cp-scrim${closing ? " is-closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && cerrar()} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(13,13,13,0.55)" }}>
      <style>{CSS}</style>
      <div className={`cp-sheet${closing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="cp-title" style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: 32, background: "#f5f5f0", color: t.text, borderRadius: "24px 24px 0 0", boxShadow: "0 -20px 60px rgba(0,0,0,0.3)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div aria-hidden style={{ flex: "none", height: 22, background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 44, height: 5, borderRadius: 3, background: "#d4d4cd" }} />
        </div>

        {/* Barra de arriba: etapa · nombre y vacante · anterior / siguiente · cerrar */}
        <header className="cp-top" style={{ flex: "none", background: "#ffffff", borderBottom: `1px solid ${t.border}`, padding: "6px 40px 18px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 16 }}>
          <span className="cp-top-stage" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: t.muted }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: "#abeb68" }} />
            {etapa} · revisión de documentos
          </span>
          <h2 id="cp-title" style={{ margin: 0, textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
            <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>{p.estudiante.nombre_completo}</span>
            <span style={{ fontSize: 17, fontWeight: 400, color: "#4d4d4d" }}> · {p.vacante.titulo}</span>
          </h2>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10 }}>
            {posicion && (
              <>
                <button type="button" className="cp-round" aria-label="Candidato anterior (←)" title="Anterior (←)" onClick={() => anterior !== null && onNavigate?.(anterior)} disabled={anterior === null} style={{ ...roundBtn, opacity: anterior !== null ? 1 : 0.35, cursor: anterior !== null ? "pointer" : "not-allowed" }}>←</button>
                <span style={{ fontSize: 14, fontWeight: 600, minWidth: 44, textAlign: "center" }}>{posicion.n} de {posicion.de}</span>
                <button type="button" className="cp-round" aria-label="Candidato siguiente (→)" title="Siguiente (→)" onClick={() => siguiente !== null && onNavigate?.(siguiente)} disabled={siguiente === null} style={{ ...roundBtn, opacity: siguiente !== null ? 1 : 0.35, cursor: siguiente !== null ? "pointer" : "not-allowed" }}>→</button>
              </>
            )}
            <button type="button" className="cp-x" onClick={cerrar} aria-label="Cerrar" style={{ marginLeft: 8, width: 40, height: 40, borderRadius: 20, border: "1px solid #d4d4cd", background: "transparent", color: t.text, fontFamily: "inherit", fontSize: 22, lineHeight: 1, cursor: "pointer", transition: "background 150ms, color 150ms" }}>×</button>
          </div>
        </header>

        <div className="cp-body" style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "minmax(0, 56fr) minmax(0, 44fr)" }}>
          {/* Izquierda: los documentos */}
          <div className="cp-viewer" style={{ minHeight: 0, padding: "24px 22px 20px 40px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ flex: 1, minHeight: 0, background: "#0d0d0d", borderRadius: 28, padding: "18px 16px 16px 24px", display: "flex", flexDirection: "column", gap: 14, overflow: "hidden" }}>
              {doc ? (
                <>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, paddingRight: 8, flexWrap: "wrap" }}>
                    <p style={{ margin: 0, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, flex: "1 1 200px" }}>
                      <span style={{ fontWeight: 700, color: "#f5f5f0" }}>{doc.nombre_archivo}</span>
                      <span style={{ color: "#8a8a84" }}> · {doc.estado_revision === "aprobado" ? "Aprobado" : doc.estado_revision === "requiere_cambios" ? "Pediste cambios" : "Sin revisar"}{doc.revisado_por_nombre ? ` por ${doc.revisado_por_nombre}` : ""}</span>
                    </p>
                    <span style={{ flex: "none", display: "inline-flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                      {doc.estado_revision !== "aprobado" && (
                        <button type="button" className="cp-viewer-btn" onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/documentos/${doc.tipo}/revision`, { method: "PUT", body: { estado: "aprobado" } }), "Documento aprobado.")} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#abeb68", cursor: "pointer" }}>
                          ✓ Aprobar
                        </button>
                      )}
                      {doc.estado_revision !== "requiere_cambios" && (
                        <button type="button" className="cp-viewer-btn" onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/documentos/${doc.tipo}/revision`, { method: "PUT", body: { estado: "requiere_cambios" } }), "Le avisamos que pediste cambios.")} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#f5f5f0", cursor: "pointer" }}>
                          Pedir cambios
                        </button>
                      )}
                      <button type="button" className="cp-viewer-btn" onClick={() => abrir(doc, true)} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#f5f5f0", cursor: "pointer" }}>
                        Descargar →
                      </button>
                      <button type="button" className="cp-viewer-btn" onClick={() => abrir(doc, false)} aria-label="Abrir en otra pestaña" title="Abrir en otra pestaña" style={{ border: 0, background: "rgba(245,245,240,0.1)", width: 34, height: 34, borderRadius: 17, color: "#f5f5f0", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
                      </button>
                    </span>
                  </div>
                  {vigente ? (
                    <iframe key={`${doc.tipo}-${vigente}`} src={vigente} title={doc.nombre_archivo} style={{ flex: 1, minHeight: 0, width: "100%", border: 0, borderRadius: 12, background: "#f5f5f0" }} />
                  ) : (
                    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#8a8a84", fontSize: 14 }}>Cargando documento…</div>
                  )}
                </>
              ) : (
                <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#8a8a84", fontSize: 14, textAlign: "center", padding: 24 }}>
                  {p.aplico_en ? "No mandó documentos con su aplicación." : "Todavía no aplica: los documentos llegan con su aplicación."}
                </div>
              )}
            </div>

            {p.documentos.length > 0 && (
              <div role="tablist" aria-label="Documentos" style={{ flex: "none", display: "flex", gap: 14, overflowX: "auto", paddingTop: 4 }}>
                {p.documentos.map((d, i) => {
                  const on = i === activo;
                  return (
                    <button key={d.tipo} type="button" role="tab" aria-selected={on} onClick={() => setActivo(i)} className={`cp-tab${on ? "" : " is-inactive"}`} style={{ flex: "none", border: 0, background: "transparent", padding: 0, fontFamily: "inherit", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                      <span aria-hidden style={{ position: "relative", width: 64, height: 80, boxSizing: "border-box", background: "#1a1a1a", borderRadius: 8, border: `2px solid ${on ? "#abeb68" : "transparent"}`, padding: "12px 10px", display: "flex", flexDirection: "column", gap: 5 }}>
                        <span style={{ height: 4, width: "70%", borderRadius: 2, background: "rgba(245,245,240,0.5)" }} />
                        {[100, 85, 92, 60].map((w, j) => <span key={j} style={{ height: 3, width: `${w}%`, borderRadius: 2, background: "rgba(245,245,240,0.18)" }} />)}
                        <span style={{ position: "absolute", right: 5, bottom: 5, width: 8, height: 8, borderRadius: 4, background: d.estado_revision === "aprobado" ? "#abeb68" : d.estado_revision === "requiere_cambios" ? "#f0a500" : "#6b6b6b" }} />
                      </span>
                      <span style={{ fontSize: 13, fontWeight: on ? 600 : 400, color: on ? t.text : t.muted, whiteSpace: "nowrap" }}>{DOCUMENTO[d.tipo] ?? d.nombre}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Derecha: el candidato, respuestas, proceso, notas e historial */}
          <div style={{ minHeight: 0, overflowY: "auto", padding: "28px 40px 48px 22px", display: "flex", flexDirection: "column", gap: 36 }}>
            <div style={{ position: "relative", display: "flex", gap: 18, paddingRight: 40 }}>
              <Foto p={p} size={88} radius={25} border={4} />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{p.estudiante.nombre_completo}</p>
                <p style={{ margin: "6px 0 0", fontSize: 16, color: "#4d4d4d" }}>{[p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º semestre` : null].filter(Boolean).join(" · ")}</p>
                <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
                  {p.porcentaje_match != null && <span style={{ height: 28, padding: "0 12px", borderRadius: 6, background: "#abeb68", color: "#0d0d0d", fontSize: 14, fontWeight: 800, transform: "rotate(-2deg)", display: "inline-flex", alignItems: "center" }}>{p.porcentaje_match}% match</span>}
                  {p.es_super_like && <span style={{ height: 28, padding: "0 12px", borderRadius: 14, background: "#103713", color: "#abeb68", fontSize: 13, fontWeight: 700, display: "inline-flex", alignItems: "center" }}>★ Super like</span>}
                  {perfil?.match?.necesarias ? <span style={{ fontSize: 13, color: t.muted }}>{perfil.match.necesarias_tiene ?? 0}/{perfil.match.necesarias} skills indispensables</span> : null}
                </span>
              </div>
              {perfil && (
                <button type="button" onClick={guardar} aria-pressed={perfil.guardado} aria-label={perfil.guardado ? "Quitar de guardados" : "Guardar candidato"} title={perfil.guardado ? "Guardado" : "Guardar"} style={{ position: "absolute", right: 0, top: 4, border: 0, background: "transparent", padding: 4, cursor: "pointer", color: perfil.guardado ? "#0d0d0d" : "#6b6b6b" }}>
                  <Marcador lleno={perfil.guardado} size={22} />
                </button>
              )}
            </div>

            {avisos}

            {p.motivo && (
              <Seccion titulo={`¿Por qué este puesto?${p.es_super_like ? " · super like" : ""}`} tema="light">
                <blockquote style={{ margin: 0, padding: "4px 0 4px 18px", borderLeft: "4px solid #abeb68", fontSize: 20, fontWeight: 600, fontStyle: "italic", lineHeight: 1.4, letterSpacing: "-0.015em", whiteSpace: "pre-wrap" }}>“{p.motivo}”</blockquote>
              </Seccion>
            )}

            <Seccion titulo="Preguntas del reclutador" tema="light">
              {p.respuestas.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: t.muted }}>La vacante no tenía preguntas.</p>
              ) : (
                p.respuestas.map((r) => (
                  <div key={r.pregunta_id} style={{ padding: "16px 0", borderBottom: `1px solid ${t.border}` }}>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.4 }}>
                      {r.pregunta}
                      {r.privada && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: t.muted }}>· sólo tu equipo ve la respuesta</span>}
                    </p>
                    <p style={{ margin: "8px 0 0", fontSize: 17, lineHeight: 1.55, color: t.soft, whiteSpace: "pre-wrap" }}>{r.texto ?? (r.si_no === null ? r.opcion ?? "Sin respuesta" : r.si_no ? "Sí" : "No")}</p>
                  </div>
                ))
              )}
              {p.nota_empresa && <div style={{ marginTop: 14 }}><Cita label="Nota al aplicar" texto={p.nota_empresa} tema="light" /></div>}
            </Seccion>

            {p.entrevistas.length > 0 && (
              <Seccion titulo="Entrevistas" tema="light">
                {p.entrevistas.map((e) => (
                  <EntrevistaFila
                    key={e.id}
                    e={e}
                    tema="light"
                    onAccion={(estado) => accion(() => api(`/reclutador/entrevistas/${e.id}`, { method: "PATCH", body: { estado } }), estado === "realizada" ? "Entrevista marcada como realizada." : "Entrevista cancelada.")}
                    onHora={(local) => accion(() => api(`/reclutador/entrevistas/${e.id}`, { method: "PATCH", body: { inicia_en: conZonaMx(local) } }), "Hora guardada: le avisamos al estudiante.")}
                  />
                ))}
              </Seccion>
            )}

            {p.oferta && <OfertaCaja o={p.oferta} tema="light" />}

            {p.estado === "cerrado" && p.mensaje_rechazo && (
              <Seccion titulo={p.cierre === "sin_respuesta" ? "Se cerró sola: 30 días sin respuesta" : "Se cerró con la vacante"} tema="light">
                <Cita label="Mensaje que recibió" texto={p.mensaje_rechazo} tema="light" />
              </Seccion>
            )}
            {p.estado === "rechazado" && (p.motivo_rechazo || p.mensaje_rechazo) && (
              <Seccion titulo="Rechazo" tema="light">
                {p.motivo_rechazo && <Cita label="Motivo (interno)" texto={p.motivo_rechazo} tema="light" />}
                {p.mensaje_rechazo && <Cita label="Mensaje que recibió" texto={p.mensaje_rechazo} tema="light" />}
              </Seccion>
            )}

            {perfil && perfil.habilidades.length > 0 && (
              <Seccion titulo="Habilidades" tema="light">
                <Chips perfil={perfil} pideIds={pideIds} tema="light" />
              </Seccion>
            )}

            <Notas p={p} yo={s.yo.usuario_id} onChanged={load} tema="light" />
            <Historial p={p} tema="light" />
            <Enlaces p={p} accion={accion} tema="light" />
          </div>
        </div>

        {/* Barra verde: mover de etapa (cada paso abre su ventana, que llama al backend) */}
        <footer className="cp-bar" style={{ flex: "none", padding: "18px 40px", background: "#103713", display: "grid", gridTemplateColumns: "280px minmax(0, 1fr) auto", gap: 16, alignItems: "end" }}>
          {botones.length > 0 ? (
            <>
              <label>
                <span style={barLabel}>Mover a</span>
                <span style={{ position: "relative", display: "block" }}>
                  <select value={mover} onChange={(e) => setMover(e.target.value as Paso)} style={{ width: "100%", height: 48, appearance: "none", WebkitAppearance: "none", padding: "0 36px 0 14px", border: "1px solid #d4d4cd", borderRadius: 8, background: "#ffffff", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: mover === "rechazar" || mover === "retirar_oferta" ? "#c0392b" : "#0d0d0d", cursor: "pointer" }}>
                    {botones.map(([k, texto]) => <option key={k + texto} value={k}>{texto}</option>)}
                  </select>
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: 14, top: 17, pointerEvents: "none" }}><path d="M6 9l6 6 6-6" /></svg>
                </span>
              </label>
              <p style={{ margin: 0, paddingBottom: 14, fontSize: 13, lineHeight: 1.4, color: "#b8c7b9" }}>
                {mover === "rechazar" ? `Le escribes a ${p.estudiante.nombre_completo.split(" ")[0]} por qué en el siguiente paso.` : mover === "entrevista" ? "Mandas tu liga para agendar o la hora acordada." : mover === "oferta" ? "Pones el sueldo, el inicio y hasta cuándo puede responder." : mover === "retirar_oferta" ? "La oferta se borra y regresa a Entrevista." : ""}
              </p>
              <button type="button" disabled={!mover} onClick={() => mover && setPaso(mover)} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 15, fontFamily: "inherit", fontSize: 15, fontWeight: 700, whiteSpace: "nowrap", cursor: "pointer", background: mover === "rechazar" || mover === "retirar_oferta" ? "#c0392b" : "#abeb68", color: mover === "rechazar" || mover === "retirar_oferta" ? "#ffffff" : "#0d0d0d" }}>
                {mover === "rechazar" ? "Rechazar…" : mover === "retirar_oferta" ? "Retirar oferta…" : `Mover a ${botones.find(([k]) => k === mover)?.[1] ?? "…"} →`}
              </button>
            </>
          ) : (
            <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 14, color: "#d4ddd4" }}>{espera ?? etapa}: no hay un siguiente paso por ahora.</p>
          )}
        </footer>
      </div>
    </div>
  );
}

/* ─── Piezas ──────────────────────────────────────────────────────────────── */

function Foto({ p, size, radius, border }: { p: Postulacion; size: number; radius: number | string; border: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size, boxSizing: "border-box", flex: "none", borderRadius: radius, border: `${border}px solid #abeb68`, background: "#103713", color: "#abeb68", fontSize: size * 0.33, fontWeight: 800, letterSpacing: "-0.02em", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.estudiante.foto_url ? <img src={p.estudiante.foto_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : iniciales(p.estudiante.nombre_completo)}
    </span>
  );
}

function Marcador({ lleno, size = 14 }: { lleno: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={lleno ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

/** Montañas del diseño original, cuando el estudiante no tiene portada */
function Montanas({ seed, height }: { seed: string; height: number }) {
  let x = Math.abs([...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0)) || 1;
  const rand = () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
  const W = 1200;
  const ridge = (base: number, amp: number, step: number) => {
    const pts = ["0,260"];
    for (let i = 0; i <= W; i += step) pts.push(`${i},${Math.round(base - rand() * amp)}`);
    pts.push(`${W},260`);
    return pts.join(" ");
  };
  const far = ridge(170, 90, 120);
  const near = ridge(225, 70, 90);
  return (
    <svg viewBox={`0 0 ${W} 260`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ width: "100%", height, display: "block" }}>
      <rect width={W} height="260" fill="#bfe0c8" />
      <circle cx={180 + rand() * 840} cy={55 + rand() * 30} r="30" fill="#ffffff" />
      <polygon points={far} fill="#7fae8a" />
      <polygon points={near} fill="#3f6b43" />
      <rect y="236" width={W} height="24" fill="#103713" />
    </svg>
  );
}

function Seccion({ titulo, tema, children }: { titulo: string; tema: Tema; children: ReactNode }) {
  const style: CSSProperties =
    tema === "dark"
      ? { margin: "0 0 12px", fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: T.dark.label }
      : { margin: "0 0 10px", fontSize: 13, fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: T.light.label };
  return (
    <section>
      <h3 style={style}>{titulo}</h3>
      {children}
    </section>
  );
}

function Cita({ label, texto, tema }: { label: string; texto: string; tema: Tema }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <p style={{ margin: 0, fontSize: 12, color: T[tema].muted }}>{label}</p>
      <p style={{ margin: "3px 0 0", fontSize: 15, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{texto}</p>
    </div>
  );
}

function Chips({ perfil, pideIds, tema }: { perfil: PerfilDeEstudiante; pideIds: Set<number>; tema: Tema }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 8 }}>
      {[...perfil.habilidades].sort((a, b) => Number(pideIds.has(b.id)) - Number(pideIds.has(a.id))).map((h) => {
        const si = pideIds.has(h.id);
        return (
          <li key={h.id} title={si ? "La vacante la pide" : undefined} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 14, background: si ? "#abeb68" : tema === "dark" ? "#1a4a1e" : "#ffffff", color: si ? "#0d0d0d" : T[tema].text, border: si || tema === "dark" ? "none" : `1px solid ${T.light.border}` }}>
            {h.nombre}
          </li>
        );
      })}
    </ul>
  );
}

function Enlaces({ p, accion, tema, completo = true }: { p: Postulacion; accion: Compartido["accion"]; tema: Tema; completo?: boolean }) {
  const c = T[tema].link;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: tema === "dark" ? "center" : "flex-start", marginTop: tema === "dark" ? -12 : 0 }}>
      {!p.revisada_en && (
        <button type="button" className="cp-link" onClick={() => accion(() => api(`/reclutador/postulaciones/${p.id}/revisada`, { method: "POST" }), "Marcada como revisada.")} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: c, cursor: "pointer" }}>
          Marcar como revisada
        </button>
      )}
      {/* El perfil completo, sólo cuando ya aplicó a alguna vacante de la empresa */}
      {completo && <Link href={`/recruiter/candidates/${p.estudiante.id}?vacante=${p.vacante_id}`} className="cp-link" style={{ fontSize: 14, fontWeight: 600, color: c, textDecoration: "none" }}>Ver perfil completo →</Link>}
    </div>
  );
}

function OfertaCaja({ o, tema }: { o: NonNullable<Postulacion["oferta"]>; tema: Tema }) {
  const t = T[tema];
  return (
    <Seccion titulo="Oferta" tema={tema}>
      <div style={{ padding: "16px 18px", borderRadius: 18, background: t.card, border: `1px solid ${t.border}` }}>
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px", fontSize: 14 }}>
          <dt style={{ color: t.muted }}>Estado</dt>
          <dd style={{ margin: 0, fontWeight: 700, color: tema === "dark" ? "#abeb68" : "#3f7a1c" }}>{{ pendiente: "Esperando respuesta", aceptada: "Aceptada", rechazada: "La rechazó", vencida: "Venció" }[o.estado]}</dd>
          <dt style={{ color: t.muted }}>Sueldo</dt>
          <dd style={{ margin: 0 }}>{dinero(o.sueldo_mensual)} al mes, pago {o.frecuencia_pago}</dd>
          <dt style={{ color: t.muted }}>Inicio</dt>
          <dd style={{ margin: 0 }}>{fecha(o.fecha_inicio)} · {o.duracion_meses} meses{o.horas_por_semana ? ` · ${o.horas_por_semana} h/sem` : ""}{o.modalidad ? ` · ${MODALIDAD[o.modalidad]}` : ""}</dd>
          <dt style={{ color: t.muted }}>Responde antes del</dt>
          <dd style={{ margin: 0 }}>{fecha(o.responder_antes_de)}</dd>
        </dl>
        {o.mensaje && <div style={{ marginTop: 12 }}><Cita label="Mensaje" texto={o.mensaje} tema={tema} /></div>}
      </div>
    </Seccion>
  );
}

function EntrevistaFila({ e, onAccion, onHora, tema }: { e: Entrevista; onAccion: (estado: "realizada" | "cancelada") => void; onHora?: (local: string) => void; tema: Tema }) {
  const t = T[tema];
  const [hora, setHora] = useState("");
  const estado = { por_agendar: "Por agendar", agendada: "Agendada", realizada: "Realizada", cancelada: "Cancelada" }[e.estado];
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "14px 16px", marginBottom: 10, borderRadius: 18, background: t.card, border: `1px solid ${t.border}`, flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 14 }}>
        <strong>{estado}</strong>
        {e.inicia_en && <> · {fechaHora(e.inicia_en)}</>}
        {e.duracion_min && <> · {e.duracion_min} min</>}
        {e.enlace_agenda && (
          <span style={{ display: "block", fontSize: 12, color: t.muted }}>
            Liga para agendar: <a href={e.enlace_agenda} target="_blank" rel="noreferrer" style={{ color: t.link }}>{e.enlace_agenda}</a>
          </span>
        )}
        {e.enlace && (
          <span style={{ display: "block", fontSize: 12, color: t.muted }}>
            Videollamada: <a href={e.enlace} target="_blank" rel="noreferrer" style={{ color: t.link }}>{e.enlace}</a>
          </span>
        )}
        {e.mensaje && <span style={{ display: "block", marginTop: 6, fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>“{e.mensaje}”</span>}
        {e.preparacion && <span style={{ display: "block", marginTop: 4, fontSize: 12, color: t.muted, whiteSpace: "pre-wrap" }}>Para prepararse: {e.preparacion.split("\n").filter(Boolean).join(" · ")}</span>}
        {e.estado === "por_agendar" && e.estudiante_agendo_en && (
          <span style={{ display: "block", marginTop: 6, fontSize: 13, fontWeight: 700, color: tema === "dark" ? "#abeb68" : "#3f7a1c" }}>
            Dice que ya agendó ({hace(e.estudiante_agendo_en)}). Pon la hora que eligió:
          </span>
        )}
        {e.estado === "por_agendar" && onHora && (
          <span style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <input type="datetime-local" aria-label="Hora de la entrevista (Ciudad de México)" value={hora} onChange={(x) => setHora(x.target.value)} className={`cp-in ${tema}`} style={{ width: "auto", padding: "8px 10px", fontSize: 14 }} />
            <Pill small tema={tema} kind={tema === "dark" ? "primary" : "ink"} disabled={!hora} onClick={() => onHora(hora)}>Guardar hora</Pill>
          </span>
        )}
      </span>
      {(e.estado === "agendada" || e.estado === "por_agendar") && (
        <>
          {e.estado === "agendada" && <Pill small tema={tema} kind="quiet" onClick={() => onAccion("realizada")}>Marcar realizada</Pill>}
          <Pill small tema={tema} kind="outline" onClick={() => onAccion("cancelada")}>Cancelar</Pill>
        </>
      )}
    </div>
  );
}

function Historial({ p, tema }: { p: Postulacion; tema: Tema }) {
  const t = T[tema];
  const xs = [...p.historial].reverse(); // lo más reciente arriba, como en el diseño original
  return (
    <Seccion titulo="Historial de actividad" tema={tema}>
      <ol style={{ position: "relative", margin: 0, padding: 0, listStyle: "none" }}>
        <span aria-hidden style={{ position: "absolute", left: 17, top: 10, bottom: 10, width: 2, background: tema === "dark" ? "rgba(245,245,240,0.15)" : "#e8e8e3" }} />
        {xs.map((h, i) => {
          const primero = i === 0;
          return (
            <li key={i} style={{ position: "relative", display: "grid", gridTemplateColumns: "36px 1fr auto", gap: 16, alignItems: "center", padding: "10px 0" }}>
              <span aria-hidden style={{ width: 36, height: 36, boxSizing: "border-box", borderRadius: 18, background: primero ? "#abeb68" : tema === "dark" ? "#103713" : "#ffffff", border: primero ? "none" : `2px solid ${tema === "dark" ? "rgba(245,245,240,0.25)" : "#d4d4cd"}`, color: "#0d0d0d", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {primero ? "✓" : ""}
              </span>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: primero ? 800 : 600 }}>{h.estado_anterior ? `${etiqueta(h.estado_anterior)} → ${etiqueta(h.estado)}` : etiqueta(h.estado)}</p>
                {(h.cambiado_por_nombre || h.mensaje) && <p style={{ margin: "2px 0 0", fontSize: 13, color: t.muted }}>{[h.cambiado_por_nombre, h.mensaje].filter(Boolean).join(" · ")}</p>}
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: primero ? (tema === "dark" ? "#abeb68" : "#3f7a1c") : t.muted, whiteSpace: "nowrap" }}>{fechaHora(h.cambiado_en)}</span>
            </li>
          );
        })}
      </ol>
    </Seccion>
  );
}

function Notas({ p, yo, onChanged, tema }: { p: Postulacion; yo: string; onChanged: () => void; tema: Tema }) {
  const t = T[tema];
  const [texto, setTexto] = useState("");
  const [compartir, setCompartir] = useState(true);
  const [respuesta, setRespuesta] = useState<Nota | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const raiz = p.notas.filter((n) => !n.respuesta_a);
  const respuestas = (id: number) => p.notas.filter((n) => n.respuesta_a === id);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/reclutador/postulaciones/${p.id}/notas`, { method: "POST", body: { texto: texto.trim(), compartida_con_equipo: respuesta ? respuesta.compartida_con_equipo : compartir, respuesta_a: respuesta?.id ?? null } });
      setTexto("");
      setRespuesta(null);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const borrar = async (n: Nota) => {
    setError(null);
    try {
      await api(`/reclutador/notas/${n.id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const linkBtn: CSSProperties = { border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: tema === "dark" ? "#abeb68" : "#0d0d0d", cursor: "pointer" };
  const avatar = (nombre: string, size: number) => (
    <span aria-hidden style={{ width: size, height: size, borderRadius: size / 2, background: "#103713", color: "#abeb68", fontSize: size * 0.36, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{iniciales(nombre)}</span>
  );
  const una = (n: Nota, sub = false) => (
    <div key={n.id} data-testid={`nota-${n.id}`} style={sub ? { marginTop: 12, paddingLeft: 14, borderLeft: `2px solid ${tema === "dark" ? "rgba(245,245,240,0.15)" : "#e8e8e3"}`, display: "grid", gridTemplateColumns: "28px 1fr", gap: 10 } : { padding: "16px 18px", display: "grid", gridTemplateColumns: "36px 1fr", gap: 12 }}>
      {avatar(n.autor_nombre, sub ? 28 : 36)}
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: sub ? 13 : 14 }}>
          <span style={{ fontWeight: 700 }}>{n.autor_nombre}</span>
          <span style={{ color: t.muted }}> · {hace(n.creada_en)}</span>
        </p>
        <p style={{ margin: "4px 0 0", fontSize: sub ? 15 : 16, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{n.texto}</p>
        {!sub && (
          <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 14, fontSize: 13, flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: n.compartida_con_equipo ? (tema === "dark" ? "#abeb68" : "#3f7a1c") : t.muted }}>
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: n.compartida_con_equipo ? (tema === "dark" ? "#abeb68" : "#3f7a1c") : "#a3a39d" }} />
              {n.compartida_con_equipo ? "Compartida con el equipo" : "Privada · solo tú"}
            </span>
            <button type="button" className="cp-link" onClick={() => setRespuesta(respuesta?.id === n.id ? null : n)} style={linkBtn}>{respuesta?.id === n.id ? "Cancelar" : "Responder"}</button>
            {n.autor_id === yo && <button type="button" className="cp-link" onClick={() => borrar(n)} style={{ ...linkBtn, color: t.danger }}>Borrar</button>}
          </div>
        )}
        {sub && n.autor_id === yo && <button type="button" className="cp-link" onClick={() => borrar(n)} style={{ ...linkBtn, marginTop: 4, color: t.danger }}>Borrar</button>}
        {!sub && respuestas(n.id).map((r) => una(r, true))}
      </div>
    </div>
  );

  return (
    <Seccion titulo="Notas del reclutador" tema={tema}>
      <p style={{ margin: "-4px 0 10px", fontSize: 12, color: t.muted }}>El estudiante nunca ve las notas.</p>
      <form onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {respuesta && (
          <p style={{ margin: 0, fontSize: 13, color: t.muted }}>
            Respondiendo a {respuesta.autor_nombre} · <button type="button" onClick={() => setRespuesta(null)} style={linkBtn}>cancelar</button>
          </p>
        )}
        <textarea aria-label="Nueva nota" className={`cp-in ${tema}`} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={respuesta ? "Tu respuesta…" : `Escribe una nota sobre ${p.estudiante.nombre_completo.split(" ")[0]}…`} />
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
          {!respuesta ? (
            <label style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, color: tema === "dark" ? "#d4ddd4" : t.text }}>
              <input type="checkbox" checked={compartir} onChange={(e) => setCompartir(e.target.checked)} style={{ width: 18, height: 18, accentColor: tema === "dark" ? "#abeb68" : "#0d0d0d" }} /> Compartir con mi equipo
            </label>
          ) : (
            <span />
          )}
          <Pill small={tema === "dark"} tema={tema} kind={tema === "dark" ? "primary" : "ink"} type="submit" disabled={busy || !texto.trim()} style={tema === "light" ? { height: 44, borderRadius: 15 } : undefined}>
            {respuesta ? "Responder" : "Guardar nota"}
          </Pill>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </form>
      {raiz.length > 0 && (
        <div style={{ marginTop: 14, border: `1px solid ${tema === "dark" ? "rgba(245,245,240,0.12)" : t.border}`, borderRadius: 12, background: tema === "dark" ? "rgba(245,245,240,0.04)" : "#ffffff", overflow: "hidden" }}>
          <div style={{ padding: "14px 18px", borderBottom: `1px solid ${tema === "dark" ? "rgba(245,245,240,0.12)" : t.border}`, display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 800 }}>Historial de notas</span>
            <span style={{ fontSize: 13, color: t.muted }}>{p.notas.length}</span>
          </div>
          {raiz.map((n, i) => (
            <div key={n.id} style={{ borderTop: i ? `1px solid ${tema === "dark" ? "rgba(245,245,240,0.12)" : t.border}` : "none" }}>{una(n)}</div>
          ))}
        </div>
      )}
    </Seccion>
  );
}

/** Las dos partes del match (habilidades y preferencias del estudiante) y, si no es elegible, qué requisito le falta */
function MatchDesglose({ m }: { m: Match | null }) {
  if (!m) return null;
  const pct = (x: number | null) => (x == null ? "—" : `${Math.floor(x * 100 + 0.5)} %`);
  return (
    <p style={{ margin: "10px 0 0", fontSize: 12, lineHeight: 1.45 }}>
      {!m.elegible && m.faltantes.length > 0 ? (
        <span style={{ fontWeight: 800 }}>No cumple: {m.faltantes.map((r) => REQUISITO[r]).join(", ")}</span>
      ) : (
        <>
          Habilidades {pct(m.puntaje_habilidades)} · Preferencias {pct(m.puntaje_preferencias)}
        </>
      )}
    </p>
  );
}
