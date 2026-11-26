"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MOCK_RECRUITER } from "@/lib/mock-data";

const NAV = [
  { href: "/recruiter/dashboard", label: "Panel" },
  { href: "/recruiter/vacancies", label: "Mis vacantes" },
  { href: "/recruiter/company",   label: "Perfil de empresa" },
];

export default function RecruiterLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#103713" }}>
      <Header />
      {children}
    </div>
  );
}

function Header() {
  const pathname = usePathname();
  return (
    <header style={{ padding: "28px 40px 20px", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#f5f5f0" }}>Scout</span>
        <div style={{ width: 1, height: 18, background: "rgba(245,245,240,0.25)" }} />
        <span style={{ fontSize: 16, fontWeight: 300, color: "rgba(245,245,240,0.6)" }}>Empresas</span>
      </div>
      <nav style={{ display: "flex", gap: 4, background: "rgba(255,255,255,0.08)", borderRadius: 24, padding: 4 }}>
        {NAV.map(({ href, label }) => {
          const active = pathname.startsWith(href);
          return (
            <Link key={href} href={href} style={{ padding: "8px 18px", borderRadius: 20, fontSize: 14, fontWeight: active ? 600 : 400, color: active ? "#0d0d0d" : "rgba(245,245,240,0.6)", background: active ? "#abeb68" : "transparent", textDecoration: "none" }}>
              {label}
            </Link>
          );
        })}
      </nav>
      <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "flex-end" }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: "#abeb68", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 13, color: "#103713" }}>
          {MOCK_RECRUITER.avatarInitials}
        </div>
      </div>
    </header>
  );
}