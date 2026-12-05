"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { apiAll, api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { fecha, fechaHora, hace, lugarYTipo } from "@/lib/format";
import type { EstadoVacante, Panel, VacanteEnLista } from "@/lib/types";
import { BtnLink, C, ErrorBox, Loading, Notice } from "@/components/ui";

/**
 * Panel (fallas 10, 15, 19): las cifras salen de GET /reclutador/panel y las vacantes de
 * GET /reclutador/vacantes, separadas por estado. Nada se calcula ni se inventa aquí.
 */

const GRUPOS: { estado: EstadoVacante; titulo: string; vacio: string }[] = [
  { estado: "activa", titulo: "Publicadas", vacio: "No tienes vacantes publicadas." },
  { estado: "pausada", titulo: "Pausadas", vacio: "Ninguna pausada." },
  { estado: "borrador", titulo: "Borradores", vacio: "Ningún borrador." },
  { estado: "cerrada", titulo: "Cerradas", vacio: "Ninguna cerrada." },
];

const CSS = `
.db-stats { display: grid; grid-template-columns: minmax(0,2fr) repeat(3, minmax(0,1fr)); }
.db-stats > div + div { padding: 0 28px; border-left: 1px solid rgba(245,245,240,0.15); }
.db-main { display: grid; grid-template-columns: minmax(0,1fr) 320px; gap: 40px; }
.db-row:hover { background: #ecece6; }
@media (max-width: 760px) {
  .db-stats { grid-template-columns: 1fr 1fr; gap: 20px; }
  .db-stats > div:first-child { grid-column: 1 / -1; }
  .db-stats > div + div { padding: 0; border-left: 0; }
  .db-main { grid-template-columns: 1fr; }
  .db-hello { font-size: 36px !important; }
}
`;

export default function DashboardPage() {
  const s = useReady();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [vacantes, setVacantes] = useState<VacanteEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([api<Panel>("/reclutador/panel"), apiAll<VacanteEnLista>("/reclutador/vacantes")])
      .then(([p, v]) => {
        setPanel(p);
        setVacantes(v);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  if (!s) return null;
  const r = panel?.resumen;
  const nombre = s.yo.nombre_completo.split(" ")[0];
  const verificada = s.empresa.estado_verificacion === "verificada";
  const stat = (label: string, value: ReactNode, sub?: ReactNode) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <p style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime, margin: 0 }}>{label}</p>
      <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 0.9, color: C.off }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: "rgba(245,245,240,0.65)" }}>{sub}</span>}
    </div>
  );

  // Primeros pasos (falla 15): cada paso dice si ya está hecho con datos reales
  const pasos = [
    { titulo: "Confirma tu correo", detalle: "Abre el enlace que te mandamos al registrarte.", hecho: s.user.emailConfirmed },
    { titulo: "Completa el perfil de tu empresa", detalle: "Descripción y logo: es lo primero que ven los estudiantes.", hecho: !!(s.empresa.descripcion && s.empresa.logo_url), href: "/recruiter/company", cta: "Ir al perfil" },
    { titulo: "Publica tu primera vacante", detalle: verificada ? "Así empiezas a recibir interesados." : "La publicas en cuanto Scout verifique tu empresa.", hecho: !!vacantes?.some((v) => v.estado !== "borrador"), href: "/recruiter/vacancies/new", cta: "Publicar" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <style>{CSS}</style>
      <div className="m-pad" style={{ padding: "32px 40px 44px" }}>
        <h1 className="db-hello" style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1, color: C.off, margin: "0 0 28px" }}>Hola, {nombre}</h1>
        {r ? (
          <div className="db-stats">
            <div style={{ paddingRight: 40, display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime, margin: 0 }}>Candidatos activos</p>
              <span style={{ fontSize: 64, fontWeight: 800, letterSpacing: "-0.045em", lineHeight: 0.9, color: C.off }}>{r.candidatos_activos}</span>
              <div style={{ display: "flex", gap: 20, fontSize: 13, color: "rgba(245,245,240,0.65)", flexWrap: "wrap" }}>
                <span><strong style={{ color: C.lime }}>{r.candidatos_nuevos_semana}</strong> nuevos esta semana</span>
                <span><strong style={{ color: C.off }}>{r.sin_revisar}</strong> sin revisar</span>
                <span><strong style={{ color: C.amber }}>{r.esperan_mas_de_7_dias}</strong> esperan más de 7 días</span>
              </div>
            </div>
            {stat("Vacantes publicadas", r.vacantes_activas)}
            {stat("Entrevistas esta semana", r.entrevistas_semana)}
            {panel && stat("Invitaciones este mes", `${panel.invitaciones.usadas}/${panel.invitaciones.cupo}`, "usadas de tu cupo")}
          </div>
        ) : (
          !error && <p style={{ color: "rgba(245,245,240,0.6)", margin: 0 }}>Cargando…</p>
        )}
      </div>

      <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", padding: "32px 40px 48px", color: C.ink }}>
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
        </div>

        {vacantes && !pasos.every((p) => p.hecho) && (
          <section aria-labelledby="db-pasos" className="m-stack" style={{ marginBottom: 32, background: C.forest, color: C.off, borderRadius: 20, padding: "24px 28px", display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.4fr)", gap: 28 }}>
            <div>
              <p style={{ margin: 0, fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: C.lime }}>
                Primeros pasos · {pasos.filter((p) => p.hecho).length} de {pasos.length}
              </p>
              <h2 id="db-pasos" style={{ margin: "10px 0 0", fontSize: 26, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Termina de preparar tu cuenta</h2>
            </div>
            <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 14 }}>
              {pasos.map((p, i) => (
                <li key={p.titulo} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <span aria-hidden style={{ width: 26, height: 26, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: p.hecho ? C.lime : "transparent", color: p.hecho ? C.forest : "rgba(245,245,240,0.7)", border: p.hecho ? "none" : "1.5px solid rgba(245,245,240,0.3)" }}>
                    {p.hecho ? "✓" : i + 1}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 15, fontWeight: 600, textDecoration: p.hecho ? "line-through" : "none", color: p.hecho ? "rgba(245,245,240,0.55)" : C.off }}>
                      {p.titulo}
                      {p.hecho && <span className="su-sr" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}> (listo)</span>}
                    </span>
                    {!p.hecho && <span style={{ display: "block", fontSize: 13, color: "rgba(245,245,240,0.65)" }}>{p.detalle}</span>}
                  </span>
                  {p.href && !p.hecho && <BtnLink small kind="primary" href={p.href}>{p.cta}</BtnLink>}
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="db-main">
          <div>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.035em", margin: 0 }}>Tus vacantes</h2>
              <BtnLink small kind="dark" href="/recruiter/vacancies/new">+ Publicar vacante</BtnLink>
            </div>
            {!vacantes && !error && <Loading />}
            {vacantes?.length === 0 && <p style={{ color: C.muted }}>Todavía no tienes vacantes. Empieza con la primera: se guarda como borrador mientras la llenas.</p>}
            {vacantes && vacantes.length > 0 &&
              GRUPOS.map((g) => {
                const xs = vacantes.filter((v) => v.estado === g.estado);
                return (
                  <section key={g.estado} data-testid={`grupo-${g.estado}`} style={{ marginBottom: 22 }}>
                    <h3 style={{ margin: "0 0 6px", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", color: C.dark }}>
                      {g.titulo} · {xs.length}
                    </h3>
                    {xs.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 14, color: C.muted }}>{g.vacio}</p>
                    ) : (
                      <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                        {xs.map((v) => (
                          <li key={v.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                            <Link href={v.estado === "borrador" ? `/recruiter/vacancies/${v.id}/edit` : `/recruiter/vacancies/${v.id}`} className="db-row m-wrap" style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 8px", margin: "0 -8px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{v.titulo}</span>
                                <span style={{ display: "block", fontSize: 13, color: C.muted }}>
                                  {[lugarYTipo(v), v.estado !== "cerrada" && v.fecha_limite ? `hasta el ${fecha(v.fecha_limite)}` : null].filter(Boolean).join(" · ") || "Sin datos todavía"}
                                </span>
                              </span>
                              {v.estado === "borrador" ? (
                                <span style={{ fontSize: 13, fontWeight: 600, color: C.forest }}>Seguir editando →</span>
                              ) : (
                                v.resumen && (
                                  <span style={{ fontSize: 13, color: C.muted, whiteSpace: "nowrap" }}>
                                    <strong style={{ color: C.ink }}>{v.resumen.interesados}</strong> interesados · <strong style={{ color: C.ink }}>{v.resumen.por_revisar}</strong> por revisar
                                  </span>
                                )
                              )}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
          </div>

          <aside style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            {panel && (
              <>
                <Lista titulo="Esperan respuesta hace más de 7 días" vacio="Nadie espera más de 7 días.">
                  {panel.esperan_mas_de_7_dias.map((p) => (
                    <Fila key={p.postulacion_id} href={`/recruiter/vacancies/${p.vacante_id}?candidate=${p.postulacion_id}`} titulo={`${p.es_super_like ? "★ " : ""}${p.estudiante_nombre}`} sub={`${p.vacante_titulo} · ${hace(p.interes_en)}`} />
                  ))}
                </Lista>
                <Lista titulo="Entrevistas esta semana" vacio="No hay entrevistas esta semana.">
                  {panel.entrevistas_semana.map((e) => (
                    <Fila key={e.id} href={`/recruiter/vacancies/${e.vacante_id}?candidate=${e.postulacion_id}`} titulo={e.estudiante_nombre} sub={`${e.vacante_titulo} · ${e.inicia_en ? fechaHora(e.inicia_en) : "por agendar"}`} />
                  ))}
                </Lista>
                <Lista titulo="Cierran pronto" vacio="Ninguna cierra en los próximos días.">
                  {panel.cierran_pronto.map((v) => (
                    <Fila key={v.id} href={`/recruiter/vacancies/${v.id}`} titulo={v.titulo} sub={`Cierra el ${fecha(v.fecha_limite)} · ${v.dias_restantes === 0 ? "hoy" : v.dias_restantes === 1 ? "falta 1 día" : `faltan ${v.dias_restantes} días`}`} />
                  ))}
                </Lista>
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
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
      <Link href={href} className="db-row" style={{ display: "block", padding: "10px 8px", margin: "0 -8px", borderRadius: 10, textDecoration: "none", color: "inherit" }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{titulo}</span>
        <span style={{ display: "block", fontSize: 12, color: C.muted }}>{sub}</span>
      </Link>
    </li>
  );
}
