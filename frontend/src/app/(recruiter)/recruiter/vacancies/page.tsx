"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MOCK_VACANCIES, type Vacancy } from "@/lib/mock-data";
import { useSession } from "@/lib/legacy-session";
import EmptyState from "@/components/EmptyState";
import { DRAFT_PROGRESS, STEP_NAMES, loadDraft, type Step } from "@/lib/vacancy-form";

type Filter = "todas" | "activas" | "borradores" | "cerradas";

const FILTERS: { key: Filter; label: string; status?: Vacancy["status"]; empty: string }[] = [
  { key: "todas", label: "Todas", empty: "Aún no tienes vacantes. Publica la primera para empezar a recibir interesados." },
  { key: "activas", label: "Activas", status: "active", empty: "No tienes vacantes activas en este momento." },
  { key: "borradores", label: "Borradores", status: "draft", empty: "No tienes borradores guardados." },
  { key: "cerradas", label: "Cerradas", status: "closed", empty: "No tienes vacantes cerradas. Aquí aparecerán cuando termine su periodo de aplicación." },
];

const isFilter = (v: string | null): v is Filter => FILTERS.some((f) => f.key === v);

const STATUS_LABEL: Record<Vacancy["status"], string> = { active: "Activa", draft: "Borrador", closed: "Cerrada" };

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

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "2026-11-08" → "8 nov". Parsed by hand: new Date("YYYY-MM-DD") is UTC and can slip a day in CDMX. */
function shortDate(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : "";
}

function VacancyCard({ v, index, draftStep }: { v: Vacancy; index: number; draftStep?: Step }) {
  const live = v.status === "active";
  const t = live ? THEMES[index % 4] : DRAFT_THEME;
  const trend = live ? [[4,6,5,8,9,12,14],[2,3,3,4,4,5,5],[12,10,9,8,6,5,4],[0,1,3,4,6,9,11]][index % 4] : [];

  const card = (
    <article style={{ background: t.bg, color: t.fg, border: live ? "none" : "1px dashed #b5b5ad", borderRadius: 10, padding: 24, minHeight: live ? 290 : 240, boxSizing: "border-box" as const, display: "flex", flexDirection: "column" as const, cursor: v.status === "closed" ? "default" : "pointer" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.14em", textTransform: "uppercase" as const, opacity: 0.65 }}>
          {live ? `Publicada ${shortDate(v.createdAt)}` : STATUS_LABEL[v.status]}
        </span>
        {live && v.applicants > 0 && <Sparkline trend={trend} stroke={t.line} />}
      </div>

      <h2 style={{ margin: "18px 0 0", fontSize: 22, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15, color: t.fg }}>
        {v.title}
      </h2>
      <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 400, opacity: 0.75 }}>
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
              <dt style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.12em", textTransform: "uppercase" as const, opacity: 0.7 }}>{l}</dt>
            </div>
          ))}
        </dl>
      ) : (
        <p style={{ margin: 0, fontSize: 13, fontWeight: 400, lineHeight: 1.5, color: t.fg }}>
          {v.status === "closed"
            ? `Cerrada · ${v.applicants} interesados en total`
            : draftStep
              ? `Sin publicar · Te quedaste en el paso ${draftStep} de 5: ${STEP_NAMES[draftStep]}`
              : "Sin publicar · Completa la descripción para publicarla"}
        </p>
      )}

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: `1px solid ${t.rule}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 400 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: t.dot, flexShrink: 0 }} />
          {STATUS_LABEL[v.status]}
        </span>
        {v.status !== "closed" && (
          <span style={{ fontSize: 14, fontWeight: 600, color: t.fg }}>
            {live ? "Ver detalles →" : "Continuar editando →"}
          </span>
        )}
      </div>
    </article>
  );

  if (v.status === "closed") return card;
  return (
    <Link href={live ? `/recruiter/vacancies/${v.id}` : `/recruiter/vacancies/${v.id}/edit`} className="mv-card" style={{ textDecoration: "none", color: "inherit", display: "block", borderRadius: 10 }}>
      {card}
    </Link>
  );
}

export default function VacanciesPage() {
  const router = useRouter();
  const session = useSession();
  // Demo account: TechWave's vacancies. New account: only what they've published.
  const ALL: Vacancy[] = !session ? [] : session.mode === "demo" ? MOCK_VACANCIES : session.vacancies;
  const [filter, setFilter] = useState<Filter>("todas");
  // Step each draft was left on (saved progress wins over the mock default)
  const [draftSteps, setDraftSteps] = useState<Record<string, Step>>(DRAFT_PROGRESS);

  // Restore the tab from the URL (?estado=activas) so "back" lands on the same view
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("estado");
    if (isFilter(fromUrl)) setFilter(fromUrl);
    setDraftSteps((d) => {
      const next = { ...d };
      for (const v of MOCK_VACANCIES) {
        if (v.status !== "draft") continue;
        const saved = loadDraft(v.id);
        if (saved) next[v.id] = saved.form.step;
      }
      return next;
    });
  }, []);

  const choose = (key: Filter) => {
    setFilter(key);
    router.replace(key === "todas" ? "/recruiter/vacancies" : `/recruiter/vacancies?estado=${key}`, { scroll: false });
  };

  const active = FILTERS.find((f) => f.key === filter)!;
  const countFor = (f: (typeof FILTERS)[number]) => (f.status ? ALL.filter((v) => v.status === f.status).length : ALL.length);
  const visible = active.status ? ALL.filter((v) => v.status === active.status) : ALL;

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "40px 40px 48px", display: "flex", flexDirection: "column", gap: 28 }}>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 40, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Mis vacantes</h1>
          <div role="tablist" aria-label="Filtrar vacantes" style={{ display: "flex", gap: 24 }}>
            {FILTERS.map((f) => {
              const on = f.key === filter;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="vacancy-grid"
                  onClick={() => choose(f.key)}
                  className="mv-tab"
                  style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, color: on ? "#0d0d0d" : "rgba(13,13,13,0.5)", cursor: "pointer", textDecorationLine: on ? "underline" : "none", textDecorationColor: "#0d0d0d", textDecorationThickness: 2, textUnderlineOffset: 8, display: "inline-flex", alignItems: "baseline", gap: 6 }}
                >
                  {f.label}
                  <span style={{ fontSize: 12, fontWeight: 400, color: on ? "#6b6b6b" : "rgba(13,13,13,0.4)" }}>{countFor(f)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <Link href="/recruiter/vacancies/new" style={{ height: 44, padding: "0 20px", borderRadius: 15, color: "#f5f5f0", fontSize: 14, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", background: "#103713" }}>
          + Nueva vacante
        </Link>
      </div>

      <style>{`
        .mv-tab:hover { color: #0d0d0d !important; }
        .mv-card article { transition: transform 150ms ease, box-shadow 150ms ease; }
        .mv-card:hover article { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.12); }
        .mv-card:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
        .mv-tab:focus-visible { outline: 2px solid #103713; outline-offset: 4px; border-radius: 2px; }
        @keyframes mvIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
        .mv-grid { animation: mvIn .3s cubic-bezier(.16,1,.3,1) both; }
        @media (prefers-reduced-motion: reduce) { .mv-grid { animation: none; } }
      `}</style>

      {/* Card grid */}
      {!session ? null : ALL.length === 0 ? (
        <div id="vacancy-grid" role="tabpanel" className="mv-grid">
          <EmptyState
            title="Aún no tienes vacantes"
            body="Publica la primera y Scout empieza a mostrarla a estudiantes que ya encajan con lo que buscas."
            cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante" }}
          />
        </div>
      ) : visible.length > 0 ? (
        <div key={filter} id="vacancy-grid" role="tabpanel" className="mv-grid m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
          {visible.map((v) => (
            <VacancyCard key={v.id} v={v} index={ALL.indexOf(v)} draftStep={v.status === "draft" ? draftSteps[v.id] : undefined} />
          ))}
        </div>
      ) : (
        <div key={filter} id="vacancy-grid" role="tabpanel" className="mv-grid" style={{ minHeight: 240, border: "1px dashed #c9c9c3", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center" }}>
          <p style={{ margin: 0, maxWidth: 380, fontSize: 14, lineHeight: 1.5, color: "#6b6b6b" }}>{active.empty}</p>
          {filter !== "cerradas" && (
            <Link href="/recruiter/vacancies/new" style={{ fontSize: 14, fontWeight: 600, color: "#103713" }}>
              + Nueva vacante
            </Link>
          )}
        </div>
      )}
    </div>
  );
}