"use client";

import { use, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { MOCK_VACANCIES, MOCK_CANDIDATES, MOCK_COMPANY, STAGE_LABELS, PIPELINE_STAGES, type Candidate, type PipelineStage } from "@/lib/mock-data";
import ConfirmMove from "@/components/ConfirmMove";
import MoveBlockedToast from "@/components/MoveBlockedToast";
import RejectCandidate from "@/components/RejectCandidate";
import { PIPELINE_DRAG_CSS, dropZoneStyle, usePipelineDrag } from "@/components/usePipelineDrag";
import { checkMove, dropState, type MoveKind } from "@/lib/pipeline-rules";
import { vacancyEditsKey, vacancyToForm, type FormState } from "@/lib/vacancy-form";
import { matchTier } from "@/lib/candidate-stages";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { goBack } from "@/lib/nav-history";
import { getSession, useSession } from "@/lib/legacy-session";
import EmptyState from "@/components/EmptyState";
import Link from "next/link";
import CandidateModal from "./CandidateModal";
import DocReview from "./DocReview";
import CandidateProfile from "./CandidateProfile";

const DOC_REVIEW_STAGES: Candidate["stage"][] = ["aplico"];
const PROFILE_STAGES: Candidate["stage"][] = ["entrevista", "oferta"];

const STAGES: { key: PipelineStage; label: string }[] = [
  { key: "mostro_interes",      label: "Mostró interés" },
  { key: "invitado_a_aplicar",  label: "Invitado a aplicar" },
  { key: "aplico",              label: "Aplicó" },
  { key: "entrevista",          label: "Entrevista" },
  { key: "oferta",              label: "Oferta" },
];

type Stages = Record<string, Candidate["stage"]>; // candidateId → stage
type DragItem = { id: string; name: string };
type PendingMove = DragItem & { from: PipelineStage; to: PipelineStage; kind: MoveKind };
type BlockedMove = { title: string; detail: string; at: number };

// ─── Filters ─────────────────────────────────────────────────────────────────
type MatchFilter = "todas" | "alta" | "media" | "baja";
type ListFilter = "todos" | "guardados";

const MATCH_FILTERS: { key: MatchFilter; label: string; dot: string | null }[] = [
  { key: "todas", label: "Todas",        dot: null },
  { key: "alta",  label: "Alta (≥85%)",  dot: "#3f7a1c" },
  { key: "media", label: "Media (≥70%)", dot: "#f0a500" },
  { key: "baja",  label: "Baja (<70%)",  dot: "#a3a39d" },
];
const LIST_FILTERS: { key: ListFilter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "guardados", label: "Guardados" },
];
const isMatchFilter = (v: string | null): v is MatchFilter => MATCH_FILTERS.some((f) => f.key === v);
const isListFilter = (v: string | null): v is ListFilter => LIST_FILTERS.some((f) => f.key === v);
const passesMatch = (c: Candidate, f: MatchFilter) => f === "todas" || matchTier(c.match).label.toLowerCase() === f;

// Saved ("Guardados") candidates per vacancy — localStorage until Supabase is connected.
const savedKey = (vacancyId: string) => `scout.r.saved.${vacancyId}`;
const SEED_SAVED = ["cd1", "cd4"]; // mock: a couple of saved candidates to start with

const filterTabStyle = (on: boolean) => ({
  border: 0,
  background: "transparent",
  padding: "4px 0",
  fontFamily: "inherit",
  fontSize: 13,
  fontWeight: on ? 700 : 400,
  color: "#0d0d0d",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: 6,
  textDecorationLine: on ? "underline" : "none",
  textDecorationThickness: 2,
  textUnderlineOffset: 7,
});

function BookmarkGlyph({ color }: { color: string }) {
  return (
    <svg width="12" height="14" viewBox="0 0 24 24" fill={color} aria-label="Guardado" role="img" style={{ flex: "none" }}>
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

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
      <span style={{ fontWeight: 400, color: "#6b6b6b" }}>· {label}</span>
    </p>
  );
}

function KanbanCard({ c, onOpen, onDragStart, dragging, dropped, onDropAnimEnd, saved }: { c: typeof MOCK_CANDIDATES[0]; onOpen: () => void; onDragStart: (e: RPointerEvent<HTMLElement>) => void; dragging: boolean; dropped: boolean; onDropAnimEnd: () => void; saved: boolean }) {
  const isDark = c.match >= 85;
  const bg  = isDark ? "#103713" : "#ffffff";
  const fg  = isDark ? "#f5f5f0" : "#0d0d0d";
  const bd  = isDark ? "transparent" : "#e8e8e3";
  const sub = isDark ? "rgba(245,245,240,0.6)" : "#6b6b6b";
  const avBg = isDark ? "#1a4a1e" : "#e8e8e3";
  const avFg = isDark ? "#abeb68" : "#0d0d0d";
  const ini = c.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Ver perfil de ${c.name}`}
      className={`kc${isDark ? " kc-dark" : ""}${dropped ? " kc-drop" : ""}`}
      onClick={onOpen}
      onPointerDown={onDragStart}
      onAnimationEnd={onDropAnimEnd}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      style={{ background: bg, color: fg, border: `1px solid ${bd}`, borderRadius: 25, padding: 16, cursor: dragging ? "grabbing" : "grab", touchAction: "none", userSelect: "none" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span aria-hidden style={{ flex: "none", width: 32, height: 32, borderRadius: 16, background: avBg, color: avFg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600 }}>{ini}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
        {saved && <BookmarkGlyph color={isDark ? "#f5f5f0" : "#0d0d0d"} />}
        {c.superLike && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill={isDark ? "#abeb68" : "#103713"} aria-label="Super like" role="img" style={{ flex: "none" }}>
            <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
          </svg>
        )}
      </div>
      <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 400, color: sub }}>{c.university} · {c.semester}</p>
      <MatchBadge pct={c.match} />
    </article>
  );
}

function RejectedCard({ c, onOpen, dropped, onDropAnimEnd }: { c: typeof MOCK_CANDIDATES[0]; onOpen: () => void; dropped: boolean; onDropAnimEnd: () => void }) {
  const avatarFg = c.avatarColor.toLowerCase() === "#abeb68" ? "#0d0d0d" : "#ffffff";
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Ver perfil de ${c.name}`}
      className={`kc${dropped ? " kc-drop" : ""}`}
      onAnimationEnd={onDropAnimEnd}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      style={{ background: "#f5f5f0", border: "1px solid #e8e8e3", borderRadius: 14, padding: "16px 20px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
    >
      <span aria-hidden style={{ flex: "none", width: 36, height: 36, borderRadius: "50%", background: c.avatarColor, color: avatarFg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>
        {c.avatarInitials}
      </span>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: "#0d0d0d" }}>{c.name}</span>
        <span style={{ fontSize: 12, fontWeight: 400, color: "#6b6b6b" }}>{c.university}</span>
      </span>
      <span style={{ marginLeft: "auto", paddingLeft: 12, fontSize: 14, fontWeight: 700, color: "#6b6b6b" }}>{c.match}%</span>
    </article>
  );
}

function SuggestedCard({ c, onOpen, onInvite, canInvite }: { c: typeof MOCK_CANDIDATES[0]; onOpen: () => void; onInvite: () => void; canInvite: boolean }) {
  const ini = c.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Ver perfil de ${c.name}`}
      className="kc kc-dark"
      onClick={onOpen}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(); } }}
      style={{ background: "#1a4a1e", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10, cursor: "pointer" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span aria-hidden style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 18, background: "#abeb68", color: "#103713", fontWeight: 800, fontSize: 14, display: "grid", placeItems: "center" }}>{ini}</span>
        <span style={{ minWidth: 0, display: "flex", flexDirection: "column" as const }}>
          <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: "nowrap" as const, overflow: "hidden", textOverflow: "ellipsis", color: "#f5f5f0" }}>{c.name}</span>
          <span style={{ fontSize: 12, fontWeight: 400, color: "#b8c7b9" }}>{c.university} · {c.career}</span>
        </span>
        <span style={{ marginLeft: "auto", fontSize: 18, fontWeight: 800, color: "#abeb68", flexShrink: 0 }}>{c.match}%</span>
      </div>
      <button
        type="button"
        disabled={!canInvite}
        onClick={(e) => { e.stopPropagation(); onInvite(); }}
        style={{ height: 38, border: 0, borderRadius: 25, background: canInvite ? "#abeb68" : "rgba(245,245,240,0.12)", color: canInvite ? "#0d0d0d" : "rgba(245,245,240,0.5)", fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: canInvite ? "pointer" : "not-allowed" }}
      >
        {canInvite ? "Invitar a aplicar" : "Sin invitaciones este mes"}
      </button>
    </article>
  );
}

const INVITE_QUOTA = 10;

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "2026-12-15" → "15 dic" (parsed by hand: new Date("YYYY-MM-DD") is UTC and can slip a day) */
const shortDay = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : "";
};
/** Whole days from today until the deadline, or null without one */
function daysLeft(iso: string): number | null {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  const ms = new Date(y, m - 1, d).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(0, Math.round(ms / 86_400_000));
}

export default function VacancyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const session = useSession();
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [reviewCandidate, setReviewCandidate] = useState<Candidate | null>(null);
  const [profileCandidate, setProfileCandidate] = useState<Candidate | null>(null);
  const storageKey = `scout.r.vacancy.${id}`;
  const [stages, setStages] = useState<Stages>(() => Object.fromEntries(MOCK_CANDIDATES.map((c) => [c.id, c.stage])));
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [blocked, setBlocked] = useState<BlockedMove | null>(null);
  const [justMoved, setJustMoved] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<DragItem | null>(null);
  const [inviting, setInviting] = useState<(DragItem & { fromLabel: string }) | null>(null);
  const [invitesUsed, setInvitesUsed] = useState(2); // mock: monthly invitations already used
  const [edits, setEdits] = useState<FormState | null>(null);
  const [matchFilter, setMatchFilter] = useState<MatchFilter>("todas");
  const [listFilter, setListFilter] = useState<ListFilter>("todos");
  const [saved, setSaved] = useState<string[]>(SEED_SAVED);

  const chooseMatch = (m: MatchFilter) => setMatchFilter(m);
  const chooseList = (l: ListFilter) => setListFilter(l);
  const isSaved = (cid: string) => saved.includes(cid);
  const toggleSave = (cid: string) =>
    setSaved((prev) => {
      const next = prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid];
      try {
        localStorage.setItem(savedKey(id), JSON.stringify(next));
      } catch {
        // storage unavailable — keeps working for this session
      }
      return next;
    });

  // Saved edits from "Editar vacante" (until Supabase is connected)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(vacancyEditsKey(id));
      if (raw) setEdits(JSON.parse(raw) as FormState);
    } catch {
      // ignore unavailable / corrupt storage
    }
  }, [id]);

  // After mount (avoids a hydration mismatch): restore saved moves for this vacancy,
  // then open the candidate linked from elsewhere, e.g. the Panel (?candidate=cd1)
  useEffect(() => {
    let saved: Stages = {};
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) saved = JSON.parse(raw) as Stages;
    } catch {
      // ignore unavailable / corrupt storage
    }
    if (Object.keys(saved).length) setStages((s) => ({ ...s, ...saved }));

    try {
      const rawSaved = localStorage.getItem(savedKey(id));
      if (rawSaved) setSaved(JSON.parse(rawSaved) as string[]);
    } catch {
      // ignore unavailable / corrupt storage
    }

    const params = new URLSearchParams(window.location.search);
    const m = params.get("match");
    const l = params.get("lista");
    const initialMatch: MatchFilter = isMatchFilter(m) ? m : "todas";
    const initialList: ListFilter = isListFilter(l) ? l : "todos";
    setMatchFilter(initialMatch);
    setListFilter(initialList);
  }, [storageKey, id]);

  // Open the candidate linked from elsewhere (Panel, notifications): ?candidate=cd1.
  // Keyed on the param, not on mount, so a notification still opens it when we're
  // already on this vacancy. The stage picks the screen: DocReview, Profile or Modal.
  const linked = useSearchParams().get("candidate");
  useEffect(() => {
    if (!linked) return;
    // A new account has no candidates: a demo candidate id must not open on its vacancy
    const c = getSession().mode === "new" ? undefined : MOCK_CANDIDATES.find((x) => x.id === linked);
    if (c) {
      let saved: Stages = {};
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) saved = JSON.parse(raw) as Stages;
      } catch {
        // ignore unavailable / corrupt storage
      }
      const withStage: Candidate = { ...c, stage: saved[c.id] ?? c.stage };
      setSelectedCandidate(null);
      setReviewCandidate(null);
      setProfileCandidate(null);
      if (DOC_REVIEW_STAGES.includes(withStage.stage)) setReviewCandidate(withStage);
      else if (PROFILE_STAGES.includes(withStage.stage)) setProfileCandidate(withStage);
      else setSelectedCandidate(withStage);
    }
    // Drop the param (keeping any filters) so a refresh or "back" doesn't reopen it.
    // Unknown ids fall through to here too: no modal, just a clean URL.
    const q = new URLSearchParams(window.location.search);
    q.delete("candidate");
    router.replace(`/recruiter/vacancies/${id}${q.toString() ? `?${q}` : ""}`, { scroll: false });
  }, [linked, storageKey, id, router]);

  // Mirror the filters into the URL (?match=media&lista=guardados) so "back" restores them.
  // Skips the first run: the mount effect above reads the URL before we start writing it.
  const filtersReady = useRef(false);
  useEffect(() => {
    if (!filtersReady.current) {
      filtersReady.current = true;
      return;
    }
    const q = new URLSearchParams();
    if (matchFilter !== "todas") q.set("match", matchFilter);
    if (listFilter !== "todos") q.set("lista", listFilter);
    const qs = q.toString();
    router.replace(`/recruiter/vacancies/${id}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [matchFilter, listFilter, id, router]);

  const drag = usePipelineDrag<DragItem>({
    onDrop: (item, fromCol, toCol) => {
      if (toCol === "reject") {
        setRejecting(item);
        return true;
      }
      if (toCol === null) return false;
      const from = STAGES[fromCol].key;
      const to = STAGES[toCol].key;
      const check = checkMove(from, to, item.name);
      if (!check.ok) {
        if (check.reason !== "same") setBlocked({ title: check.title, detail: check.detail, at: Date.now() });
        return false;
      }
      setPendingMove({ ...item, from, to, kind: check.kind });
      return true;
    },
  });

  const moveCandidate = (candidateId: string, to: Candidate["stage"]) =>
    setStages((s) => {
      const next = { ...s, [candidateId]: to };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // storage unavailable — the move still applies for this session
      }
      return next;
    });

  const confirmMove = () => {
    if (!pendingMove) return;
    moveCandidate(pendingMove.id, pendingMove.to);
    if (pendingMove.kind === "invite") setInvitesUsed((n) => n + 1);
    setJustMoved(pendingMove.id);
    if (reviewCandidate?.id === pendingMove.id) setReviewCandidate(null);
    if (profileCandidate?.id === pendingMove.id) setProfileCandidate(null);
    setPendingMove(null);
  };

  // Invite a suggested (or interested) candidate — uses one invitation from the monthly quota
  const canInvite = invitesUsed < INVITE_QUOTA;
  const startInvite = (c: Candidate) => {
    if (!canInvite) {
      setBlocked({ title: "Ya usaste tus invitaciones de este mes", detail: `Tu plan incluye ${INVITE_QUOTA} invitaciones al mes. Se renuevan el día 1.`, at: Date.now() });
      return;
    }
    setInviting({ id: c.id, name: c.name, fromLabel: c.stage === "sugerido" ? "Sugerido por Scout" : STAGE_LABELS[c.stage as PipelineStage] });
  };
  const confirmInvite = () => {
    if (!inviting) return;
    moveCandidate(inviting.id, "invitado_a_aplicar");
    setInvitesUsed((n) => n + 1);
    setJustMoved(inviting.id);
    setInviting(null);
  };

  // The reason goes with the rejection notification once the backend is connected.
  const confirmReject = () => {
    if (!rejecting) return;
    moveCandidate(rejecting.id, "rechazado");
    setJustMoved(rejecting.id);
    setRejecting(null);
  };

  const openCandidate = (c: Candidate) => {
    if (DOC_REVIEW_STAGES.includes(c.stage)) setReviewCandidate(c);
    else if (PROFILE_STAGES.includes(c.stage)) setProfileCandidate(c);
    else setSelectedCandidate(c);
  };
  // Session unknown yet (first render after a reload): blank sheet instead of guessing
  if (!session) return <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)" }} />;
  const isNew = session.mode === "new";
  const vacancy = (isNew ? session.vacancies : MOCK_VACANCIES).find((v) => v.id === id);
  if (!vacancy) notFound();
  const form = edits ?? vacancyToForm(vacancy);
  const metaLine = [form.area, form.mod === "Remoto" ? "Remoto" : form.city, form.mod !== "Remoto" && form.mod, form.contract].filter(Boolean).join(" · ");

  // Candidates with their current (possibly moved) stage, grouped by column
  const filtering = matchFilter !== "todas" || listFilter !== "todos";
  const passesList = (c: Candidate) => listFilter === "todos" || saved.includes(c.id);
  // New accounts have no candidates yet (the demo's belong to TechWave's vacancies)
  const allCandidates: Candidate[] = isNew ? [] : MOCK_CANDIDATES.map((c) => ({ ...c, stage: stages[c.id] ?? c.stage }));
  const noCandidates = allCandidates.length === 0;
  const candidates: Candidate[] = allCandidates.filter((c) => passesMatch(c, matchFilter) && passesList(c));
  // Counts shown next to each filter (candidates in this vacancy, excluding suggestions)
  const inVacancy = allCandidates.filter((c) => c.stage !== "sugerido");
  const matchCount = (f: MatchFilter) => inVacancy.filter((c) => passesMatch(c, f) && passesList(c)).length;
  const listCount = (f: ListFilter) => inVacancy.filter((c) => passesMatch(c, matchFilter) && (f === "todos" || saved.includes(c.id))).length;
  const byStage = Object.fromEntries(
    STAGES.map((s) => [s.key, candidates.filter((c) => c.stage === s.key)])
  );
  const suggested = candidates.filter((c) => c.stage === "sugerido").slice(0, 4);
  const rejected  = candidates.filter((c) => c.stage === "rechazado");
  const draggingStage = drag.dragFrom !== null ? STAGES[drag.dragFrom].key : null;

  const days = daysLeft(form.deadline);
  const metrics = isNew
    ? [
        { label: "Postulaciones",    value: "0", note: "" },
        { label: "Visualizaciones",  value: "0", note: "recién publicada" },
        { label: "Tasa de interés",  value: "—", note: "aún sin datos", highlight: false },
        { label: "Días restantes",   value: days === null ? "—" : String(days), note: days === null ? "sin fecha límite" : `hasta el ${shortDay(form.deadline)}` },
        { label: "Match promedio",   value: "—", note: "" },
      ]
    : [
        { label: "Postulaciones",    value: "39",  note: "" },
        { label: "Visualizaciones",  value: "312", note: "+18 esta semana" },
        { label: "Tasa de interés",  value: "13%", note: "vieron → deslizaron", highlight: true },
        { label: "Días restantes",   value: "12",  note: "hasta el 6 dic" },
        { label: "Match promedio",   value: "81%", note: "" },
      ];

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: "#f5f5f0", borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: "#0d0d0d", padding: "32px 40px 64px", boxSizing: "border-box" as const }}>

      {/* Back button */}
      <Link
        href="/recruiter/vacancies"
        aria-label="Volver"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          goBack(router, "/recruiter/vacancies");
        }}
        style={{ width: 40, height: 40, borderRadius: 20, border: "1px solid #d4d4cd", color: "#0d0d0d", display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5" /><path d="M11 6l-6 6 6 6" />
        </svg>
      </Link>

      {/* Title row */}
      <div style={{ marginTop: 14, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1 }}>{form.title}</h1>
          <p style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>
            {metaLine}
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
      <dl className="m-2col" style={{ margin: "28px 0 0", display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
        {metrics.map((m, i) => (
          <div key={m.label} style={{ padding: "4px 24px", borderLeft: i === 0 ? "none" : "1px solid #e8e8e3", display: "flex", flexDirection: "column-reverse", gap: 8 }}>
            <dd style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" as const }}>
              <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1, color: m.highlight ? "#3f7a1c" : "#0d0d0d" }}>{m.value}</span>
              {m.note && <span style={{ fontSize: 12, fontWeight: 400, color: "#6b6b6b" }}>{m.note}</span>}
            </dd>
            <dt style={{ fontSize: 11, fontWeight: 400, letterSpacing: ".14em", textTransform: "uppercase" as const, color: "#6b6b6b" }}>{m.label}</dt>
          </div>
        ))}
      </dl>

      <hr style={{ margin: "28px 0", border: 0, borderTop: "1px solid #e8e8e3" }} />

      {noCandidates ? (
        <EmptyState
          title="Todavía no hay candidatos"
          body="Scout ya está mostrando esta vacante a estudiantes con match. Cuando alguien muestre interés aparece aquí y te llega una notificación."
        />
      ) : (
      <>
      {/* Filter row */}
      <div style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" as const }}>
        <div role="tablist" aria-label="Filtrar por compatibilidad" style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {MATCH_FILTERS.map((t) => {
            const on = t.key === matchFilter;
            return (
              <button key={t.key} type="button" role="tab" aria-selected={on} className="vd-tab" onClick={() => chooseMatch(t.key)} style={filterTabStyle(on)}>
                {t.dot && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: t.dot }} />}
                {t.label}
                <span style={{ fontSize: 12, fontWeight: 400, color: "#6b6b6b" }}>{matchCount(t.key)}</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 400, color: "#6b6b6b" }}>
            <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: "#103713", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="#abeb68" aria-hidden><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" /></svg>
            </span>
            Dio super like a la vacante
          </span>
          <div role="tablist" aria-label="Filtrar por guardados" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            {LIST_FILTERS.map((t, i) => {
              const on = t.key === listFilter;
              return (
                <span key={t.key} style={{ display: "contents" }}>
                  {i > 0 && <span aria-hidden style={{ color: "#a3a39d" }}>·</span>}
                  <button type="button" role="tab" aria-selected={on} className="vd-tab" onClick={() => chooseList(t.key)} style={filterTabStyle(on)}>
                    {t.key === "guardados" && <BookmarkGlyph color={on ? "#0d0d0d" : "#a3a39d"} />}
                    {t.label}
                    <span style={{ fontSize: 12, fontWeight: 400, color: "#6b6b6b" }}>{listCount(t.key)}</span>
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <style>{`
        .vd-tab:hover { text-decoration-line: underline; text-decoration-color: #c9c9c3; }
        .vd-tab[aria-selected="true"]:hover { text-decoration-color: currentColor; }
        .vd-tab:focus-visible { outline: 2px solid #103713; outline-offset: 4px; border-radius: 2px; }
      `}</style>
      {listFilter === "guardados" && saved.length === 0 && (
        <p style={{ margin: "0 0 20px", padding: "12px 16px", borderRadius: 10, background: "#f0ece0", fontSize: 13, color: "#6b6b6b" }}>
          Aún no guardas candidatos en esta vacante. Usa “Guardar” en su perfil para tenerlos a la mano aquí.
        </p>
      )}

      {/* Sugeridos por Scout */}
      {suggested.length > 0 && (
        <section aria-label="Sugeridos por Scout" style={{ marginBottom: 24, padding: "20px 22px", borderRadius: 25, background: "#103713", color: "#f5f5f0" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>Sugeridos por Scout</h2>
              <p style={{ margin: "4px 0 0", fontSize: 14, fontWeight: 400, color: "#b8c7b9" }}>Estudiantes con match alto que aún no muestran interés. Invítalos directo.</p>
            </div>
            <div style={{ textAlign: "right" as const, flexShrink: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#abeb68" }}>Usaste {invitesUsed} de {INVITE_QUOTA} este mes</span>
              <div aria-hidden style={{ marginTop: 6, display: "flex", gap: 3, justifyContent: "flex-end" }}>
                {Array.from({ length: INVITE_QUOTA }, (_, i) => (
                  <span key={i} style={{ width: 14, height: 6, borderRadius: 3, background: i < invitesUsed ? "#abeb68" : "rgba(245,245,240,0.15)" }} />
                ))}
              </div>
            </div>
          </div>
          <div className="m-stack" style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
            {suggested.map((c) => <SuggestedCard key={c.id} c={c} onOpen={() => openCandidate(c)} onInvite={() => startInvite(c)} canInvite={canInvite} />)}
          </div>
        </section>
      )}

      {/* Kanban — 5 columns */}
      <style>{PIPELINE_DRAG_CSS}</style>
      <div className="m-kanban" ref={drag.gridRef} style={{ display: "grid", gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))`, gap: 16, alignItems: "stretch" }}>
        {STAGES.map((stage, colIdx) => {
          const cards = byStage[stage.key] ?? [];
          return (
            <section
              key={stage.key}
              aria-label={stage.label}
              ref={drag.colRef(colIdx)}
              style={dropZoneStyle(dropState(draggingStage, stage.key), drag.over === colIdx)}
            >
              <h2 style={{ margin: "0 0 12px", padding: "0 2px", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-0.01em" }}>{stage.label}</span>
                <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{cards.length}</span>
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {cards.length === 0 ? (
                  <div style={{ minHeight: 96, border: "1px dashed #c9c9c3", borderRadius: 25, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 400, color: "#a3a39d" }}>
                    {filtering ? "Ninguno con este filtro" : "Sin candidatos"}
                  </div>
                ) : (
                  cards.map((c) => (
                    <KanbanCard
                      key={c.id}
                      c={c}
                      onOpen={() => openCandidate(c)}
                      onDragStart={(e) => drag.startDrag(e, { id: c.id, name: c.name }, colIdx)}
                      dragging={drag.dragFrom !== null}
                      dropped={justMoved === c.id}
                      saved={isSaved(c.id)}
                      onDropAnimEnd={() => justMoved === c.id && setJustMoved(null)}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Rechazados — also the drop zone for rejecting */}
      <section
        aria-labelledby="rechazados-heading"
        ref={(el) => {
          drag.rejectRef.current = el;
        }}
        style={{
          margin: "24px -8px -8px",
          padding: 8,
          borderRadius: 16,
          outline: drag.over === "reject" ? "2px dashed #c0392b" : "2px solid transparent",
          background: drag.over === "reject" ? "rgba(192,57,43,0.06)" : "transparent",
          transition: "outline-color .1s, background .1s",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <h2 id="rechazados-heading" style={{ margin: 0, fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase" as const, color: drag.over === "reject" ? "#c0392b" : "#6b6b6b" }}>Rechazados</h2>
          <span style={{ fontSize: 11, fontWeight: 400, color: "#a3a39d" }}>Arrastra aquí para rechazar</span>
        </div>
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap" as const, gap: 12 }}>
          {rejected.length === 0 ? (
            <div style={{ flex: 1, minHeight: 72, border: `1px dashed ${drag.dragFrom !== null ? "#e8a79d" : "#c9c9c3"}`, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: drag.dragFrom !== null ? "#c0392b" : "#a3a39d" }}>
              {filtering ? "Ningún rechazado con este filtro" : "Sin candidatos rechazados"}
            </div>
          ) : (
            rejected.map((c) => (
              <RejectedCard key={c.id} c={c} onOpen={() => openCandidate(c)} dropped={justMoved === c.id} onDropAnimEnd={() => justMoved === c.id && setJustMoved(null)} />
            ))
          )}
        </div>
      </section>

      </>
      )}

      {rejecting && <RejectCandidate student={rejecting.name} onConfirm={confirmReject} onCancel={() => setRejecting(null)} />}
      {blocked && <MoveBlockedToast key={blocked.at} title={blocked.title} detail={blocked.detail} onClose={() => setBlocked(null)} />}
      {inviting && (
        <ConfirmMove
          student={inviting.name}
          from={inviting.fromLabel}
          to="Invitado a aplicar"
          kind="invite"
          onConfirm={confirmInvite}
          onCancel={() => setInviting(null)}
        />
      )}
      {pendingMove && (
        <ConfirmMove
          student={pendingMove.name}
          from={STAGE_LABELS[pendingMove.from]}
          to={STAGE_LABELS[pendingMove.to]}
          kind={pendingMove.kind}
          onConfirm={confirmMove}
          onCancel={() => setPendingMove(null)}
        />
      )}

      {selectedCandidate && (
        <CandidateModal
          candidate={selectedCandidate}
          onClose={() => setSelectedCandidate(null)}
          saved={isSaved(selectedCandidate.id)}
          onToggleSave={() => toggleSave(selectedCandidate.id)}
          onPrimary={
            selectedCandidate.stage === "sugerido" || selectedCandidate.stage === "mostro_interes"
              ? () => {
                  const c = selectedCandidate;
                  setSelectedCandidate(null);
                  startInvite(c);
                }
              : undefined
          }
          onReject={() => {
            const c = selectedCandidate;
            setSelectedCandidate(null);
            setRejecting({ id: c.id, name: c.name });
          }}
        />
      )}
      {reviewCandidate && (
        (() => {
          // Candidates who applied (in the current filters), for the ← / → arrows
          const list = candidates.filter((c) => c.stage === "aplico" || c.stage === "entrevista" || c.stage === "oferta");
          const idx = list.findIndex((c) => c.id === reviewCandidate.id);
          const from = reviewCandidate.stage as PipelineStage;
          const next = PIPELINE_STAGES[PIPELINE_STAGES.indexOf(from) + 1];
          return (
            <DocReview
              candidate={reviewCandidate}
              vacancyTitle={form.title}
              onClose={() => setReviewCandidate(null)}
              saved={isSaved(reviewCandidate.id)}
              onToggleSave={() => toggleSave(reviewCandidate.id)}
              position={idx >= 0 ? { index: idx + 1, total: list.length } : undefined}
              onPrev={idx > 0 ? () => setReviewCandidate(list[idx - 1]) : undefined}
              onNext={idx >= 0 && idx < list.length - 1 ? () => setReviewCandidate(list[idx + 1]) : undefined}
              nextStageLabel={next ? STAGE_LABELS[next] : null}
              onAdvance={() => {
                if (!next) return;
                const check = checkMove(from, next, reviewCandidate.name);
                if (!check.ok) {
                  if (check.reason !== "same") setBlocked({ title: check.title, detail: check.detail, at: Date.now() });
                  return;
                }
                setPendingMove({ id: reviewCandidate.id, name: reviewCandidate.name, from, to: next, kind: check.kind });
              }}
              onReject={() => {
                moveCandidate(reviewCandidate.id, "rechazado");
                setJustMoved(reviewCandidate.id);
                setReviewCandidate(null);
              }}
            />
          );
        })()
      )}
      {profileCandidate && (
        <CandidateProfile
          key={profileCandidate.id}
          candidate={profileCandidate}
          vacancyTitle={form.title}
          companyName={MOCK_COMPANY.name}
          onClose={() => setProfileCandidate(null)}
          saved={isSaved(profileCandidate.id)}
          onToggleSave={() => toggleSave(profileCandidate.id)}
          onReject={() => setRejecting({ id: profileCandidate.id, name: profileCandidate.name })}
          onOffer={() => {
            const c = profileCandidate;
            const from = c.stage as PipelineStage;
            const check = checkMove(from, "oferta", c.name);
            if (!check.ok) {
              if (check.reason !== "same") setBlocked({ title: check.title, detail: check.detail, at: Date.now() });
              return;
            }
            setPendingMove({ id: c.id, name: c.name, from, to: "oferta", kind: check.kind });
          }}
        />
      )}
    </div>
  );
}