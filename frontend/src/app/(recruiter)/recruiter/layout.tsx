"use client";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MOCK_RECRUITER } from "@/lib/mock-data";
import { accountDefaults, initialsOf, loadAccount } from "@/lib/account";
import { isLive, refreshLiveSession, signOut } from "@/lib/live";
import NotifDrawer from "@/components/NotifDrawer";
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

  // Which page we came from decides how the new page enters (ref still holds the old path during render)
  const lastPath = useRef(pathname);
  const fromPath = lastPath.current;
  const isPanel = (p: string) => p === "/recruiter/dashboard";
  const enter = fromPath === pathname ? "default" : isPanel(fromPath) ? "from-panel" : isPanel(pathname) ? "to-panel" : "default";

  // Track in-app history so back buttons return to where the recruiter came from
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
  }, [pathname]);

  useEffect(() => {
    recordNavigation(pathname);
    lastPath.current = pathname;
  }, [pathname]);

  // Real accounts: fresh company and vacancy numbers on every screen change.
  // If the Supabase session ended, back to the login screen instead of showing the demo.
  useEffect(() => {
    if (!isLive()) return;
    refreshLiveSession().then(() => {
      if (!isLive()) router.replace("/");
    });
  }, [pathname, router]);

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

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#103713" }}>
      <Header onOpenNotifs={() => setNotifOpen(true)} hasUnread={unreadCount > 0} onNavigate={navigate} />
      <div key={pathname} data-page-root data-enter={enter}>
        {children}
      </div>
      <NotifDrawer open={notifOpen} onClose={() => setNotifOpen(false)} onUnreadCountChange={setUnreadCount} />
    </div>
  );
}

function Header({ onOpenNotifs, hasUnread, onNavigate }: { onOpenNotifs: () => void; hasUnread: boolean; onNavigate: (href: string) => (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const pathname = usePathname();
  return (
    <header className="rc-header" style={{ padding: "28px 40px 20px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Link href="/recruiter/dashboard" onClick={onNavigate("/recruiter/dashboard")} aria-label="Scout · ir al Panel" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/scout-icon.png" alt="" width={34} height={34} style={{ display: "block", borderRadius: 9, boxShadow: "0 0 0 1px rgba(171,235,104,0.25)" }} />
          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", color: "#f5f5f0" }}>Scout</span>
        </Link>
        <div className="rc-sub" style={{ width: 1, height: 18, background: "rgba(245,245,240,0.25)" }} />
        <span className="rc-sub" style={{ fontSize: 16, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>Empresas</span>
      </div>
      <nav className="rc-nav" aria-label="Principal" style={{ display: "flex", alignItems: "center", gap: 8 }}>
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
      <div className="rc-actions" style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={onOpenNotifs}
          aria-label={hasUnread ? "Notificaciones (hay sin leer)" : "Notificaciones"}
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, padding: 0, border: 0, borderRadius: "50%", background: "rgba(245,245,240,0.10)", color: "#f5f5f0", cursor: "pointer", position: "relative", flex: "none" }}
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1.5A4.5 4.5 0 0 0 3.5 6v2.5L2 10h12l-1.5-1.5V6A4.5 4.5 0 0 0 8 1.5Z" stroke="currentColor" strokeWidth="1.4" fill="none" />
            <path d="M6.5 10.5a1.5 1.5 0 0 0 3 0" stroke="currentColor" strokeWidth="1.4" fill="none" />
          </svg>
          {hasUnread && (
            <span aria-hidden style={{ position: "absolute", top: 7, right: 7, width: 10, height: 10, boxSizing: "border-box", borderRadius: "50%", background: "#abeb68", border: "2px solid #103713" }} />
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
  const [me, setMe] = useState({ name: MOCK_RECRUITER.name, role: MOCK_RECRUITER.role, initials: MOCK_RECRUITER.avatarInitials });

  // Name and role saved in Mi cuenta; "scout:account" fires when they change there
  useEffect(() => {
    const sync = () => {
      const a = loadAccount() ?? accountDefaults();
      setMe({ name: a.name, role: a.role, initials: initialsOf(a.name) });
    };
    sync();
    window.addEventListener("scout:account", sync);
    window.addEventListener("scout:session", sync);
    return () => {
      window.removeEventListener("scout:account", sync);
      window.removeEventListener("scout:session", sync);
    };
  }, []);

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
    router.push("/");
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
        {MOCK_RECRUITER.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={MOCK_RECRUITER.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          me.initials
        )}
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