"use client";

import { useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";

/**
 * Arrastrar para reordenar (diseño original del formulario de vacante): dentro de una lista o entre
 * listas (`axis: "xy"`). Sólo es interfaz: `onDrop` dice de dónde a dónde se movió y quien lo usa cambia sus datos.
 */

type DragInfo<L extends string> = {
  fromList: L;
  fromIndex: number;
  toList: L;
  toIndex: number;
  dx: number;
  dy: number;
  size: number;
};

const SHIFT_TRANSITION = "transform 200ms cubic-bezier(.2,.8,.2,1)";

export function useSortable<L extends string>({
  lists,
  axis,
  gap,
  onDrop,
}: {
  lists: Record<L, string[]>;
  axis: "xy" | "y";
  gap: number;
  onDrop: (fromList: L, fromIndex: number, toList: L, toIndex: number) => void;
}) {
  const itemEls = useRef(new Map<string, HTMLElement>());
  const listEls = useRef(new Map<L, HTMLElement>());
  const [drag, setDrag] = useState<DragInfo<L> | null>(null);
  const [settling, setSettling] = useState(false);
  const latest = useRef({ lists, onDrop });
  latest.current = { lists, onDrop };

  const itemRef = (list: L, id: string) => (el: HTMLElement | null) => {
    const key = `${list}::${id}`;
    if (el) itemEls.current.set(key, el);
    else itemEls.current.delete(key);
  };
  const listRef = (list: L) => (el: HTMLElement | null) => {
    if (el) listEls.current.set(list, el);
    else listEls.current.delete(list);
  };

  const start = (e: RPointerEvent, list: L, index: number) => {
    if (e.button !== 0) return;
    const current = latest.current.lists;
    const el = itemEls.current.get(`${list}::${current[list][index]}`);
    if (!el) return;
    e.preventDefault();

    const dragRect = el.getBoundingClientRect();
    const size = dragRect.height + gap;
    // Snapshot every list's geometry once, at drag start
    const snap = {} as Record<L, { rect: DOMRect; mids: number[] }>;
    (Object.keys(current) as L[]).forEach((l) => {
      snap[l] = {
        rect: listEls.current.get(l)?.getBoundingClientRect() ?? dragRect,
        mids: current[l].map((id) => {
          const r = itemEls.current.get(`${l}::${id}`)?.getBoundingClientRect();
          return r ? r.top + r.height / 2 : 0;
        }),
      };
    });

    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let info: DragInfo<L> = { fromList: list, fromIndex: index, toList: list, toIndex: index, dx: 0, dy: 0, size };
    const prevSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;

    const move = (ev: PointerEvent) => {
      const dx = axis === "xy" ? ev.clientX - startX : 0;
      const dy = ev.clientY - startY;
      if (!active) {
        if (Math.hypot(ev.clientX - startX, dy) < 4) return;
        active = true;
        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";
      }
      let toList = info.toList;
      if (axis === "xy") {
        for (const l of Object.keys(snap) as L[]) {
          const r = snap[l].rect;
          if (ev.clientX >= r.left && ev.clientX <= r.right) {
            toList = l;
            break;
          }
        }
      }
      const centerY = dragRect.top + dragRect.height / 2 + dy;
      const mids = snap[toList].mids.filter((_, i) => !(toList === list && i === index));
      const toIndex = mids.filter((m) => m < centerY).length;
      info = { ...info, dx, dy, toList, toIndex };
      setDrag(info);
    };

    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      document.body.style.userSelect = prevSelect;
      document.body.style.cursor = prevCursor;
      if (!active) return;
      // Drop without animating: items land in their new DOM slots with transform reset
      setSettling(true);
      setDrag(null);
      if (commit && (info.toList !== info.fromList || info.toIndex !== info.fromIndex)) {
        latest.current.onDrop(info.fromList, info.fromIndex, info.toList, info.toIndex);
      }
      requestAnimationFrame(() => requestAnimationFrame(() => setSettling(false)));
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  /** Index the item will occupy if dropped now. */
  const projected = (l: L, i: number) => {
    if (!drag) return i;
    if (l === drag.fromList && i === drag.fromIndex) return drag.toIndex;
    const o = l === drag.fromList && i > drag.fromIndex ? i - 1 : i;
    return l === drag.toList && o >= drag.toIndex ? o + 1 : o;
  };

  const itemStyle = (l: L, i: number, rotate = true): CSSProperties => {
    if (!drag) return { transition: settling ? "none" : SHIFT_TRANSITION };
    if (l === drag.fromList && i === drag.fromIndex) {
      return {
        position: "relative",
        zIndex: 10,
        opacity: 0.4,
        transform: `translate(${drag.dx}px, ${drag.dy}px)${rotate ? " rotate(-4deg) scale(1.04)" : " scale(1.02)"}`,
        boxShadow: "0 14px 30px rgba(0,0,0,0.22)",
        transition: "box-shadow 150ms",
        cursor: "grabbing",
      };
    }
    return { transform: `translateY(${(projected(l, i) - i) * drag.size}px)`, transition: SHIFT_TRANSITION };
  };

  /** Extra room at the bottom of a list that is receiving an item from another list. */
  const listPad = (l: L) => (drag && drag.toList === l && drag.fromList !== l ? drag.size : 0);

  return { drag, start, itemRef, listRef, itemStyle, projected, listPad };
}
