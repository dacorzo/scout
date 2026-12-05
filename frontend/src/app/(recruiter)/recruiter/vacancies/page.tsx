"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { ESTADO_VACANTE, fecha, lugarYTipo } from "@/lib/format";
import type { EstadoVacante, Page as Pagina, VacanteEnLista } from "@/lib/types";
import { BtnLink, C, ErrorBox, Loading, Modal, Notice, Page, Btn } from "@/components/ui";
import { VacancyActions } from "@/components/VacancyActions";

type Filtro = "todas" | EstadoVacante;
const FILTROS: { key: Filtro; label: string; empty: string }[] = [
  { key: "todas", label: "Todas", empty: "Todavía no tienes vacantes. Publica la primera para empezar a recibir interesados." },
  { key: "activa", label: "Publicadas", empty: "No tienes vacantes publicadas." },
  { key: "pausada", label: "Pausadas", empty: "No tienes vacantes pausadas." },
  { key: "borrador", label: "Borradores", empty: "No tienes borradores." },
  { key: "cerrada", label: "Cerradas", empty: "No tienes vacantes cerradas." },
];

const CSS = `
.mv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
.mv-title:hover { text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 760px) { .mv-grid { grid-template-columns: 1fr; } }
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
    <Page eyebrow={s.empresa.nombre} title="Mis vacantes" actions={<BtnLink kind="primary" href="/recruiter/vacancies/new">+ Publicar vacante</BtnLink>}>
      <style>{CSS}</style>
      {!verificada && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Tu empresa está en revisión: todavía no puedes publicar vacantes">
            Puedes preparar borradores; los publicas en cuanto Scout verifique tu empresa. <Link href="/recruiter/company" style={{ color: C.forest, fontWeight: 600 }}>Ver perfil de empresa</Link>
          </Notice>
        </div>
      )}
      <div role="tablist" aria-label="Filtrar por estado" className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20 }}>
        {FILTROS.map((x) => (
          <button
            key={x.key}
            role="tab"
            aria-selected={filtro === x.key}
            type="button"
            onClick={() => router.replace(x.key === "todas" ? "/recruiter/vacancies" : `/recruiter/vacancies?estado=${x.key}`)}
            style={{ height: 36, padding: "0 14px", borderRadius: 18, border: `1px solid ${filtro === x.key ? C.forest : C.border}`, background: filtro === x.key ? C.forest : "#fff", color: filtro === x.key ? C.off : C.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {x.label}
          </button>
        ))}
      </div>
      {msg && (
        <div role="status" style={{ marginBottom: 16 }}>
          <Notice tone={msg.tone}>{msg.text}</Notice>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={() => load()} />}
      {!items && !error && <Loading />}
      {items?.length === 0 && (
        <div style={{ padding: "40px 0", textAlign: "center" }}>
          <p style={{ margin: "0 0 16px", fontSize: 16, color: C.muted }}>{FILTROS.find((x) => x.key === filtro)!.empty}</p>
          {filtro === "todas" && <BtnLink kind="dark" href="/recruiter/vacancies/new">Publicar mi primera vacante</BtnLink>}
        </div>
      )}
      {items && items.length > 0 && (
        <div className="mv-grid">
          {items.map((v) => (
            <VacancyCard key={v.id} v={v} onDone={onDone} onError={(t) => setMsg({ tone: "error", text: t })} onBorrar={() => setBorrar(v)} />
          ))}
        </div>
      )}
      {next && (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Btn onClick={() => load(next)}>Ver más</Btn>
        </div>
      )}
      {borrar && (
        <Modal
          title="¿Borrar este borrador?"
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
    </Page>
  );
}

function VacancyCard({ v, onDone, onError, onBorrar }: { v: VacanteEnLista; onDone: (t: string, nueva?: VacanteEnLista) => void; onError: (t: string) => void; onBorrar: () => void }) {
  const dark = v.estado === "activa";
  const fg = dark ? C.off : C.ink;
  const sub = dark ? "rgba(245,245,240,0.7)" : C.muted;
  const href = v.estado === "borrador" ? `/recruiter/vacancies/${v.id}/edit` : `/recruiter/vacancies/${v.id}`;
  const r = v.resumen;
  const lugar = [v.departamento, lugarYTipo(v)].filter(Boolean).join(" · ");
  const cuando =
    v.estado === "borrador" ? `Borrador · creado ${fecha(v.creada_en)}` : v.estado === "cerrada" ? `Cerrada ${fecha(v.cerrada_en)}` : `${ESTADO_VACANTE[v.estado]} · desde ${fecha(v.publicada_en)}`;
  return (
    <article data-testid={`vacante-${v.id}`} style={{ background: dark ? C.forest : v.estado === "borrador" ? "#ecece6" : "#fff", color: fg, border: v.estado === "borrador" ? "1px dashed #b5b5ad" : `1px solid ${dark ? "transparent" : C.border}`, borderRadius: 14, padding: 22, display: "flex", flexDirection: "column", gap: 10, minHeight: 230 }}>
      <span style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: sub }}>{cuando}</span>
      <Link href={href} className="mv-title" style={{ color: fg, textDecoration: "none", fontSize: 22, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.15, overflowWrap: "anywhere" }}>
        {v.titulo}
      </Link>
      {lugar && <span style={{ fontSize: 13, color: sub }}>{lugar}</span>}
      {v.fecha_limite && v.estado !== "cerrada" && <span style={{ fontSize: 13, color: sub }}>Aplican hasta el {fecha(v.fecha_limite)}</span>}
      <span style={{ flex: 1 }} />
      {v.estado === "borrador" ? (
        <p style={{ margin: 0, fontSize: 13, color: sub }}>Sin publicar. Al seguirlo verás qué le falta para publicarse.</p>
      ) : (
        r && (
          <dl style={{ margin: 0, display: "flex", gap: 24, flexWrap: "wrap" }}>
            {[
              ["Interesados", r.interesados],
              ["Aplicaron", r.aplicaron],
              ["Por revisar", r.por_revisar],
            ].map(([l, n]) => (
              <div key={l as string} style={{ display: "flex", flexDirection: "column-reverse", gap: 4 }}>
                <dd style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }}>{n}</dd>
                <dt style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: sub }}>{l}</dt>
              </div>
            ))}
          </dl>
        )
      )}
      <div className="m-wrap" style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, borderTop: `1px solid ${dark ? "rgba(245,245,240,0.15)" : C.border}` }}>
        <BtnLink small kind={dark ? "primary" : "dark"} href={href}>{v.estado === "borrador" ? "Seguir editando" : "Ver candidatos"}</BtnLink>
        <VacancyActions v={v} onDone={onDone} onError={onError} onBorrar={onBorrar} />
      </div>
    </article>
  );
}
