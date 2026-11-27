import { PIPELINE_STAGES, STAGE_LABELS, type PipelineStage } from "@/lib/mock-data";

/**
 * Which kanban moves a recruiter may make by dragging.
 *
 * - Candidates only move forward, one stage at a time.
 * - Nothing leaves "Invitado a aplicar" by dragging: the move to "Aplicó" happens
 *   automatically when the student submits their application in the Scout app.
 * - Any card can be rejected (dropped on "Rechazados"); that always asks for a reason.
 */

export type MoveKind = "advance" | "invite";

export type MoveCheck =
  | { ok: true; kind: MoveKind }
  | { ok: false; reason: "same" }
  | { ok: false; reason: "backward" | "needs-application" | "skip"; title: string; detail: string };

export function checkMove(from: PipelineStage, to: PipelineStage, student: string): MoveCheck {
  const fromIdx = PIPELINE_STAGES.indexOf(from);
  const toIdx = PIPELINE_STAGES.indexOf(to);
  if (from === to || fromIdx < 0 || toIdx < 0) return { ok: false, reason: "same" };

  if (toIdx < fromIdx) {
    return {
      ok: false,
      reason: "backward",
      title: `No puedes regresar a ${student} a ${STAGE_LABELS[to]}`,
      detail: `Los candidatos solo avanzan en el pipeline. Sigue en ${STAGE_LABELS[from]}.`,
    };
  }

  const firstName = student.split(" ")[0];

  if (from === "invitado_a_aplicar") {
    return {
      ok: false,
      reason: "needs-application",
      title: `${firstName} aún no envía su postulación`,
      detail: `Pasará a Aplicó automáticamente cuando se postule desde la app de Scout. Sigue en ${STAGE_LABELS[from]}.`,
    };
  }

  if (toIdx > fromIdx + 1) {
    return {
      ok: false,
      reason: "skip",
      title: "Solo puedes avanzar una etapa a la vez",
      detail: `${firstName} está en ${STAGE_LABELS[from]}. Su siguiente etapa es ${STAGE_LABELS[PIPELINE_STAGES[fromIdx + 1]]}.`,
    };
  }

  return { ok: true, kind: from === "mostro_interes" && to === "invitado_a_aplicar" ? "invite" : "advance" };
}

/** Highlight state for a column while a card from `from` is dragged over it. */
export function dropState(from: PipelineStage | null, to: PipelineStage): "allowed" | "blocked" | "none" {
  if (!from || from === to) return "none";
  return checkMove(from, to, "").ok ? "allowed" : "blocked";
}
