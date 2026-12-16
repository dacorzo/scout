"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, apiAll, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { MODALIDAD, fecha, hace, iniciales } from "@/lib/format";
import type { EstadoPostulacion, EstudianteTarjeta, Modalidad, Page as Pagina, PostulacionEnLista, VacanteEnLista } from "@/lib/types";
import { Btn, C, CatalogPicker, ErrorBox, Field, inputStyle, Notice, type Opcion } from "@/components/ui";
import { CandidatosEsqueleto } from "@/components/Skeleton";
import EmptyState from "@/components/EmptyState";
import { G2 } from "@/components/Tablero";

/**
 * Candidatos con el diseño original: todos los estudiantes en tus vacantes, por etapa y por match,
 * con buscador. Además, «Buscar estudiantes» (R14) y «Guardados», cada uno en su pestaña.
 * La lista sale de las postulaciones de cada vacante (la misma llamada que su tablero).
 */

type Etapa = "todos" | EstadoPostulacion | "fuera";
const ETAPAS: { key: Etapa; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "interesado", label: "Mostró interés" },
  { key: "invitado", label: "Invitados" },
  { key: "aplico", label: "Aplicaron" },
  { key: "entrevista", label: "Entrevista" },
  { key: "oferta", label: "Oferta" },
  { key: "contratado", label: "Contratados" },
  { key: "fuera", label: "Fuera del proceso" },
];
const FUERA: EstadoPostulacion[] = ["rechazado", "declinado", "retirado", "cerrado"];
const enEtapa = (p: PostulacionEnLista, e: Etapa) => (e === "todos" ? !FUERA.includes(p.estado) : e === "fuera" ? FUERA.includes(p.estado) : p.estado === e);
const sinAcentos = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const tierDot = (c: PostulacionEnLista["compatibilidad"]) => (c === "alta" ? "#3f7a1c" : c === "media" ? "#f0a500" : "#a3a39d");

const CSS = `
.cl-tab:hover { color: #0d0d0d !important; }
.cl-tab:focus-visible, .cl-row:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
.cl-row { transition: background 150ms ease; }
.cl-row:hover { background: #ecece6; }
.cl-search { box-sizing: border-box; width: 260px; height: 44px; padding: 0 14px 0 38px; border: 1px solid #e8e8e3; border-radius: 15px; background: #ffffff; font-family: inherit; font-size: 14px; color: #0d0d0d; outline: none; transition: border-color 150ms; }
.cl-search:focus { border-color: #0d0d0d; }
.cl-search::placeholder { color: #a3a39d; }
@keyframes clIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.cl-list { animation: clIn .3s cubic-bezier(.16,1,.3,1) both; }
@media (prefers-reduced-motion: reduce) { .cl-list { animation: none; } }
@media (max-width: 760px) {
  .cl-search { width: 100%; }
  .cl-row { grid-template-columns: 40px minmax(0, 1fr) auto !important; }
  .cl-vacancy, .cl-stage { display: none !important; }
}
`;

const tabStyle = (on: boolean) =>
  ({ flex: "none", border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 600 : 400, color: on ? C.ink : "rgba(13,13,13,0.5)", cursor: "pointer", textDecorationLine: on ? "underline" : "none", textDecorationColor: C.ink, textDecorationThickness: 2, textUnderlineOffset: 8, display: "inline-flex", alignItems: "baseline", gap: 6, whiteSpace: "nowrap" }) as const;

export default function CandidatesPage() {
  return (
    <Suspense fallback={null}>
      <Candidates />
    </Suspense>
  );
}

function Candidates() {
  const s = useReady();
  const router = useRouter();
  const sp = useSearchParams();
  const lista = sp.get("lista") === "guardados" ? "guardados" : sp.get("lista") === "buscar" ? "buscar" : "vacantes";
  const etapa = (ETAPAS.find((e) => e.key === sp.get("etapa"))?.key ?? "todos") as Etapa;
  const [query, setQuery] = useState("");
  const ir = (q: string) => router.replace(`/recruiter/candidates${q ? `?${q}` : ""}`, { scroll: false });

  // Todos los estudiantes en tus vacantes (las que ya se publicaron)
  const [items, setItems] = useState<PostulacionEnLista[] | null>(null);
  const [titulos, setTitulos] = useState<Record<number, string>>({});
  const [hayVacantes, setHayVacantes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    apiAll<VacanteEnLista>("/reclutador/vacantes")
      .then((vs) => {
        const publicadas = vs.filter((v) => v.estado !== "borrador");
        setHayVacantes(publicadas.length > 0);
        setTitulos(Object.fromEntries(vs.map((v) => [v.id, v.titulo])));
        return Promise.all(publicadas.map((v) => apiAll<PostulacionEnLista>(`/reclutador/vacantes/${v.id}/postulaciones?orden=match`).catch(() => [] as PostulacionEnLista[])));
      })
      .then((xs) => setItems(xs.flat()))
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (!s) return null;
  const verificada = s.empresa.estado_verificacion === "verificada";
  const q = sinAcentos(query.trim());
  const coincide = (p: PostulacionEnLista) => !q || [p.estudiante.nombre_completo, p.estudiante.universidad, p.estudiante.carrera, titulos[p.vacante_id]].some((x) => x && sinAcentos(x).includes(q));
  const visibles = (items ?? []).filter((p) => enEtapa(p, etapa) && coincide(p)).sort((a, b) => (b.porcentaje_match ?? 0) - (a.porcentaje_match ?? 0));
  const activa = ETAPAS.find((e) => e.key === etapa)!;

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "40px 40px 48px", display: "flex", flexDirection: "column", gap: 28, minWidth: 0 }}>
      <style>{CSS}</style>

      {/* Título y buscador */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 1 }}>Candidatos</h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: C.muted }}>
            {lista === "vacantes" ? "Todos los estudiantes en tus vacantes, ordenados por match." : lista === "buscar" ? "Busca estudiantes con el perfil que necesitas e invítalos a una vacante." : "Los estudiantes que guardaste."}
          </p>
        </div>
        {lista === "vacantes" && (
          <div style={{ position: "relative" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: "absolute", left: 14, top: 14 }}>
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <label htmlFor="cl-q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Buscar candidatos</label>
            <input id="cl-q" type="search" className="cl-search" placeholder="Nombre, universidad, carrera…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        )}
      </div>

      {/* Pestañas: etapas de tus vacantes · buscar · guardados */}
      <div role="tablist" aria-label="Qué candidatos ver" style={{ display: "flex", gap: 24, overflowX: "auto", paddingBottom: 6, marginBottom: -6, alignItems: "baseline" }}>
        {ETAPAS.map((e) => {
          const on = lista === "vacantes" && e.key === etapa;
          return (
            <button key={e.key} type="button" role="tab" aria-selected={on} className="cl-tab" onClick={() => ir(e.key === "todos" ? "" : `etapa=${e.key}`)} style={tabStyle(on)}>
              {e.label}
              {items && <span style={{ fontSize: 12, fontWeight: 400, color: on ? C.muted : "rgba(13,13,13,0.4)" }}>{items.filter((p) => enEtapa(p, e.key)).length}</span>}
            </button>
          );
        })}
        <span aria-hidden style={{ color: "#c9c9c3" }}>|</span>
        <button type="button" role="tab" aria-selected={lista === "buscar"} className="cl-tab" onClick={() => ir("lista=buscar")} style={tabStyle(lista === "buscar")}>Buscar estudiantes</button>
        <button type="button" role="tab" aria-selected={lista === "guardados"} className="cl-tab" onClick={() => ir("lista=guardados")} style={tabStyle(lista === "guardados")}>Guardados</button>
      </div>

      {lista === "buscar" ? (
        verificada ? <Buscar /> : <Notice tone="warn" title="Buscar estudiantes pide tu empresa verificada">Tu empresa está en revisión. En cuanto Scout la verifique podrás buscar e invitar estudiantes.</Notice>
      ) : lista === "guardados" ? (
        <Guardados />
      ) : (
        <div key={etapa} role="tabpanel" aria-label={activa.label} className="cl-list">
          {error && <ErrorBox message={error} onRetry={load} />}
          {!items && !error && <CandidatosEsqueleto />}
          {items &&
            (items.length === 0 ? (
              hayVacantes ? (
                <EmptyState title="Todavía no hay candidatos" body="Scout ya está mostrando tus vacantes a estudiantes con match. Cuando alguien muestre interés aparece aquí, ordenado por compatibilidad." />
              ) : (
                <EmptyState title="Aún no tienes candidatos" body="Los candidatos llegan a través de tus vacantes. Publica la primera y Scout se la muestra a estudiantes que ya encajan." cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante" }} />
              )
            ) : visibles.length > 0 ? (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: `1px solid ${C.border}` }}>
                {visibles.map((p) => {
                  const alta = p.compatibilidad === "alta";
                  const vacante = titulos[p.vacante_id] ?? "";
                  return (
                    <li key={p.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <Link
                        href={`/recruiter/vacancies/${p.vacante_id}?candidate=${p.id}`}
                        className="cl-row"
                        aria-label={`${p.estudiante.nombre_completo}, ${p.etiqueta_reclutador} en ${vacante}${p.porcentaje_match != null ? `, ${p.porcentaje_match}% de match` : ""}. Abrir`}
                        style={{ display: "grid", gridTemplateColumns: "40px minmax(0, 1.6fr) minmax(0, 1fr) 170px 80px", alignItems: "center", gap: 16, padding: "14px 12px", margin: "0 -12px", borderRadius: 10, textDecoration: "none", color: "inherit" }}
                      >
                        <span aria-hidden style={{ width: 40, height: 40, borderRadius: "50%", background: alta ? C.forest : "#e8e8e3", color: alta ? C.lime : C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800 }}>
                          {iniciales(p.estudiante.nombre_completo)}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 15, fontWeight: 600 }}>
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.estudiante.nombre_completo}</span>
                            {p.es_super_like && (
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="#103713" role="img" aria-label="Dio super like" style={{ flex: "none" }}>
                                <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
                              </svg>
                            )}
                          </span>
                          <span style={{ display: "block", marginTop: 2, fontSize: 13, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {[p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º sem.` : null].filter(Boolean).join(" · ") || hace(p.creada_en)}
                          </span>
                        </span>
                        <span className="cl-vacancy" style={{ minWidth: 0, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{vacante}</span>
                        <span className="cl-stage" style={{ fontSize: 13, color: FUERA.includes(p.estado) ? "#a3a39d" : "#4d4d4d", whiteSpace: "nowrap" }}>{p.etiqueta_reclutador || G2[p.estado]}</span>
                        <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, fontSize: 15, fontWeight: 700, color: alta ? C.dark : C.ink }}>
                          {p.porcentaje_match != null && (
                            <>
                              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: tierDot(p.compatibilidad) }} />
                              {p.porcentaje_match}%
                            </>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div style={{ minHeight: 220, border: "1px dashed #c9c9c3", borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center" }}>
                <p style={{ margin: 0, maxWidth: 380, fontSize: 14, lineHeight: 1.5, color: C.muted }}>
                  {q ? `Nadie coincide con “${query.trim()}” en ${activa.label.toLowerCase()}.` : "Todavía no hay candidatos en esta etapa."}
                </p>
                {q ? (
                  <button type="button" onClick={() => setQuery("")} style={{ border: 0, background: "transparent", padding: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 600, color: C.forest, cursor: "pointer" }}>
                    Borrar búsqueda
                  </button>
                ) : (
                  <Link href="/recruiter/vacancies" style={{ fontSize: 14, fontWeight: 600, color: C.forest }}>Ver mis vacantes</Link>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Estudiantes (buscar y guardados) como filas del diseño original */
function Lista({ items, next, onMore, vacio }: { items: EstudianteTarjeta[] | null; next: string | null; onMore: () => void; vacio: string }) {
  if (!items) return <CandidatosEsqueleto tipo="estudiantes" />;
  if (!items.length)
    return (
      <div style={{ minHeight: 180, border: "1px dashed #c9c9c3", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
        <p style={{ margin: 0, maxWidth: 380, fontSize: 14, lineHeight: 1.5, color: C.muted }}>{vacio}</p>
      </div>
    );
  return (
    <div className="cl-list">
      <ul style={{ margin: 0, padding: 0, listStyle: "none", borderTop: `1px solid ${C.border}` }}>
        {items.map((t) => (
          <li key={t.id} style={{ borderBottom: `1px solid ${C.border}` }}>
            <Link href={`/recruiter/candidates/${t.id}`} data-testid={`estudiante-${t.id}`} className="cl-row" style={{ display: "grid", gridTemplateColumns: "40px minmax(0, 1.6fr) minmax(0, 1fr) 80px", alignItems: "center", gap: 16, padding: "14px 12px", margin: "0 -12px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
              <span aria-hidden style={{ width: 40, height: 40, borderRadius: "50%", background: "#e8e8e3", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800 }}>{iniciales(t.nombre_completo)}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.nombre_completo}</span>
                <span style={{ display: "block", marginTop: 2, fontSize: 13, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {[t.universidad?.siglas || t.universidad?.nombre, t.carrera?.nombre, t.semestre ? `${t.semestre}.º semestre` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="cl-vacancy" style={{ minWidth: 0, fontSize: 13, color: "#4d4d4d", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {t.guardado_en ? `Guardado el ${fecha(t.guardado_en)}` : (t.bio ?? t.ciudad?.nombre ?? "")}
              </span>
              <span style={{ textAlign: "right", fontSize: 14, fontWeight: 600, color: C.forest }}>Ver →</span>
            </Link>
          </li>
        ))}
      </ul>
      {next && (
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <Btn onClick={onMore}>Ver más</Btn>
        </div>
      )}
    </div>
  );
}

function usePaginas(base: string | null) {
  const [items, setItems] = useState<EstudianteTarjeta[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    async (after?: string | null) => {
      if (base === null) return;
      setError(null);
      try {
        const p = await api<Pagina<EstudianteTarjeta>>(`${base}${base.includes("?") ? "&" : "?"}limite=24${after ? `&despues=${encodeURIComponent(after)}` : ""}`);
        setItems((prev) => (after && prev ? [...prev, ...p.elementos] : p.elementos));
        setNext(p.siguiente);
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [base],
  );
  useEffect(() => {
    setItems(null);
    load();
  }, [load]);
  return { items, next, error, load };
}

function Guardados() {
  const { items, next, error, load } = usePaginas("/reclutador/candidatos/guardados");
  if (error) return <ErrorBox message={error} onRetry={() => load()} />;
  return <Lista items={items} next={next} onMore={() => load(next)} vacio="Todavía no guardas a nadie. Abre el perfil de un estudiante y presiona «Guardar»." />;
}

function Buscar() {
  const [texto, setTexto] = useState("");
  const [carrera, setCarrera] = useState<Opcion[]>([]);
  const [uni, setUni] = useState<Opcion[]>([]);
  const [hab, setHab] = useState<Opcion[]>([]);
  const [ciudad, setCiudad] = useState<Opcion[]>([]);
  const [modalidad, setModalidad] = useState<Modalidad | "">("");
  const [semestre, setSemestre] = useState("");
  const [q, setQ] = useState("/reclutador/candidatos");
  const { items, next, error, load } = usePaginas(q);

  const buscar = (e: FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (texto.trim()) p.set("buscar", texto.trim());
    if (carrera[0]) p.set("carrera_id", String(carrera[0].id));
    if (uni[0]) p.set("universidad_id", String(uni[0].id));
    if (hab[0]) p.set("habilidad_id", String(hab[0].id));
    if (ciudad[0]) p.set("ciudad_id", String(ciudad[0].id));
    if (modalidad) p.set("modalidad", modalidad);
    if (semestre) p.set("semestre_minimo", semestre);
    setQ(`/reclutador/candidatos${p.size ? `?${p}` : ""}`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <form onSubmit={buscar} className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, alignItems: "end", padding: 20, borderRadius: 20, background: "#fff", border: `1px solid ${C.border}` }}>
        <Field label="Nombre" htmlFor="cb-texto">
          <input id="cb-texto" className="ui-in" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Busca por nombre" style={inputStyle} />
        </Field>
        <Field label="Carrera" htmlFor="cb-carrera"><CatalogPicker id="cb-carrera" catalogo="carreras" value={carrera} onChange={setCarrera} /></Field>
        <Field label="Universidad" htmlFor="cb-uni"><CatalogPicker id="cb-uni" catalogo="universidades" value={uni} onChange={setUni} /></Field>
        <Field label="Habilidad" htmlFor="cb-hab"><CatalogPicker id="cb-hab" catalogo="habilidades" value={hab} onChange={setHab} /></Field>
        <Field label="Ciudad" htmlFor="cb-ciudad"><CatalogPicker id="cb-ciudad" catalogo="ciudades" value={ciudad} onChange={setCiudad} /></Field>
        <Field label="Modalidad que busca" htmlFor="cb-mod">
          <select id="cb-mod" className="ui-in" value={modalidad} onChange={(e) => setModalidad(e.target.value as Modalidad | "")} style={inputStyle}>
            <option value="">Cualquiera</option>
            {(Object.keys(MODALIDAD) as Modalidad[]).map((m) => <option key={m} value={m}>{MODALIDAD[m]}</option>)}
          </select>
        </Field>
        <Field label="Semestre mínimo" htmlFor="cb-sem">
          <input id="cb-sem" type="number" min={1} max={14} className="ui-in" value={semestre} onChange={(e) => setSemestre(e.target.value)} style={inputStyle} />
        </Field>
        <Btn kind="dark" type="submit">Buscar</Btn>
      </form>
      {error ? <ErrorBox message={error} onRetry={() => load()} /> : <Lista items={items} next={next} onMore={() => load(next)} vacio="Nadie con esos filtros." />}
    </div>
  );
}
