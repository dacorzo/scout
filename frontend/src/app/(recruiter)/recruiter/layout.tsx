"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { iniciales } from "@/lib/format";
import { loadSession, signOut, useSession } from "@/lib/session";
import NotifDrawer from "@/components/NotifDrawer";
import { Btn, C, UI_CSS } from "@/components/ui";
import { recordNavigation } from "@/lib/nav-history";

const NAV = [
  { href: "/recruiter/dashboard", label: "Panel" },
  { href: "/recruiter/vacancies", label: "Mis vacantes" },
  { href: "/recruiter/candidates", label: "Candidatos" },
  { href: "/recruiter/company",   label: "Perfil de empresa" },
];

export default function RecruiterLayout({ children }: { children: React.ReactNode }) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();

  // Which page we came from decides how the new page enters (ref still holds the old path during render)
  const lastPath = useRef(pathname);
  const fromPath = lastPath.current;
  const isPanel = (p: string) => p === "/recruiter/dashboard";
  const enter = fromPath === pathname ? "default" : isPanel(fromPath) ? "from-panel" : isPanel(pathname) ? "to-panel" : "default";

  // Measure how far the white sheet moved between screens, so the Panel slide
  // (sheetFromPanel / sheetToPanel in globals.css) travels exactly that distance at
  // any screen size. Runs before paint; offsetTop ignores the animation's transform.
  const sheetTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-page-root]");
    const sheet = root?.querySelector<HTMLElement>(".page-sheet");
    if (!root || !sheet) {
      sheetTop.current = null;
      return;
    }
    let top = 0;
    for (let el: HTMLElement | null = sheet; el; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
    if (sheetTop.current !== null) root.style.setProperty("--panel-sheet-offset", `${Math.abs(sheetTop.current - top)}px`);
    sheetTop.current = top;
  }, [pathname, session.status]);

  useEffect(() => {
    recordNavigation(pathname);
    lastPath.current = pathname;
  }, [pathname]);

  // La sesión y la empresa se vuelven a leer del backend en cada pantalla (D2)
  useEffect(() => {
    loadSession();
  }, [pathname]);

  // Sin sesión → iniciar sesión (y regresar aquí); registro sin terminar → al paso donde se quedó
  useEffect(() => {
    if (session.status === "signed_out") {
      const here = window.location.pathname + window.location.search;
      router.replace(`/?siguiente=${encodeURIComponent(here)}`);
    } else if (session.status === "incomplete" || session.status === "culture") {
      router.replace("/signup");
    }
  }, [session.status, router]);

  // Campanita (D19): el número del backend al abrir cada pantalla y cada minuto
  const ready = session.status === "ready";
  const refreshUnread = useCallback(() => {
    api<{ no_leidas: number }>("/notificaciones/no-leidas")
      .then((r) => setUnreadCount(r.no_leidas))
      .catch(() => null);
  }, []);
  useEffect(() => {
    if (!ready) return;
    refreshUnread();
    const t = window.setInterval(refreshUnread, 60_000);
    return () => window.clearInterval(t);
  }, [ready, pathname, refreshUnread]);

  // Header links: fade the current page out, then navigate
  const navigate = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (href === pathname) return;
    const root = document.querySelector("[data-page-root]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root?.classList.add("leaving");
    window.setTimeout(() => router.push(href), reduce ? 0 : 200);
    window.setTimeout(() => root?.classList.remove("leaving"), 900); // safety net if navigation is slow
  };

  let body: React.ReactNode;
  if (session.status === "ready") body = children;
  else if (session.status === "forbidden") body = <Blocked message={session.message} />;
  else if (session.status === "error") body = <Blocked message={session.message} retry />;
  else body = <div aria-busy="true" style={{ flex: 1 }} />;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#103713" }}>
      <style>{UI_CSS}</style>
      <Header onOpenNotifs={() => setNotifOpen(true)} unread={ready ? unreadCount : 0} onNavigate={navigate} showNav={ready} />
      <div key={pathname} data-page-root data-enter={enter}>
        {body}
      </div>
      {ready && <NotifDrawer open={notifOpen} onClose={() => setNotifOpen(false)} onChanged={refreshUnread} unread={unreadCount} />}
    </div>
  );
}

/** Una cuenta que no es de reclutador (p. ej. un estudiante), o el backend no contestó. */
function Blocked({ message, retry }: { message: string; retry?: boolean }) {
  const router = useRouter();
  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, color: C.ink, borderRadius: "24px 24px 0 0", padding: "48px 40px" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", textAlign: "center", display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.04em" }}>{retry ? "No pudimos cargar tu cuenta" : "Esta sección es sólo para reclutadores"}</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: C.muted }}>{message}</p>
        <div style={{ display: "flex", gap: 10 }}>
          {retry && <Btn kind="primary" onClick={() => loadSession()}>Reintentar</Btn>}
          <Btn onClick={async () => { await signOut(); router.replace("/"); }}>Cerrar sesión</Btn>
        </div>
      </div>
    </div>
  );
}

function Header({ onOpenNotifs, unread, onNavigate, showNav }: { onOpenNotifs: () => void; unread: number; onNavigate: (href: string) => (e: MouseEvent<HTMLAnchorElement>) => void; showNav: boolean }) {
  const hasUnread = unread > 0;
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // En el celular el menú se desliza de lado: la pestaña de la pantalla actual siempre queda a la vista.
  useEffect(() => {
    const nav = navRef.current;
    const a = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (!nav || !a || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = Math.max(0, a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2);
  }, [pathname, showNav]);
  return (
    <header className="rc-header" style={{ padding: "28px 40px 20px", display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto", alignItems: "center", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap", flex: "none" }}>
        <Link href="/recruiter/dashboard" onClick={onNavigate("/recruiter/dashboard")} aria-label="Scout · ir al Panel" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/scout-icon.png" alt="" width={34} height={34} style={{ display: "block", borderRadius: 9, boxShadow: "0 0 0 1px rgba(171,235,104,0.25)" }} />
          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", color: "#f5f5f0" }}>Scout</span>
        </Link>
        <div className="rc-sub" style={{ width: 1, height: 18, background: "rgba(245,245,240,0.25)" }} />
        <span className="rc-sub" style={{ fontSize: 16, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>Empresas</span>
      </div>
      <nav ref={navRef} className="rc-nav" aria-label="Principal" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minWidth: 0, visibility: showNav ? "visible" : "hidden" }}>
        {NAV.map(({ href, label }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate(href)}
              aria-current={active ? "page" : undefined}
              className="nav-pill"
              style={{ display: "flex", alignItems: "center", height: 40, padding: "0 20px", borderRadius: 20, fontSize: 15, fontWeight: active ? 700 : 400, color: active ? "#0d0d0d" : "rgba(245,245,240,0.6)", background: active ? "#abeb68" : "transparent", textDecoration: "none", whiteSpace: "nowrap" }}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="rc-actions" style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end", visibility: showNav ? "visible" : "hidden" }}>
        <button
          type="button"
          onClick={onOpenNotifs}
          aria-label={hasUnread ? `Notificaciones: ${unread} sin leer` : "Notificaciones"}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, padding: 0, border: 0, borderRadius: "50%", background: "rgba(245,245,240,0.10)", color: "#f5f5f0", cursor: "pointer", position: "relative", flex: "none" }}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1.5A4.5 4.5 0 0 0 3.5 6v2.5L2 10h12l-1.5-1.5V6A4.5 4.5 0 0 0 8 1.5Z" stroke="currentColor" strokeWidth="1.4" fill="none" />
            <path d="M6.5 10.5a1.5 1.5 0 0 0 3 0" stroke="currentColor" strokeWidth="1.4" fill="none" />
          </svg>
          {hasUnread && (
            <span data-testid="campanita" aria-hidden style={{ position: "absolute", top: -4, right: -6, minWidth: 20, height: 20, padding: "0 5px", boxSizing: "border-box", borderRadius: 10, background: "#abeb68", color: "#0d0d0d", border: "2px solid #103713", fontSize: 11, fontWeight: 800, lineHeight: "16px", textAlign: "center" }}>
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
        <ProfileMenu />
      </div>
    </header>
  );
}

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLAnchorElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const yo = session.status === "ready" ? session.yo : null;
  const me = { name: yo?.nombre_completo ?? "", role: [yo?.puesto, yo?.empresa.nombre].filter(Boolean).join(" · "), initials: iniciales(yo?.nombre_completo ?? "") };

  // Close when the route changes (e.g. a nav link or a notification)
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    firstItemRef.current?.focus();
    const onDown = (e: globalThis.MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      avatarRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Ends the Supabase session (if any) and this browser's account, then back to the login screen
  const logOut = async () => {
    setOpen(false);
    await signOut();
    router.replace("/");
  };

  return (
    <div ref={wrapRef} style={{ position: "relative", flex: "none" }}>
      <button
        ref={avatarRef}
        type="button"
        className="profile-avatar"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menú de perfil"
        style={{ width: 36, height: 36, padding: 0, border: 0, borderRadius: "50%", overflow: "hidden", background: "#abeb68", color: "#103713", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer", boxShadow: open ? "0 0 0 2px #103713, 0 0 0 4px #abeb68" : "none", transition: "box-shadow .15s" }}
      >
        {me.initials}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Opciones de perfil"
          className="profile-menu"
          style={{ position: "absolute", top: "calc(100% + 10px)", right: 0, zIndex: 100, width: 220, padding: "6px 0", background: "#ffffff", borderRadius: 14, boxShadow: "0 8px 32px rgba(0,0,0,0.14), 0 1px 4px rgba(0,0,0,0.08)" }}
        >
          <div style={{ padding: "12px 16px 10px", borderBottom: "1px solid #e8e8e3", marginBottom: 6 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0d0d0d" }}>{me.name}</p>
            <p style={{ margin: "2px 0 0", fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{me.role}</p>
          </div>
          <Link
            ref={firstItemRef}
            href="/recruiter/account"
            role="menuitem"
            className="profile-item"
            onClick={() => setOpen(false)}
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", boxSizing: "border-box", padding: "10px 16px", fontSize: 14, fontWeight: 600, color: "#0d0d0d", textDecoration: "none" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            Mi cuenta
          </Link>
          <button
            role="menuitem"
            type="button"
            className="profile-item"
            onClick={logOut}
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 16px", border: 0, background: "transparent", textAlign: "left", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#0d0d0d", cursor: "pointer" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}