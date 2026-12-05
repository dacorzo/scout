"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { Page, PostulacionEnLista, Vacante } from "@/lib/types";
import { C, ErrorBox, Loading } from "@/components/ui";

/** Postulaciones de la vacante (el tablero completo llega en la etapa 5). */
export default function Candidatos({ vacante }: { vacante: Vacante; onChanged: () => void }) {
  const [items, setItems] = useState<PostulacionEnLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Page<PostulacionEnLista>>(`/reclutador/vacantes/${vacante.id}/postulaciones?limite=100`).then((p) => setItems(p.elementos)).catch((e) => setError(errorMessage(e)));
  }, [vacante.id]);
  if (error) return <ErrorBox message={error} />;
  if (!items) return <Loading />;
  if (!items.length) return <p style={{ color: C.muted }}>Todavía no hay candidatos en esta vacante.</p>;
  return (
    <ul>
      {items.map((p) => (
        <li key={p.id}>
          {p.estudiante.nombre_completo} · {p.etiqueta_reclutador}
        </li>
      ))}
    </ul>
  );
}
