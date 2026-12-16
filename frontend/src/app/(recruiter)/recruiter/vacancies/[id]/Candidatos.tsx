"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, apiAll, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { iniciales } from "@/lib/format";
import type { EstadoPostulacion, EstudianteTarjeta, Page, Panel, PostulacionEnLista, Vacante } from "@/lib/types";
import { C, ErrorBox, Notice } from "@/components/ui";
import { TableroEsqueleto } from "@/components/Skeleton";
import EmptyState from "@/components/EmptyState";
import { bandaDe, G2, SIN_LLAMADA, Tablero } from "@/components/Tablero";
import CandidatoPanel from "@/components/CandidatoPanel";
import { PasoModal, type Paso, type Quien } from "@/components/Pasos";

/**
 * Tablero de candidatos (D15): columnas = estados del backend, títulos = `etiqueta_reclutador`.
 * Mover una tarjeta abre la ventana del paso (invitar, entrevista, oferta, rechazar) y llama a su llamada;
 * si el backend no lo permite, se ve su mensaje. Los sugeridos van en su propia lista.
 */

/** Qué llamada hace cada columna destino. Las que no tienen llamada las mueve el estudiante (el tablero avisa). */
const PASO_DE: Partial<Record<EstadoPostulacion, Paso>> = { invitado: "invitar", entrevista: "entrevista", oferta: "oferta", rechazado: "rechazar" };

type Compat = "todas" | "alta" | "media" | "baja";


export default function Candidatos({ vacante, onChanged }: { vacante: Vacante; onChanged: () => void }) {
  const s = useReady();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  // Todas las postulaciones (sin filtrar): los filtros y sus pestañas se calculan aquí
  const [todos, setTodos] = useState<PostulacionEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compat, setCompat] = useState<Compat>("todas");
  const [soloSuper, setSoloSuper] = useState(false);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [mover, setMover] = useState<{ paso: Paso; quien: Quien } | null>(null);
  const [aviso, setAviso] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);

  const load = useCallback(() => {
    setError(null);
    // El tablero agrupa por match y ordena dentro de cada sección (super like, match, fecha): no hay «Ordenar por».
    // Se trae todo y se filtra aquí, para saber qué pestañas de compatibilidad tienen a alguien.
    apiAll<PostulacionEnLista>(`/reclutador/vacantes/${vacante.id}/postulaciones?orden=match`).then(setTodos).catch((e) => setError(errorMessage(e)));
  }, [vacante.id]);
  useEffect(load, [load]);

  // Enlaces desde el Panel o las notificaciones: ?candidate={postulación}
  useEffect(() => {
    const c = sp.get("candidate");
    if (!c || !/^\d+$/.test(c)) return;
    setAbierta(Number(c));
    const q = new URLSearchParams(sp.toString());
    q.delete("candidate");
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [sp, pathname, router]);

  const cambiado = () => {
    load();
    onChanged();
  };

  const soltar = (p: PostulacionEnLista, destino: EstadoPostulacion) => {
    if (p.estado === destino) return;
    const paso = PASO_DE[destino];
    if (!paso) {
      setAviso({ tone: "info", text: SIN_LLAMADA[destino] ?? `No se puede mover a ${G2[destino]}.` });
      return;
    }
    setAviso(null);
    setMover({ paso, quien: { postulacionId: p.id, estudianteId: p.estudiante.id, nombre: p.estudiante.nombre_completo, vacanteId: vacante.id } });
  };

  if (!s) return null;
  const conSuper = todos?.filter((p) => !soloSuper || p.es_super_like) ?? null;
  // Una pestaña de compatibilidad sólo si hay alguien en esa banda (con el filtro de super likes puesto)
  const hay = (k: Compat) => k === "todas" || !!conSuper?.some((p) => bandaDe(p) === k);
  const compatVista: Compat = hay(compat) ? compat : "todas";
  const items = conSuper?.filter((p) => compatVista === "todas" || bandaDe(p) === compatVista) ?? null;
  const filtrando = compatVista !== "todas" || soloSuper;
  // Para ← / → en la hoja de quien ya aplicó: los que aplicaron, en el orden del tablero
  const ORDEN: EstadoPostulacion[] = ["aplico", "entrevista", "oferta", "contratado"];
  const aplicados = (items ?? []).filter((p) => ORDEN.includes(p.estado)).sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado)).map((p) => p.id);
  const tab = (on: boolean) => ({ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 13, fontWeight: on ? 700 : 400, color: C.ink, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, textDecorationLine: on ? "underline" : "none", textDecorationThickness: 2, textUnderlineOffset: 7 }) as const;
  const MATCH: { k: Compat; label: string; dot: string | null }[] = [
    { k: "todas", label: "Todas", dot: null },
    { k: "alta", label: "Alta (70–100%)", dot: "#3f7a1c" },
    { k: "media", label: "Media (50–69%)", dot: "#f0a500" },
    { k: "baja", label: "Baja (0–49%)", dot: "#6b6b6b" },
  ];

  return (
    <div>
      <style>{`
        .vd-tab:hover { text-decoration-line: underline; text-decoration-color: #c9c9c3; }
        .vd-tab[aria-pressed="true"]:hover { text-decoration-color: currentColor; }
        .vd-tab:focus-visible { outline: 2px solid #103713; outline-offset: 4px; border-radius: 2px; }
      `}</style>

      <Sugeridos vacante={vacante} verificada={s.empresa.estado_verificacion === "verificada"} onInvitar={(t) => setMover({ paso: "invitar", quien: { estudianteId: t.id, nombre: t.nombre_completo, vacanteId: vacante.id } })} recargar={items} />

      {/* Filtros: compatibilidad y super likes (el backend filtra) */}
      <div style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div aria-label="Filtrar por compatibilidad" style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          {MATCH.filter((t) => hay(t.k)).map((t) => (
            <button key={t.k} type="button" aria-pressed={compatVista === t.k} className="vd-tab" onClick={() => setCompat(t.k)} style={tab(compatVista === t.k)}>
              {t.dot && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: t.dot }} />}
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
          <button type="button" aria-pressed={soloSuper} className="vd-tab" onClick={() => setSoloSuper((x) => !x)} style={tab(soloSuper)}>
            <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: C.forest, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="#abeb68"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" /></svg>
            </span>
            Sólo super likes
          </button>
        </div>
      </div>

      {aviso && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone={aviso.tone === "info" ? "warn" : aviso.tone}>{aviso.text}</Notice>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={load} />}
      {!items && !error && <TableroEsqueleto porBanda />}
      {items &&
        (items.length === 0 && !filtrando ? (
          <EmptyState
            title="Todavía no hay candidatos"
            body={vacante.estado === "borrador" ? "Cuando publiques la vacante, aquí aparecerán los estudiantes que muestren interés." : "Scout ya está mostrando esta vacante a estudiantes con match. Cuando alguien muestre interés aparece aquí y te llega una notificación."}
          />
        ) : (
          <Tablero items={items} filtrando={filtrando} agruparPorMatch onOpen={(p) => setAbierta(p.id)} onMover={soltar} />
        ))}

      {abierta !== null && <CandidatoPanel postulacionId={abierta} onClose={() => setAbierta(null)} onChanged={cambiado} lista={aplicados} onNavigate={setAbierta} />}
      {mover && (
        <PasoModal
          paso={mover.paso}
          quien={mover.quien}
          onClose={() => setMover(null)}
          onDone={() => {
            setMover(null);
            setAviso({ tone: "ok", text: mover.paso === "invitar" ? `Invitación mandada a ${mover.quien.nombre}.` : mover.paso === "rechazar" ? `${mover.quien.nombre} quedó fuera del proceso.` : "Listo." });
            cambiado();
          }}
        />
      )}
    </div>
  );
}

/** «Sugeridos por Scout» con el diseño original: bloque verde, tarjetas oscuras y el cupo del mes. */
function Sugeridos({ vacante, verificada, onInvitar, recargar }: { vacante: Vacante; verificada: boolean; onInvitar: (t: EstudianteTarjeta) => void; recargar: unknown }) {
  const [xs, setXs] = useState<EstudianteTarjeta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cupo, setCupo] = useState<Panel["invitaciones"] | null>(null);
  useEffect(() => {
    if (!verificada || vacante.estado !== "activa") return;
    api<Page<EstudianteTarjeta>>(`/reclutador/vacantes/${vacante.id}/sugeridos?limite=12`).then((p) => setXs(p.elementos)).catch((e) => setError(errorMessage(e)));
    api<Panel>("/reclutador/panel").then((p) => setCupo(p.invitaciones)).catch(() => null);
  }, [vacante.id, vacante.estado, verificada, recargar]);
  if (vacante.estado !== "activa") return null;
  if (!verificada) return <div style={{ marginBottom: 20 }}><Notice tone="warn">Los sugeridos aparecen cuando Scout verifique tu empresa.</Notice></div>;
  if (error) return <div style={{ marginBottom: 20 }}><ErrorBox message={error} /></div>;
  if (!xs || xs.length === 0) return null;
  const lleno = !!cupo && cupo.usadas >= cupo.cupo;
  return (
    <section aria-labelledby="sug-t" style={{ marginBottom: 28, padding: "20px 22px", borderRadius: 25, background: C.forest, color: C.off }}>
      <div className="m-wrap" style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h2 id="sug-t" style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>Sugeridos por Scout</h2>
          <p style={{ margin: "4px 0 0", fontSize: 14, color: "#b8c7b9" }}>Estudiantes con 70 % de match o más que todavía no están en el proceso. Invítalos directo.</p>
        </div>
        {cupo && (
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.lime }}>Usaste {cupo.usadas} de {cupo.cupo} este mes</span>
            <div aria-hidden style={{ marginTop: 6, display: "flex", gap: 3, justifyContent: "flex-end" }}>
              {Array.from({ length: cupo.cupo }, (_, i) => (
                <span key={i} style={{ width: 14, height: 6, borderRadius: 3, background: i < cupo.usadas ? C.lime : "rgba(245,245,240,0.15)" }} />
              ))}
            </div>
          </div>
        )}
      </div>
      <ul className="m-stack" style={{ margin: "16px 0 0", padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
        {xs.map((t) => (
          <li key={t.id} className="kc kc-dark" style={{ background: "#1a4a1e", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <Link href={`/recruiter/candidates/${t.id}?vacante=${vacante.id}`} style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit" }}>
              <span aria-hidden style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 18, background: C.lime, color: C.forest, fontWeight: 800, fontSize: 14, display: "grid", placeItems: "center" }}>{iniciales(t.nombre_completo)}</span>
              <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 15, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: C.off }}>{t.nombre_completo}</span>
                <span style={{ fontSize: 12, color: "#b8c7b9", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{[t.universidad?.siglas || t.universidad?.nombre, t.carrera?.nombre, t.semestre ? `${t.semestre}.º sem.` : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span style={{ marginLeft: "auto", fontSize: 18, fontWeight: 800, color: C.lime, flexShrink: 0 }}>{t.porcentaje_match}%</span>
            </Link>
            <button
              type="button"
              disabled={lleno}
              onClick={() => onInvitar(t)}
              style={{ height: 38, border: 0, borderRadius: 25, background: lleno ? "rgba(245,245,240,0.12)" : C.lime, color: lleno ? "rgba(245,245,240,0.5)" : C.ink, fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: lleno ? "not-allowed" : "pointer" }}
            >
              {lleno ? "Sin invitaciones este mes" : "Invitar a aplicar"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
