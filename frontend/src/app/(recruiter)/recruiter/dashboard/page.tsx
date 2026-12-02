import Link from "next/link";
import { MOCK_VACANCIES, MOCK_CANDIDATES, MOCK_RECRUITER } from "@/lib/mock-data";
import PipelineBoard from "./PipelineBoard";
import PanelSwitch from "./PanelSwitch";
import { candidateHref, matchTier } from "@/lib/candidate-stages";

export default function DashboardPage() {
  return <PanelSwitch demo={<DemoPanel />} />;
}

/** The demo account's Panel (TechWave mock data). New accounts get NewPanel instead. */
function DemoPanel() {
  const activeVacancies = MOCK_VACANCIES.filter((v) => v.status === "active");
  const firstName = MOCK_RECRUITER.name.split(" ")[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {/* Green stats zone */}
      <div className="m-pad" style={{ padding: "32px 40px 48px" }}>
        <h1 style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1, color: "#f5f5f0", marginBottom: 28, margin: "0 0 28px" }}>
          Hola, {firstName}
        </h1>
        <div className="db-stats" style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) repeat(3, minmax(0,1fr))", gap: 0 }}>
          <div style={{ paddingRight: 40, display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68", margin: 0 }}>Candidatos activos</p>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 24 }}>
              <span style={{ fontSize: 64, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 0.9, color: "#f5f5f0" }}>39</span>
              <Sparkline />
            </div>
            <div style={{ display: "flex", gap: 20, fontSize: 13, fontWeight: 400, color: "rgba(245,245,240,0.6)", flexWrap: "wrap" }}>
              <span><span style={{ fontWeight: 600, color: "#abeb68" }}>+8</span> vs. la semana pasada</span>
              <span><span style={{ fontWeight: 600, color: "#f5f5f0" }}>17</span> sin revisar</span>
              <span><span style={{ fontWeight: 600, color: "#f0a500" }}>4</span> esperan +7 días</span>
            </div>
          </div>
          {[
            { label: "Vacantes abiertas", value: activeVacancies.length.toString(), sub: "Cierra 1 en 4 días" },
            { label: "Entrevistas esta semana", value: "3", sub: "Análisis de Datos" },
            { label: "Match promedio", value: "72%", sub: "de tus interesados" },
          ].map((s) => (
            <div key={s.label} style={{ padding: "0 28px", borderLeft: "1px solid rgba(245,245,240,0.15)", display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68", margin: 0 }}>{s.label}</p>
              <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 0.9, color: "#f5f5f0" }}>{s.value}</span>
              <span style={{ fontSize: 12, fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>{s.sub}</span>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        .vc-card { transition: transform 150ms ease, box-shadow 150ms ease; }
        .vc-link:hover .vc-card { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.18); }
        .vc-link:focus-visible, .lp-row:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
        .lp-row { transition: background 150ms ease; }
        .lp-row:hover { background: #ecece6; }
        @media (prefers-reduced-motion: reduce) { .vc-card { transition: none; } }
      `}</style>

      {/* White sheet */}
      <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", padding: "36px 40px 40px", color: "#0d0d0d" }}>
        {/* Kanban full width */}
        <div style={{ marginBottom: 36 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em", color: "#0d0d0d", margin: 0 }}>Pipeline de candidatos</h2>
            <span style={{ fontSize: 12, fontWeight: 400, color: "#6b6b6b", display: "flex", alignItems: "center", gap: 6 }}>
              <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: "#103713", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="9" height="9" viewBox="0 0 24 24" fill="#abeb68"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" /></svg>
              </span>
              Dio super like
            </span>
          </div>
          <PipelineBoard />
        </div>

        {/* Bottom two-column */}
        <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 40 }}>
          <div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em", color: "#0d0d0d", margin: 0 }}>Cierran pronto</h2>
              <Link href="/recruiter/vacancies" style={{ fontSize: 12, fontWeight: 600, color: "#3f7a1c", textDecoration: "none" }}>Ver vacantes →</Link>
            </div>
            <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
              {activeVacancies.map((v) => (
                <Link key={v.id} href={`/recruiter/vacancies/${v.id}`} className="vc-link" aria-label={`Ver ${v.title}`} style={{ display: "block", textDecoration: "none", color: "inherit", borderRadius: 16 }}>
                <article className="vc-card" style={{ height: "100%", boxSizing: "border-box", background: "#103713", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8, minHeight: 180 }}>
                  <span style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68" }}>{v.area}</span>
                  <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, color: "#f5f5f0" }}>{v.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 400, color: "rgba(245,245,240,0.55)" }}>CDMX · Híbrido</span>
                  <div style={{ flex: 1 }} />
                  <div style={{ borderTop: "1px solid rgba(245,245,240,0.12)", paddingTop: 14, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 13 }}>
                    <span style={{ fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>Aplicaron</span>
                    <span style={{ fontWeight: 600, color: "#f5f5f0", textAlign: "right" }}>{v.applicants}</span>
                    <span style={{ fontWeight: 400, color: "rgba(245,245,240,0.6)" }}>Sin revisar</span>
                    <span style={{ fontWeight: 600, color: "#abeb68", textAlign: "right" }}>{v.newApplicants}</span>
                  </div>
                </article>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em", color: "#0d0d0d", margin: "0 0 10px" }}>Últimas postulaciones</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {MOCK_CANDIDATES.filter((c) => c.stage !== "sugerido" && c.stage !== "rechazado").slice(0, 5).map((c) => {
                const tier = matchTier(c.match);
                return (
                  <li key={c.id} style={{ borderBottom: "1px solid #e8e8e3" }}>
                    <Link href={candidateHref(c.id)} className="lp-row" aria-label={`${c.name}, ${c.match}% de match. Abrir perfil`} style={{ padding: "10px 8px", margin: "0 -8px", borderRadius: 10, display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
                      <span aria-hidden style={{ width: 36, height: 36, borderRadius: "50%", background: tier.dark ? "#103713" : "#e8e8e3", color: tier.dark ? "#abeb68" : "#0d0d0d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                        {c.avatarInitials}
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: "#0d0d0d" }}>{c.name}</span>
                        <span style={{ display: "block", fontSize: 12, fontWeight: 400, color: "#6b6b6b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.career} · hace 2 h</span>
                      </span>
                      <span style={{ textAlign: "right", flexShrink: 0 }}>
                        <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, fontSize: 14, fontWeight: 700, color: tier.dark ? "#3f7a1c" : "#0d0d0d" }}>
                          <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: tier.dot }} />
                          {c.match}%
                        </span>
                        <span style={{ display: "block", fontSize: 11, fontWeight: 400, color: "#6b6b6b" }}>match</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Sparkline() {
  const pts = [3,4,3,5,6,5,8];
  const mn = 3, mx = 8;
  const points = pts.map((v, i) => `${(i * 300/6).toFixed(1)},${(54 - (v-mn)/(mx-mn)*52).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 300 56" preserveAspectRatio="none" style={{ flex: 1, minWidth: 0, height: 56, marginBottom: 2, overflow: "visible" }}>
      <polyline points={points} fill="none" stroke="#abeb68" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
