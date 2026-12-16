"use client";

import { Suspense, use, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { CAMPO_VACANTE, DOCUMENTO, ESTADO_VACANTE, fecha, lugarYTipo, sueldo } from "@/lib/format";
import type { Vacante, VacanteEnLista } from "@/lib/types";
import { Badge, BtnLink, C, ErrorBox, H2, Notice, Page } from "@/components/ui";
import { Cargando, Hueso, TableroEsqueleto } from "@/components/Skeleton";
import { goBack } from "@/lib/nav-history";
import { VacancyActions } from "@/components/VacancyActions";
import Candidatos from "./Candidatos";

/** Detalle de vacante (falla 9): todo lo que se muestra es de esta vacante, del backend. */
export default function VacancyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (!/^\d{1,9}$/.test(id)) notFound();
  return (
    <Suspense fallback={null}>
      <Detail id={Number(id)} />
    </Suspense>
  );
}

function Detail({ id }: { id: number }) {
  const s = useReady();
  const router = useRouter();
  const sp = useSearchParams();
  const [v, setV] = useState<Vacante | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<"candidatos" | "detalles">("candidatos");
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(sp.get("guardada") ? { tone: "ok", text: "Cambios guardados." } : null);

  const load = useCallback(() => {
    setError(null);
    api<Vacante>(`/reclutador/vacantes/${id}`)
      .then(setV)
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setMissing(true) : setError(errorMessage(e))));
  }, [id]);
  useEffect(load, [load]);

  if (!s) return null;
  if (missing)
    return (
      <Page title="No encontramos esta vacante">
        <p style={{ margin: "0 0 16px", color: C.muted }}>Puede que la hayan borrado o que sea de otra empresa.</p>
        <BtnLink kind="dark" href="/recruiter/vacancies">Ir a Mis vacantes</BtnLink>
      </Page>
    );
  if (error)
    return (
      <Page title="Vacante">
        <ErrorBox message={error} onRetry={load} />
      </Page>
    );
  if (!v)
    return (
      <Page title="">
        {/* La forma de Detalle de vacante: título, números y el tablero */}
        <Cargando label="Cargando vacante…">
          <Hueso w="55%" h={34} r={8} />
          <Hueso w="40%" h={12} style={{ marginTop: 14 }} />
          <div className="m-2col" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 24, margin: "36px 0 44px" }}>
            {[0, 1, 2, 3, 4].map((k) => (
              <div key={k}>
                <Hueso w="60%" h={9} />
                <Hueso w={56} h={30} style={{ marginTop: 12 }} />
              </div>
            ))}
          </div>
        </Cargando>
        <TableroEsqueleto porBanda />
      </Page>
    );

  const r = v.resumen;
  const verificada = s.empresa.estado_verificacion === "verificada";
  const sub = [v.departamento, lugarYTipo(v), v.fecha_limite ? `Aplican hasta el ${fecha(v.fecha_limite)}` : null].filter(Boolean).join(" · ");
  // Al lado de la insignia del estado (una línea, sin caja)
  const estadoTexto: Record<Vacante["estado"], ReactNode> = {
    borrador: (
      <>
        Todavía no la ve ningún estudiante
        {v.faltan_para_publicar.length > 0 && <> · Para publicarla falta: {v.faltan_para_publicar.map((c) => CAMPO_VACANTE[c] ?? c).join(", ")}</>}
      </>
    ),
    activa: <>Desde el {fecha(v.publicada_en)} · Los estudiantes la ven en Descubrir</>,
    pausada: <>No sale en Descubrir · Quien ya estaba en el proceso sigue en él</>,
    cerrada: <>El {fecha(v.cerrada_en)} · Ya no recibe interesados. Para reabrirla, duplícala</>,
  };

  // Las cinco métricas del diseño original, con los números del backend
  const metricas: { label: string; value: number | string; note?: string; highlight?: boolean }[] = r
    ? [
        { label: "Postulaciones", value: r.postulaciones, note: r.por_revisar ? `${r.por_revisar} por revisar` : undefined },
        { label: "Visualizaciones", value: r.visualizaciones, note: r.visualizaciones_semana ? `+${r.visualizaciones_semana} esta semana` : undefined },
        { label: "Tasa de interés", value: r.tasa_interes == null ? "—" : `${Math.round(r.tasa_interes)}%`, note: r.tasa_interes == null ? "aún sin datos" : "vieron → mostraron interés", highlight: r.tasa_interes != null },
        v.estado === "cerrada"
          ? { label: "Estado", value: "Cerrada", note: v.cerrada_en ? `el ${fecha(v.cerrada_en)}` : undefined }
          : { label: "Días restantes", value: r.dias_restantes ?? "—", note: v.fecha_limite ? `hasta el ${fecha(v.fecha_limite)}` : "sin fecha límite" },
        { label: "Match promedio", value: r.match_promedio == null ? "—" : `${Math.round(r.match_promedio)}%`, note: r.super_likes ? `${r.super_likes} super likes` : undefined },
      ]
    : [];

  return (
    <div className="page-sheet m-pad" style={{ flex: 1, background: C.off, borderRadius: "24px 24px 0 0", boxShadow: "0 -12px 40px rgba(0,0,0,0.28)", color: C.ink, padding: "32px 40px 64px", boxSizing: "border-box", minWidth: 0 }}>
      {/* Regresar */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Link
          href="/recruiter/vacancies"
          aria-label="Volver a Mis vacantes"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            goBack(router, "/recruiter/vacancies");
          }}
          style={{ width: 40, height: 40, borderRadius: 20, border: "1px solid #d4d4cd", color: C.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" /><path d="M11 6l-6 6 6 6" />
          </svg>
        </Link>
        <Badge tone={v.estado === "activa" ? "ok" : v.estado === "pausada" ? "warn" : "neutral"}>{ESTADO_VACANTE[v.estado]}</Badge>
        <span style={{ fontSize: 13, color: C.muted, minWidth: 0 }}>{estadoTexto[v.estado]}</span>
      </div>

      {/* Título y acciones */}
      <div className="m-wrap" style={{ marginTop: 14, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.1, overflowWrap: "anywhere" }}>{v.titulo}</h1>
          {sub && <p style={{ margin: "6px 0 0", fontSize: 13, color: C.muted }}>{sub}</p>}
        </div>
        <div className="m-wrap" style={{ display: "flex", gap: 10, flexWrap: "wrap", flexShrink: 0 }}>
          {v.estado === "borrador" && <BtnLink kind="primary" href={`/recruiter/vacancies/${v.id}/edit`}>Seguir editando</BtnLink>}
          <VacancyActions
            small={false}
            v={v}
            onDone={(t, nueva?: VacanteEnLista) => {
              setMsg({ tone: "ok", text: t });
              if (nueva) router.push(`/recruiter/vacancies/${nueva.id}/edit`);
              else load();
            }}
            onError={(t) => setMsg({ tone: "error", text: t })}
            onBorrar={async () => {
              try {
                await api(`/reclutador/vacantes/${v.id}`, { method: "DELETE" });
                router.push("/recruiter/vacancies");
              } catch (e) {
                setMsg({ tone: "error", text: errorMessage(e) });
              }
            }}
          />
        </div>
      </div>

      {/* Métricas (las del backend) */}
      {metricas.length > 0 && v.estado !== "borrador" && (
        <dl className="m-2col" style={{ margin: "28px 0 0", display: "grid", gridTemplateColumns: `repeat(${metricas.length}, minmax(0, 1fr))` }}>
          {metricas.map((m, i) => (
            <div key={m.label} style={{ padding: "4px 24px", paddingLeft: i === 0 ? 0 : 24, borderLeft: i === 0 ? "none" : `1px solid ${C.border}`, display: "flex", flexDirection: "column-reverse", gap: 8 }}>
              <dd style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1, color: m.highlight ? C.dark : C.ink }}>{m.value}</span>
                {m.note && <span style={{ fontSize: 12, color: C.muted }}>{m.note}</span>}
              </dd>
              <dt style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: C.muted }}>{m.label}</dt>
            </div>
          ))}
        </dl>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 24 }}>
        {!verificada && (v.estado === "borrador" || v.estado === "pausada") && (
          <Notice tone="warn" title="Tu empresa está en revisión">
            No puedes {v.estado === "borrador" ? "publicar" : "reanudar"} vacantes hasta que Scout la verifique.
          </Notice>
        )}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </div>

      <hr style={{ margin: "28px 0 20px", border: 0, borderTop: `1px solid ${C.border}` }} />

      <div role="tablist" style={{ display: "flex", gap: 28, marginBottom: 24 }}>
        {(["candidatos", "detalles"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            className="vd-tab"
            onClick={() => setTab(k)}
            style={{ border: 0, background: "transparent", padding: "4px 0", fontFamily: "inherit", fontSize: 16, fontWeight: tab === k ? 800 : 400, color: tab === k ? C.ink : C.muted, cursor: "pointer", textDecorationLine: tab === k ? "underline" : "none", textDecorationThickness: 2, textUnderlineOffset: 8 }}
          >
            {k === "candidatos" ? "Candidatos" : "Detalles de la vacante"}
          </button>
        ))}
      </div>
      {tab === "candidatos" ? <Candidatos vacante={v} onChanged={load} /> : <Detalles v={v} />}
    </div>
  );
}

function Detalles({ v }: { v: Vacante }) {
  const fila = (l: string, x: ReactNode) =>
    x ? (
      <div key={l} style={{ display: "grid", gridTemplateColumns: "170px minmax(0,1fr)", gap: 12, padding: "10px 0", borderBottom: `1px solid ${C.border}` }} className="m-stack">
        <dt style={{ fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase", color: C.muted }}>{l}</dt>
        <dd style={{ margin: 0, fontSize: 15 }}>{x}</dd>
      </div>
    ) : null;
  const lista = (xs: string[]) => (xs.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{xs.map((x, i) => <li key={i}>{x}</li>)}</ul> : null);
  const texto = (x: string | null) => (x ? <span style={{ whiteSpace: "pre-wrap" }}>{x}</span> : null);
  return (
    <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 40 }}>
      <section>
        <H2>El puesto</H2>
        <dl style={{ margin: 0 }}>
          {fila("Área de interés", v.area_interes?.nombre)}
          {fila("Lugar y tipo", lugarYTipo(v))}
          {fila("Colonia", v.modalidad !== "remoto" && v.colonia)}
          {fila("Horas por semana", v.horas_por_semana)}
          {fila("Sueldo", sueldo(v.sueldo_minimo, v.sueldo_maximo, v.sueldo_visible))}
          {fila("Duración", v.duracion_meses && `${v.duracion_meses} ${v.duracion_meses === 1 ? "mes" : "meses"}`)}
          {fila("Inicio", v.fecha_inicio && fecha(v.fecha_inicio))}
          {fila("Fecha límite", v.fecha_limite && fecha(v.fecha_limite))}
          {fila("Semestre mínimo", v.semestre_minimo && `${v.semestre_minimo}.º`)}
          {fila("Carreras", v.carreras.map((c) => c.nombre).join(", ") || "Cualquiera")}
          {fila("Universidades", v.universidades.map((u) => u.siglas || u.nombre).join(", ") || "Cualquiera")}
          {fila("Indispensables", v.habilidades.filter((h) => h.peso === "necesaria").map((h) => h.nombre).join(", "))}
          {fila("Suman puntos", v.habilidades.filter((h) => h.peso === "suma_puntos").map((h) => h.nombre).join(", "))}
          {fila("Documentos", v.documentos_requeridos.map((d) => DOCUMENTO[d]).join(", "))}
        </dl>
      </section>
      <section>
        <H2>Lo que ve el estudiante</H2>
        <dl style={{ margin: 0 }}>
          {fila("Descripción", texto(v.descripcion))}
          {fila("Candidato ideal", texto(v.candidato_ideal))}
          {fila("Responsabilidades", lista(v.responsabilidades))}
          {fila("Beneficios", lista(v.beneficios))}
          {fila("Así es la vida aquí", texto(v.cultura))}
          {fila(
            "Preguntas",
            v.preguntas.length ? (
              <ol style={{ margin: 0, paddingLeft: 18 }}>
                {v.preguntas.map((p) => (
                  <li key={p.id}>
                    {p.texto}{" "}
                    <span style={{ color: C.muted, fontSize: 13 }}>
                      ({[p.tipo === "si_no" ? "sí / no" : p.tipo === "opcion_multiple" ? p.opciones.map((o) => o.texto).join(" · ") : "texto libre", p.privada ? "privada" : null, !p.privada && !p.obligatoria ? "opcional" : null].filter(Boolean).join("; ")})
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              "Ninguna"
            ),
          )}
        </dl>
      </section>
    </div>
  );
}
