import { MOCK_VACANCIES, MOCK_KANBAN_CARDS, MOCK_CANDIDATES, MOCK_RECRUITER, PIPELINE_STAGES, STAGE_LABELS, type PipelineStage, type KanbanCard } from "@/lib/mock-data";

function getCandidateById(id: string) {
  return MOCK_CANDIDATES.find((c) => c.id === id);
}

function getCardsByStage(stage: PipelineStage) {
  return MOCK_KANBAN_CARDS.filter((c) => c.stage === stage);
}

const STAGE_COUNTS: Record<PipelineStage, number> = {
  mostro_interes: 13, invitado_a_aplicar: 10, aplico: 8, entrevista: 6, oferta: 3, rechazado: 2,
};

export default function DashboardPage() {
  const activeVacancies = MOCK_VACANCIES.filter((v) => v.status === "active");
  const firstName = MOCK_RECRUITER.name.split(" ")[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {/* Green stats zone */}
      <div style={{ padding: "32px 40px 48px" }}>
        <h1 style={{ fontSize: 48, fontWeight: 900, letterSpacing: "-0.035em", lineHeight: 1, color: "#f5f5f0", marginBottom: 28, margin: "0 0 28px" }}>
          Hola, {firstName}
        </h1>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) repeat(3, minmax(0,1fr))", gap: 0 }}>
          <div style={{ paddingRight: 40, display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ fontSize: 11, fontWeight: 300, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68", margin: 0 }}>Candidatos activos</p>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 24 }}>
              <span style={{ fontSize: 64, fontWeight: 900, letterSpacing: "-0.045em", lineHeight: 0.9, color: "#f5f5f0" }}>39</span>
              <Sparkline />
            </div>
            <div style={{ display: "flex", gap: 20, fontSize: 13, fontWeight: 300, color: "rgba(245,245,240,0.6)", flexWrap: "wrap" }}>
              <span><span style={{ fontWeight: 600, color: "#abeb68" }}>+8</span> vs. la semana pasada</span>
              <span><span style={{ fontWeight: 600, color: "#f5f5f0" }}>17</span> sin revisar</span>
              <span><span style={{ fontWeight: 600, color: "#ff8a75" }}>4</span> esperan +7 días</span>
            </div>
          </div>
          {[
            { label: "Vacantes abiertas", value: activeVacancies.length.toString(), sub: "Cierra 1 en 4 días" },
            { label: "Entrevistas esta semana", value: "3", sub: "Análisis de Datos" },
            { label: "Match promedio", value: "72%", sub: "de tus interesados" },
          ].map((s) => (
            <div key={s.label} style={{ padding: "0 28px", borderLeft: "1px solid rgba(245,245,240,0.15)", display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 11, fontWeight: 300, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68", margin: 0 }}>{s.label}</p>
              <span style={{ fontSize: 40, fontWeight: 900, letterSpacing: "-0.04em", lineHeight: 0.9, color: "#f5f5f0" }}>{s.value}</span>
              <span style={{ fontSize: 12, fontWeight: 300, color: "rgba(245,245,240,0.6)" }}>{s.sub}</span>
            </div>
          ))}
        </div>
      </div>

      {/* White sheet */}
      <div style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", padding: "36px 40px 40px", color: "#0d0d0d" }}>
        {/* Kanban full width */}
        <div style={{ marginBottom: 36 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <h2 style={{ fontSize: 20, fontWeight: 900, letterSpacing: "-0.035em", color: "#3f7a1c", margin: 0 }}>Pipeline de candidatos</h2>
            <span style={{ fontSize: 12, fontWeight: 300, color: "#6b6b6b", display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 14, borderRadius: 3, background: "#103713", display: "inline-block" }} />
              Dio super like
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 16 }}>
            {PIPELINE_STAGES.map((stage) => (
              <KanbanColumn key={stage} stage={stage} cards={getCardsByStage(stage)} total={STAGE_COUNTS[stage]} />
            ))}
          </div>
        </div>

        {/* Bottom two-column */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 40 }}>
          <div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 16 }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, letterSpacing: "-0.035em", color: "#3f7a1c", margin: 0 }}>Cierran pronto</h2>
              <a href="/recruiter/vacancies" style={{ fontSize: 12, fontWeight: 600, color: "#3f7a1c", textDecoration: "none" }}>Ver vacantes →</a>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
              {activeVacancies.map((v) => (
                <div key={v.id} style={{ background: "#103713", borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8, minHeight: 180 }}>
                  <span style={{ fontSize: 11, fontWeight: 300, letterSpacing: "0.2em", textTransform: "uppercase", color: "#abeb68" }}>{v.area}</span>
                  <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.1, color: "#f5f5f0" }}>{v.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 300, color: "rgba(245,245,240,0.55)" }}>CDMX · Híbrido</span>
                  <div style={{ flex: 1 }} />
                  <div style={{ borderTop: "1px solid rgba(245,245,240,0.12)", paddingTop: 14, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 13 }}>
                    <span style={{ fontWeight: 300, color: "rgba(245,245,240,0.6)" }}>Aplicaron</span>
                    <span style={{ fontWeight: 600, color: "#f5f5f0", textAlign: "right" }}>{v.applicants}</span>
                    <span style={{ fontWeight: 300, color: "rgba(245,245,240,0.6)" }}>Sin revisar</span>
                    <span style={{ fontWeight: 600, color: "#abeb68", textAlign: "right" }}>{v.newApplicants}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 20, fontWeight: 900, letterSpacing: "-0.035em", color: "#3f7a1c", margin: "0 0 10px" }}>Últimas postulaciones</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {MOCK_CANDIDATES.slice(0, 5).map((c) => {
                const match = c.gpa ? Math.round(c.gpa * 10) : 85;
                return (
                  <li key={c.id} style={{ padding: "10px 0", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #e5e5e3", cursor: "pointer" }}>
                    <div style={{ width: 36, height: 36, borderRadius: "50%", background: c.avatarColor, color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                      {c.avatarInitials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 15, fontWeight: 600, color: "#0d0d0d", margin: 0 }}>{c.name}</p>
                      <p style={{ fontSize: 12, fontWeight: 300, color: "#6b6b6b", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.career} · hace 2 h</p>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <p style={{ fontSize: 14, fontWeight: 700, color: "#3f7a1c", margin: 0 }}>{match}%</p>
                      <p style={{ fontSize: 11, fontWeight: 300, color: "#6b6b6b", margin: 0 }}>match</p>
                    </div>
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

function KanbanColumn({ stage, cards, total }: { stage: PipelineStage; cards: KanbanCard[]; total: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid rgba(13,13,13,0.12)" }}>
        <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: "-0.01em" }}>{STAGE_LABELS[stage]}</span>
        <span style={{ fontSize: 13, fontWeight: 300, color: "#6b6b6b" }}>{total}</span>
      </div>
      {cards.map((card) => {
        const c = getCandidateById(card.candidateId);
        if (!c) return null;
        const match = c.gpa ? Math.round(c.gpa * 10) : 80;
        const isDark = match >= 85;
        return (
          <button key={card.id} style={{ width: "100%", textAlign: "left", fontFamily: "inherit", cursor: "pointer", background: isDark ? "#103713" : "#f0f0ec", border: `1px solid ${isDark ? "rgba(245,245,240,0.08)" : "#e5e5e3"}`, borderRadius: 20, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 18, background: c.avatarColor, color: "#f5f5f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                {c.avatarInitials}
              </div>
              <span style={{ flex: 1, fontSize: 15, fontWeight: 600, lineHeight: 1.25, paddingTop: 2, color: isDark ? "#f5f5f0" : "#0d0d0d" }}>{c.name}</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 300, lineHeight: 1.4, color: isDark ? "rgba(245,245,240,0.6)" : "#6b6b6b" }}>{c.university} · 8vo sem.</span>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 10, borderTop: `1px solid ${isDark ? "rgba(245,245,240,0.12)" : "rgba(13,13,13,0.08)"}` }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: isDark ? "#f5f5f0" : "#0d0d0d" }}>{c.career}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: isDark ? "#abeb68" : "#3f7a1c" }}>{match}%</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}