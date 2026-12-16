"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { ESTADO_VACANTE, fecha, lugarYTipo } from "@/lib/format";
import type { EstadoVacante, Page as Pagina, VacanteEnLista } from "@/lib/types";
import { C, ErrorBox, Modal, Notice, Btn } from "@/components/ui";
import { VacantesEsqueleto } from "@/components/Skeleton";
import EmptyState from "@/components/EmptyState";
import { VacancyActions } from "@/components/VacancyActions";

type Filtro = "todas" | EstadoVacante;
const FILTROS: { key: Filtro; label: string; empty: string }[] = [
  { key: "todas", label: "Todas", empty: "Todavía no tienes vacantes. Publica la primera para empezar a recibir interesados." },
  { key: "activa", label: "Publicadas", empty: "No tienes vacantes publicadas." },
  { key: "pausada", label: "Pausadas", empty: "No tienes vacantes pausadas." },
  { key: "borrador", label: "Borradores", empty: "No tienes borradores." },
  { key: "cerrada", label: "Cerradas", empty: "No tienes vacantes cerradas." },
];

// Colores de las tarjetas del diseño original (las publicadas van rotando)
const THEMES = [
  { bg: "#103713", fg: "#f5f5f0", dot: "#abeb68", rule: "rgba(245,245,240,0.15)" },
  { bg: "#abeb68", fg: "#0d0d0d", dot: "#103713", rule: "rgba(13,13,13,0.15)" },
  { bg: "#0d0d0d", fg: "#f5f5f0", dot: "#abeb68", rule: "rgba(245,245,240,0.15)" },
  { bg: "#f0ece0", fg: "#0d0d0d", dot: "#3f7a1c", rule: "rgba(13,13,13,0.12)" },
];
const PAUSED = { bg: "#f0ece0", fg: "#0d0d0d", dot: "#f0a500", rule: "rgba(13,13,13,0.12)" };
const DRAFT = { bg: "#e8e8e3", fg: "#666666", dot: "#888888", rule: "rgba(13,13,13,0.12)" };

const CSS = `
.mv-tab:hover { color: #0d0d0d !important; }
.mv-card { transition: transform 150ms ease, box-shadow 150ms ease; }
.mv-card:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.12); }
.mv-link:focus-visible, .mv-tab:focus-visible, .mv-more:focus-visible { outline: 2px solid #103713; outline-offset: 3px; border-radius: 4px; }
@keyframes mvIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.mv-grid { animation: mvIn .3s cubic-bezier(.16,1,.3,1) both; }
@media (prefers-reduced-motion: reduce) { .mv-grid { animation: none; } .mv-card { transition: none; } }
`;

export default function VacanciesPage() {
  return (
    <Suspense fallback={null}>
      <Vacancies />
    </Suspense>
  );
}

function Vacancies() {
  const s = useReady();
  const router = useRouter();
  const params = useSearchParams();
  const filtro = (FILTROS.find((x) => x.key === params.get("estado"))?.key ?? "todas") as Filtro;
  const guardada = params.get("guardada");
  const [items, setItems] = useState<VacanteEnLista[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(guardada ? { tone: "ok", text: "Borrador guardado. Lo encuentras aquí para seguirlo cuando quieras." } : null);
  const [borrar, setBorrar] = useState<VacanteEnLista | null>(null);

  const load = useCallback(
    async (after?: string | null) => {
      setError(null);
      try {
        const q = `/reclutador/vacantes?limite=24${filtro !== "todas" ? `&estado=${filtro}` : ""}${after ? `&despues=${encodeURIComponent(after)}` : ""}`;
        const page = await api<Pagina<VacanteEnLista>>(q);
        setItems((prev) => (after && prev ? [...prev, ...page.elementos] : page.elementos));
        setNext(page.siguiente);
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [filtro],
  );
  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  const onDone = (texto: string, nueva?: VacanteEnLista) => {
    setMsg({ tone: "ok", text: texto });
    if (nueva) router.push(`/recruiter/vacancies/${nueva.id}/edit`);
    else load();
  };

  const confirmarBorrar = async () => {
    if (!borrar) return;
    try {
      await api(`/reclutador/vacantes/${borrar.id}`, { method: "DELETE" });
      setBorrar(null);
      onDone("Borrador borrado.");
    } catch (e) {
      setBorrar(null);
      setMsg({ tone: "error", text: errorMessage(e) });
    }
  };

  if (!s) return null;
  const verificada = s.empresa.estado_verificacion === "verificada";
  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "40px 40px 48px", display: "flex", flexDirection: "column", gap: 28, minWidth: 0 }}>
      <style>{CSS}</style>
      {/* Título, filtros y «Nueva vacante» en una sola fila */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 40, flexWrap: "wrap" }}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Mis vacantes</h1>
          <div role="tablist" aria-label="Filtrar por estado" style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            {FILTROS.map((x) => {
              const on = filtro === x.key;
              return (
                <button
                  key={x.key}
                  role="tab"
                  aria-selected={on}
                  type="button"
                  className="mv-tab"
                  onClick={() => router.replace(x.key === "todas" ? "/recruiter/vacancies" : `/recruiter/vacancies?estado=${x.key}`)}
                  style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, color: on ? C.ink : "rgba(13,13,13,0.5)", cursor: "pointer", textDecorationLine: on ? "underline" : "none", textDecorationThickness: 2, textUnderlineOffset: 8 }}
                >
                  {x.label}
                </button>
              );
            })}
          </div>
        </div>
        <Link href="/recruiter/vacancies/new" style={{ height: 44, padding: "0 20px", borderRadius: 15, color: C.off, fontSize: 14, fontWeight: 600, textDecoration: "none", display: "inline-flex", alignItems: "center", background: C.forest }}>
          + Nueva vacante
        </Link>
      </div>

      {(!verificada || msg) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {!verificada && (
            <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar vacantes">
              Puedes preparar borradores; los publicas en cuanto Scout verifique tu empresa. <Link href="/recruiter/company" style={{ color: C.forest, fontWeight: 600 }}>Ver perfil de empresa</Link>
            </Notice>
          )}
          {msg && (
            <div role="status">
              <Notice tone={msg.tone}>{msg.text}</Notice>
            </div>
          )}
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={() => load()} />}
      {!items && !error && <VacantesEsqueleto />}
      {items?.length === 0 &&
        (filtro === "todas" ? (
          <EmptyState title="Aún no tienes vacantes" body="Publica la primera y Scout empieza a mostrarla a estudiantes que ya encajan con lo que buscas." cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante" }} />
        ) : (
          <div style={{ minHeight: 240, border: "1px dashed #c9c9c3", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center" }}>
            <p style={{ margin: 0, maxWidth: 380, fontSize: 14, lineHeight: 1.5, color: C.muted }}>{FILTROS.find((x) => x.key === filtro)!.empty}</p>
            {filtro !== "cerrada" && <Link href="/recruiter/vacancies/new" style={{ fontSize: 14, fontWeight: 600, color: C.forest }}>+ Nueva vacante</Link>}
          </div>
        ))}
      {items && items.length > 0 && (
        <div key={filtro} className="mv-grid m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
          {items.map((v, i) => (
            <VacancyCard key={v.id} v={v} index={i} onDone={onDone} onError={(t) => setMsg({ tone: "error", text: t })} onBorrar={() => setBorrar(v)} />
          ))}
        </div>
      )}
      {next && (
        <div style={{ textAlign: "center" }}>
          <Btn onClick={() => load(next)}>Ver más</Btn>
        </div>
      )}
      {borrar && (
        <Modal
          title="¿Borrar este borrador?"
          warning
          onClose={() => setBorrar(null)}
          footer={
            <>
              <Btn onClick={() => setBorrar(null)}>Cancelar</Btn>
              <Btn kind="danger" onClick={confirmarBorrar}>Borrar</Btn>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>«{borrar.titulo}» se borra para siempre.</p>
        </Modal>
      )}
    </div>
  );
}

function VacancyCard({ v, index, onDone, onError, onBorrar }: { v: VacanteEnLista; index: number; onDone: (t: string, nueva?: VacanteEnLista) => void; onError: (t: string) => void; onBorrar: () => void }) {
  const t = v.estado === "activa" ? THEMES[index % 4] : v.estado === "pausada" ? PAUSED : DRAFT;
  const href = v.estado === "borrador" ? `/recruiter/vacancies/${v.id}/edit` : `/recruiter/vacancies/${v.id}`;
  const r = v.resumen;
  const lugar = [v.departamento ?? v.area_interes?.nombre, lugarYTipo(v)].filter(Boolean).join(" · ");
  const cuando = v.estado === "borrador" ? `Borrador · creado ${fecha(v.creada_en)}` : v.estado === "cerrada" ? `Cerrada ${fecha(v.cerrada_en)}` : `${v.estado === "activa" ? "Publicada" : "Pausada"} ${fecha(v.publicada_en)}`;
  const conNumeros = v.estado !== "borrador" && r;
  return (
    <article
      data-testid={`vacante-${v.id}`}
      className="mv-card"
      style={{ position: "relative", background: t.bg, color: t.fg, border: v.estado === "borrador" ? "1px dashed #b5b5ad" : "none", borderRadius: 10, padding: 24, minHeight: conNumeros ? 290 : 240, boxSizing: "border-box", display: "flex", flexDirection: "column" }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.65 }}>{cuando}</span>
        <Acciones v={v} fg={t.fg} onDone={onDone} onError={onError} onBorrar={onBorrar} />
      </div>

      <Link href={href} className="mv-link" style={{ color: t.fg, textDecoration: "none" }}>
        <h2 style={{ margin: "18px 0 0", fontSize: 22, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15, overflowWrap: "anywhere" }}>{v.titulo}</h2>
      </Link>
      {lugar && <p style={{ margin: "8px 0 0", fontSize: 12, opacity: 0.75 }}>{lugar}</p>}
      {v.fecha_limite && v.estado !== "cerrada" && <p style={{ margin: "4px 0 0", fontSize: 12, opacity: 0.75 }}>Aplican hasta el {fecha(v.fecha_limite)}</p>}

      <div style={{ flex: 1, minHeight: conNumeros ? 40 : 28 }} />

      {conNumeros ? (
        <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(3, auto)", justifyContent: "start", columnGap: 28 }}>
          {(
            [
              ["Interesados", r.interesados],
              ["Aplicaron", r.aplicaron],
              ["Por revisar", r.por_revisar],
            ] as [string, number][]
          ).map(([l, n]) => (
            <div key={l} style={{ display: "flex", flexDirection: "column-reverse", gap: 6 }}>
              <dd style={{ margin: 0, fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1 }}>{n}</dd>
              <dt style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", opacity: 0.7 }}>{l}</dt>
            </div>
          ))}
        </dl>
      ) : (
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{v.estado === "borrador" ? "Sin publicar · Al seguirlo verás qué le falta para publicarse." : "Ya no recibe interesados."}</p>
      )}

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: `1px solid ${t.rule}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: t.dot, flexShrink: 0 }} />
          {ESTADO_VACANTE[v.estado]}
        </span>
        <Link href={href} className="mv-link" style={{ fontSize: 14, fontWeight: 600, color: t.fg, textDecoration: "none" }}>
          {v.estado === "borrador" ? "Continuar editando →" : "Ver detalles →"}
        </Link>
      </div>
    </article>
  );
}

/** «⋯» en la esquina de la tarjeta: pausar, reanudar, cerrar, duplicar, editar o borrar (las mismas llamadas de siempre) */
function Acciones({ v, fg, onDone, onError, onBorrar }: { v: VacanteEnLista; fg: string; onDone: (t: string, nueva?: VacanteEnLista) => void; onError: (t: string) => void; onBorrar: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative", flex: "none" }}>
      <button
        type="button"
        className="mv-more"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Acciones de ${v.titulo}`}
        onClick={() => setOpen((x) => !x)}
        style={{ width: 32, height: 32, borderRadius: 16, border: 0, background: "transparent", color: fg, fontSize: 18, lineHeight: 1, cursor: "pointer", opacity: 0.8 }}
      >
        ⋯
      </button>
      {open && (
        <div onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)} style={{ position: "absolute", right: 0, top: 36, zIndex: 20, minWidth: 180, padding: 8, borderRadius: 14, background: "#fff", boxShadow: "0 12px 32px rgba(0,0,0,0.18)", border: `1px solid ${C.border}`, display: "flex", flexDirection: "column", gap: 6, color: C.ink }}>
          <VacancyActions
            v={v}
            onDone={(t, nueva) => {
              setOpen(false);
              onDone(t, nueva);
            }}
            onError={(t) => {
              setOpen(false);
              onError(t);
            }}
            onBorrar={() => {
              setOpen(false);
              onBorrar();
            }}
          />
        </div>
      )}
    </div>
  );
}
