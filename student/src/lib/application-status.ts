import { colors } from "@/constants/theme";
import { CLOSURES } from "@/lib/closures";
import { INTERVIEWS } from "@/lib/interviews";
import { OFFERS } from "@/lib/offers";
import type { StudentState } from "@/lib/student-store";

/**
 * One place that decides how an application reads everywhere (Inicio, Guardadas, the detail):
 * its label, colour, how far along the 4-step bar it is, and which screen it opens.
 */

export type AppKind = "invited" | "interest" | "applied" | "interview" | "booked" | "offer" | "accepted" | "declined" | "closed";

export type AppStatus = {
  jobId: string;
  kind: AppKind;
  label: string; // badge text
  color: string; // badge / bar colour on dark cards
  stage: number; // filled segments of the 4-step bar
  at: number;
};

const YELLOW = colors.statusInterview;

export function applicationStatus(s: StudentState, jobId: string): AppStatus | null {
  const app = s.apps[jobId];
  const at = app?.at ?? 0;
  if (s.closed.includes(jobId)) return { jobId, kind: "closed", label: "Cerrada", color: colors.statusClosed, stage: app?.stage ?? 1, at };
  if (!app) return null;
  const offer = s.offers[jobId];
  if (offer === "accepted") return { jobId, kind: "accepted", label: "Aceptada", color: colors.lime, stage: 4, at };
  if (offer === "declined") return { jobId, kind: "declined", label: "Rechazada", color: colors.statusClosed, stage: 4, at };
  if (app.stage >= 4) return { jobId, kind: "offer", label: "Oferta", color: colors.lime, stage: 4, at };
  if (app.stage === 3)
    return s.interviews[jobId] === "booked"
      ? { jobId, kind: "booked", label: "Agendada", color: YELLOW, stage: 3, at }
      : { jobId, kind: "interview", label: "Entrevista", color: YELLOW, stage: 3, at };
  if (app.stage === 2) return { jobId, kind: "applied", label: "Aplicaste", color: colors.textMuted, stage: 2, at };
  // The company invited the student: it waits for "Confirmar aplicación"
  if (s.invites[jobId]) return { jobId, kind: "invited", label: "Te invitaron", color: colors.lime, stage: 1, at };
  return { jobId, kind: "interest", label: "Te interesa", color: colors.textMuted, stage: 1, at };
}

// What needs the student first: an offer to answer, an interview to book, then the rest
const PRIORITY: Record<AppKind, number> = { offer: 0, invited: 1, interview: 2, booked: 3, accepted: 4, applied: 5, interest: 6, declined: 7, closed: 8 };

/** Every application (incl. closed ones), most urgent first */
export function applications(s: StudentState): AppStatus[] {
  const ids = [...new Set([...Object.keys(s.apps), ...s.closed])].filter((id) => !s.declined.includes(id));
  return ids
    .map((id) => applicationStatus(s, id))
    .filter((a): a is AppStatus => !!a)
    .sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || b.at - a.at);
}

/** Still in play: not closed, no declined offer */
export const isActive = (a: AppStatus) => a.kind !== "closed" && a.kind !== "declined";

/** The screen an application opens, if it has its own (otherwise the vacancy detail) */
export function statusScreen(a: AppStatus, s?: StudentState): { pathname: "/interview" | "/offer" | "/closed"; params: { id: string } } | null {
  const params = { id: a.jobId };
  // Real accounts: every application with a postulación has its interview and offer in the backend
  const live = s?.account === "live" && !!s.pids[a.jobId];
  if ((a.kind === "interview" || a.kind === "booked") && (INTERVIEWS[a.jobId] || live)) return { pathname: "/interview", params };
  if ((a.kind === "offer" || a.kind === "accepted" || a.kind === "declined") && (OFFERS[a.jobId] || live)) return { pathname: "/offer", params };
  if (a.kind === "closed" && (CLOSURES[a.jobId] || live)) return { pathname: "/closed", params };
  return null;
}
