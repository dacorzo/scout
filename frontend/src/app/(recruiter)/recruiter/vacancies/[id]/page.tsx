import { MOCK_VACANCIES, MOCK_CANDIDATES } from "@/lib/mock-data";
import { notFound } from "next/navigation";
import Link from "next/link";

const STAGES = [
  { key: "mostro_interes",      label: "Mostró interés" },
  { key: "invitado_a_aplicar",  label: "Invitado a aplicar" },
  { key: "aplico",              label: "Aplicó" },
  { key: "entrevista",          label: "Entrevista" },
  { key: "oferta",              label: "Oferta" },
];

const MATCH_DOT: Record<string, string> = {
  alta:   "#3f7a1c",
  media:  "#f0a500",
  baja:   "#a3a39d",
};
const MATCH_TIER = (n: number) =>
  n >= 85 ? { label: "Alta", dot: "#3f7a1c" }
  : n >= 70 ? { label: "Media", dot: "#f0a500" }
  : { label: "Baja", dot: "#a3a39d" };

function MatchBadge({ pct }: { pct: number }) {
  const { dot, label } = MATCH_TIER(pct);
  return (
    <p style={{ margin: "10px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: dot, flexShrink: 0 }} />
      <span style={{ fontWeight: 700 }}>{pct}%</span>
      <span style={{ fontWeight: 300, color: "#6b6b6b" }}>· {label}</span>
    </p>
  );
}

function KanbanCard({ c }: { c: typeof MOCK_CANDIDATES[0] }) {
  const isDark = c.match >= 85;
  const bg  = isDark ? "#103713" : "#ffffff";
  const fg  = isDark ? "#f5f5f0" : "#0d0d0d";
  const bd  = isDark ? "transparent" : "#e8e8e3";
  const sub = isDark ? "rgba(245,245,240,0.6)" : "#6b6b6b";
  const avBg = isDark ? "#1a4a1e" : "#e8e8e3";
  const avFg = isDark ? "#abeb68" : "#0d0d0d";
  const ini = c.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
  return (
    <article style={{ background: bg, color: fg, border: `1px solid ${bd}`, borderRadius: 25, padding: 16, cursor: "pointer" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span aria-hidden style={{ flex: "none", width: 32, height: 32, borderRadius: 16, background: avBg, color: avFg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600 }}>{ini}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
        {c.superLike && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#abeb68" aria-label="Super like" role="img" style={{ flex: "none" }}>
            <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
          </svg>
        )}
      </div>
      <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 300, color: sub }}>{c.university} · {c.semester}</p>
      <MatchBadge pct={c.match} />
    </article>
  );
}

function SuggestedCard({ c }: { c: typeof MOCK_CANDIDATES[0] }) {
  const ini = c.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
  return (
    <div style={{ background: "#1a4a1e", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 18, background: "#abeb68", color: "#103713", fontWeight: 900, fontSize: 14, display: "grid", placeItems: "center" }}>{ini}</span>
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column" as const }}>
          <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: "nowrap" as const, overflow: "hidden", textOverflow: "ellipsis", color: "#f5f5f0" }}>{c.name}</span>
          <span style={{ fontSize: 12, fontWeight: 300, color: "#b8c7b9" }}>{c.university} · {c.semester}</span>
        </span>
        <span style={{ marginLeft: "auto", fontSize: 18, fontWeight: 900, color: "#abeb68", flexShrink: 0 }}>{c.match}%</span>
      </div>
      <button type="button" style={{ height: 38, border: 0, borderRadius: 25, background: "#abeb68", color: "#0d0d0d", fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
        Invitar a aplicar
      </button>
    </div>
  );
}

export default async function VacancyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vacancy = MOCK_VACANCIES.find((v) => v.id === id);
  if (!vacancy) notFound();

  // Group candidates by stage
  const byStage = Object.fromEntries(
    STAGES.map((s) => [s.key, MOCK_CANDIDATES.filter((c) => c.stage === s.key)])
  );
  const suggested = MOCK_CANDIDATES.filter((c) => c.stage === "sugerido").slice(0, 4);
  const rejected  = MOCK_CANDIDATES.filter((c) => c.stage === "rechazado");

  const metrics = [
    { label: "Postulaciones",    value: "39",  note: "" },
    { label: "Visualizaciones",  value: "312", note: "+18 esta semana" },
    { label: "Tasa de interés",  value: "13%", note: "vieron → deslizaron", highlight: true },
    { label: "Días restantes",   value: "12",  note: "hasta el 6 dic" },
    { label: "Match promedio",   value: "81%", note: "" },
  ];

  return (
    <div style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "32px 40px 64px", boxSizing: "border-box" as const }}>

      {/* Back button */}
      <Link href="/recruiter/vacancies" aria-label="Volver a Mis vacantes" style={{ width: 40, height: 40, borderRadius: 20, border: "1px solid #d4d4cd", color: "#0d0d0d", display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5" /><path d="M11 6l-6 6 6 6" />
        </svg>
      </Link>

      {/* Title row */}
      <div style={{ marginTop: 14, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 32, fontWeight: 900, letterSpacing: "-0.035em", lineHeight: 1.1 }}>{vacancy.title}</h1>
          <p style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 300, color: "#6b6b6b" }}>
            {vacancy.area} · Ciudad de México · Híbrido · Prácticas
          </p>
        </div>
        <Link href={`/recruiter/vacancies/${vacancy.id}/edit`} style={{ flexShrink: 0, height: 44, padding: "0 20px", background: "#0d0d0d", color: "#f5f5f0", fontSize: 14, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8, borderRadius: 15 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16z" />
          </svg>
          Editar vacante
        </Link>
      </div>

      {/* Metrics strip */}
      <dl style={{ margin: "28px 0 0", display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
        {metrics.map((m, i) => (
          <div key={m.label} style={{ padding: "4px 24px", borderLeft: i === 0 ? "none" : "1px solid #e8e8e3", display: "flex", flexDirection: "column-reverse", gap: 8 }}>
            <dd style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" as const }}>
              <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1, color: m.highlight ? "#3f7a1c" : "#0d0d0d" }}>{m.value}</span>
              {m.note && <span style={{ fontSize: 12, fontWeight: 300, color: "#6b6b6b" }}>{m.note}</span>}
            </dd>
            <dt style={{ fontSize: 11, fontWeight: 300, letterSpacing: ".14em", textTransform: "uppercase" as const, color: "#6b6b6b" }}>{m.label}</dt>
          </div>
        ))}
      </dl>

      <hr style={{ margin: "28px 0", border: 0, borderTop: "1px solid #e8e8e3" }} />

      {/* Filter row */}
      <div style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" as const }}>
        <div role="group" aria-label="Filtrar por compatibilidad" style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {[
            { label: "Todas",          dot: null,      active: true  },
            { label: "Alta (≥85%)",    dot: "#3f7a1c", active: false },
            { label: "Media (≥70%)",   dot: "#f0a500", active: false },
            { label: "Baja (<70%)",    dot: "#a3a39d", active: false },
          ].map((t) => (
            <button key={t.label} type="button" style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: t.active ? 700 : 400, color: "#0d0d0d", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, textDecoration: t.active ? "underline" : "none", textDecorationThickness: 2, textUnderlineOffset: 7 }}>
              {t.dot && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: t.dot }} />}
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 300, color: "#6b6b6b" }}>
            <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: "#103713", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="#abeb68" aria-hidden><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" /></svg>
            </span>
            Dio super like a la vacante
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <button type="button" style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: 700, color: "#0d0d0d", cursor: "pointer", textDecoration: "underline", textDecorationThickness: 2, textUnderlineOffset: 7 }}>Todos</button>
            <span aria-hidden style={{ color: "#a3a39d" }}>·</span>
            <button type="button" style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: 400, color: "#0d0d0d", cursor: "pointer", textDecoration: "none" }}>Guardados</button>
          </div>
        </div>
      </div>

      {/* Sugeridos por Scout */}
      {suggested.length > 0 && (
        <section aria-label="Sugeridos por Scout" style={{ marginBottom: 24, padding: "20px 22px", borderRadius: 25, background: "#103713", color: "#f5f5f0" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, letterSpacing: "-0.02em" }}>Sugeridos por Scout</h2>
              <p style={{ margin: "4px 0 0", fontSize: 14, fontWeight: 300, color: "#b8c7b9" }}>Estudiantes con match alto que aún no muestran interés. Invítalos directo.</p>
            </div>
            <div style={{ textAlign: "right" as const, flexShrink: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#abeb68" }}>Usaste 2 de 10 este mes</span>
              <div aria-hidden style={{ marginTop: 6, display: "flex", gap: 3, justifyContent: "flex-end" }}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} style={{ width: 14, height: 6, borderRadius: 3, background: i < 2 ? "#abeb68" : "rgba(245,245,240,0.15)" }} />
                ))}
              </div>
            </div>
          </div>
          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
            {suggested.map((c) => <SuggestedCard key={c.id} c={c} />)}
          </div>
        </section>
      )}

      {/* Kanban — 5 columns */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
        {STAGES.map((stage) => {
          const cards = byStage[stage.key] ?? [];
          return (
            <section key={stage.key} aria-label={stage.label}>
              <h2 style={{ margin: "0 0 12px", padding: "0 2px", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 900, letterSpacing: "-0.01em" }}>{stage.label}</span>
                <span style={{ fontSize: 13, fontWeight: 300, color: "#6b6b6b" }}>{cards.length}</span>
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {cards.map((c) => <KanbanCard key={c.id} c={c} />)}
              </div>
            </section>
          );
        })}
      </div>

      {/* Rechazados */}
      {rejected.length > 0 && (
        <section aria-label="Rechazados" style={{ marginTop: 28, border: "1px dashed #c9c9c3", borderRadius: 10, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 13, fontWeight: 300, letterSpacing: ".14em", textTransform: "uppercase" as const, color: "#6b6b6b" }}>Rechazados</h2>
            <span style={{ fontSize: 11, fontWeight: 300, color: "#6b6b6b" }}>Arrastra aquí para rechazar</span>
          </div>
          <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap" as const, gap: 8 }}>
            {rejected.map((c) => {
              const ini = c.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
              return (
                <article key={c.id} style={{ width: 220, background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 25, padding: 16, color: "#6b6b6b" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span aria-hidden style={{ flex: "none", width: 32, height: 32, borderRadius: 16, background: "#d4d4cd", color: "#6b6b6b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600 }}>{ini}</span>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</span>
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 300 }}>{c.university} · {c.semester}</p>
                  <p style={{ margin: "10px 0 0", fontSize: 13, fontWeight: 700 }}>{c.match}% match</p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}