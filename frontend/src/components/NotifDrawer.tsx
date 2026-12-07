"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { hace, iniciales } from "@/lib/format";
import type { Notificacion, Page } from "@/lib/types";

/**
 * Notificaciones del reclutador (D19): la lista sale de GET /notificaciones; cada una lleva a su
 * pantalla por su `tipo` y sus ids; «Marcar como leída» y «Leer todas» llaman al backend.
 */

/** A qué pantalla lleva cada notificación. */
export function notifHref(n: Notificacion): string {
  if (n.tipo === "recordatorio_borrador" && n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}/edit`;
  if (n.postulacion_id && n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}?candidate=${n.postulacion_id}`;
  if (n.vacante_id) return `/recruiter/vacancies/${n.vacante_id}`;
  // Sin vacante: los avisos del equipo de Scout (verificación de la empresa).
  if (n.tipo === "sistema") return "/recruiter/company";
  return "/recruiter/dashboard";
}

/** Cómo se ve cada tipo (diseño original): etiqueta, color y si es una persona o una vacante */
const KIND: Record<string, { label: string; accent: string; person: boolean }> = {
  nuevo_interes: { label: "Interés", accent: "#9cc8ff", person: true },
  super_like: { label: "Super like", accent: "#ffd666", person: true },
  nueva_aplicacion: { label: "Nueva aplicación", accent: "#abeb68", person: true },
  nuevos_interesados: { label: "Interés", accent: "#9cc8ff", person: false },
  oferta_aceptada: { label: "Oferta aceptada", accent: "#abeb68", person: true },
  entrevista_hoy: { label: "Entrevista hoy", accent: "#ffd666", person: true },
  cierra_pronto: { label: "Fecha límite", accent: "#ff8a75", person: false },
  candidatos_en_espera: { label: "En espera", accent: "#ffb347", person: false },
  recordatorio_borrador: { label: "Recordatorio", accent: "#f5f5f0", person: false },
  sistema: { label: "Scout", accent: "#abeb68", person: false },
};
const kindOf = (t: string, titulo = "") =>
  t === "sistema" && /agend/i.test(titulo) ? { label: "Entrevista", accent: "#ffd666", person: true } : (KIND[t] ?? { label: "Aviso", accent: "#abeb68", person: false });

type Grupo = "Hoy" | "Esta semana" | "Anteriores";
const GRUPOS: Grupo[] = ["Hoy", "Esta semana", "Anteriores"];
const grupoDe = (iso: string): Grupo => {
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return "Hoy";
  return Date.now() - d.getTime() < 7 * 864e5 ? "Esta semana" : "Anteriores";
};
const DIAS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const CSS = `
@keyframes nd-drIn  { from { transform: translateX(100%) } to { transform: translateX(0) } }
@keyframes nd-drOut { from { transform: translateX(0) } to { transform: translateX(100%) } }
@keyframes nd-scIn  { from { opacity: 0 } to { opacity: 1 } }
@keyframes nd-scOut { from { opacity: 1 } to { opacity: 0 } }
@keyframes ntIn  { from { opacity: 0; transform: translateX(16px) } to { opacity: 1; transform: none } }
.nd-scrim { animation: nd-scIn 0.3s ease both; }
.nd-scrim.is-closing { animation: nd-scOut 0.3s ease both; }
.nd-drawer { animation: nd-drIn 0.45s cubic-bezier(.16,1,.3,1) both; }
.nd-drawer.is-closing { animation: nd-drOut 0.3s cubic-bezier(.5,0,.75,.3) both; }
.nd-list { scrollbar-width: none; }
.nd-list::-webkit-scrollbar { display: none; }
.nd-item { animation: ntIn 0.45s cubic-bezier(.16,1,.3,1) both; position: relative; }
.nd-item .nd-card { transition: filter 150ms ease, transform 150ms ease; }
.nd-item:hover .nd-card, .nd-open:focus-visible .nd-card { filter: brightness(1.1); transform: translateX(-2px); }
.nd-open:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; border-radius: 18px; }
.nd-close:hover { background: rgba(245,245,240,0.14) !important; }
.nd-read { opacity: 0; transition: opacity 150ms; }
.nd-item:hover .nd-read, .nd-read:focus-visible { opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .nd-scrim, .nd-drawer, .nd-item, .nd-scrim.is-closing, .nd-drawer.is-closing { animation-duration: 1ms; animation-delay: 0ms !important; }
}
`;

function Dot({ size, color }: { size: number; color: string }) {
  return <span aria-hidden style={{ width: size, height: size, borderRadius: size / 2, background: color, flex: "none", display: "inline-block" }} />;
}

/** Notificaciones con el diseño original (panel verde que entra por la derecha, agrupadas por día) */
export default function NotifDrawer({ open, onClose, onChanged, unread = 0 }: { open: boolean; onClose: () => void; onChanged: () => void; unread?: number }) {
  const router = useRouter();
  const [items, setItems] = useState<Notificacion[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const load = useCallback(
    async (after?: string | null) => {
      setError(null);
      try {
        const page = await api<Page<Notificacion>>(`/notificaciones?limite=30${onlyUnread ? "&solo_no_leidas=true" : ""}${after ? `&despues=${encodeURIComponent(after)}` : ""}`);
        setItems((prev) => (after && prev ? [...prev, ...page.elementos] : page.elementos));
        setNext(page.siguiente);
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [onlyUnread],
  );

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  // Sale deslizándose y luego se cierra
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => {
      onCloseRef.current();
      closingRef.current = false;
      setClosing(false);
    }, 300);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, requestClose]);

  const markRead = async (n: Notificacion) => {
    if (n.leida_en) return;
    try {
      await api(`/notificaciones/${n.id}/leida`, { method: "POST" });
      setItems((prev) => prev?.map((x) => (x.id === n.id ? { ...x, leida_en: new Date().toISOString() } : x)) ?? null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const readAll = async () => {
    try {
      await api("/notificaciones/leer-todas", { method: "POST" });
      await load();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const openOne = async (n: Notificacion) => {
    await markRead(n);
    requestClose();
    router.push(notifHref(n));
  };

  if (!open) return null;
  const sinLeer = Math.max(unread, items?.filter((n) => !n.leida_en).length ?? 0);
  let stagger = 0;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 150 }}>
      <style>{CSS}</style>
      <div className={`nd-scrim${closing ? " is-closing" : ""}`} onClick={requestClose} style={{ position: "absolute", inset: 0, background: "rgba(13,13,13,0.45)" }} />
      <aside
        className={`nd-drawer${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nd-title"
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 460, maxWidth: "100%", background: "#103713", color: "#f5f5f0", borderRadius: "25px 0 0 25px", boxShadow: "-20px 0 60px rgba(0,0,0,0.35)", display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        <div style={{ flex: "none", padding: "28px 28px 0" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button type="button" onClick={readAll} disabled={sinLeer === 0} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: sinLeer ? "#abeb68" : "rgba(245,245,240,0.35)", cursor: sinLeer ? "pointer" : "default" }}>
              Marcar todo como leído
            </button>
            <button type="button" className="nd-close" onClick={requestClose} aria-label="Cerrar notificaciones" style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: "rgba(245,245,240,0.06)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 22, lineHeight: 1, cursor: "pointer", transition: "background 150ms" }}>
              ×
            </button>
          </div>
          <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 12 }}>
            <h2 id="nd-title" style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em" }}>Notificaciones</h2>
            {sinLeer > 0 && <span aria-label={`${sinLeer} sin leer`} style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", color: "#abeb68" }}>{sinLeer}</span>}
          </div>
          <div role="tablist" aria-label="Filtrar notificaciones" style={{ marginTop: 16, display: "flex", gap: 24, borderBottom: "1px solid rgba(245,245,240,0.1)" }}>
            {([[false, "Todas"], [true, "No leídas"]] as const).map(([k, label]) => {
              const active = onlyUnread === k;
              return (
                <button key={label} type="button" role="tab" aria-selected={active} onClick={() => setOnlyUnread(k)} style={{ height: 42, padding: 0, background: "transparent", border: 0, borderBottom: `2px solid ${active ? "#abeb68" : "transparent"}`, marginBottom: -1, fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: active ? "#f5f5f0" : "rgba(245,245,240,0.5)", cursor: "pointer" }}>
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div key={String(onlyUnread)} className="nd-list" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "22px 28px 40px", display: "flex", flexDirection: "column", gap: 28 }}>
          {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: "#ffb4a8" }}>{error}</p>}
          {items === null && !error && <p style={{ margin: 0, fontSize: 14, color: "rgba(245,245,240,0.6)" }}>Cargando…</p>}
          {items?.length === 0 &&
            (onlyUnread ? (
              <p style={{ margin: "auto 0", textAlign: "center", fontSize: 15, lineHeight: 1.5, color: "rgba(245,245,240,0.6)" }}>Estás al día. No tienes notificaciones sin leer.</p>
            ) : (
              <div style={{ margin: "auto 0", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/empty-lookout.jpg" alt="" width={120} height={120} style={{ borderRadius: "50%" }} />
                <p style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.03em" }}>Todo tranquilo por aquí</p>
                <p style={{ margin: 0, maxWidth: 300, fontSize: 14, lineHeight: 1.5, color: "rgba(245,245,240,0.65)" }}>Te avisamos cuando un estudiante muestre interés, aplique o dé super like a tus vacantes.</p>
              </div>
            ))}
          {items &&
            items.length > 0 &&
            GRUPOS.map((g) => {
              const xs = items.filter((n) => grupoDe(n.creada_en) === g);
              if (!xs.length) return null;
              return (
                <section key={g} aria-label={g}>
                  <h3 style={{ margin: "0 0 12px", fontSize: 12, fontWeight: 700, letterSpacing: ".16em", textTransform: "uppercase", color: "rgba(245,245,240,0.6)" }}>{g}</h3>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
                    {xs.map((n) => (
                      <li key={n.id} className="nd-item" style={{ animationDelay: `${100 + 70 * stagger++}ms` }}>
                        <button type="button" className="nd-open" onClick={() => openOne(n)} style={{ all: "unset", display: "block", width: "100%", cursor: "pointer" }}>
                          {n.tipo === "entrevista_hoy" ? <Hero n={n} /> : <Fila n={n} />}
                        </button>
                        {!n.leida_en && (
                          <button type="button" className="nd-read" onClick={() => markRead(n)} aria-label={`Marcar como leída: ${n.titulo}`} title="Marcar como leída" style={{ position: "absolute", right: 10, bottom: 10, height: 26, padding: "0 10px", border: 0, borderRadius: 13, background: "rgba(13,13,13,0.35)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                            Leída
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          {next && (
            <button type="button" onClick={() => load(next)} style={{ alignSelf: "center", height: 40, padding: "0 18px", border: "1px solid rgba(245,245,240,0.3)", borderRadius: 20, background: "transparent", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
              Ver más
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

/** Entrevista de hoy: la tarjeta amarilla con calendario */
function Hero({ n }: { n: Notificacion }) {
  const d = new Date(n.creada_en);
  return (
    <div className="nd-card" style={{ background: "#ffd666", color: "#0d0d0d", borderRadius: 18, padding: 18, display: "flex", gap: 16 }}>
      <div style={{ width: 76, flex: "none", borderRadius: 12, background: "#0d0d0d", color: "#ffd666", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "10px 0" }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>{DIAS[d.getDay()]}</span>
        <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>{d.getDate()}</span>
        <span style={{ fontSize: 12 }}>{MESES[d.getMonth()]}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
          {!n.leida_en && <Dot size={7} color="#0d0d0d" />}
          Entrevista hoy
        </span>
        <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{n.titulo}</span>
        {n.cuerpo && <span style={{ fontSize: 14, lineHeight: "19px" }}>{n.cuerpo}</span>}
        <span style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>Ver su perfil antes de la entrevista →</span>
      </div>
    </div>
  );
}

/** Las demás: tarjeta verde con su etiqueta de color */
function Fila({ n }: { n: Notificacion }) {
  const unread = !n.leida_en;
  const k = kindOf(n.tipo, n.titulo);
  const bg = unread ? "#1f5323" : "#1a4a1e";
  const inicial = iniciales(k.person ? n.titulo.split(" ").slice(0, 2).join(" ") : (n.cuerpo ?? k.label)) || "•";
  return (
    <div className="nd-card" style={{ background: bg, borderRadius: 14, padding: 14, display: "flex", gap: 14, alignItems: "flex-start" }}>
      <span style={{ position: "relative", width: 46, height: 46, flex: "none" }}>
        <span aria-hidden style={{ width: 46, height: 46, borderRadius: k.person ? 23 : 12, background: k.person ? "#abeb68" : "#0b2a0e", color: k.person ? "#103713" : "#f5f5f0", fontSize: 16, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {inicial}
        </span>
        <span aria-hidden style={{ position: "absolute", right: -3, bottom: -3, width: 14, height: 14, boxSizing: "border-box", borderRadius: 7, background: k.accent, border: `3px solid ${bg}` }} />
      </span>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: k.accent }}>{k.label}</span>
        <span style={{ fontSize: 16, fontWeight: unread ? 700 : 400, lineHeight: "21px", overflowWrap: "anywhere" }}>{n.titulo}</span>
        <span style={{ fontSize: 13, color: "rgba(245,245,240,0.65)", overflowWrap: "anywhere" }}>{[n.cuerpo, hace(n.creada_en)].filter(Boolean).join(" · ")}</span>
      </div>
      {unread && <span style={{ marginTop: 6 }}><Dot size={8} color="#abeb68" /></span>}
    </div>
  );
}
