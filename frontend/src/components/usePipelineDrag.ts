"use client";

import { useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";

/** Shared CSS for draggable kanban boards (drop-in animation, toast entrance). */
export const PIPELINE_DRAG_CSS = `
@keyframes cardDrop { from { opacity: 0; transform: translateY(-8px) scale(.97) } to { opacity: 1; transform: none } }
.kc-drop { animation: cardDrop .35s cubic-bezier(.16,1,.3,1) both; }
.kc { transition: box-shadow 150ms ease, transform 150ms ease; }
.kc:hover { box-shadow: 0 4px 14px rgba(0,0,0,0.08); transform: translateY(-1px); }
.kc-dark:hover { box-shadow: 0 8px 20px rgba(0,0,0,0.28); }
.kc:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .kc-drop { animation: none; } .kc { transition: none; } .kc:hover { transform: none; } }
`;

/** Column outline/background while a card is dragged over it. */
export function dropZoneStyle(state: "allowed" | "blocked" | "none", hovered: boolean): CSSProperties {
  const allowed = hovered && state === "allowed";
  const blocked = hovered && state === "blocked";
  return {
    borderRadius: 16,
    outline: `2px ${blocked ? "dashed" : "solid"} ${allowed ? "#abeb68" : blocked ? "#e8a79d" : "transparent"}`,
    background: allowed ? "rgba(171,235,104,0.06)" : blocked ? "rgba(192,57,43,0.05)" : "transparent",
    cursor: blocked ? "not-allowed" : undefined,
    transition: "outline-color .1s, background .1s",
    padding: 8,
    margin: -8,
  };
}

/**
 * Pointer-based drag between kanban columns (no library).
 * - A ghost clone follows the pointer; the original fades to 35%.
 * - `onDrop` returns true to accept (ghost disappears) or false to refuse,
 *   in which case the ghost flies back to the card's original spot.
 * - An optional "reject" drop zone (rejectRef) reports its target as "reject".
 * - The click that follows a drag is swallowed so cards don't open on drop.
 */
export type DropTarget = number | "reject" | null;

export function usePipelineDrag<T>({ onDrop }: { onDrop: (item: T, fromCol: number, target: DropTarget) => boolean }) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<DropTarget>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const rejectRef = useRef<HTMLElement | null>(null);
  const colEls = useRef<(HTMLElement | null)[]>([]);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const colRef = (i: number) => (el: HTMLElement | null) => {
    colEls.current[i] = el;
  };

  const startDrag = (e: RPointerEvent<HTMLElement>, item: T, fromCol: number) => {
    if (e.button !== 0) return;
    const cardEl = e.currentTarget;
    const rect = cardEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;
    let ghost: HTMLElement | null = null;
    let overCol: DropTarget = null;
    const prevSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;

    const move = (ev: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        ghost = cardEl.cloneNode(true) as HTMLElement;
        ghost.removeAttribute("id");
        ghost.removeAttribute("class");
        ghost.setAttribute("aria-hidden", "true");
        Object.assign(ghost.style, {
          position: "fixed",
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          margin: "0",
          pointerEvents: "none",
          zIndex: "100",
          opacity: "0.92",
          transform: "scale(1.03) rotate(-1deg)",
          boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
          transition: "none",
        });
        document.body.appendChild(ghost);
        cardEl.style.opacity = "0.35";
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
        setDragFrom(fromCol);
      }
      ghost.style.left = `${ev.clientX - offsetX}px`;
      ghost.style.top = `${ev.clientY - offsetY}px`;

      // Reject zone wins; otherwise: pointer within the board's vertical span + a column's horizontal span
      let next: DropTarget = null;
      const rz = rejectRef.current?.getBoundingClientRect();
      const grid = gridRef.current?.getBoundingClientRect();
      if (rz && ev.clientX >= rz.left && ev.clientX <= rz.right && ev.clientY >= rz.top && ev.clientY <= rz.bottom) {
        next = "reject";
      } else if (grid && ev.clientY >= grid.top - 40 && ev.clientY <= grid.bottom + 24) {
        colEls.current.forEach((el, i) => {
          if (!el) return;
          const r = el.getBoundingClientRect();
          if (ev.clientX >= r.left && ev.clientX <= r.right) next = i;
        });
      }
      if (next !== overCol) {
        overCol = next;
        setOver(next);
      }
    };

    const end = (commit: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      if (!ghost) return;
      const g = ghost;
      document.body.style.userSelect = prevSelect;
      document.body.style.cursor = prevCursor;
      setDragFrom(null);
      setOver(null);

      // Swallow the click that the browser fires after pointerup
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);

      const target = commit && overCol !== fromCol ? overCol : null;
      if (onDropRef.current(item, fromCol, target)) {
        g.remove();
        cardEl.style.opacity = "";
        return;
      }

      // Rejected: fly the ghost back to where the card lives
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const home = cardEl.getBoundingClientRect();
      Object.assign(g.style, {
        transition: reduce ? "none" : "left 280ms cubic-bezier(.2,.8,.2,1), top 280ms cubic-bezier(.2,.8,.2,1), transform 280ms ease, box-shadow 280ms ease",
        left: `${home.left}px`,
        top: `${home.top}px`,
        transform: "none",
        boxShadow: "0 0 0 rgba(0,0,0,0)",
      });
      window.setTimeout(() => {
        g.remove();
        cardEl.style.opacity = "";
      }, reduce ? 0 : 290);
    };
    const onUp = () => end(true);
    const onCancel = () => end(false);

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  return { dragFrom, over, gridRef, colRef, rejectRef, startDrag };
}
