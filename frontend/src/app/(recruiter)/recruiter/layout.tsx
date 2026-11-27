"use client";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MOCK_RECRUITER } from "@/lib/mock-data";
import NotifDrawer from "@/components/NotifDrawer";
import { recordNavigation } from "@/lib/nav-history";

const NAV = [
  { href: "/recruiter/dashboard", label: "Panel" },
  { href: "/recruiter/vacancies", label: "Mis vacantes" },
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
  useEffect(() => {
    recordNavigation(pathname);
    lastPath.current = pathname;
  }, [pathname]);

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
    <header style={{ padding: "28px 40px 20px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Link href="/recruiter/dashboard" onClick={onNavigate("/recruiter/dashboard")} aria-label="Scout · ir al Panel" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/scout-icon.png" alt="" width={34} height={34} style={{ display: "block", borderRadius: 9, boxShadow: "0 0 0 1px rgba(171,235,104,0.25)" }} />
          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", color: "#f5f5f0" }}>Scout</span>
        </Link>
        <div style={{ width: 1, height: 18, background: "rgba(245,245,240,0.25)" }} />
        <span style={{ fontSize: 16, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>Empresas</span>
      </div>
      <nav style={{ display: "flex", gap: 4, background: "rgba(255,255,255,0.08)", borderRadius: 24, padding: 4 }}>
        {NAV.map(({ href, label }) => {
          const active = pathname.startsWith(href);
          return (
            <Link key={href} href={href} onClick={onNavigate(href)} style={{ padding: "8px 18px", borderRadius: 20, fontSize: 14, fontWeight: active ? 600 : 400, color: active ? "#0d0d0d" : "rgba(245,245,240,0.6)", background: active ? "#abeb68" : "transparent", textDecoration: "none" }}>
              {label}
            </Link>
          );
        })}
      </nav>
      <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end" }}>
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
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#abeb68", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, color: "#103713" }}>
          {MOCK_RECRUITER.avatarInitials}
        </div>
      </div>
    </header>
  );
}