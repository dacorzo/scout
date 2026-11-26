import { MOCK_VACANCIES, type Vacancy } from "@/lib/mock-data";
import Link from "next/link";

const THEMES = [
  { bg: "#103713", fg: "#f5f5f0", mc: "#abeb68", line: "#abeb68", dot: "#abeb68", rule: "rgba(245,245,240,0.15)" },
  { bg: "#abeb68", fg: "#0d0d0d", mc: "#103713", line: "#103713", dot: "#103713", rule: "rgba(13,13,13,0.15)" },
  { bg: "#0d0d0d", fg: "#f5f5f0", mc: "#abeb68", line: "#f0a500", dot: "#abeb68", rule: "rgba(245,245,240,0.15)" },
  { bg: "#f0ece0", fg: "#0d0d0d", mc: "#103713", line: "#0d0d0d", dot: "#3f7a1c", rule: "rgba(13,13,13,0.12)" },
];

const DRAFT_THEME = { bg: "#e8e8e3", fg: "#666666", mc: "#103713", line: "#888888", dot: "#888888", rule: "rgba(13,13,13,0.12)" };

function Sparkline({ trend, stroke }: { trend: number[]; stroke: string }) {
  if (!trend.length) return null;
  const mx = Math.max(...trend, 1);
  const points = trend.map((v, i) => `${(2 + i * 68 / 6).toFixed(1)},${(26 - v / mx * 24).toFixed(1)}`).join(" ");
  const ex = 70;
  const ey = (26 - trend[trend.length - 1] / mx * 24).toFixed(1);
  return (
    <svg width="72" height="28" viewBox="0 0 72 28" style={{ flexShrink: 0, overflow: "visible" }}>
      <polyline points={points} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={ex} cy={ey} r="2.5" fill={stroke} />
    </svg>
  );
}

function VacancyCard({ v, index }: { v: Vacancy; index: number }) {
  const live = v.status === "active";
  const t = live ? THEMES[index % 4] : DRAFT_THEME;
  const trend = live ? [[4,6,5,8,9,12,14],[2,3,3,4,4,5,5],[12,10,9,8,6,5,4],[0,1,3,4,6,9,11]][index % 4] : [];

  const card = (
    <article style={{ background: t.bg, color: t.fg, border: live ? "none" : "1px dashed #b5b5ad", borderRadius: 10, padding: 24, minHeight: live ? 290 : 240, boxSizing: "border-box" as const, display: "flex", flexDirection: "column" as const, cursor: live ? "pointer" : "default" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ fontSize: 11, fontWeight: 300, letterSpacing: "0.14em", textTransform: "uppercase" as const, opacity: 0.65 }}>
          {live ? `Publicada ${v.closingDate ?? ""}` : "Borrador"}
        </span>
        {live && <Sparkline trend={trend} stroke={t.line} />}
      </div>

      <h2 style={{ margin: "18px 0 0", fontSize: 22, fontWeight: 900, letterSpacing: "-0.035em", lineHeight: 1.15, color: t.fg }}>
        {v.title}
      </h2>
      <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 300, opacity: 0.75 }}>
        {v.area} · CDMX · Híbrido
      </p>

      <div style={{ flex: 1, minHeight: live ? 40 : 28 }} />

      {live ? (
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(3, auto)", justifyContent: "start", columnGap: 28 }}>
          {[
            { l: "Interesados", val: v.applicants },
            { l: "Aplicaron", val: v.applicants - v.newApplicants },
            { l: "Por revisar", val: v.newApplicants },
          ].map(({ l, val }) => (
            <div key={l} style={{ display: "flex", flexDirection: "column-reverse" as const, gap: 6 }}>
              <dd style={{ margin: 0, fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1, color: t.fg }}>{val}</dd>
              <dt style={{ fontSize: 11, fontWeight: 300, letterSpacing: "0.12em", textTransform: "uppercase" as const, opacity: 0.7 }}>{l}</dt>
            </div>
          ))}
        </dl>
      ) : (
        <p style={{ margin: 0, fontSize: 13, fontWeight: 300, lineHeight: 1.5, color: t.fg }}>
          Sin publicar · Completa la descripción para publicarla
        </p>
      )}

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: `1px solid ${t.rule}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 400 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: t.dot, flexShrink: 0 }} />
          {live ? "Activa" : "Borrador"}
        </span>
        <span style={{ fontSize: 14, fontWeight: 600, color: t.fg }}>
          {live ? "Ver detalles →" : "Continuar editando →"}
        </span>
      </div>
    </article>
  );

  return live ? (
    <Link href={`/recruiter/vacancies/${v.id}`} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
      {card}
    </Link>
  ) : card;
}

export default function VacanciesPage() {
  const all = [...MOCK_VACANCIES, { id: "draft-1", title: "Pasante de Finanzas", area: "Finanzas", status: "draft", applicants: 0, newApplicants: 0, closingDate: "" } as Vacancy];

  return (
    <div style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "40px 40px 48px", display: "flex", flexDirection: "column", gap: 28 }}>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 40, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 900, letterSpacing: "-0.045em", lineHeight: 1 }}>Mis vacantes</h1>
          <nav style={{ display: "flex", gap: 24 }}>
            {["Todas", "Activas", "Borradores", "Cerradas"].map((label, i) => (
              <span key={label} style={{ fontSize: 14, fontWeight: i === 0 ? 600 : 400, color: i === 0 ? "#0d0d0d" : "rgba(13,13,13,0.5)", cursor: "pointer", textDecoration: i === 0 ? "underline" : "none", textDecorationColor: "#0d0d0d", textDecorationThickness: 2, textUnderlineOffset: 8 }}>
                {label}
              </span>
            ))}
          </nav>
        </div>
        <a href="/recruiter/vacancies/nueva" style={{ height: 44, padding: "0 20px", borderRadius: 15, color: "#f5f5f0", fontSize: 14, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", background: "#103713" }}>
          + Nueva vacante
        </a>
      </div>

      {/* Card grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
        {all.map((v, i) => (
          <VacancyCard key={v.id} v={v} index={i} />
        ))}
      </div>
    </div>
  );
}