"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiAll, api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { fecha, fechaHora, hace, iniciales, lugarYTipo } from "@/lib/format";
import type { EstadoPostulacion, NivelDeEspera, Panel, PostulacionEnLista, VacanteEnLista } from "@/lib/types";
import { BtnLink, C, ErrorBox, Notice } from "@/components/ui";
import { FilasEsqueleto, TableroEsqueleto, VacantesPanelEsqueleto } from "@/components/Skeleton";
import EmptyState from "@/components/EmptyState";
import { Tablero } from "@/components/Tablero";
import { EsperaChip, NIVEL_DE_ESPERA, textoDeEspera } from "@/components/Espera";
import { PasoModal, type Paso, type Quien } from "@/components/Pasos";

/**
 * Panel con el diseño original: zona verde con las cifras, el pipeline de candidatos de todas las
 * vacantes publicadas, las vacantes en tarjetas verdes y las últimas postulaciones.
 * Las cifras salen de GET /reclutador/panel, las vacantes de GET /reclutador/vacantes y el pipeline
 * de las postulaciones de cada vacante publicada (las mismas llamadas que usa su detalle).
 */

const CSS = `
.db-stats { display: grid; grid-template-columns: minmax(0,2fr) repeat(3, minmax(0,1fr)); }
.db-stats > div + div { padding: 0 28px; border-left: 1px solid rgba(245,245,240,0.15); }
.db-main { display: grid; grid-template-columns: minmax(0,1fr) 300px; gap: 40px; }
.vc-card { transition: transform 150ms ease, box-shadow 150ms ease; }
.vc-link:hover .vc-card { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(0,0,0,0.18); }
.vc-link:focus-visible, .lp-row:focus-visible { outline: 2px solid #103713; outline-offset: 3px; }
.lp-row { transition: background 150ms ease; }
.lp-row:hover { background: #ecece6; }
@media (prefers-reduced-motion: reduce) { .vc-card { transition: none; } }
@media (max-width: 760px) {
  .db-stats { grid-template-columns: 1fr 1fr; gap: 20px; }
  .db-stats > div:first-child { grid-column: 1 / -1; }
  .db-stats > div + div { padding: 0; border-left: 0; }
  .db-main { grid-template-columns: 1fr; }
  .db-hello { font-size: 36px !important; }
}
`;

const PASO_DE: Partial<Record<EstadoPostulacion, Paso>> = { invitado: "invitar", entrevista: "entrevista", oferta: "oferta", rechazado: "rechazar" };
const h2 = { fontSize: 20, fontWeight: 800, letterSpacing: "-0.035em", color: C.ink, margin: 0 } as const;

export default function DashboardPage() {
  const s = useReady();
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [vacantes, setVacantes] = useState<VacanteEnLista[] | null>(null);
  const [pipeline, setPipeline] = useState<PostulacionEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mover, setMover] = useState<{ paso: Paso; quien: Quien } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api<Panel>("/reclutador/panel"), apiAll<VacanteEnLista>("/reclutador/vacantes")])
      .then(([p, v]) => {
        setPanel(p);
        setVacantes(v);
        // Pipeline: las postulaciones de cada vacante publicada
        const activas = v.filter((x) => x.estado === "activa");
        return Promise.all(activas.map((x) => apiAll<PostulacionEnLista>(`/reclutador/vacantes/${x.id}/postulaciones?orden=match`).catch(() => [] as PostulacionEnLista[]))).then((xs) =>
          setPipeline(xs.flat()),
        );
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (!s) return null;
  const r = panel?.resumen;
  const nombre = s.yo.nombre_completo.split(" ")[0];
  const verificada = s.empresa.estado_verificacion === "verificada";
  const activas = vacantes?.filter((v) => v.estado === "activa") ?? [];
  const otras = vacantes?.filter((v) => v.estado !== "activa" && v.estado !== "cerrada") ?? [];
  const titulos = Object.fromEntries((vacantes ?? []).map((v) => [v.id, v.titulo]));
  const promedios = activas.map((v) => v.resumen?.match_promedio).filter((x): x is number => x != null);
  const matchPromedio = promedios.length ? Math.round(promedios.reduce((a, b) => a + b, 0) / promedios.length) : null;
  const ultimas = [...(pipeline ?? [])].filter((p) => !["rechazado", "declinado", "retirado", "cerrado"].includes(p.estado)).sort((a, b) => b.creada_en.localeCompare(a.creada_en)).slice(0, 5);

  const stat = (label: string, value: ReactNode, sub?: ReactNode) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime, margin: 0 }}>{label}</p>
      <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 0.9, color: C.off }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: "rgba(245,245,240,0.6)" }}>{sub}</span>}
    </div>
  );
  const proxima = panel?.cierran_pronto[0];
  const entrevista = panel?.entrevistas_semana[0];

  // Primeros pasos (falla 15): cada paso dice si ya está hecho con datos reales
  const pasos = [
    { titulo: "Confirma tu correo", detalle: "Abre el enlace que te mandamos al registrarte.", hecho: s.user.emailConfirmed },
    { titulo: "Completa el perfil de tu empresa", detalle: "Descripción y logo: es lo primero que ven los estudiantes.", hecho: !!(s.empresa.descripcion && s.empresa.logo_url), href: "/recruiter/company", cta: "Ir al perfil" },
    { titulo: "Publica tu primera vacante", detalle: verificada ? "Así empiezas a recibir interesados." : "La publicas en cuanto Scout verifique tu empresa.", hecho: !!vacantes?.some((v) => v.estado !== "borrador"), href: "/recruiter/vacancies/new", cta: "Publicar" },
  ];

  const abrir = (p: PostulacionEnLista) => router.push(`/recruiter/vacancies/${p.vacante_id}?candidate=${p.id}`);
  const soltar = (p: PostulacionEnLista, destino: EstadoPostulacion) => {
    const paso = PASO_DE[destino];
    if (!paso || p.estado === destino) return;
    setAviso(null);
    setMover({ paso, quien: { postulacionId: p.id, estudianteId: p.estudiante.id, nombre: p.estudiante.nombre_completo, vacanteId: p.vacante_id } });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <style>{CSS}</style>
      {/* Zona verde: las cifras */}
      <div className="m-pad" style={{ padding: "32px 40px 48px" }}>
        <h1 className="db-hello" style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1, color: C.off, margin: "0 0 28px" }}>Hola, {nombre}</h1>
        {r ? (
          <div className="db-stats">
            <div style={{ paddingRight: 40, display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime, margin: 0 }}>Candidatos activos</p>
              <span style={{ fontSize: 64, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 0.9, color: C.off }}>{r.candidatos_activos}</span>
              <div style={{ display: "flex", gap: 20, fontSize: 13, color: "rgba(245,245,240,0.6)", flexWrap: "wrap" }}>
                <span><span style={{ fontWeight: 600, color: C.lime }}>+{r.candidatos_nuevos_semana}</span> esta semana</span>
                <span><span style={{ fontWeight: 600, color: C.off }}>{r.sin_revisar}</span> sin revisar</span>
                <span><span style={{ fontWeight: 600, color: C.amber }}>{r.esperan_mas_de_7_dias}</span> esperan +7 días</span>
              </div>
            </div>
            {stat("Vacantes abiertas", r.vacantes_activas, proxima ? `1 deja de recibir aplicaciones ${proxima.dias_restantes === 0 ? "hoy" : proxima.dias_restantes === 1 ? "mañana" : `en ${proxima.dias_restantes} días`}` : panel ? `Invitaciones: ${panel.invitaciones.usadas} de ${panel.invitaciones.cupo} este mes` : undefined)}
            {stat("Entrevistas esta semana", r.entrevistas_semana, entrevista?.vacante_titulo)}
            {stat("Match promedio", matchPromedio == null ? "—" : `${matchPromedio}%`, "de tus interesados")}
          </div>
        ) : (
          !error && <p style={{ color: "rgba(245,245,240,0.6)", margin: 0 }}>Cargando…</p>
        )}
      </div>

      {/* Sheet blanco */}
      <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", padding: "36px 40px 40px", color: C.ink }}>
        {error && <ErrorBox message={error} onRetry={load} />}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 }}>
          {s.empresa.estado_verificacion === "en_revision" && (
            <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar vacantes" action={<BtnLink small href="/recruiter/company">Ver perfil</BtnLink>}>
              Tampoco puedes invitar estudiantes. Puedes preparar borradores mientras Scout la verifica (1–2 días hábiles), o se verifica sola si el sitio web de la empresa es del dominio de tu correo.
            </Notice>
          )}
          {s.empresa.estado_verificacion === "rechazada" && (
            <Notice tone="error" title="No pudimos verificar tu empresa">No puedes publicar vacantes. Escríbenos para revisarlo.</Notice>
          )}
          {aviso && <Notice tone="ok">{aviso}</Notice>}
        </div>

        {vacantes && !pasos.every((p) => p.hecho) && (
          <section aria-labelledby="db-pasos" className="m-stack" style={{ marginBottom: 36, background: C.forest, color: C.off, borderRadius: 20, padding: "24px 28px", display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.4fr)", gap: 32 }}>
            <div>
              <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime }}>
                Primeros pasos · {pasos.filter((p) => p.hecho).length} de {pasos.length}
              </p>
              <h2 id="db-pasos" style={{ margin: "10px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Termina de preparar tu cuenta</h2>
            </div>
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {pasos.map((p, i) => (
                <li key={p.titulo} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderTop: i ? "1px solid rgba(245,245,240,0.12)" : "none" }}>
                  <span aria-hidden style={{ width: 26, height: 26, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: p.hecho ? C.lime : "transparent", color: p.hecho ? C.forest : "rgba(245,245,240,0.7)", border: p.hecho ? "none" : "1.5px solid rgba(245,245,240,0.3)" }}>
                    {p.hecho ? "✓" : i + 1}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 15, fontWeight: 600, textDecoration: p.hecho ? "line-through" : "none", color: p.hecho ? "rgba(245,245,240,0.55)" : C.off }}>
                      {p.titulo}
                      {p.hecho && <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}> (listo)</span>}
                    </span>
                    <span style={{ display: "block", marginTop: 2, fontSize: 13, color: "rgba(245,245,240,0.6)" }}>{p.detalle}</span>
                  </span>
                  {p.href && !p.hecho && <BtnLink small kind="primary" href={p.href}>{p.cta}</BtnLink>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {!vacantes && !error && (
          // La forma del Panel mientras llegan las vacantes: pipeline, tus vacantes y últimas postulaciones
          <>
            <section style={{ marginBottom: 36 }}>
              <h2 style={{ ...h2, marginBottom: 20 }}>Pipeline de candidatos</h2>
              <TableroEsqueleto />
            </section>
            <div className="db-main">
              <div>
                <h2 style={{ ...h2, marginBottom: 16 }}>Tus vacantes</h2>
                <VacantesPanelEsqueleto />
              </div>
              <aside>
                <h2 style={{ ...h2, margin: "0 0 10px" }}>Últimas postulaciones</h2>
                <FilasEsqueleto />
              </aside>
            </div>
          </>
        )}

        {vacantes?.length === 0 && (
          <EmptyState
            size="lg"
            title="Publica tu primera vacante"
            body="En cuanto la publiques, Scout la muestra a los estudiantes que ya encajan con lo que buscas. No tienes que buscarlos tú."
            cta={{ href: "/recruiter/vacancies/new", label: "Publicar vacante ahora" }}
            points={["Scout la muestra a estudiantes compatibles de forma automática.", "Recibes una notificación cuando alguien muestre interés.", "Tú decides a quién invitar. Sin intermediarios."]}
          />
        )}

        {vacantes && vacantes.length > 0 && (
          <>
            {/* Pipeline de todas las vacantes publicadas */}
            <section aria-labelledby="db-pipeline" style={{ marginBottom: 36 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
                <h2 id="db-pipeline" style={h2}>Pipeline de candidatos</h2>
                <span style={{ fontSize: 12, color: C.muted, display: "flex", alignItems: "center", gap: 6 }}>
                  <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: C.forest, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="#abeb68"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" /></svg>
                  </span>
                  Dio super like
                </span>
              </div>
              {!pipeline && !error && <TableroEsqueleto />}
              {pipeline && pipeline.length === 0 && (
                <div style={{ border: "1px dashed #c9c9c3", borderRadius: 10, padding: "28px 24px", display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/empty-lookout.jpg" alt="" width={72} height={72} style={{ borderRadius: "50%", flex: "none" }} />
                  <p style={{ margin: 0, flex: "1 1 260px", fontSize: 14, lineHeight: 1.55, color: "#4d4d4d" }}>
                    <strong style={{ display: "block", fontSize: 16, color: C.ink }}>Todavía no hay candidatos</strong>
                    {activas.length ? "Scout ya está mostrando tus vacantes a estudiantes con match. Cuando alguien muestre interés, aparece aquí y te llega una notificación." : "Cuando publiques una vacante, aquí verás a los estudiantes que muestren interés."}
                  </p>
                </div>
              )}
              {pipeline && pipeline.length > 0 && <Tablero items={pipeline} conVacante={titulos} onOpen={abrir} onMover={soltar} />}
            </section>

            {/* Abajo: vacantes y últimas postulaciones */}
            <div className="db-main">
              <div>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
                  <h2 style={h2}>Tus vacantes</h2>
                  <span style={{ display: "flex", gap: 16 }}>
                    <Link href="/recruiter/vacancies/new" style={{ fontSize: 12, fontWeight: 600, color: C.dark, textDecoration: "none" }}>+ Nueva vacante</Link>
                    <Link href="/recruiter/vacancies" style={{ fontSize: 12, fontWeight: 600, color: C.dark, textDecoration: "none" }}>Ver vacantes →</Link>
                  </span>
                </div>
                {activas.length === 0 ? (
                  <p style={{ margin: "0 0 16px", fontSize: 14, color: C.muted }}>No tienes vacantes publicadas.</p>
                ) : (
                  <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                    {activas.map((v) => (
                      <Link key={v.id} href={`/recruiter/vacancies/${v.id}`} className="vc-link" aria-label={`Ver ${v.titulo}`} style={{ display: "block", textDecoration: "none", color: "inherit", borderRadius: 16 }}>
                        <article className="vc-card" style={{ height: "100%", boxSizing: "border-box", background: C.forest, borderRadius: 16, padding: 20, display: "flex", flexDirection: "column", gap: 8, minHeight: 180 }}>
                          <span style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime }}>{v.area_interes?.nombre ?? v.departamento ?? "Vacante"}</span>
                          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, color: C.off }}>{v.titulo}</span>
                          <span style={{ fontSize: 12, color: "rgba(245,245,240,0.55)" }}>{[lugarYTipo(v), v.fecha_limite ? `hasta el ${fecha(v.fecha_limite)}` : null].filter(Boolean).join(" · ")}</span>
                          <div style={{ flex: 1 }} />
                          <div style={{ borderTop: "1px solid rgba(245,245,240,0.12)", paddingTop: 14, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 13 }}>
                            <span style={{ color: "rgba(245,245,240,0.6)" }}>Interesados</span>
                            <span style={{ fontWeight: 600, color: C.off, textAlign: "right" }}>{v.resumen?.interesados ?? 0}</span>
                            <span style={{ color: "rgba(245,245,240,0.6)" }}>Sin revisar</span>
                            <span style={{ fontWeight: 600, color: C.lime, textAlign: "right" }}>{v.resumen?.por_revisar ?? 0}</span>
                          </div>
                        </article>
                      </Link>
                    ))}
                  </div>
                )}
                {otras.length > 0 && (
                  <ul style={{ margin: "16px 0 0", padding: 0, listStyle: "none" }}>
                    {otras.map((v) => (
                      <li key={v.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                        <Link href={v.estado === "borrador" ? `/recruiter/vacancies/${v.id}/edit` : `/recruiter/vacancies/${v.id}`} className="lp-row" style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 8px", margin: "0 -8px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{v.titulo}</span>
                            <span style={{ display: "block", fontSize: 12, color: C.muted }}>{v.estado === "borrador" ? "Borrador" : "Pausada"}{lugarYTipo(v) ? ` · ${lugarYTipo(v)}` : ""}</span>
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 600, color: C.dark, whiteSpace: "nowrap" }}>{v.estado === "borrador" ? "Seguir editando →" : "Ver →"}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <aside style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                <section>
                  <h2 style={{ ...h2, margin: "0 0 10px" }}>Últimas postulaciones</h2>
                  {!pipeline ? (
                    <FilasEsqueleto />
                  ) : ultimas.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 14, color: C.muted }}>Todavía no hay postulaciones.</p>
                  ) : (
                    <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                      {ultimas.map((p) => {
                        const alta = p.compatibilidad === "alta";
                        const dot = p.compatibilidad === "alta" ? "#3f7a1c" : p.compatibilidad === "media" ? "#f0a500" : "#6b6b6b";
                        return (
                          <li key={p.id} style={{ borderBottom: "1px solid #e8e8e3" }}>
                            <Link href={`/recruiter/vacancies/${p.vacante_id}?candidate=${p.id}`} className="lp-row" aria-label={`${p.estudiante.nombre_completo}${p.porcentaje_match != null ? `, ${p.porcentaje_match}% de match` : ""}. Abrir`} style={{ padding: "10px 8px", margin: "0 -8px", borderRadius: 10, display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
                              <span aria-hidden style={{ width: 36, height: 36, borderRadius: "50%", background: alta ? C.forest : "#e8e8e3", color: alta ? C.lime : C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                                {iniciales(p.estudiante.nombre_completo)}
                              </span>
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{p.es_super_like ? "★ " : ""}{p.estudiante.nombre_completo}</span>
                                <span style={{ display: "block", fontSize: 12, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{titulos[p.vacante_id]} · {hace(p.creada_en)}</span>
                              </span>
                              {p.porcentaje_match != null && (
                                <span style={{ textAlign: "right", flexShrink: 0 }}>
                                  <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, fontSize: 14, fontWeight: 700, color: alta ? C.dark : C.ink }}>
                                    <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: dot }} />
                                    {p.porcentaje_match}%
                                  </span>
                                  <span style={{ display: "block", fontSize: 11, color: C.muted }}>match</span>
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
                {panel && (
                  <>
                    <EnEspera items={panel.esperan_mas_de_7_dias} />
                    <Lista titulo="Entrevistas esta semana" vacio="No hay entrevistas esta semana.">
                      {panel.entrevistas_semana.map((e) => (
                        <Fila key={e.id} href={`/recruiter/vacancies/${e.vacante_id}?candidate=${e.postulacion_id}`} titulo={e.estudiante_nombre} sub={`${e.vacante_titulo} · ${e.inicia_en ? fechaHora(e.inicia_en) : "por agendar"}`} />
                      ))}
                    </Lista>
                    <Lista titulo="Fecha límite próxima" vacio="Ninguna llega a su fecha límite en los próximos días.">
                      {panel.cierran_pronto.map((v) => (
                        <Fila key={v.id} href={`/recruiter/vacancies/${v.id}`} titulo={v.titulo} sub={`Recibe aplicaciones hasta el ${fecha(v.fecha_limite)} · ${v.dias_restantes === 0 ? "hoy" : v.dias_restantes === 1 ? "falta 1 día" : `faltan ${v.dias_restantes} días`}`} />
                      ))}
                    </Lista>
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </div>

      {mover && (
        <PasoModal
          paso={mover.paso}
          quien={mover.quien}
          onClose={() => setMover(null)}
          onDone={() => {
            setMover(null);
            setAviso(mover.paso === "invitar" ? `Invitación mandada a ${mover.quien.nombre}.` : mover.paso === "rechazar" ? `${mover.quien.nombre} quedó fuera del proceso.` : "Listo.");
            load();
          }}
        />
      )}
    </div>
  );
}

/** Candidatos que esperan a la empresa 7+ días, por vacante y con su urgencia (versión 8) */
function EnEspera({ items: todos }: { items: Panel["esperan_mas_de_7_dias"] }) {
  const items = todos.filter((p) => p.espera); // un backend sin la versión 8 no manda `espera`
  const cuenta = (n: NivelDeEspera) => items.filter((p) => p.espera.nivel === n).length;
  const vacantes = [...new Set(items.map((p) => p.vacante_id))];
  return (
    <section>
      <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 4px" }}>Esperan tu respuesta</h2>
      {items.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: C.muted }}>Nadie espera más de 7 días. ¡Bien!</p>
      ) : (
        <>
          <p style={{ margin: "0 0 10px", fontSize: 12, color: C.muted, lineHeight: 1.45 }}>Si nadie los mueve, se cierran solos a los 30 días con un mensaje amable.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
            {(["por_cerrar", "urgente", "atencion"] as NivelDeEspera[]).map((n) =>
              cuenta(n) ? (
                <span key={n} style={{ padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: NIVEL_DE_ESPERA[n].fondo, color: NIVEL_DE_ESPERA[n].color }}>
                  {cuenta(n)} {NIVEL_DE_ESPERA[n].titulo.toLowerCase()}
                </span>
              ) : null,
            )}
          </div>
          {vacantes.map((vid) => {
            const xs = items.filter((p) => p.vacante_id === vid);
            return (
              <div key={vid} style={{ marginTop: 10 }}>
                <p style={{ margin: "0 0 2px", fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.muted }}>{xs[0].vacante_titulo}</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                  {xs.map((p) => (
                    <li key={p.postulacion_id} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <Link href={`/recruiter/vacancies/${p.vacante_id}?candidate=${p.postulacion_id}`} className="lp-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 8px", margin: "0 -8px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.es_super_like ? "★ " : ""}{p.estudiante_nombre}</span>
                          <span style={{ display: "block", fontSize: 12, color: C.muted }}>{p.etiqueta_reclutador} · {textoDeEspera(p.espera).split(" · ")[1]}</span>
                        </span>
                        <EsperaChip espera={p.espera} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}

function Lista({ titulo, vacio, children }: { titulo: string; vacio: string; children: ReactNode[] }) {
  return (
    <section>
      <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 8px" }}>{titulo}</h2>
      {children.length ? <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>{children}</ul> : <p style={{ margin: 0, fontSize: 14, color: C.muted }}>{vacio}</p>}
    </section>
  );
}

function Fila({ href, titulo, sub }: { href: string; titulo: string; sub: string }) {
  return (
    <li style={{ borderBottom: `1px solid ${C.border}` }}>
      <Link href={href} className="lp-row" style={{ display: "block", padding: "10px 8px", margin: "0 -8px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{titulo}</span>
        <span style={{ display: "block", fontSize: 12, color: C.muted }}>{sub}</span>
      </Link>
    </li>
  );
}
