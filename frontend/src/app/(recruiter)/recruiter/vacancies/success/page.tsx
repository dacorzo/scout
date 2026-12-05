"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { fecha, lugarYTipo, sueldo } from "@/lib/format";
import type { Vacante } from "@/lib/types";
import { BtnLink, C, ErrorBox, Loading, Page } from "@/components/ui";

/** D20: sólo con el id de la vacante recién publicada; muestra sus datos reales, sin números inventados. */
export default function SuccessPage() {
  return (
    <Suspense fallback={null}>
      <Success />
    </Suspense>
  );
}

function Success() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [v, setV] = useState<Vacante | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !/^\d+$/.test(id)) {
      router.replace("/recruiter/vacancies");
      return;
    }
    api<Vacante>(`/reclutador/vacantes/${id}`)
      .then((x) => (x.estado === "activa" ? setV(x) : router.replace(`/recruiter/vacancies/${x.id}`)))
      .catch((e) => setError(errorMessage(e)));
  }, [id, router]);

  if (error) return <Page title="Vacante publicada"><ErrorBox message={error} /></Page>;
  if (!v) return <Page title=""><Loading /></Page>;
  const datos = [
    ["Dónde", lugarYTipo(v)],
    ["Sueldo", sueldo(v.sueldo_minimo, v.sueldo_maximo, v.sueldo_visible)],
    ["Publicada", fecha(v.publicada_en)],
    ["Aplican hasta", v.fecha_limite ? fecha(v.fecha_limite) : "Sin fecha límite"],
    ["Preguntas", v.preguntas.length ? `${v.preguntas.length}` : "Ninguna"],
  ].filter(([, x]) => x);
  return (
    <Page eyebrow="¡Listo!" title={`«${v.titulo}» ya está publicada`}>
      <p style={{ margin: "0 0 24px", fontSize: 16, lineHeight: 1.5, color: C.muted, maxWidth: 620 }}>
        Los estudiantes ya la pueden ver en Descubrir. Te avisaremos en la campanita cuando alguien muestre interés.
      </p>
      <dl className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, margin: "0 0 28px" }}>
        {datos.map(([l, x]) => (
          <div key={l} style={{ background: "#fff", border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 }}>
            <dt style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.muted }}>{l}</dt>
            <dd style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 700 }}>{x}</dd>
          </div>
        ))}
      </dl>
      <div className="m-wrap" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <BtnLink kind="dark" href={`/recruiter/vacancies/${v.id}`}>Ver la vacante</BtnLink>
        <BtnLink href="/recruiter/vacancies">Mis vacantes</BtnLink>
        <BtnLink kind="ghost" href="/recruiter/vacancies/new">Publicar otra</BtnLink>
      </div>
    </Page>
  );
}
