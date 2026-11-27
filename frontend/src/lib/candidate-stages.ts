import { MOCK_CANDIDATES, MOCK_KANBAN_CARDS, type Candidate } from "@/lib/mock-data";

/**
 * Candidate stages per vacancy, shared by the Panel pipeline and the vacancy
 * detail board so both always agree. Moves are kept in localStorage until
 * Supabase is connected.
 */

export type Stages = Record<string, Candidate["stage"]>; // candidateId → stage

export const vacancyStagesKey = (vacancyId: string) => `scout.r.vacancy.${vacancyId}`;

/** Vacancy a candidate is in (mock: from MOCK_KANBAN_CARDS, default v1). */
export function vacancyOf(candidateId: string): string {
  return MOCK_KANBAN_CARDS.find((k) => k.candidateId === candidateId)?.vacancyId ?? "v1";
}

/** Link that opens a candidate on their vacancy's detail page. */
export const candidateHref = (candidateId: string) => `/recruiter/vacancies/${vacancyOf(candidateId)}?candidate=${candidateId}`;

export const INITIAL_STAGES: Stages = Object.fromEntries(MOCK_CANDIDATES.map((c) => [c.id, c.stage]));

export function loadStages(vacancyId: string): Stages {
  try {
    const raw = localStorage.getItem(vacancyStagesKey(vacancyId));
    return raw ? (JSON.parse(raw) as Stages) : {};
  } catch {
    return {};
  }
}

export function saveStage(vacancyId: string, candidateId: string, stage: Candidate["stage"]) {
  try {
    const next = { ...INITIAL_STAGES, ...loadStages(vacancyId), [candidateId]: stage };
    localStorage.setItem(vacancyStagesKey(vacancyId), JSON.stringify(next));
  } catch {
    // storage unavailable — the move still applies for this session
  }
}

/** Match tier (CLAUDE.md): Alta ≥ 85, Media 70–84, Baja < 70. */
export function matchTier(match: number) {
  if (match >= 85) return { label: "Alta", dot: "#3f7a1c", dark: true };
  if (match >= 70) return { label: "Media", dot: "#f0a500", dark: false };
  return { label: "Baja", dot: "#a3a39d", dark: false };
}
