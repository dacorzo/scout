"use client";

import { useCallback, useEffect, useState, type DragEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, apiAll, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { hace, iniciales } from "@/lib/format";
import type { EstadoPostulacion, EstudianteTarjeta, Page, PostulacionEnLista, Vacante } from "@/lib/types";
import { Btn, C, ErrorBox, Loading, Notice } from "@/components/ui";
import CandidatoPanel from "@/components/CandidatoPanel";
import { PasoModal, type Paso, type Quien } from "@/components/Pasos";

/**
 * Tablero de candidatos (D15): columnas = estados del backend, títulos = `etiqueta_reclutador`.
 * Mover una tarjeta abre la ventana del paso (invitar, entrevista, oferta, rechazar) y llama a su llamada;
 * si el backend no lo permite, se ve su mensaje. Los sugeridos van en su propia lista.
 */

const COLUMNAS: EstadoPostulacion[] = ["interesado", "invitado", "aplico", "entrevista", "oferta", "contratado"];
const CERRADOS: EstadoPostulacion[] = ["rechazado", "declinado", "retirado"];
// Por si una columna está vacía y no hay tarjeta de donde leer su etiqueta: la misma tabla G2 del backend
const G2: Record<EstadoPostulacion, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró" };
/** Qué llamada hace cada columna destino. Las que no tienen llamada las mueve el estudiante. */
const PASO_DE: Partial<Record<EstadoPostulacion, Paso>> = { invitado: "invitar", entrevista: "entrevista", oferta: "oferta", rechazado: "rechazar" };
const SIN_LLAMADA: Partial<Record<EstadoPostulacion, string>> = {
  interesado: "«Mostró interés» lo pone el estudiante desde la app.",
  aplico: "Pasa a «Aplicó» cuando el estudiante manda su aplicación.",
  contratado: "Pasa a «Contratado» cuando el estudiante acepta la oferta.",
};

type Compat = "todas" | "alta" | "media" | "baja";

const CSS = `
.kb { display: grid; grid-template-columns: repeat(6, minmax(190px, 1fr)); gap: 12px; overflow-x: auto; padding-bottom: 8px; }
.kb-col { background: #ecece6; border-radius: 16px; padding: 10px; min-height: 160px; transition: outline-color .15s; outline: 2px dashed transparent; outline-offset: -2px; }
.kb-col.kb-over { outline-color: #103713; background: #e3eadc; }
.kb-card { position: relative; transition: transform 150ms ease, box-shadow 150ms ease; }
.kb-card:hover { transform: translateY(-1px); box-shadow: 0 8px 18px rgba(0,0,0,0.12); }
@media (max-width: 760px) { .kb { grid-template-columns: repeat(6, 78vw); scroll-snap-type: x mandatory; } .kb-col { scroll-snap-align: start; } }
`;

export default function Candidatos({ vacante, onChanged }: { vacante: Vacante; onChanged: () => void }) {
  const s = useReady();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [items, setItems] = useState<PostulacionEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compat, setCompat] = useState<Compat>("todas");
  const [soloSuper, setSoloSuper] = useState(false);
  const [orden, setOrden] = useState<"match" | "reciente">("match");
  const [abierta, setAbierta] = useState<number | null>(null);
  const [mover, setMover] = useState<{ paso: Paso; quien: Quien } | null>(null);
  const [aviso, setAviso] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);
  const [sobre, setSobre] = useState<EstadoPostulacion | null>(null);
  const [verCerrados, setVerCerrados] = useState(false);

  const load = useCallback(() => {
    setError(null);
    const q = `/reclutador/vacantes/${vacante.id}/postulaciones?orden=${orden}${compat !== "todas" ? `&compatibilidad=${compat}` : ""}${soloSuper ? "&super_like=true" : ""}`;
    apiAll<PostulacionEnLista>(q).then(setItems).catch((e) => setError(errorMessage(e)));
  }, [vacante.id, orden, compat, soloSuper]);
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
    setSobre(null);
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
  const titulo = (e: EstadoPostulacion) => items?.find((p) => p.estado === e)?.etiqueta_reclutador ?? G2[e];
  const cerrados = items?.filter((p) => CERRADOS.includes(p.estado)) ?? [];
  const chip = (on: boolean) => ({ height: 32, padding: "0 12px", borderRadius: 16, border: `1px solid ${on ? C.forest : C.border}`, background: on ? C.forest : "#fff", color: on ? C.off : C.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }) as const;

  return (
    <div>
      <style>{CSS}</style>
      <div className="m-wrap" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: C.muted, marginRight: 4 }}>Match:</span>
        {(["todas", "alta", "media", "baja"] as Compat[]).map((k) => (
          <button key={k} type="button" aria-pressed={compat === k} onClick={() => setCompat(k)} style={chip(compat === k)}>
            {k === "todas" ? "Todas" : k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
        <button type="button" aria-pressed={soloSuper} onClick={() => setSoloSuper((x) => !x)} style={chip(soloSuper)}>★ Super likes</button>
        <span style={{ flex: 1 }} />
        <label style={{ fontSize: 13, color: C.muted }}>
          Ordenar por{" "}
          <select value={orden} onChange={(e) => setOrden(e.target.value as "match" | "reciente")} style={{ height: 32, borderRadius: 8, border: `1px solid ${C.border}`, background: "#fff", fontSize: 13 }}>
            <option value="match">Match</option>
            <option value="reciente">Más recientes</option>
          </select>
        </label>
      </div>
      {aviso && (
        <div style={{ marginBottom: 12 }}>
          <Notice tone={aviso.tone === "info" ? "warn" : aviso.tone}>{aviso.text}</Notice>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={load} />}
      {!items && !error && <Loading />}
      {items && (
        <>
          {items.length === 0 && (
            <p style={{ margin: "0 0 14px", fontSize: 14, color: C.muted }}>
              {compat !== "todas" || soloSuper ? "Nadie con esos filtros." : vacante.estado === "borrador" ? "Cuando publiques la vacante, aquí aparecerán los estudiantes que muestren interés." : "Todavía no hay candidatos en esta vacante."}
            </p>
          )}
          <div className="kb m-kanban" role="list" aria-label="Tablero de candidatos" style={{ ["--kanban-cols" as string]: COLUMNAS.length }}>
            {COLUMNAS.map((col) => {
              const xs = items.filter((p) => p.estado === col);
              return (
                <section
                  key={col}
                  data-testid={`col-${col}`}
                  aria-label={titulo(col)}
                  className={`kb-col${sobre === col ? " kb-over" : ""}`}
                  onDragOver={(e: DragEvent) => {
                    e.preventDefault();
                    setSobre(col);
                  }}
                  onDragLeave={() => setSobre((x) => (x === col ? null : x))}
                  onDrop={(e: DragEvent) => {
                    e.preventDefault();
                    const p = items.find((x) => String(x.id) === e.dataTransfer.getData("text/plain"));
                    if (p) soltar(p, col);
                  }}
                >
                  <h3 style={{ margin: "4px 6px 10px", fontSize: 13, fontWeight: 800, display: "flex", justifyContent: "space-between" }}>
                    {titulo(col)} <span style={{ color: C.muted, fontWeight: 600 }}>{xs.length}</span>
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {xs.map((p) => (
                      <Tarjeta key={p.id} p={p} onOpen={() => setAbierta(p.id)} onMover={(d) => soltar(p, d)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
          <div
            data-testid="zona-rechazar"
            onDragOver={(e) => {
              e.preventDefault();
              setSobre("rechazado");
            }}
            onDragLeave={() => setSobre(null)}
            onDrop={(e) => {
              e.preventDefault();
              const p = items.find((x) => String(x.id) === e.dataTransfer.getData("text/plain"));
              if (p) soltar(p, "rechazado");
            }}
            style={{ marginTop: 12, padding: 12, borderRadius: 12, border: `2px dashed ${sobre === "rechazado" ? C.red : C.border}`, color: C.muted, fontSize: 13, textAlign: "center" }}
          >
            Suelta aquí para rechazar
          </div>
          {cerrados.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <Btn small kind="ghost" onClick={() => setVerCerrados((x) => !x)} aria-expanded={verCerrados}>
                {verCerrados ? "Ocultar" : "Ver"} fuera del proceso ({cerrados.length})
              </Btn>
              {verCerrados && (
                <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
                  {cerrados.map((p) => (
                    <li key={p.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <button type="button" onClick={() => setAbierta(p.id)} style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 4px", border: 0, background: "transparent", textAlign: "left", fontSize: 14, cursor: "pointer" }}>
                        <span>{p.estudiante.nombre_completo}</span>
                        <span style={{ color: C.muted }}>{p.etiqueta_reclutador} · {hace(p.actualizada_en)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      <Sugeridos vacante={vacante} verificada={s.empresa.estado_verificacion === "verificada"} onInvitar={(t) => setMover({ paso: "invitar", quien: { estudianteId: t.id, nombre: t.nombre_completo, vacanteId: vacante.id } })} recargar={items} />

      {abierta !== null && <CandidatoPanel postulacionId={abierta} onClose={() => setAbierta(null)} onChanged={cambiado} />}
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

function Tarjeta({ p, onOpen, onMover }: { p: PostulacionEnLista; onOpen: () => void; onMover: (d: EstadoPostulacion) => void }) {
  const alta = p.compatibilidad === "alta";
  return (
    <article
      data-testid={`tarjeta-${p.id}`}
      className="kb-card"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(p.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      style={{ background: alta ? C.forest : "#fff", color: alta ? C.off : C.ink, border: `1px solid ${alta ? "transparent" : C.border}`, borderRadius: 14, padding: 12, cursor: "grab" }}
    >
      <button type="button" onClick={onOpen} aria-label={`Abrir a ${p.estudiante.nombre_completo}`} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span aria-hidden style={{ width: 30, height: 30, flex: "none", borderRadius: "50%", background: alta ? "#1a4a1e" : "#e8e8e3", color: alta ? C.lime : C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>{iniciales(p.estudiante.nombre_completo)}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.estudiante.nombre_completo}</span>
          {p.es_super_like && <span title="Super like" aria-label="Super like" style={{ color: alta ? C.lime : C.amber }}>★</span>}
        </span>
        <span style={{ display: "block", marginTop: 6, fontSize: 12, opacity: 0.75 }}>{[p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º sem.` : null].filter(Boolean).join(" · ")}</span>
        <span style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 12 }}>
          <strong>{p.porcentaje_match != null ? `${p.porcentaje_match}% match` : ""}</strong>
          <span style={{ opacity: 0.7 }}>{!p.revisada_en ? "Sin revisar" : hace(p.actualizada_en)}</span>
        </span>
      </button>
      <label style={{ display: "block", marginTop: 8, fontSize: 11, opacity: 0.8 }}>
        <span className="su-sr" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Mover a {p.estudiante.nombre_completo}</span>
        <select
          aria-label={`Mover a ${p.estudiante.nombre_completo}`}
          value=""
          onChange={(e) => e.target.value && onMover(e.target.value as EstadoPostulacion)}
          style={{ width: "100%", height: 28, borderRadius: 8, border: `1px solid ${alta ? "rgba(245,245,240,0.25)" : C.border}`, background: alta ? "#1a4a1e" : "#fff", color: alta ? C.off : C.ink, fontSize: 12 }}
        >
          <option value="">Mover a…</option>
          {COLUMNAS.filter((c) => c !== p.estado).map((c) => (
            <option key={c} value={c}>{G2[c]}</option>
          ))}
          <option value="rechazado">Rechazar</option>
        </select>
      </label>
    </article>
  );
}

function Sugeridos({ vacante, verificada, onInvitar, recargar }: { vacante: Vacante; verificada: boolean; onInvitar: (t: EstudianteTarjeta) => void; recargar: unknown }) {
  const [xs, setXs] = useState<EstudianteTarjeta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!verificada || vacante.estado !== "activa") return;
    api<Page<EstudianteTarjeta>>(`/reclutador/vacantes/${vacante.id}/sugeridos?limite=12`).then((p) => setXs(p.elementos)).catch((e) => setError(errorMessage(e)));
  }, [vacante.id, vacante.estado, verificada, recargar]);
  if (vacante.estado !== "activa") return null;
  return (
    <section style={{ marginTop: 32 }} aria-labelledby="sug-t">
      <h2 id="sug-t" style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 800, letterSpacing: "-0.03em" }}>Sugeridos para esta vacante</h2>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: C.muted }}>Estudiantes con 70 % de match o más que todavía no están en el proceso. Invitarlos usa tu cupo del mes.</p>
      {!verificada && <Notice tone="warn">Los sugeridos aparecen cuando Scout verifique tu empresa.</Notice>}
      {error && <ErrorBox message={error} />}
      {verificada && !xs && !error && <Loading />}
      {xs?.length === 0 && <p style={{ fontSize: 14, color: C.muted }}>Nadie por ahora.</p>}
      {xs && xs.length > 0 && (
        <ul className="m-stack" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 10 }}>
          {xs.map((t) => (
            <li key={t.id} style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              <Link href={`/recruiter/candidates/${t.id}?vacante=${vacante.id}`} style={{ fontSize: 15, fontWeight: 700, color: C.ink, textDecoration: "none" }}>{t.nombre_completo}</Link>
              <span style={{ fontSize: 12, color: C.muted }}>{[t.universidad?.siglas || t.universidad?.nombre, t.carrera?.nombre, t.semestre ? `${t.semestre}.º sem.` : null].filter(Boolean).join(" · ")}</span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{t.porcentaje_match}% match</span>
              <div>
                <Btn small kind="dark" onClick={() => onInvitar(t)}>Invitar a aplicar</Btn>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
