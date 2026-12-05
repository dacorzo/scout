"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MOCK_CANDIDATES, MOCK_VACANCIES, STAGE_LABELS, type Candidate, type PipelineStage } from "@/lib/mock-data";
import { candidateHref, loadStages, matchTier, vacancyOf } from "@/lib/candidate-stages";
import { useSession } from "@/lib/legacy-session";
import EmptyState from "@/components/EmptyState";

type Stage = Candidate["stage"];
type Filter = "todos" | Stage;

// "Todos" = everyone in a pipeline; Scout's suggestions live in their own tab
const FILTERS: { key: Filter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "mostro_interes", label: "Mostró interés" },
  { key: "invitado_a_aplicar", label: "Invitados" },
  { key: "aplico", label: "Aplicaron" },
  { key: "entrevista", label: "Entrevista" },
  { key: "oferta", label: "Oferta" },
  { key: "rechazado", label: "Rechazados" },
  { key: "sugerido", label: "Sugeridos" },
];
const isFilter = (v: string | null): v is Filter => FILTERS.some((f) => f.key === v);

const stageLabel = (s: Stage) => (s === "sugerido" ? "Sugerido por Scout" : STAGE_LABELS[s as PipelineStage]);
const vacancyTitle = (id: string) => MOCK_VACANCIES.find((v) => v.id === id)?.title ?? "";

const CSS = `
.cl-tab:hover { color: #0d0d0d !important; }
.cl-tab:focus-visible, .cl-row:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
.cl-row { transition: background 150ms ease; }
.cl-row:hover { background: #ecece6; }
.cl-search { box-sizing: border-box; width: 260px; height: 44px; padding: 0 14px 0 38px; border: 1px solid #e8e8e3; border-radius: 15px; background: #ffffff; font-family: inherit; font-size: 14px; color: #0d0d0d; outline: none; transition: border-color 150ms; }
.cl-search:focus { border-color: #0d0d0d; }
.cl-search::placeholder { color: #a3a39d; }
@keyframes clIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.cl-list { animation: clIn .3s cubic-bezier(.16,1,.3,1) both; }
@media (prefers-reduced-motion: reduce) { .cl-list { animation: none; } }
@media (max-width: 760px) {
  .cl-search { width: 100%; }
  .cl-row { grid-template-columns: 40px minmax(0, 1fr) auto !important; }
  .cl-vacancy, .cl-stage { display: none !important; }
}
`;

export default function CandidatesPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("todos");
  const [query, setQuery] = useState("");
  const [stages, setStages] = useState<Record<string, Stage>>({});
  const session = useSession();

  // After mount: stage moves saved on each vacancy's board, and the tab from the URL
  useEffect(() => {
    const next: Record<string, Stage> = {};
    for (const c of MOCK_CANDIDATES) {
      const saved = loadStages(vacancyOf(c.id))[c.id];
      if (saved) next[c.id] = saved;
    }
    setStages(next);
    const e = new URLSearchParams(window.location.search).get("etapa");
    if (isFilter(e)) setFilter(e);
  }, []);

  const choose = (key: Filter) => {
    setFilter(key);
    router.replace(key === "todos" ? "/recruiter/candidates" : `/recruiter/candidates?etapa=${key}`, { scroll: false });
  };

  // New accounts have no candidates until students show interest in their vacancies
  const all = session?.mode === "demo" ? MOCK_CANDIDATES.map((c) => ({ ...c, stage: stages[c.id] ?? c.stage })) : [];
  const hasVacancies = session?.mode === "new" && session.vacancies.length > 0;
  const inFilter = (c: Candidate, f: Filter) => (f === "todos" ? c.stage !== "sugerido" : c.stage === f);
  const q = query.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const matchesQuery = (c: Candidate) =>
    !q || [c.name, c.university, c.career, vacancyTitle(vacancyOf(c.id))].some((s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q));
  const visible = all.filter((c) => inFilter(c, filter) && matchesQuery(c)).sort((a, b) => b.match - a.match);
  const active = FILTERS.find((f) => f.key === filter)!;

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "40px 40px 48px", display: "flex", flexDirection: "column", gap: 28 }}>
      <style>{CSS}</style>

      {/* Header row */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Candidatos</h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#6b6b6b" }}>Todos los estudiantes en tus vacantes, ordenados por match.</p>
        </div>
        <div style={{ position: "relative" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: "absolute", left: 14, top: 14 }}>
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <label htmlFor="cl-q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Buscar candidatos</label>
          <input id="cl-q" type="search" className="cl-search" placeholder="Nombre, universidad, carrera…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div role="tablist" aria-label="Filtrar por etapa" style={{ display: "flex", gap: 24, overflowX: "auto", paddingBottom: 6, marginBottom: -6 }}>
        {FILTERS.map((f) => {
          const on = f.key === filter;
          const count = all.filter((c) => inFilter(c, f.key)).length;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="candidate-list"
              onClick={() => choose(f.key)}
              className="cl-tab"
              style={{ flex: "none", border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, color: on ? "#0d0d0d" : "rgba(13,13,13,0.5)", cursor: "pointer", textDecorationLine: on ? "underline" : "none", textDecorationColor: "#0d0d0d", textDecorationThickness: 2, textUnderlineOffset: 8, display: "inline-flex", alignItems: "baseline", gap: 6, whiteSpace: "nowrap" }}
            >
              {f.label}
              <span style={{ fontSize: 12, fontWeight: 400, color: on ? "#6b6b6b" : "rgba(13,13,13,0.4)" }}>{count}</span>
            </button>
          );
        })}
      </div>

      <div key={filter} id="candidate-list" role="tabpanel" aria-label={active.label} className="cl-list">
        {!session ? null : all.length === 0 ? (
          hasVacancies ? (
            <EmptyState
              title="Todavía no hay candidatos"
              body="Scout ya está mostrando tus vacantes a estudiantes con match. Cuando alguien muestre interés aparece aquí, ordenado por compatibilidad."
            />
          ) : (
            <EmptyState
              title="Aún no tienes candidatos"
              body="Los candidatos llegan a través de tus vacantes. Publica la primera y Scout se la muestra a estudiantes que ya encajan."
              cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante" }}
            />
          )
        ) : visible.length > 0 ? (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: "1px solid #e8e8e3" }}>
            {visible.map((c) => {
              const tier = matchTier(c.match);
              const vacancy = vacancyTitle(vacancyOf(c.id));
              return (
                <li key={c.id} style={{ borderBottom: "1px solid #e8e8e3" }}>
                  <Link
                    href={candidateHref(c.id)}
                    className="cl-row"
                    aria-label={`${c.name}, ${stageLabel(c.stage)} en ${vacancy}, ${c.match}% de match. Abrir`}
                    style={{ display: "grid", gridTemplateColumns: "40px minmax(0, 1.6fr) minmax(0, 1fr) 170px 80px", alignItems: "center", gap: 16, padding: "14px 12px", margin: "0 -12px", borderRadius: 10, textDecoration: "none", color: "inherit" }}
                  >
                    <span aria-hidden style={{ width: 40, height: 40, borderRadius: "50%", background: tier.dark ? "#103713" : "#e8e8e3", color: tier.dark ? "#abeb68" : "#0d0d0d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800 }}>
                      {c.avatarInitials}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 600 }}>
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                        {c.superLike && (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="#103713" role="img" aria-label="Dio super like" style={{ flex: "none" }}>
                            <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
                          </svg>
                        )}
                      </span>
                      <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "#6b6b6b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {c.university} · {c.career} · {c.semester}
                      </span>
                    </span>
                    <span className="cl-vacancy" style={{ minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{vacancy}</span>
                    <span className="cl-stage" style={{ fontSize: 13, color: c.stage === "rechazado" ? "#a3a39d" : "#4d4d4d", whiteSpace: "nowrap" }}>{stageLabel(c.stage)}</span>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, fontSize: 15, fontWeight: 700, color: tier.dark ? "#3f7a1c" : "#0d0d0d" }}>
                      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: tier.dot }} />
                      {c.match}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div style={{ minHeight: 220, border: "1px dashed #c9c9c3", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center" }}>
            <p style={{ margin: 0, maxWidth: 380, fontSize: 14, lineHeight: 1.5, color: "#6b6b6b" }}>
              {q ? `Nadie coincide con “${query.trim()}” en ${active.label.toLowerCase()}.` : "Todavía no hay candidatos en esta etapa."}
            </p>
            {q ? (
              <button type="button" onClick={() => setQuery("")} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: "#103713", cursor: "pointer" }}>
                Borrar búsqueda
              </button>
            ) : (
              <Link href="/recruiter/vacancies" style={{ fontSize: 14, fontWeight: 600, color: "#103713" }}>Ver mis vacantes</Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
