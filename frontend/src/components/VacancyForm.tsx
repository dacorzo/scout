"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as RKeyboardEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MOCK_COMPANY, MOCK_VACANCIES } from "@/lib/mock-data";
import { addSessionVacancy, getSession, useSession } from "@/lib/legacy-session";
import { isLive, publishVacancy } from "@/lib/live";
import { goBack, previousPath } from "@/lib/nav-history";
import { loadCompanyProfile } from "@/lib/company-profile";
import { BLANK_FORM, clearDraft, loadDraft, saveDraft, vacancyEditsKey, type Contract, type FormState, type Mod, type QType, type Question, type Step } from "@/lib/vacancy-form";

// ─── Constants ───────────────────────────────────────────────────────────────
const STEPS = ["Lo básico", "El candidato", "Skills", "La vacante", "Preguntas"];
const STEP_COPY: Record<Step, { title: string; desc: string }> = {
  1: { title: "Lo básico", desc: "Lo esencial del puesto: qué es, dónde y cuánto paga." },
  2: { title: "El candidato", desc: "A quién buscas. Scout usa esto para calcular el match." },
  3: { title: "Skills", desc: "Ordénalas por importancia. Las indispensables pesan 60 % del match." },
  4: { title: "La vacante", desc: "Cuéntale al estudiante qué hará y por qué querría estar aquí." },
  5: { title: "Preguntas", desc: "Qué documentos pides y qué quieres preguntar al postularse." },
};

const DOC_OPTIONS = ["Carta de motivación", "Kardex", "Portafolio", "Comprobante de inscripción", "Carta de recomendación"];
const MAX_QUESTIONS = 5;

const PAST_VIDA = [
  "Somos un equipo pequeño y muy cercano. Los lunes planeamos la semana juntos y los viernes compartimos lo que aprendimos.",
  "Trabajamos por objetivos, no por horas. Cada lanzamiento lo celebramos con comida para todo el equipo.",
  "Documentamos todo: cada practicante tiene un mentor y espacio para proponer ideas desde la primera semana.",
];
const PAST_VACANCIES = MOCK_VACANCIES.slice(0, 3).map((v, i) => ({ id: v.id, title: v.title, vida: PAST_VIDA[i % PAST_VIDA.length] }));

// ─── Helpers ─────────────────────────────────────────────────────────────────
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function fmtDate(iso: string, withYear = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const s = `${Number(m[3])} ${MESES[Number(m[2]) - 1]}`;
  return withYear ? `${s} ${m[1]}` : s;
}
function k(n: string) {
  const v = Number(n);
  if (!n || Number.isNaN(v)) return "";
  return String(Math.round(v / 100) / 10);
}
function fmtPay(f: FormState) {
  if (f.noSalary) return "A convenir";
  const a = k(f.min);
  const b = k(f.max);
  if (a && b) return `$${a}–${b}k`;
  if (a || b) return `$${a || b}k`;
  return "—";
}
const lines = (s: string) => s.split("\n").map((t) => t.trim()).filter(Boolean);
const pad2 = (n: number) => String(n).padStart(2, "0");
let uidCounter = 0;
const uid = () => `q${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

// ─── Pointer-based sortable (no library) ─────────────────────────────────────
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

function useSortable<L extends string>({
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

// ─── Styles ──────────────────────────────────────────────────────────────────
const CSS = `
@keyframes fade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.fade { animation: fade 0.35s cubic-bezier(.16,1,.3,1) both; }
.pv-in {
  width: 100%; box-sizing: border-box; height: 44px; padding: 0 14px;
  border: 1px solid #e8e8e3; border-radius: 6px; background: #ffffff;
  font-family: inherit; font-size: 14px; color: #0d0d0d; outline: none;
  transition: border-color 150ms;
}
.pv-in:focus, .pv-in:focus-within { border-color: #0d0d0d; }
.pv-in::placeholder { color: #a3a39d; }
textarea.pv-in { height: auto; padding: 12px 14px; line-height: 1.5; resize: vertical; }
select.pv-in { appearance: none; -webkit-appearance: none; padding-right: 34px; cursor: pointer; }
.pv-num { -moz-appearance: textfield; }
.pv-num::-webkit-outer-spin-button, .pv-num::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.pv-in-dark { background: rgba(245,245,240,0.08); border-color: rgba(245,245,240,0.2); color: #f5f5f0; }
.pv-in-dark::placeholder { color: rgba(245,245,240,0.45); }
.pv-in-dark:focus { border-color: #abeb68; }
.pv-tag-input { flex: 1; min-width: 140px; height: 30px; border: 0; outline: none; background: transparent; font-family: inherit; font-size: 14px; color: #0d0d0d; }
.pv-tag-input::placeholder { color: #a3a39d; }
.pv-phone-scroll { scrollbar-width: none; }
.pv-phone-scroll::-webkit-scrollbar { display: none; }
.pv-link-btn:hover { text-decoration: underline; text-underline-offset: 4px; }
.pv-qtype { appearance: none; -webkit-appearance: none; border: 0; border-bottom: 1px solid #c9c9c3; border-radius: 0; background: transparent; padding: 4px 20px 4px 0; font-family: inherit; font-size: 13px; font-weight: 400; color: #6b6b6b; cursor: pointer; outline: none; }
.pv-qtype:focus { border-bottom-color: #0d0d0d; color: #0d0d0d; }
@media (prefers-reduced-motion: reduce) { .fade { animation: none; } }
`;

const labelStyle: CSSProperties = {
  display: "block",
  margin: "0 0 8px",
  fontSize: 11,
  fontWeight: 400,
  letterSpacing: ".14em",
  textTransform: "uppercase",
  color: "#6b6b6b",
};
const helper: CSSProperties = { margin: "8px 0 0", fontSize: 11, fontWeight: 400, color: "#6b6b6b" };
const xBtn: CSSProperties = { border: 0, background: "transparent", padding: 0, width: 20, height: 20, fontSize: 16, lineHeight: 1, cursor: "pointer", color: "inherit", opacity: 0.6, flex: "none" };

// ─── Small building blocks ───────────────────────────────────────────────────
function Field({ label, htmlFor, children, style }: { label: string; htmlFor?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={style}>
      {htmlFor ? (
        <label htmlFor={htmlFor} style={labelStyle}>{label}</label>
      ) : (
        <span style={labelStyle}>{label}</span>
      )}
      {children}
    </div>
  );
}

function Toggle<T extends string>({ options, value, onChange, label }: { options: T[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", gap: 8 }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o)}
            style={{ flex: 1, height: 52, border: `1px solid ${on ? "#0d0d0d" : "#e8e8e3"}`, borderRadius: 6, background: on ? "#0d0d0d" : "#ffffff", color: on ? "#f5f5f0" : "#0d0d0d", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, cursor: "pointer", transition: "background 150ms, color 150ms" }}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function TagInput({ id, values, onValues, input, onInput, placeholder }: { id: string; values: string[]; onValues: (v: string[]) => void; input: string; onInput: (v: string) => void; placeholder: string }) {
  const onKey = (e: RKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const t = input.trim();
      if (t && !values.some((v) => v.toLowerCase() === t.toLowerCase())) onValues([...values, t]);
      onInput("");
    } else if (e.key === "Backspace" && !input && values.length) {
      onValues(values.slice(0, -1));
    }
  };
  return (
    <div className="pv-in" style={{ height: "auto", minHeight: 44, padding: "6px 8px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, cursor: "text" }} onClick={() => document.getElementById(id)?.focus()}>
      {values.map((v) => (
        <span key={v} style={{ height: 28, padding: "0 8px", background: "#f5f5f0", border: "1px solid #e8e8e3", borderRadius: 4, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
          {v}
          <button type="button" aria-label={`Quitar ${v}`} onClick={(e) => { e.stopPropagation(); onValues(values.filter((x) => x !== v)); }} style={{ ...xBtn, width: 16, height: 16, fontSize: 14 }}>
            ×
          </button>
        </span>
      ))}
      <input id={id} className="pv-tag-input" value={input} onChange={(e) => onInput(e.target.value)} onKeyDown={onKey} placeholder={values.length ? "" : placeholder} />
    </div>
  );
}

function DotsHandle({ color = "currentColor" }: { color?: string }) {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" fill={color} aria-hidden="true" style={{ flex: "none" }}>
      {[2, 8, 14].map((y) => (
        <g key={y}>
          <circle cx="2" cy={y} r="1.5" />
          <circle cx="8" cy={y} r="1.5" />
        </g>
      ))}
    </svg>
  );
}

function SelectArrow() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", right: 14, top: 16, pointerEvents: "none" }}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

// ─── Phone preview ───────────────────────────────────────────────────────────
function FitTitle({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = 58;
      el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth + 1 && size > 28) {
        size -= 2;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    document.fonts?.ready.then(fit);
  }, [text]);
  const empty = !text.trim();
  return (
    <div
      ref={ref}
      style={{ width: "128%", transform: "scaleX(0.78)", transformOrigin: "0 0", fontSize: 58, fontWeight: 800, lineHeight: 0.86, letterSpacing: "-0.035em", textTransform: "uppercase", color: empty ? "rgba(245,245,240,0.3)" : "#f5f5f0", wordBreak: "normal", overflowWrap: "normal" }}
    >
      {empty ? "Título del puesto" : text}
    </div>
  );
}

const phLabel: CSSProperties = { margin: "28px 0 10px", fontSize: 11, fontWeight: 400, letterSpacing: ".16em", textTransform: "uppercase", color: "#b8c7b9" };

function NumberedList({ items }: { items: string[] }) {
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
      {items.map((t, i) => (
        <li key={`${i}-${t}`} style={{ display: "grid", gridTemplateColumns: "36px 1fr", gap: 8, alignItems: "baseline" }}>
          <span style={{ fontSize: 22, fontWeight: 800, color: "#abeb68", letterSpacing: "-0.03em" }}>{pad2(i + 1)}</span>
          <span style={{ fontSize: 15, lineHeight: 1.45 }}>{t}</span>
        </li>
      ))}
    </ol>
  );
}

/** Company shown in the student preview: TechWave in the demo, the signup data for a new account. */
function useCompanyCard() {
  const session = useSession();
  if (session?.mode === "new") {
    const a = session.account;
    const verified = a.verification === "verified";
    return { name: a.company || "Tu empresa", description: a.about, industry: a.industry, size: a.size, verified, status: verified ? "Empresa verificada" : a.verification === "email" ? "Verificación pendiente" : "En revisión" };
  }
  return { name: MOCK_COMPANY.name, description: MOCK_COMPANY.description, industry: MOCK_COMPANY.industry, size: MOCK_COMPANY.size, verified: true, status: "Empresa verificada" };
}

function PhonePreview({ f }: { f: FormState }) {
  const co = useCompanyCard();
  const meta = [f.area, f.mod, f.contract, f.hours && `${f.hours} hrs/semana`].filter(Boolean).join(" · ");
  const location = f.mod === "Remoto" ? "Remoto" : [f.colonia, f.city].filter(Boolean).join(", ");
  const respItems = lines(f.resp);
  const benefItems = lines(f.benef);
  const questionCount = f.questions.filter((q) => q.text.trim()).length;
  const tiles = [
    { label: "Sueldo", value: fmtPay(f), sub: !f.noSalary && fmtPay(f) !== "—" ? "MXN / mes" : "" },
    { label: "Horas", value: f.hours ? `${f.hours} h` : "—", sub: "por semana" },
    { label: "Modalidad", value: f.mod, sub: f.mod === "Remoto" ? "" : f.city },
    { label: "Cierra", value: fmtDate(f.deadline) || "—", sub: "fecha límite" },
  ];
  const pill = (t: string, strong: boolean) => (
    <li key={t} style={{ padding: "6px 10px", borderRadius: 6, fontSize: 13, fontWeight: strong ? 600 : 400, background: strong ? "#abeb68" : "rgba(245,245,240,0.08)", color: strong ? "#0d0d0d" : "#f5f5f0" }}>{t}</li>
  );

  return (
    <div style={{ width: 410, height: 820, borderRadius: 46, background: "#0d0d0d", padding: 10, boxSizing: "border-box", boxShadow: "0 24px 56px rgba(0,0,0,0.22)", flex: "none" }}>
      <div style={{ position: "relative", width: 390, height: 800, borderRadius: 36, overflow: "hidden", background: "#103713", color: "#f5f5f0", display: "flex", flexDirection: "column" }}>
        <div aria-hidden style={{ height: 28, flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 40, height: 5, borderRadius: 3, background: "rgba(245,245,240,0.35)" }} />
        </div>

        <div className="pv-phone-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "8px 20px 140px" }}>
          {/* Company row */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span aria-hidden style={{ width: 36, height: 36, borderRadius: 10, background: "#f5f5f0", color: "#103713", fontSize: 15, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
              {co.name[0]}
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>{co.name}</span>
            <span style={{ marginLeft: "auto", padding: "4px 10px", borderRadius: 999, background: "rgba(171,235,104,0.15)", color: "#abeb68", fontSize: 12, fontWeight: 600 }}>— match</span>
          </div>

          {/* Title */}
          <div style={{ marginTop: 22 }}>
            <FitTitle text={f.title} />
          </div>

          {co.verified ? (
            <p style={{ margin: "16px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: "#abeb68" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
              {co.status}
            </p>
          ) : (
            <p style={{ margin: "16px 0 0", display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: "#b8c7b9" }}>
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: "#f0a500" }} />
              {co.status}
            </p>
          )}
          {co.verified && <p style={{ margin: "6px 0 0", fontSize: 15, fontWeight: 600 }}>Responde el 92% de las solicitudes</p>}
          {meta && <p style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 400, color: "#b8c7b9", lineHeight: 1.4 }}>{meta}</p>}
          {location && (
            <p style={{ margin: "4px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: "#b8c7b9" }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
              {location}
            </p>
          )}

          {/* Stat tiles */}
          <div className="m-stack" style={{ marginTop: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {tiles.map((t) => (
              <div key={t.label} style={{ padding: "18px 16px", borderRadius: 16, background: "#1a4a1e", minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "#b8c7b9" }}>{t.label}</p>
                <p style={{ margin: "8px 0 0", fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.value}</p>
                {t.sub && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#b8c7b9", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.sub}</p>}
              </div>
            ))}
          </div>
          {(f.dur || f.start) && (
            <p style={{ margin: "12px 0 0", fontSize: 13, color: "#b8c7b9" }}>
              {[f.dur && `Duración: ${f.dur}`, f.start && `Inicia el ${fmtDate(f.start, true)}`].filter(Boolean).join(" · ")}
            </p>
          )}

          {/* Postulación */}
          <p style={phLabel}>Tu postulación</p>
          <p style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em" }}>Aún no te postulas</p>
          <div className="m-2col" style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {["Postulada", "En revisión", "Entrevista", "Oferta"].map((s) => (
              <div key={s}>
                <span style={{ display: "block", height: 4, borderRadius: 2, background: "rgba(245,245,240,0.15)" }} />
                <span style={{ display: "block", marginTop: 6, fontSize: 11, color: "#b8c7b9" }}>{s}</span>
              </div>
            ))}
          </div>
          <p style={{ margin: "14px 0 0", fontSize: 13, color: "#d4ddd4", lineHeight: 1.45 }}>
            Te pedirán: {f.docs.join(", ")}
            {questionCount > 0 && ` · ${questionCount} ${questionCount === 1 ? "pregunta" : "preguntas"} del reclutador`}
          </p>

          {/* Descripción */}
          <p style={phLabel}>Descripción</p>
          {f.desc.trim() ? (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{f.desc}</p>
          ) : (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "rgba(245,245,240,0.4)" }}>Aquí aparecerá la descripción del puesto (paso 4).</p>
          )}

          {respItems.length > 0 && (
            <>
              <p style={phLabel}>Responsabilidades</p>
              <NumberedList items={respItems} />
            </>
          )}

          {/* Habilidades */}
          <p style={phLabel}>Habilidades</p>
          <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 600, color: "#abeb68" }}>Necesitas</p>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 6 }}>
                {f.must.length ? f.must.map((s) => pill(s, true)) : <li style={{ fontSize: 13, color: "rgba(245,245,240,0.4)" }}>—</li>}
              </ul>
            </div>
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 12, fontWeight: 600, color: "#b8c7b9" }}>Suman puntos</p>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 6 }}>
                {f.nice.length ? f.nice.map((s) => pill(s, false)) : <li style={{ fontSize: 13, color: "rgba(245,245,240,0.4)" }}>—</li>}
              </ul>
            </div>
          </div>

          {f.ideal.trim() && (
            <>
              <p style={phLabel}>Buscamos a alguien</p>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 400, color: "#f5f5f0", lineHeight: 1.55 }}>{f.ideal}</p>
            </>
          )}

          {benefItems.length > 0 && (
            <>
              <p style={phLabel}>Beneficios</p>
              <NumberedList items={benefItems} />
            </>
          )}

          {/* Para quién */}
          <p style={phLabel}>Para quién</p>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Desde {f.sem}.º semestre</p>
          {f.carreras.length > 0 && <p style={{ margin: "4px 0 0", fontSize: 14, color: "#d4ddd4", lineHeight: 1.45 }}>{f.carreras.join(" · ")}</p>}
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#b8c7b9", lineHeight: 1.45 }}>
            {f.unis.length ? `Preferencia: ${f.unis.join(", ")}` : "Cualquier universidad"}
          </p>

          {/* Sobre la empresa (estático) */}
          <p style={phLabel}>Sobre la empresa</p>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{co.name}</p>
          {co.description && <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.55, color: "#d4ddd4" }}>{co.description}</p>}
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "#b8c7b9" }}>{[co.industry, co.size].filter(Boolean).join(" · ")}</p>

          {f.vida.trim() && (
            <div style={{ marginTop: 24, background: "#1a4a1e", borderRadius: 12, padding: 20 }}>
              <p style={{ ...phLabel, margin: "0 0 10px" }}>Así es la vida aquí</p>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{f.vida}</p>
            </div>
          )}
        </div>

        {/* Decorative action bar */}
        <div aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "14px 20px 30px", background: "#103713", borderTop: "1px solid rgba(245,245,240,0.10)", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ height: 52, padding: "0 16px", border: "1.5px solid #f5f5f0", borderRadius: 16, display: "inline-flex", alignItems: "center", fontSize: 15, fontWeight: 600, boxSizing: "border-box" }}>Guardar</span>
          <span style={{ flex: 1, height: 52, borderRadius: 16, background: "#abeb68", color: "#0d0d0d", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700 }}>Me interesa</span>
        </div>
      </div>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────
type VacancyFormProps =
  | { mode: "create"; initial: FormState }
  | { mode: "edit"; initial: FormState; vacancyId: string }
  | { mode: "draft"; initial: FormState; vacancyId: string; initialMaxStep: Step };

const DRAFTS_LIST = "/recruiter/vacancies?estado=borradores";

export default function VacancyForm(props: VacancyFormProps) {
  const { mode, initial } = props;
  const isEdit = mode === "edit";
  const isDraft = mode === "draft";
  const vacancyId = props.mode !== "create" ? props.vacancyId : null;
  const router = useRouter();
  const [f, setF] = useState<FormState>(initial);
  const [saving, setSaving] = useState(false);
  // Furthest step reached. Drafts can only move between steps up to here; other modes are unrestricted.
  const [maxStep, setMaxStep] = useState<Step>(props.mode === "draft" ? props.initialMaxStep : 5);
  const draftLoaded = useRef(false);

  // After mount (avoids hydration mismatch): restore saved edits (edit mode) or draft progress (draft mode)
  useEffect(() => {
    if (!vacancyId) return;
    if (isDraft) {
      const saved = loadDraft(vacancyId);
      if (saved) {
        setF(saved.form);
        setMaxStep(saved.maxStep);
      }
      draftLoaded.current = true;
      return;
    }
    try {
      const raw = localStorage.getItem(vacancyEditsKey(vacancyId));
      if (raw) setF({ ...(JSON.parse(raw) as FormState), step: 1 });
    } catch {
      // ignore unavailable / corrupt storage
    }
  }, [vacancyId, isDraft]);

  // A new account starts from a blank form, not the TechWave example
  useEffect(() => {
    if (mode === "create" && getSession().mode === "new") setF((p) => (p === initial ? { ...BLANK_FORM } : p));
  }, [mode, initial]);

  // New vacancies: prefill "Así es la vida aquí" from the saved company profile
  useEffect(() => {
    if (mode !== "create") return;
    const profile = loadCompanyProfile();
    if (profile?.culture) setF((p) => (p.vida === initial.vida ? { ...p, vida: profile.culture } : p));
  }, [mode, initial.vida]);

  // Draft mode: autosave progress (form + current step + furthest step) shortly after each change
  useEffect(() => {
    if (!isDraft || !vacancyId || !draftLoaded.current) return;
    const t = window.setTimeout(() => {
      saveDraft(vacancyId, { form: f, maxStep });
      setDraftSaved(true);
    }, 500);
    return () => window.clearTimeout(t);
  }, [f, maxStep, isDraft, vacancyId]);

  const saveAndExit = () => {
    if (!vacancyId) return;
    saveDraft(vacancyId, { form: f, maxStep });
    goBack(router, DRAFTS_LIST);
  };

  const saveEdits = () => {
    if (!vacancyId) return;
    try {
      localStorage.setItem(vacancyEditsKey(vacancyId), JSON.stringify({ ...f, step: 1 }));
    } catch {
      // storage unavailable — nothing to persist to yet
    }
    setSaving(true);
    returnToVacancy();
  };

  // Back to the vacancy: pop history if we came from it, otherwise replace this page with it
  function returnToVacancy() {
    const detail = `/recruiter/vacancies/${vacancyId}`;
    if (previousPath() === detail) router.back();
    else router.replace(detail);
  }
  const onReturnClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    returnToVacancy();
  };
  const [draftSaved, setDraftSaved] = useState(false);
  const [reuseOpen, setReuseOpen] = useState(false);
  // "Reusar descripción": TechWave's past vacancies in the demo; a new account's own published ones
  const session = useSession();
  const pastVacancies =
    session?.mode === "new"
      ? session.vacancies
          .filter((v) => v.id !== vacancyId)
          .map((v) => {
            let vida = "";
            try {
              vida = (JSON.parse(localStorage.getItem(vacancyEditsKey(v.id)) ?? "{}") as Partial<FormState>).vida ?? "";
            } catch {
              // unreadable — skip it
            }
            return { id: v.id, title: v.title, vida };
          })
          .filter((v) => v.vida.trim())
      : PAST_VACANCIES;
  const reuseRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setF((p) => ({ ...p, [key]: value }));
    setDraftSaved(false);
  };
  const patch = (fn: (p: FormState) => Partial<FormState>) => {
    setF((p) => ({ ...p, ...fn(p) }));
    setDraftSaved(false);
  };
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  // Draft left in the backend by a failed attempt: "Publicar" again finishes that one
  const failedId = useRef<string | null>(null);
  const publish = async () => {
    // Real account: the vacancy goes to the backend (all 5 steps) and is published there
    if (mode === "create" && isLive()) {
      setPublishing(true);
      setPublishError(null);
      const res = await publishVacancy(f, failedId.current);
      if (!res.ok) {
        failedId.current = res.id;
        setPublishing(false);
        setPublishError(res.message);
        return;
      }
      if (isDraft && vacancyId) clearDraft(vacancyId);
    }
    try {
      sessionStorage.setItem(
        "scout.published",
        JSON.stringify({ title: f.title.trim(), deadline: f.deadline, questions: f.questions.filter((q) => q.text.trim()).length }),
      );
    } catch {
      // sessionStorage unavailable — success page falls back to defaults
    }
    if (isDraft && vacancyId) clearDraft(vacancyId);
    // New account: the vacancy joins Mis vacantes and the Panel, and its detail page shows this form
    if (mode === "create" && getSession().mode === "new" && !isLive()) {
      const id = addSessionVacancy({ title: f.title.trim(), area: f.area.trim(), closingDate: f.deadline || undefined });
      try {
        localStorage.setItem(vacancyEditsKey(id), JSON.stringify({ ...f, step: 1 }));
      } catch {
        // storage unavailable — the detail page falls back to the basics
      }
    }
    router.push("/recruiter/vacancies/success");
  };
  const goTo = (step: Step) => {
    if (step > maxStep) return; // drafts: steps not reached yet stay locked
    setF((p) => ({ ...p, step }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // "Siguiente": advancing also unlocks the next step for drafts
  const advance = () => {
    const next = Math.min(5, f.step + 1) as Step;
    setMaxStep((m) => (next > m ? next : m));
    setF((p) => ({ ...p, step: next }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Close "reusar" dropdown on outside click
  useEffect(() => {
    if (!reuseOpen) return;
    const onDown = (e: MouseEvent) => {
      if (reuseRef.current && !reuseRef.current.contains(e.target as Node)) setReuseOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [reuseOpen]);

  // ── Skills drag (two lists, cross-column) ──
  const skills = useSortable<"must" | "nice">({
    lists: { must: f.must, nice: f.nice },
    axis: "xy",
    gap: 6,
    onDrop: (fromList, fromIndex, toList, toIndex) =>
      patch((p) => {
        const src = [...p[fromList]];
        const [item] = src.splice(fromIndex, 1);
        if (fromList === toList) {
          src.splice(toIndex, 0, item);
          return { [fromList]: src };
        }
        const dst = [...p[toList]];
        dst.splice(toIndex, 0, item);
        return { [fromList]: src, [toList]: dst };
      }),
  });

  // ── Questions drag (single list, vertical) ──
  const qSort = useSortable<"q">({
    lists: { q: f.questions.map((q) => q.id) },
    axis: "y",
    gap: 12,
    onDrop: (_from, fromIndex, _to, toIndex) =>
      patch((p) => {
        const qs = [...p.questions];
        const [item] = qs.splice(fromIndex, 1);
        qs.splice(toIndex, 0, item);
        return { questions: qs };
      }),
  });

  const addSkill = (list: "must" | "nice") => {
    const inKey = list === "must" ? "mustIn" : "niceIn";
    const t = f[inKey].trim();
    patch((p) => {
      if (!t || [...p.must, ...p.nice].some((s) => s.toLowerCase() === t.toLowerCase())) return { [inKey]: "" };
      return { [list]: [...p[list], t], [inKey]: "" };
    });
  };

  const updateQ = (id: string, fn: (q: Question) => Question) =>
    patch((p) => ({ questions: p.questions.map((q) => (q.id === id ? fn(q) : q)) }));

  const copy = STEP_COPY[f.step];

  // ── Step panels ──
  const step1 = (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Field label="Título del puesto" htmlFor="pv-title">
        <input id="pv-title" className="pv-in" type="text" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ej. Practicante de Análisis de Datos" />
      </Field>
      <Field label="Área / Departamento" htmlFor="pv-area">
        <input id="pv-area" className="pv-in" type="text" value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="Ej. Ingeniería de Software" />
      </Field>
      <Field label="Modalidad">
        <Toggle label="Modalidad" options={["Presencial", "Remoto", "Híbrido"] as Mod[]} value={f.mod} onChange={(v) => set("mod", v)} />
      </Field>
      {f.mod !== "Remoto" && (
        <div className="fade m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <Field label="Ciudad" htmlFor="pv-city">
            <input id="pv-city" className="pv-in" value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="Ej. Ciudad de México" />
          </Field>
          <Field label="Colonia" htmlFor="pv-colonia">
            <input id="pv-colonia" className="pv-in" value={f.colonia} onChange={(e) => set("colonia", e.target.value)} placeholder="Ej. Roma Norte" />
          </Field>
        </div>
      )}
      <Field label="Tipo de contrato">
        <Toggle label="Tipo de contrato" options={["Prácticas", "Tiempo completo", "Medio tiempo"] as Contract[]} value={f.contract} onChange={(v) => set("contract", v)} />
      </Field>
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", gap: 16 }}>
        <Field label="Horas por semana" htmlFor="pv-hours">
          <div style={{ position: "relative" }}>
            <input id="pv-hours" className="pv-in pv-num" type="number" min={1} max={48} value={f.hours} onChange={(e) => set("hours", e.target.value)} style={{ paddingRight: 90 }} />
            <span aria-hidden style={{ position: "absolute", right: 14, top: 14, fontSize: 13, color: "#6b6b6b", pointerEvents: "none", lineHeight: 1.2 }}>hrs/semana</span>
          </div>
        </Field>
        <Field label="Rango de sueldo · MXN/mes">
          {f.noSalary ? (
            <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {["Mínimo", "Máximo"].map((t) => (
                <div key={t} aria-hidden style={{ height: 44, borderRadius: 6, background: "#ecece6", color: "#a3a39d", fontSize: 14, display: "flex", alignItems: "center", padding: "0 14px" }}>{t}</div>
              ))}
            </div>
          ) : (
            <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <input aria-label="Sueldo mínimo" className="pv-in pv-num" type="number" min={0} step={500} value={f.min} onChange={(e) => set("min", e.target.value)} placeholder="Mínimo" />
              <input aria-label="Sueldo máximo" className="pv-in pv-num" type="number" min={0} step={500} value={f.max} onChange={(e) => set("max", e.target.value)} placeholder="Máximo" />
            </div>
          )}
          <label style={{ marginTop: 10, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={f.noSalary} onChange={(e) => set("noSalary", e.target.checked)} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
            <span aria-hidden style={{ width: 16, height: 16, boxSizing: "border-box", borderRadius: 3, border: `1.5px solid ${f.noSalary ? "#103713" : "#c9c9c3"}`, background: f.noSalary ? "#103713" : "#ffffff", color: "#abeb68", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {f.noSalary ? "✓" : ""}
            </span>
            No especificar sueldo
          </label>
        </Field>
      </div>
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "200px minmax(0, 1fr)", gap: 16 }}>
        <Field label="Duración" htmlFor="pv-dur">
          <div style={{ position: "relative" }}>
            <select id="pv-dur" className="pv-in" value={f.dur} onChange={(e) => set("dur", e.target.value)}>
              {["3 meses", "6 meses", "9 meses", "12 meses"].map((d) => <option key={d}>{d}</option>)}
            </select>
            <SelectArrow />
          </div>
        </Field>
        <Field label="Fecha de inicio" htmlFor="pv-start">
          <input id="pv-start" className="pv-in" type="date" value={f.start} onChange={(e) => set("start", e.target.value)} />
        </Field>
      </div>
      <Field label="Fecha límite de aplicación" htmlFor="pv-deadline">
        <input id="pv-deadline" className="pv-in" type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} />
      </Field>
    </div>
  );

  const stepBtn: CSSProperties = { width: 36, height: 44, border: 0, background: "#ffffff", fontFamily: "inherit", fontSize: 18, color: "#0d0d0d", cursor: "pointer" };
  const step2 = (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Field label="Candidato ideal" htmlFor="pv-ideal">
        <input id="pv-ideal" className="pv-in" value={f.ideal} onChange={(e) => set("ideal", e.target.value)} placeholder="Ej. Buscamos a alguien curioso, con ganas de aprender y experiencia básica en Python" />
      </Field>
      <Field label="Universidades preferidas" htmlFor="pv-unis">
        <TagInput id="pv-unis" values={f.unis} onValues={(v) => set("unis", v)} input={f.uniIn} onInput={(v) => set("uniIn", v)} placeholder="Escribe y presiona Enter" />
        <p style={helper}>Dejar vacío para aceptar cualquier universidad</p>
      </Field>
      <Field label="Semestre mínimo" htmlFor="pv-sem">
        <div style={{ display: "inline-flex", border: "1px solid #e8e8e3", borderRadius: 6, overflow: "hidden" }}>
          <button type="button" aria-label="Menos" onClick={() => set("sem", Math.max(1, f.sem - 1))} disabled={f.sem <= 1} style={{ ...stepBtn, opacity: f.sem <= 1 ? 0.35 : 1 }}>−</button>
          <input
            id="pv-sem"
            className="pv-num"
            type="number"
            min={1}
            max={12}
            value={f.sem}
            onChange={(e) => set("sem", Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
            style={{ width: 56, height: 44, boxSizing: "border-box", border: 0, borderLeft: "1px solid #e8e8e3", borderRight: "1px solid #e8e8e3", textAlign: "center", fontFamily: "inherit", fontSize: 15, fontWeight: 600, color: "#0d0d0d", outline: "none", background: "#ffffff" }}
          />
          <button type="button" aria-label="Más" onClick={() => set("sem", Math.min(12, f.sem + 1))} disabled={f.sem >= 12} style={{ ...stepBtn, opacity: f.sem >= 12 ? 0.35 : 1 }}>+</button>
        </div>
      </Field>
      <Field label="Carreras preferidas" htmlFor="pv-carreras">
        <TagInput id="pv-carreras" values={f.carreras} onValues={(v) => set("carreras", v)} input={f.carIn} onInput={(v) => set("carIn", v)} placeholder="Escribe y presiona Enter" />
      </Field>
    </div>
  );

  const skillColumn = (list: "must" | "nice") => {
    const dark = list === "must";
    const items = f[list];
    const inKey = list === "must" ? "mustIn" : "niceIn";
    return (
      <div style={{ background: dark ? "#0d0d0d" : "#f5f5f0", color: dark ? "#f5f5f0" : "#0d0d0d", border: `1px solid ${dark ? "#0d0d0d" : "#e8e8e3"}`, borderRadius: 10, padding: 20, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>{dark ? "Indispensable" : "Deseable"}</h3>
          <span style={{ fontSize: 12, opacity: 0.6 }}>{items.length}</span>
        </div>
        <input
          aria-label={`Agregar skill ${dark ? "indispensable" : "deseable"}`}
          className={`pv-in${dark ? " pv-in-dark" : ""}`}
          style={{ marginTop: 14 }}
          value={f[inKey]}
          onChange={(e) => set(inKey, e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkill(list); } }}
          placeholder="Agregar skill y presionar Enter"
        />
        <ul
          ref={skills.listRef(list)}
          style={{ margin: "12px 0 0", padding: `0 0 ${skills.listPad(list)}px`, listStyle: "none", display: "flex", flexDirection: "column", gap: 6, minHeight: 50, transition: "padding 200ms cubic-bezier(.2,.8,.2,1)" }}
        >
          {items.map((s, i) => (
            <li
              key={s}
              ref={skills.itemRef(list, s)}
              onPointerDown={(e) => skills.start(e, list, i)}
              style={{
                height: 44,
                boxSizing: "border-box",
                padding: "0 12px",
                borderRadius: 6,
                display: "flex",
                alignItems: "center",
                gap: 12,
                background: dark ? "#262626" : "#ffffff",
                border: `1px solid ${dark ? "#333333" : "#e8e8e3"}`,
                cursor: "grab",
                touchAction: "none",
                userSelect: "none",
                ...skills.itemStyle(list, i),
              }}
            >
              <DotsHandle color={dark ? "rgba(245,245,240,0.45)" : "#a3a39d"} />
              <span style={{ fontSize: 11, opacity: 0.6, width: 16, fontVariantNumeric: "tabular-nums" }}>{pad2(skills.projected(list, i) + 1)}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s}</span>
              <button
                type="button"
                aria-label={`Quitar ${s}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => patch((p) => ({ [list]: p[list].filter((x) => x !== s) }))}
                style={xBtn}
              >
                ×
              </button>
            </li>
          ))}
          {items.length === 0 && !skills.drag && (
            <li style={{ height: 44, borderRadius: 6, border: `1px dashed ${dark ? "rgba(245,245,240,0.25)" : "#c9c9c3"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, opacity: 0.6 }}>
              Sin skills todavía
            </li>
          )}
        </ul>
        <p style={{ ...helper, color: dark ? "rgba(245,245,240,0.55)" : "#6b6b6b", marginTop: 12 }}>Arrastra para ordenar por importancia</p>
      </div>
    );
  };

  const step3 = (
    <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, alignItems: "start" }}>
      {skillColumn("must")}
      {skillColumn("nice")}
    </div>
  );

  const step4 = (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Field label="Descripción" htmlFor="pv-desc">
        <textarea id="pv-desc" className="pv-in" rows={4} value={f.desc} onChange={(e) => set("desc", e.target.value)} placeholder="De qué trata el puesto, en dos o tres frases." />
      </Field>
      <Field label="Responsabilidades" htmlFor="pv-resp">
        <textarea id="pv-resp" className="pv-in" rows={4} value={f.resp} onChange={(e) => set("resp", e.target.value)} placeholder="Ej. Apoyar al equipo de datos en la limpieza y visualización de datasets..." />
        <p style={helper}>Una por línea</p>
      </Field>
      <Field label="Beneficios · uno por línea" htmlFor="pv-benef">
        <textarea id="pv-benef" className="pv-in" rows={4} value={f.benef} onChange={(e) => set("benef", e.target.value)} placeholder="Ej. Apoyo para transporte" />
      </Field>

      <div style={{ background: "#f0ece0", borderRadius: 10, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>Así es la vida aquí</h3>
          <span style={{ background: "#e6f4d6", color: "#3f7a1c", padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
            Prellenado desde tu Perfil de empresa · puedes editarlo para esta vacante
          </span>
        </div>
        <Field label="Cultura de la empresa" htmlFor="pv-vida">
          <textarea id="pv-vida" className="pv-in" rows={4} value={f.vida} onChange={(e) => set("vida", e.target.value)} placeholder="Cómo es un día normal, cómo trabaja el equipo, qué celebran." />
        </Field>
        {pastVacancies.length > 0 && (
        <div ref={reuseRef} style={{ position: "relative", alignSelf: "flex-start" }}>
          <button type="button" className="pv-link-btn" aria-haspopup="menu" aria-expanded={reuseOpen} onClick={() => setReuseOpen((o) => !o)} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: "#103713", cursor: "pointer" }}>
            Reusar descripción de otra vacante →
          </button>
          {reuseOpen && (
            <div role="menu" className="fade" style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20, minWidth: 280, background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,0.12)", padding: 6 }}>
              {pastVacancies.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="menuitem"
                  onClick={() => { set("vida", v.vida); setReuseOpen(false); }}
                  style={{ display: "block", width: "100%", textAlign: "left", border: 0, background: "transparent", borderRadius: 6, padding: "10px 12px", fontFamily: "inherit", cursor: "pointer" }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f0")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#0d0d0d" }}>{v.title}</span>
                  <span style={{ display: "block", marginTop: 2, fontSize: 12, color: "#6b6b6b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 360 }}>{v.vida}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );

  const docBtn = (label: string, on: boolean, locked = false) => (
    <button
      key={label}
      type="button"
      aria-pressed={on}
      disabled={locked}
      onClick={() => patch((p) => ({ docs: p.docs.includes(label) ? p.docs.filter((d) => d !== label) : [...p.docs, label] }))}
      style={{ height: 36, padding: "0 14px", borderRadius: 18, border: `1px solid ${on ? "#103713" : "#d6d6cf"}`, background: on ? "#103713" : "#ffffff", color: on ? "#abeb68" : "#0d0d0d", fontFamily: "inherit", fontSize: 13, fontWeight: on ? 700 : 400, cursor: locked ? "default" : "pointer", transition: "background 150ms, color 150ms" }}
    >
      {locked ? "CV · siempre" : label}
    </button>
  );

  const canAddQ = f.questions.length < MAX_QUESTIONS;
  const step5 = (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      <div style={{ background: "#f0ece0", borderRadius: 10, padding: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" }}>Documentos que pedirás</h3>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6b6b6b" }}>Los estudiantes subirán exactamente estos al postularse.</p>
        <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
          {docBtn("CV", true, true)}
          {DOC_OPTIONS.map((d) => docBtn(d, f.docs.includes(d)))}
        </div>
      </div>

      <div>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 12 }}>
          <span style={{ ...labelStyle, margin: 0 }}>Preguntas para el candidato</span>
          <span style={{ fontSize: 12, color: "#6b6b6b" }}>{f.questions.length} de {MAX_QUESTIONS}</span>
        </div>
        <ol ref={qSort.listRef("q")} style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
          {f.questions.map((q, i) => (
            <li
              key={q.id}
              ref={qSort.itemRef("q", q.id)}
              style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 8, padding: 20, display: "grid", gridTemplateColumns: "16px 1fr auto", gap: 14, alignItems: "start", ...qSort.itemStyle("q", i, false) }}
            >
              <span
                role="button"
                aria-label={`Mover pregunta ${i + 1}`}
                onPointerDown={(e) => qSort.start(e, "q", i)}
                style={{ paddingTop: 14, cursor: "grab", touchAction: "none", color: "#a3a39d", display: "flex", justifyContent: "center" }}
              >
                <DotsHandle />
              </span>
              <div style={{ minWidth: 0 }}>
                <input
                  aria-label={`Pregunta ${i + 1}`}
                  className="pv-in"
                  value={q.text}
                  onChange={(e) => updateQ(q.id, (x) => ({ ...x, text: e.target.value }))}
                  placeholder="Ej. ¿Qué proyecto académico te ha retado más?"
                />
                <div style={{ marginTop: 10, position: "relative", display: "inline-block" }}>
                  <select
                    aria-label="Tipo de respuesta"
                    className="pv-qtype"
                    value={q.type}
                    onChange={(e) => {
                      const type = e.target.value as QType;
                      updateQ(q.id, (x) => ({ ...x, type, opts: type === "Opción múltiple" && x.opts.length === 0 ? ["", ""] : x.opts }));
                    }}
                  >
                    {(["Texto libre", "Sí / No", "Opción múltiple"] as QType[]).map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <span aria-hidden style={{ position: "absolute", right: 2, top: 4, fontSize: 12, color: "#6b6b6b", pointerEvents: "none" }}>▾</span>
                </div>
                {q.type === "Opción múltiple" && (
                  <div className="fade" style={{ marginTop: 14, borderLeft: "2px solid #e8e8e3", paddingLeft: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                    {q.opts.map((o, oi) => (
                      <div key={oi} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ flex: "none" }}>
                          <circle cx="7" cy="7" r="6" fill="none" stroke="#c9c9c3" strokeWidth="1.5" />
                        </svg>
                        <input
                          aria-label={`Opción ${oi + 1}`}
                          className="pv-in"
                          style={{ height: 38 }}
                          value={o}
                          onChange={(e) => updateQ(q.id, (x) => ({ ...x, opts: x.opts.map((v, vi) => (vi === oi ? e.target.value : v)) }))}
                          placeholder={`Opción ${oi + 1}`}
                        />
                        <button type="button" aria-label={`Quitar opción ${oi + 1}`} onClick={() => updateQ(q.id, (x) => ({ ...x, opts: x.opts.filter((_, vi) => vi !== oi) }))} style={{ ...xBtn, color: "#6b6b6b" }}>
                          ×
                        </button>
                      </div>
                    ))}
                    <button type="button" onClick={() => updateQ(q.id, (x) => ({ ...x, opts: [...x.opts, ""] }))} style={{ alignSelf: "flex-start", border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: "#103713", cursor: "pointer" }}>
                      + Agregar opción
                    </button>
                  </div>
                )}
              </div>
              <button type="button" aria-label={`Eliminar pregunta ${i + 1}`} onClick={() => patch((p) => ({ questions: p.questions.filter((x) => x.id !== q.id) }))} style={{ ...xBtn, color: "#6b6b6b", fontSize: 18, marginTop: 10 }}>
                ×
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={!canAddQ}
          onClick={() => patch((p) => ({ questions: [...p.questions, { id: uid(), text: "", type: "Texto libre", opts: [] }] }))}
          style={{ marginTop: 12, width: "100%", height: 48, border: "1px dashed #c9c9c3", borderRadius: 8, background: "transparent", fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: canAddQ ? "#0d0d0d" : "#a3a39d", cursor: canAddQ ? "pointer" : "not-allowed" }}
        >
          + Agregar pregunta
        </button>
        <p style={{ margin: "14px 0 0", fontSize: 12, fontWeight: 400, color: "#6b6b6b", lineHeight: 1.5 }}>
          Las respuestas son visibles para todos los reclutadores de tu empresa. Si no agregas preguntas, los candidatos solo enviarán su perfil y documentos.
        </p>
      </div>
    </div>
  );

  const panels: Record<Step, ReactNode> = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

  return (
    <main
      className="page-sheet m-stack m-pad"
      style={{
        minHeight: "100vh",
        background: "#f5f5f0",
        color: "#0d0d0d",
        borderRadius: "24px 24px 0 0",
        boxShadow: "0 -12px 40px rgba(0,0,0,0.28)",
        padding: "40px 40px 56px",
        boxSizing: "border-box",
        display: "grid",
        gridTemplateColumns: "minmax(0, 60fr) minmax(0, 40fr)",
        gap: 56,
        alignItems: "start",
      }}
    >
      <style>{CSS}</style>

      {/* Left — form */}
      <div style={{ minWidth: 0 }}>
        {isDraft && (
          <div style={{ marginBottom: 28 }}>
            <Link
              href={DRAFTS_LIST}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                goBack(router, DRAFTS_LIST);
              }}
              className="pv-link-btn"
              style={{ fontSize: 13, color: "#6b6b6b", textDecoration: "none" }}
            >
              ← Mis vacantes
            </Link>
            <p style={{ margin: "10px 0 0", fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "#6b6b6b" }}>
              Borrador · Paso {f.step} de 5
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1 }}>{f.title.trim() || "Sin título"}</p>
          </div>
        )}
        {isEdit && (
          <div style={{ marginBottom: 28 }}>
            <Link href={`/recruiter/vacancies/${vacancyId}`} onClick={onReturnClick} className="pv-link-btn" style={{ fontSize: 13, color: "#6b6b6b", textDecoration: "none" }}>
              ← Volver a la vacante
            </Link>
            <p style={{ margin: "10px 0 0", fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "#6b6b6b" }}>Editando vacante</p>
            <p style={{ margin: "4px 0 0", fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1 }}>{f.title.trim() || "Sin título"}</p>
          </div>
        )}
        <ol aria-label="Pasos" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
          {STEPS.map((label, i) => {
            const n = (i + 1) as Step;
            const current = n === f.step;
            const locked = n > maxStep;
            const done = isEdit ? !current : isDraft ? n < maxStep && !current : n < f.step;
            const frontier = isDraft && n === maxStep && !current; // reached but not completed yet
            return (
              <li key={label} style={{ position: "relative" }} aria-current={current ? "step" : undefined}>
                {i < STEPS.length - 1 && (
                  <span aria-hidden style={{ position: "absolute", left: 32, right: 0, top: 15, height: 1, background: (isDraft ? n < maxStep : done) ? "#0d0d0d" : "#d4d4cd" }} />
                )}
                <button
                  type="button"
                  onClick={() => goTo(n)}
                  disabled={locked}
                  title={locked ? "Completa los pasos anteriores para continuar" : undefined}
                  style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", cursor: locked ? "not-allowed" : "pointer", textAlign: "left", display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <span style={{ position: "relative", width: 32, height: 32, boxSizing: "border-box", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, background: done ? "#0d0d0d" : current ? "#abeb68" : "transparent", color: done ? "#f5f5f0" : current ? "#0d0d0d" : frontier ? "#0d0d0d" : "#a3a39d", border: done || current ? "none" : `1px solid ${frontier ? "#0d0d0d" : "#d4d4cd"}`, transition: "background 200ms, color 200ms" }}>
                    {done ? "✓" : locked ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-label="Bloqueado" role="img">
                        <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
                      </svg>
                    ) : n}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: current ? 600 : 400, color: current || done || frontier ? "#0d0d0d" : "#8a8a84" }}>{label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div key={f.step} className="fade">
          <h1 style={{ margin: "40px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.035em" }}>{copy.title}</h1>
          <p style={{ margin: "6px 0 28px", fontSize: 14, fontWeight: 400, color: "#6b6b6b" }}>{copy.desc}</p>
          {panels[f.step]}
        </div>

        {/* Bottom navigation */}
        <div style={{ marginTop: 40, paddingTop: 24, borderTop: "1px solid #e8e8e3", display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center" }}>
          <div>
            {f.step > 1 && (
              <button type="button" className="pv-link-btn" onClick={() => goTo((f.step - 1) as Step)} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, color: "#0d0d0d", cursor: "pointer" }}>
                ← Anterior
              </button>
            )}
          </div>
          {isEdit ? (
            <Link href={`/recruiter/vacancies/${vacancyId}`} onClick={onReturnClick} className="pv-link-btn" style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b", textDecoration: "none" }}>
              Descartar cambios
            </Link>
          ) : isDraft ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 12, fontSize: 13, color: "#6b6b6b" }}>
              <span aria-live="polite">{draftSaved ? "Guardado ✓" : "Guardando…"}</span>
              <span aria-hidden style={{ color: "#c9c9c3" }}>·</span>
              <button type="button" className="pv-link-btn" onClick={saveAndExit} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 13, color: "#0d0d0d", cursor: "pointer" }}>
                Guardar y salir
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setDraftSaved(true)} disabled={draftSaved} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 13, fontWeight: 400, color: "#6b6b6b", cursor: draftSaved ? "default" : "pointer" }}>
              {draftSaved ? "Borrador guardado ✓" : "Guardar borrador"}
            </button>
          )}
          {publishError && (
            <p role="alert" style={{ margin: "0 0 12px", padding: "10px 12px", borderRadius: 10, background: "#fff4e5", fontSize: 13, lineHeight: 1.45, color: "#8a5a00", textAlign: "right" }}>
              {publishError}
            </p>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10 }}>
            {isEdit && f.step < 5 && (
              <button type="button" className="pv-link-btn" onClick={advance} style={{ border: 0, background: "transparent", padding: "0 6px", fontFamily: "inherit", fontSize: 14, color: "#0d0d0d", cursor: "pointer" }}>
                Siguiente →
              </button>
            )}
            {isEdit ? (
              <button type="button" onClick={saveEdits} disabled={saving} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 24, background: "#0d0d0d", color: "#abeb68", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: saving ? "default" : "pointer" }}>
                {saving ? "Guardando…" : "Guardar cambios"}
              </button>
            ) : f.step < 5 ? (
              <button type="button" onClick={advance} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 0, background: "#0d0d0d", color: "#f5f5f0", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
                Siguiente →
              </button>
            ) : (
              <button type="button" onClick={publish} disabled={publishing} style={{ height: 48, padding: "0 24px", border: 0, borderRadius: 24, background: "#0d0d0d", color: "#abeb68", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: publishing ? "default" : "pointer" }}>
                {publishing ? "Publicando…" : "Publicar vacante"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right — live phone preview */}
      <aside aria-label="Vista previa en la app de estudiantes" style={{ position: "sticky", top: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <PhonePreview f={f} />
        <p style={{ margin: 0, fontSize: 12, color: "#6b6b6b" }}>Así lo verán los estudiantes en Scout</p>
      </aside>
    </main>
  );
}
