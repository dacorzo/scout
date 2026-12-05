"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { useReady } from "@/lib/session";
import { MODALIDAD, fecha } from "@/lib/format";
import type { EstudianteTarjeta, Modalidad, Page as Pagina } from "@/lib/types";
import { Btn, C, CatalogPicker, ErrorBox, Field, inputStyle, Loading, Notice, Page, type Opcion } from "@/components/ui";

/** Candidatos: buscar estudiantes (R14) y los guardados de la empresa, cada uno en su lista. */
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
  const tab = useSearchParams().get("lista") === "guardados" ? "guardados" : "buscar";
  if (!s) return null;
  const verificada = s.empresa.estado_verificacion === "verificada";
  return (
    <Page eyebrow={s.empresa.nombre} title="Candidatos">
      <p style={{ margin: "-8px 0 18px", fontSize: 14, color: C.muted }}>Los candidatos de cada vacante están en su tablero (Mis vacantes → la vacante). Aquí buscas estudiantes y ves los que guardaste.</p>
      <div role="tablist" style={{ display: "flex", gap: 24, borderBottom: `1px solid ${C.border}`, marginBottom: 20 }}>
        {(["buscar", "guardados"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => router.replace(k === "buscar" ? "/recruiter/candidates" : "/recruiter/candidates?lista=guardados")} style={{ padding: "0 0 10px", border: 0, borderBottom: `3px solid ${tab === k ? C.forest : "transparent"}`, background: "transparent", fontSize: 15, fontWeight: tab === k ? 800 : 500, color: tab === k ? C.ink : C.muted, cursor: "pointer" }}>
            {k === "buscar" ? "Buscar estudiantes" : "Guardados"}
          </button>
        ))}
      </div>
      {tab === "buscar" ? verificada ? <Buscar /> : <Notice tone="warn" title="Buscar estudiantes pide tu empresa verificada">Tu empresa está en revisión. En cuanto Scout la verifique podrás buscar e invitar estudiantes.</Notice> : <Guardados />}
    </Page>
  );
}

function Lista({ items, next, onMore, vacio }: { items: EstudianteTarjeta[] | null; next: string | null; onMore: () => void; vacio: string }) {
  if (!items) return <Loading />;
  if (!items.length) return <p style={{ color: C.muted }}>{vacio}</p>;
  return (
    <>
      <ul className="m-stack" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
        {items.map((t) => (
          <li key={t.id}>
            <Link href={`/recruiter/candidates/${t.id}`} data-testid={`estudiante-${t.id}`} style={{ display: "block", height: "100%", boxSizing: "border-box", background: "#fff", border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, color: C.ink, textDecoration: "none" }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{t.nombre_completo}</span>
              <span style={{ display: "block", marginTop: 4, fontSize: 13, color: C.muted }}>{[t.universidad?.siglas || t.universidad?.nombre, t.carrera?.nombre, t.semestre ? `${t.semestre}.º semestre` : null].filter(Boolean).join(" · ")}</span>
              {t.ciudad && <span style={{ display: "block", fontSize: 13, color: C.muted }}>{t.ciudad.nombre}</span>}
              {t.bio && <span style={{ display: "block", marginTop: 8, fontSize: 13 }}>{t.bio}</span>}
              {t.guardado_en && <span style={{ display: "block", marginTop: 8, fontSize: 12, color: C.muted }}>Guardado el {fecha(t.guardado_en)}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {next && (
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <Btn onClick={onMore}>Ver más</Btn>
        </div>
      )}
    </>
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
    <>
      <form onSubmit={buscar} className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, alignItems: "end", marginBottom: 20 }}>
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
    </>
  );
}
