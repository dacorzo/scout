"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { lockScroll } from "@/lib/scroll-lock";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { candidateHref } from "@/lib/candidate-stages";

interface NotifDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Optional: lets the header bell show/hide its unread dot. */
  onUnreadCountChange?: (count: number) => void;
}

type Group = "Hoy" | "Esta semana" | "Anteriores";
type Base = { id: string; group: Group; unread: boolean; href: string };
type HeroNotif = Base & { type: "hero"; kind: string; title: string; body: string; meta: string; dow: string; day: string; month: string };
type StatNotif = Base & { type: "stat"; big: string; title: string; body: string };
type RowNotif = Base & { type: "row"; kind: string; title: string; meta: string; initial: string; isPerson: boolean; accent: string };
type Notif = HeroNotif | StatNotif | RowNotif;

// Mock data — se reemplaza al conectar Supabase
const NOTIFICATIONS: Notif[] = [
  {
    id: "r1", group: "Hoy", type: "hero",
    kind: "Entrevista hoy", title: "Sebastián Vega a las 16:00",
    body: "Product Designer · Videollamada de 45 min",
    meta: "Ver su perfil antes de la entrevista →",
    dow: "MAR", day: "24", month: "nov", unread: true,
    href: candidateHref("cd6"), // entrevista → CandidateProfile
  },
  {
    id: "r2", group: "Hoy", type: "row",
    kind: "Nueva aplicación", title: "Diego Fuentes aplicó a Product Designer",
    meta: "Revisa sus documentos · hace 1 h",
    initial: "DF", isPerson: true, accent: "#abeb68", unread: true,
    href: candidateHref("cd4"), // aplicó → DocReview
  },
  {
    id: "r3", group: "Hoy", type: "row",
    kind: "Super like", title: "Ana Torres mostró interés en Product Designer",
    meta: "Match 91% · hace 3 h",
    initial: "AT", isPerson: true, accent: "#ffd666", unread: true,
    href: candidateHref("cd1"), // mostró interés → CandidateModal
  },
  {
    id: "r4", group: "Hoy", type: "stat",
    big: "847", title: "visitas a tu perfil esta semana",
    body: "12% más que la semana pasada", unread: true,
    href: "/recruiter/company",
  },
  {
    id: "r5", group: "Esta semana", type: "row",
    kind: "Cierra pronto", title: "Data Analyst cierra en 4 días",
    meta: "3 aplicaciones sin revisar · ayer",
    initial: "DA", isPerson: false, accent: "#ff8a75", unread: false,
    href: "/recruiter/vacancies/v2",
  },
  {
    id: "r6", group: "Esta semana", type: "row",
    kind: "Oferta aceptada", title: "Sofía Méndez aceptó tu oferta",
    meta: "Data Analyst · hace 2 días",
    initial: "SM", isPerson: true, accent: "#abeb68", unread: false,
    href: "/recruiter/vacancies/v2",
  },
  {
    id: "r7", group: "Esta semana", type: "row",
    kind: "Recordatorio", title: "Pasante de Finanzas sigue en borrador",
    meta: "Termínalo para empezar a recibir interesados · hace 3 días",
    initial: "PF", isPerson: false, accent: "#f5f5f0", unread: false,
    href: "/recruiter/vacancies/v4/edit",
  },
  {
    id: "r8", group: "Anteriores", type: "row",
    kind: "Interés", title: "Product Designer recibió 5 nuevos interesados",
    meta: "18 nov", initial: "PD", isPerson: false, accent: "#9cc8ff", unread: false,
    href: "/recruiter/vacancies/v1",
  },
];

const GROUPS: Group[] = ["Hoy", "Esta semana", "Anteriores"];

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
.nd-item { animation: ntIn 0.45s cubic-bezier(.16,1,.3,1) both; }
.nd-item > .nd-card { transition: filter 150ms ease, transform 150ms ease; }
.nd-item:hover > .nd-card, .nd-item:focus-visible > .nd-card { filter: brightness(1.1); transform: translateX(-2px); }
.nd-item:focus-visible { outline: 2px solid #abeb68; outline-offset: 3px; border-radius: 18px; }
.nd-close:hover { background: rgba(245,245,240,0.14) !important; }
@media (prefers-reduced-motion: reduce) {
  .nd-scrim, .nd-drawer, .nd-item, .nd-scrim.is-closing, .nd-drawer.is-closing { animation-duration: 1ms; animation-delay: 0ms !important; }
}
`;

const groupLabel: CSSProperties = {
  margin: "0 0 12px",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: ".16em",
  textTransform: "uppercase",
  color: "rgba(245,245,240,0.6)",
};

function Dot({ size, color }: { size: number; color: string }) {
  return <span aria-hidden style={{ width: size, height: size, borderRadius: size / 2, background: color, flex: "none", display: "inline-block" }} />;
}

function HeroCard({ n, unread }: { n: HeroNotif; unread: boolean }) {
  return (
    <div className="nd-card" style={{ background: "#ffd666", color: "#0d0d0d", borderRadius: 18, padding: 18, display: "flex", gap: 16 }}>
      <div style={{ width: 76, flex: "none", borderRadius: 12, background: "#0d0d0d", color: "#ffd666", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "10px 0" }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>{n.dow}</span>
        <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>{n.day}</span>
        <span style={{ fontSize: 12 }}>{n.month}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
          {unread && <Dot size={7} color="#0d0d0d" />}
          {n.kind}
        </span>
        <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{n.title}</span>
        <span style={{ fontSize: 14, lineHeight: "19px" }}>{n.body}</span>
        <span style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{n.meta}</span>
      </div>
    </div>
  );
}

function StatCard({ n, unread }: { n: StatNotif; unread: boolean }) {
  return (
    <div className="nd-card" style={{ background: "#abeb68", color: "#0d0d0d", borderRadius: 18, padding: 18, display: "flex", alignItems: "center", gap: 16 }}>
      <span style={{ fontSize: 56, fontWeight: 800, letterSpacing: "-0.06em", lineHeight: 0.9, flex: "none" }}>{n.big}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 17, fontWeight: 700, lineHeight: "21px" }}>{n.title}</p>
        <p style={{ margin: "2px 0 0", fontSize: 14 }}>{n.body}</p>
      </div>
      {unread && <Dot size={8} color="#103713" />}
    </div>
  );
}

function RowCard({ n, unread }: { n: RowNotif; unread: boolean }) {
  const bg = unread ? "#1f5323" : "#1a4a1e";
  return (
    <div className="nd-card" style={{ background: bg, borderRadius: 14, padding: 14, display: "flex", gap: 14, alignItems: "flex-start" }}>
      <span style={{ position: "relative", width: 46, height: 46, flex: "none" }}>
        <span
          aria-hidden
          style={{ width: 46, height: 46, borderRadius: n.isPerson ? 23 : 12, background: n.isPerson ? "#abeb68" : "#0b2a0e", color: n.isPerson ? "#103713" : "#f5f5f0", fontSize: 16, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          {n.initial}
        </span>
        <span aria-hidden style={{ position: "absolute", right: -3, bottom: -3, width: 14, height: 14, boxSizing: "border-box", borderRadius: 7, background: n.accent, border: `3px solid ${bg}` }} />
      </span>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: n.accent }}>{n.kind}</span>
        <span style={{ fontSize: 16, fontWeight: unread ? 700 : 400, lineHeight: "21px" }}>{n.title}</span>
        <span style={{ fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.65)" }}>{n.meta}</span>
      </div>
      {unread && <span style={{ marginTop: 6 }}><Dot size={8} color="#abeb68" /></span>}
    </div>
  );
}

export default function NotifDrawer({ open, onClose, onUnreadCountChange }: NotifDrawerProps) {
  const router = useRouter();
  // New accounts start with no notifications; the mock list belongs to the demo account
  const session = useSession();
  const all: Notif[] = session?.mode === "demo" ? NOTIFICATIONS : [];
  // Read state lives here; the component stays mounted while closed so it survives reopening.
  const [read, setRead] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isUnread = useCallback((n: Notif) => n.unread && !read[n.id], [read]);
  const unreadCount = all.filter(isUnread).length;

  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [unreadCount, onUnreadCountChange]);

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
    window.addEventListener("keydown", onKey);
    const releaseScroll = lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      releaseScroll();
    };
  }, [open, requestClose]);

  if (!open) return null;

  const visible = tab === "unread" ? all.filter(isUnread) : all;
  const markAll = () => setRead(Object.fromEntries(all.map((n) => [n.id, true])));
  const openNotif = (n: Notif) => {
    setRead((r) => ({ ...r, [n.id]: true }));
    router.push(n.href);
    requestClose();
  };

  let staggerIndex = 0;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 90, fontFamily: '"Syne", system-ui, sans-serif' }}>
      <style>{CSS}</style>
      <div className={`nd-scrim${closing ? " is-closing" : ""}`} onClick={requestClose} style={{ position: "absolute", inset: 0, background: "rgba(13,13,13,0.45)" }} />

      <aside
        className={`nd-drawer${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nd-title"
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 460, maxWidth: "100%", background: "#103713", color: "#f5f5f0", borderRadius: "25px 0 0 25px", boxShadow: "-20px 0 60px rgba(0,0,0,0.35)", display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        {/* Header */}
        <div style={{ flex: "none", padding: "28px 28px 0" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button
              type="button"
              onClick={markAll}
              disabled={unreadCount === 0}
              style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: unreadCount ? "#abeb68" : "rgba(245,245,240,0.35)", cursor: unreadCount ? "pointer" : "default" }}
            >
              Marcar todo como leído
            </button>
            <button
              type="button"
              className="nd-close"
              onClick={requestClose}
              aria-label="Cerrar notificaciones"
              style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: "rgba(245,245,240,0.06)", color: "#f5f5f0", fontFamily: "inherit", fontSize: 22, lineHeight: 1, cursor: "pointer", transition: "background 150ms" }}
            >
              ×
            </button>
          </div>

          <div style={{ marginTop: 10, display: "flex", alignItems: "baseline", gap: 12 }}>
            <h2 id="nd-title" style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em" }}>Notificaciones</h2>
            {unreadCount > 0 && (
              <span aria-label={`${unreadCount} sin leer`} style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", color: "#abeb68" }}>{unreadCount}</span>
            )}
          </div>

          <div role="tablist" aria-label="Filtrar notificaciones" style={{ marginTop: 16, display: "flex", gap: 24, borderBottom: "1px solid rgba(245,245,240,0.1)" }}>
            {([["all", "Todas"], ["unread", "No leídas"]] as const).map(([key, label]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(key)}
                  style={{ height: 42, padding: 0, background: "transparent", border: 0, borderBottom: `2px solid ${active ? "#abeb68" : "transparent"}`, marginBottom: -1, fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: active ? "#f5f5f0" : "rgba(245,245,240,0.5)", cursor: "pointer" }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div key={tab} className="nd-list" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "22px 28px 40px", display: "flex", flexDirection: "column", gap: 28 }}>
          {visible.length === 0 ? (
            all.length === 0 ? (
              <div style={{ margin: "auto 0", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/empty-lookout.jpg" alt="" width={120} height={120} style={{ borderRadius: "50%" }} />
                <p style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.03em", color: "#f5f5f0" }}>Todo tranquilo por aquí</p>
                <p style={{ margin: 0, maxWidth: 300, fontSize: 14, lineHeight: 1.5, color: "rgba(245,245,240,0.65)" }}>
                  Te avisamos cuando un estudiante muestre interés, aplique o dé super like a tus vacantes.
                </p>
              </div>
            ) : (
              <p style={{ margin: "auto 0", textAlign: "center", fontSize: 15, lineHeight: 1.5, color: "rgba(245,245,240,0.6)" }}>
                Estás al día. No tienes notificaciones sin leer.
              </p>
            )
          ) : (
            GROUPS.map((g) => {
              const items = visible.filter((n) => n.group === g);
              if (!items.length) return null;
              return (
                <section key={g} aria-label={g}>
                  <h3 style={groupLabel}>{g}</h3>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
                    {items.map((n) => {
                      const unread = isUnread(n);
                      const delay = 100 + 70 * staggerIndex++;
                      return (
                        <li
                          key={n.id}
                          className="nd-item"
                          role="link"
                          tabIndex={0}
                          onClick={() => openNotif(n)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openNotif(n); } }}
                          style={{ animationDelay: `${delay}ms`, cursor: "pointer" }}
                        >
                          {n.type === "hero" && <HeroCard n={n} unread={unread} />}
                          {n.type === "stat" && <StatCard n={n} unread={unread} />}
                          {n.type === "row" && <RowCard n={n} unread={unread} />}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
