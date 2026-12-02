"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ConfirmMove from "@/components/ConfirmMove";
import MoveBlockedToast from "@/components/MoveBlockedToast";
import RejectCandidate from "@/components/RejectCandidate";
import { PIPELINE_DRAG_CSS, dropZoneStyle, usePipelineDrag } from "@/components/usePipelineDrag";
import { checkMove, dropState, type MoveKind } from "@/lib/pipeline-rules";
import { INITIAL_STAGES, candidateHref, loadStages, matchTier, saveStage, vacancyOf, type Stages } from "@/lib/candidate-stages";
import { MOCK_CANDIDATES, MOCK_KANBAN_CARDS, PIPELINE_STAGES, STAGE_LABELS, type Candidate, type PipelineStage } from "@/lib/mock-data";

// Totals per column (mock). Only a few cards are rendered; counts shift as cards move.
const STAGE_COUNTS: Record<PipelineStage, number> = {
  mostro_interes: 13, invitado_a_aplicar: 10, aplico: 8, entrevista: 6, oferta: 3, rechazado: 2,
};

// Candidates that appear on the Panel pipeline (those with a kanban card)
const BOARD_CANDIDATES: Candidate[] = MOCK_CANDIDATES.filter((c) => MOCK_KANBAN_CARDS.some((k) => k.candidateId === c.id));

type DragItem = { id: string; student: string };
type Pending = DragItem & { from: PipelineStage; to: PipelineStage; kind: MoveKind };
type Blocked = { title: string; detail: string; at: number };

const CSS = PIPELINE_DRAG_CSS;

function Star({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={color} aria-label="Super like" role="img" style={{ flex: "none", marginTop: 3 }}>
      <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
    </svg>
  );
}

export default function PipelineBoard() {
  const [stages, setStages] = useState<Stages>(INITIAL_STAGES);
  const [pending, setPending] = useState<Pending | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [rejecting, setRejecting] = useState<DragItem | null>(null);
  const [justMoved, setJustMoved] = useState<string | null>(null);

  // Restore moves saved on this board or on the vacancy pages (after mount — avoids hydration mismatch)
  useEffect(() => {
    const vacancies = [...new Set(BOARD_CANDIDATES.map((c) => vacancyOf(c.id)))];
    setStages((s) => vacancies.reduce((acc, v) => ({ ...acc, ...loadStages(v) }), { ...s }));
  }, []);

  const drag = usePipelineDrag<DragItem>({
    onDrop: (item, fromCol, toCol) => {
      if (toCol === "reject") {
        setRejecting(item);
        return true;
      }
      if (toCol === null) return false;
      const from = PIPELINE_STAGES[fromCol];
      const to = PIPELINE_STAGES[toCol];
      const check = checkMove(from, to, item.student);
      if (!check.ok) {
        if (check.reason !== "same") setBlocked({ title: check.title, detail: check.detail, at: Date.now() });
        return false;
      }
      setPending({ ...item, from, to, kind: check.kind });
      return true;
    },
  });

  const moveCandidate = (id: string, to: Candidate["stage"]) => {
    setStages((s) => ({ ...s, [id]: to }));
    saveStage(vacancyOf(id), id, to);
  };

  const confirm = () => {
    if (!pending) return;
    moveCandidate(pending.id, pending.to);
    setJustMoved(pending.id);
    setPending(null);
  };

  // The reason goes with the rejection notification once the backend is connected.
  const confirmReject = () => {
    if (!rejecting) return;
    moveCandidate(rejecting.id, "rechazado");
    setRejecting(null);
  };

  const countFor = (stage: PipelineStage) => {
    const now = BOARD_CANDIDATES.filter((c) => stages[c.id] === stage).length;
    const initially = BOARD_CANDIDATES.filter((c) => INITIAL_STAGES[c.id] === stage).length;
    return STAGE_COUNTS[stage] + now - initially;
  };

  const draggingStage = drag.dragFrom !== null ? PIPELINE_STAGES[drag.dragFrom] : null;

  return (
    <>
      <style>{CSS}</style>
      <div className="m-kanban" ref={drag.gridRef} style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 16, alignItems: "stretch" }}>
        {PIPELINE_STAGES.map((stage, colIdx) => {
          const cards = BOARD_CANDIDATES.filter((c) => stages[c.id] === stage);
          return (
            <div
              key={stage}
              ref={drag.colRef(colIdx)}
              style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, ...dropZoneStyle(dropState(draggingStage, stage), drag.over === colIdx) }}
            >
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", paddingBottom: 8, borderBottom: "1px solid rgba(13,13,13,0.12)" }}>
                <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-0.01em" }}>{STAGE_LABELS[stage]}</span>
                <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{countFor(stage)}</span>
              </div>
              {cards.length === 0 && (
                <div style={{ minHeight: 96, border: "1px dashed #c9c9c3", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#a3a39d" }}>
                  Sin candidatos
                </div>
              )}
              {cards.map((c) => {
                const tier = matchTier(c.match);
                const dark = tier.dark;
                const fg = dark ? "#f5f5f0" : "#0d0d0d";
                const sub = dark ? "rgba(245,245,240,0.6)" : "#6b6b6b";
                return (
                  <Link
                    key={c.id}
                    href={candidateHref(c.id)}
                    draggable={false}
                    className={`kc${justMoved === c.id ? " kc-drop" : ""}`}
                    aria-label={`${c.name}, ${STAGE_LABELS[stage]}, ${c.match}% de match. Abrir perfil; arrastra para mover de etapa.`}
                    onPointerDown={(e) => drag.startDrag(e, { id: c.id, student: c.name }, colIdx)}
                    onAnimationEnd={() => justMoved === c.id && setJustMoved(null)}
                    style={{ display: "flex", flexDirection: "column", gap: 10, textDecoration: "none", color: fg, cursor: drag.dragFrom !== null ? "grabbing" : "pointer", touchAction: "none", userSelect: "none", background: dark ? "#103713" : "#ffffff", border: `1px solid ${dark ? "#103713" : "#e8e8e3"}`, borderRadius: 20, padding: 16 }}
                  >
                    <span style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                      <span aria-hidden style={{ width: 36, height: 36, borderRadius: 18, background: dark ? "#1a4a1e" : "#e8e8e3", color: dark ? "#abeb68" : "#0d0d0d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                        {c.avatarInitials}
                      </span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.25, paddingTop: 2 }}>{c.name}</span>
                      {c.superLike && <Star color={dark ? "#abeb68" : "#103713"} />}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 400, lineHeight: 1.4, color: sub }}>{c.university} · 8vo sem.</span>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 10, borderTop: `1px solid ${dark ? "rgba(245,245,240,0.12)" : "#e8e8e3"}` }}>
                      <span style={{ minWidth: 0, fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.career}</span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 700, color: dark ? "#abeb68" : "#0d0d0d", flexShrink: 0 }}>
                        {!dark && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: tier.dot }} />}
                        {c.match}%
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Reject drop zone — only shown while a card is being dragged */}
      {drag.dragFrom !== null && (
        <div
          ref={(el) => {
            drag.rejectRef.current = el;
          }}
          aria-hidden
          style={{ marginTop: 20, height: 72, borderRadius: 16, border: `2px dashed ${drag.over === "reject" ? "#c0392b" : "#e8a79d"}`, background: drag.over === "reject" ? "rgba(192,57,43,0.08)" : "rgba(192,57,43,0.03)", color: "#c0392b", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontSize: 14, fontWeight: 700, transition: "background .1s, border-color .1s" }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          Suelta aquí para rechazar
        </div>
      )}

      {rejecting && <RejectCandidate student={rejecting.student} onConfirm={confirmReject} onCancel={() => setRejecting(null)} />}

      {blocked && <MoveBlockedToast key={blocked.at} title={blocked.title} detail={blocked.detail} onClose={() => setBlocked(null)} />}

      {pending && (
        <ConfirmMove
          student={pending.student}
          from={STAGE_LABELS[pending.from]}
          to={STAGE_LABELS[pending.to]}
          kind={pending.kind}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}
