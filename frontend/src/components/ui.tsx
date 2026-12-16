"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

/**
 * Piezas compartidas de las pantallas del reclutador (tema claro del sheet blanco).
 * Colores y tipografía de CLAUDE.md. En teléfono (≤ 760 px) usan las clases m-* de globals.css.
 */

export const C = {
  forest: "#103713",
  lime: "#abeb68",
  off: "#f5f5f0",
  ink: "#0d0d0d",
  muted: "#6b6b6b",
  border: "#e8e8e3",
  dark: "#3f7a1c",
  amber: "#f0a500",
  red: "#b42318",
};

export const label: CSSProperties = { fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: C.muted, margin: 0 };

/** Pantalla con título en la zona verde y el sheet blanco debajo. */
export function Page({ title, eyebrow, actions, children, below }: { title: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; children: ReactNode; below?: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "32px 40px 64px", boxSizing: "border-box", minWidth: 0 }}>
        <div className="m-wrap" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 24 }}>
          <div style={{ minWidth: 0 }}>
            {eyebrow && <p style={{ ...label, marginBottom: 8 }}>{eyebrow}</p>}
            <h1 style={{ margin: 0, fontSize: "clamp(30px, 5vw, 40px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.02, overflowWrap: "anywhere" }}>{title}</h1>
          </div>
          {actions && <div className="m-wrap" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{actions}</div>}
        </div>
        {below}
        {children}
      </div>
    </div>
  );
}

type BtnKind = "primary" | "secondary" | "dark" | "danger" | "ghost";
// Botones del diseño original: negro para la acción principal en el sheet, lima para las de marca
const BTN: Record<BtnKind, CSSProperties> = {
  primary: { background: C.lime, color: C.ink, border: "1.5px solid transparent" },
  dark: { background: C.ink, color: C.off, border: "1.5px solid transparent" },
  secondary: { background: "#fff", color: C.ink, border: "1.5px solid #d4d4cd" },
  danger: { background: "#fff", color: "#c0392b", border: "1.5px solid #f3c7c1" },
  ghost: { background: "transparent", color: C.dark, border: "1.5px solid transparent" },
};

export function Btn({ kind = "secondary", children, small, style, ...rest }: { kind?: BtnKind; small?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="ui-btn"
      {...rest}
      style={{ height: small ? 36 : 44, padding: small ? "0 14px" : "0 20px", borderRadius: 12, fontSize: small ? 13 : 14, fontWeight: 700, cursor: rest.disabled ? "not-allowed" : "pointer", opacity: rest.disabled ? 0.55 : 1, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, ...BTN[kind], ...style }}
    >
      {children}
    </button>
  );
}

export function BtnLink({ kind = "secondary", href, children, small }: { kind?: BtnKind; href: string; children: ReactNode; small?: boolean }) {
  return (
    <Link href={href} className="ui-btn" style={{ height: small ? 36 : 44, padding: small ? "0 14px" : "0 20px", borderRadius: 12, fontSize: small ? 13 : 14, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center", ...BTN[kind] }}>
      {children}
    </Link>
  );
}

export function Card({ children, style, dark }: { children: ReactNode; style?: CSSProperties; dark?: boolean }) {
  return <section style={{ background: dark ? C.forest : "#fff", color: dark ? C.off : C.ink, border: dark ? "none" : `1px solid ${C.border}`, borderRadius: 16, padding: 20, minWidth: 0, ...style }}>{children}</section>;
}

export function H2({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.03em", ...style }}>{children}</h2>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "dark" | "bad" }) {
  const t = {
    neutral: { background: "#ecece6", color: C.ink },
    ok: { background: "#e5f6d3", color: "#2b5a12" },
    warn: { background: "#fdf0d2", color: "#7a5300" },
    dark: { background: C.forest, color: C.lime },
    bad: { background: "#fde3df", color: C.red },
  }[tone];
  return <span style={{ display: "inline-flex", alignItems: "center", height: 24, padding: "0 10px", borderRadius: 12, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", ...t }}>{children}</span>;
}

/** Aviso a lo ancho: info, éxito, advertencia o error. */
export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "ok" | "warn" | "error"; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const t = {
    info: { background: "#eef3ea", border: "#cfe0c4", color: C.ink },
    ok: { background: "#e9f7dc", border: "#bfe39a", color: "#20430d" },
    warn: { background: "#fff4d9", border: "#f0d18a", color: "#4d3500" },
    error: { background: "#fdecea", border: "#f3c7c1", color: "#7a1a10" },
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className="m-wrap" style={{ display: "flex", alignItems: "center", gap: 14, justifyContent: "space-between", padding: "14px 18px", borderRadius: 14, border: `1px solid ${t.border}`, background: t.background, color: t.color, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ minWidth: 0 }}>
        {title && <p style={{ margin: 0, fontWeight: 700 }}>{title}</p>}
        {children && <div style={{ margin: title ? "2px 0 0" : 0 }}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Loading({ text = "Cargando…" }: { text?: string }) {
  return (
    <p role="status" style={{ margin: "32px 0", textAlign: "center", fontSize: 14, color: C.muted }}>
      {text}
    </p>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <Notice tone="error" title="No pudimos cargar esto" action={onRetry && <Btn small onClick={onRetry}>Reintentar</Btn>}>{message}</Notice>;
}

// ─── Formularios (tema claro) ────────────────────────────────────────────────
export const inputStyle: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  height: 44,
  padding: "0 12px",
  border: `1.5px solid ${C.border}`,
  borderRadius: 10,
  background: "#fff",
  color: C.ink,
  fontSize: 14,
  outline: "none",
};

export function Field({ label: text, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <label htmlFor={htmlFor} style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 600, color: C.ink }}>
        {text}
      </label>
      <div className={error ? "ui-invalid" : undefined}>{children}</div>
      {error ? (
        <p role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: C.red }}>{error}</p>
      ) : hint ? (
        <p style={{ margin: "6px 0 0", fontSize: 12, lineHeight: 1.45, color: C.muted }}>{hint}</p>
      ) : null}
    </div>
  );
}

// ─── Ventana ─────────────────────────────────────────────────────────────────
/**
 * Ventana del diseño original: tarjeta blanca que aparece con un pequeño salto sobre un fondo oscuro.
 * `warning`: la insignia de advertencia arriba (pasos que no se deshacen, como rechazar).
 */
export function Modal({ title, onClose, children, footer, width = 520, warning }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; warning?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="ui-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(13,13,13,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} className="ui-card" style={{ width: "100%", maxWidth: width, maxHeight: "calc(100vh - 32px)", overflowY: "auto", background: "#fff", color: C.ink, borderRadius: 24, boxShadow: "0 24px 64px rgba(0,0,0,0.3)", outline: "none", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "28px 28px 6px" }}>
          <div style={{ minWidth: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {warning && <img src="/images/warning-badge.png" alt="" width={56} height={56} style={{ display: "block", width: 56, height: 56, marginBottom: 14 }} />}
            <h2 id={id} style={{ margin: 0, fontSize: warning ? 26 : 22, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.15 }}>{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="ui-x" style={{ width: 36, height: 36, flex: "none", border: 0, borderRadius: "50%", background: "#f1f1ec", color: C.ink, fontSize: 18, lineHeight: 1, cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: "10px 28px 20px", display: "flex", flexDirection: "column", gap: 14 }}>{children}</div>
        {footer && <div className="m-wrap" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, padding: "4px 28px 24px" }}>{footer}</div>}
      </div>
    </div>
  );
}

// ─── Listas desplegables con buscador (D10) ─────────────────────────────────
export type Opcion = { id: number; nombre: string; detalle?: string };

type CatalogItem = { id: number; nombre: string; siglas?: string | null; estado?: string; aprobada?: boolean };

/** Busca en un catálogo del backend (`/catalogos/{catalogo}?buscar=`). Nunca adivina: la persona elige. */
async function buscarEn(catalogo: string, texto: string, extra = ""): Promise<Opcion[]> {
  const res = await api<CatalogItem[] | { elementos: CatalogItem[] }>(`/catalogos/${catalogo}?buscar=${encodeURIComponent(texto.trim())}&limite=20${extra}`);
  const items = Array.isArray(res) ? res.filter((i) => !texto.trim() || i.nombre.toLowerCase().includes(texto.trim().toLowerCase())) : res.elementos;
  return items.map((i) => ({
    id: i.id,
    nombre: i.nombre,
    detalle: i.siglas ? i.siglas : i.estado && i.estado !== i.nombre ? i.estado : i.aprobada === false ? "propuesta, en revisión" : undefined,
  }));
}

/**
 * Lista desplegable con buscador. `multiple`: chips; si no, un solo valor.
 * `onCreate`: ofrece «Agregar “…”» cuando no hay coincidencia exacta (sólo donde el backend lo permite).
 * `createTipos`: una opción de «Agregar» por tipo (p. ej. técnica / blanda); el tipo llega a `onCreate`.
 * `keepOpen`: para agregar varios seguidos (un solo valor que se va pasando a `onChange`): no cierra la lista al elegir.
 */
export function CatalogPicker({
  id,
  catalogo,
  extra = "",
  value,
  onChange,
  multiple,
  max,
  placeholder = "Escribe para buscar",
  onCreate,
  createTipos,
  keepOpen,
  excluir,
  invalid,
  disabled,
  dark,
}: {
  id: string;
  catalogo: string;
  extra?: string;
  value: Opcion[];
  onChange: (v: Opcion[]) => void;
  multiple?: boolean;
  max?: number;
  placeholder?: string;
  onCreate?: (nombre: string, tipo?: string) => Promise<Opcion>;
  createTipos?: [string, string][];
  keepOpen?: boolean;
  /** Ids que no se ofrecen (ya elegidos en otro lado) */
  excluir?: number[];
  invalid?: boolean;
  disabled?: boolean;
  /** Para los formularios de fondo verde (registro) */
  dark?: boolean;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Opcion[]>([]);
  const [buscadoPara, setBuscadoPara] = useState<string | null>(null);   // el texto de los resultados que hay
  const pickRef = useRef<(o: Opcion) => void>(() => {});
  const ocultos = useRef<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Enter mientras todavía busca: se elige la coincidencia exacta en cuanto llegan los resultados
  const enterPending = useRef(false);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = `${id}-lista`;
  const full = !!max && value.length >= max;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const t = setTimeout(() => {
      setBusy(true);
      buscarEn(catalogo, text, extra)
        .then((r) => {
          if (!alive) return;
          setItems(r);
          setBuscadoPara(text);
          if (enterPending.current) {
            enterPending.current = false;
            const igual = r.find((o) => o.nombre.toLowerCase() === text.trim().toLowerCase() && !ocultos.current.includes(o.id));
            if (igual) pickRef.current(igual);
          }
        })
        .catch(() => {
          if (!alive) return;
          setItems([]);
          setBuscadoPara(text);
          enterPending.current = false;
        })
        .finally(() => alive && setBusy(false));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [text, open, catalogo, extra]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const pick = (o: Opcion) => {
    setMsg(null);
    if (multiple) {
      if (value.some((v) => v.id === o.id)) return;
      if (full) {
        setMsg(`Puedes elegir hasta ${max}. Quita uno para agregar otro.`);
        return;
      }
      onChange([...value, o]);
      setText("");
    } else {
      onChange([o]);
      setText("");
      if (!keepOpen) setOpen(false);
    }
  };

  const buscando = open && buscadoPara !== text;
  const exact = items.some((i) => i.nombre.toLowerCase() === text.trim().toLowerCase());
  const create = async (tipo?: string) => {
    if (!onCreate || !text.trim()) return;
    if (multiple && full) {
      setMsg(`Puedes elegir hasta ${max}. Quita uno para agregar otro.`);
      return;
    }
    setBusy(true);
    try {
      pick(await onCreate(text.trim(), tipo));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "No pudimos agregarlo.");
    } finally {
      setBusy(false);
    }
  };

  const shown = items.filter((i) => !value.some((v) => v.id === i.id) && !excluir?.includes(i.id));
  useEffect(() => {
    pickRef.current = pick;
    ocultos.current = [...value.map((v) => v.id), ...(excluir ?? [])];
  });
  return (
    <div ref={wrap} style={{ position: "relative" }}>
      {multiple && value.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
          {value.map((v) => (
            <span key={v.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 6px 0 12px", borderRadius: 15, background: dark ? C.lime : C.forest, color: dark ? C.ink : C.off, fontSize: 13 }}>
              {v.nombre}
              <button type="button" disabled={disabled} aria-label={`Quitar ${v.nombre}`} onClick={() => onChange(value.filter((x) => x.id !== v.id))} style={{ width: 22, height: 22, border: 0, borderRadius: "50%", background: dark ? "rgba(13,13,13,0.12)" : "rgba(245,245,240,0.18)", color: dark ? C.ink : C.off, fontSize: 14, lineHeight: 1 }}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid || undefined}
        disabled={disabled}
        autoComplete="off"
        value={!multiple && !open && value[0] ? value[0].nombre : text}
        placeholder={full ? `Ya elegiste ${max}` : !multiple && value[0] ? value[0].nombre : placeholder}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          enterPending.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const igual = shown.find((o) => o.nombre.toLowerCase() === text.trim().toLowerCase());
            if (busy || buscando) enterPending.current = true;
            else if (igual) pick(igual);
            else if (onCreate && !createTipos && text.trim() && !exact) create();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        style={dark ? { ...inputStyle, height: 48, background: "#1a4a1e", color: C.off, borderColor: invalid ? "#ff9b85" : "transparent" } : { ...inputStyle, borderColor: invalid ? C.red : C.border }}
      />
      {!multiple && value[0] && !open && (
        <button type="button" disabled={disabled} onClick={() => onChange([])} aria-label="Quitar" style={{ position: "absolute", right: 8, top: dark ? 9 : 7, width: 30, height: 30, border: 0, borderRadius: "50%", background: "#ecece6" }}>
          ×
        </button>
      )}
      {msg && <p role="alert" style={{ margin: "6px 0 0", fontSize: 12, color: dark ? "#ff9b85" : C.red }}>{msg}</p>}
      {open && (
        <ul id={listId} role="listbox" style={{ position: "absolute", zIndex: 50, left: 0, right: 0, top: "calc(100% + 4px)", maxHeight: 260, overflowY: "auto", margin: 0, padding: 6, listStyle: "none", background: "#fff", border: `1px solid ${C.border}`, borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,0.12)" }}>
          {busy && <li style={{ padding: "8px 10px", fontSize: 13, color: C.muted }}>Buscando…</li>}
          {!busy && shown.length === 0 && (
            <li style={{ padding: "8px 10px", fontSize: 13, color: C.muted }}>{text.trim() ? `No encontramos «${text.trim()}».` : "Escribe para buscar."}</li>
          )}
          {shown.map((o) => (
            <li key={o.id} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)} className="ui-opt" style={{ width: "100%", textAlign: "left", padding: "8px 10px", border: 0, borderRadius: 8, background: "transparent", fontSize: 14, color: C.ink }}>
                {o.nombre}
                {o.detalle && <span style={{ marginLeft: 8, fontSize: 12, color: C.muted }}>{o.detalle}</span>}
              </button>
            </li>
          ))}
          {onCreate && text.trim() && !exact && !busy &&
            (createTipos ?? [["", ""]]).map(([tipo, etiqueta]) => (
              <li key={tipo || "uno"}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => create(tipo || undefined)} className="ui-opt" style={{ width: "100%", textAlign: "left", padding: "8px 10px", border: 0, borderRadius: 8, background: "transparent", fontSize: 14, fontWeight: 700, color: C.dark }}>
                  Agregar «{text.trim()}»{etiqueta ? <span style={{ fontWeight: 400 }}> · {etiqueta}</span> : " (queda en revisión de Scout)"}
                </button>
              </li>
            ))}
          {onCreate && createTipos && text.trim() && !exact && !busy && (
            <li style={{ padding: "4px 10px 6px", fontSize: 11, color: C.muted }}>Las nuevas las revisa Scout; mientras, sólo las ve tu empresa.</li>
          )}
        </ul>
      )}
    </div>
  );
}

export const UI_CSS = `
@keyframes uiFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes uiPop { from { opacity: 0; transform: translateY(12px) scale(.97) } to { opacity: 1; transform: none } }
.ui-scrim { animation: uiFade .2s ease both; }
.ui-card { animation: uiPop .3s cubic-bezier(.16,1,.3,1) both; }
.ui-x:hover { background: #e8e8e3 !important; }
@media (prefers-reduced-motion: reduce) { .ui-scrim, .ui-card { animation: none; } }
.ui-btn { transition: filter .15s, background .15s; font-family: inherit; }
.ui-btn:hover:not(:disabled) { filter: brightness(0.96); }
.ui-btn:focus-visible, .ui-opt:focus-visible { outline: 2px solid ${C.forest}; outline-offset: 2px; }
.ui-opt:hover { background: #f1f1ec !important; }
.ui-invalid input, .ui-invalid textarea, .ui-invalid select { border-color: ${C.red} !important; }
input.ui-in:focus, textarea.ui-in:focus, select.ui-in:focus, input[role=combobox]:focus { border-color: ${C.forest} !important; }
`;
