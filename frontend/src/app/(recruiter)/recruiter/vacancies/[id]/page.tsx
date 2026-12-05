"use client";

import { Suspense, use, useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { CAMPO_VACANTE, DOCUMENTO, ESTADO_VACANTE, fecha, lugarYTipo, sueldo } from "@/lib/format";
import type { Vacante, VacanteEnLista } from "@/lib/types";
import { Badge, BtnLink, C, ErrorBox, H2, Loading, Notice, Page } from "@/components/ui";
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
        <Loading />
      </Page>
    );

  const r = v.resumen;
  const verificada = s.empresa.estado_verificacion === "verificada";
  const sub = [v.departamento, lugarYTipo(v), v.fecha_limite ? `Aplican hasta el ${fecha(v.fecha_limite)}` : null].filter(Boolean).join(" · ");
  const estadoTexto: Record<Vacante["estado"], ReactNode> = {
    borrador: (
      <>
        Este borrador todavía no lo ve ningún estudiante.
        {v.faltan_para_publicar.length > 0 && <> Para publicarlo falta: {v.faltan_para_publicar.map((c) => CAMPO_VACANTE[c] ?? c).join(", ")}.</>}
      </>
    ),
    activa: <>Publicada desde el {fecha(v.publicada_en)}: los estudiantes la ven en Descubrir.</>,
    pausada: <>Pausada: no sale en Descubrir. Quien ya estaba en el proceso sigue en él.</>,
    cerrada: <>Cerrada el {fecha(v.cerrada_en)}: ya no recibe interesados. Para reabrirla, duplícala.</>,
  };

  return (
    <Page
      eyebrow={
        <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
          <Link href="/recruiter/vacancies" style={{ color: C.muted, textDecoration: "none" }}>← Mis vacantes</Link>
          <Badge tone={v.estado === "activa" ? "ok" : v.estado === "pausada" ? "warn" : "neutral"}>{ESTADO_VACANTE[v.estado]}</Badge>
        </span>
      }
      title={v.titulo}
      actions={
        <>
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
        </>
      }
      below={sub && <p style={{ margin: "-12px 0 20px", fontSize: 15, color: C.muted }}>{sub}</p>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
        <Notice tone={v.estado === "activa" ? "ok" : "info"}>{estadoTexto[v.estado]}</Notice>
        {!verificada && (v.estado === "borrador" || v.estado === "pausada") && (
          <Notice tone="warn" title="Tu empresa está en revisión">
            No puedes {v.estado === "borrador" ? "publicar" : "reanudar"} vacantes hasta que Scout la verifique.
          </Notice>
        )}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </div>

      {r && v.estado !== "borrador" && (
        <dl className="m-2col" style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 12, margin: "0 0 24px" }}>
          {(
            [
              ["Interesados", r.interesados],
              ["Aplicaron", r.aplicaron],
              ["Por revisar", r.por_revisar],
              ["Super likes", r.super_likes],
              ["Vistas esta semana", r.visualizaciones_semana],
              [v.estado === "cerrada" ? "Vistas en total" : "Días para cerrar", v.estado === "cerrada" ? r.visualizaciones : r.dias_restantes ?? "—"],
            ] as [string, number | string][]
          ).map(([l, n]) => (
            <div key={l} style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px" }}>
              <dt style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: C.muted }}>{l}</dt>
              <dd style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em" }}>{n}</dd>
            </div>
          ))}
        </dl>
      )}

      <div role="tablist" style={{ display: "flex", gap: 24, borderBottom: `1px solid ${C.border}`, marginBottom: 24 }}>
        {(["candidatos", "detalles"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            style={{ padding: "0 0 10px", border: 0, borderBottom: `3px solid ${tab === k ? C.forest : "transparent"}`, background: "transparent", fontSize: 15, fontWeight: tab === k ? 800 : 500, color: tab === k ? C.ink : C.muted, cursor: "pointer" }}
          >
            {k === "candidatos" ? "Candidatos" : "Detalles de la vacante"}
          </button>
        ))}
      </div>
      {tab === "candidatos" ? <Candidatos vacante={v} onChanged={load} /> : <Detalles v={v} />}
    </Page>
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
