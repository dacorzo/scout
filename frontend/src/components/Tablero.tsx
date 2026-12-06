"use client";

import { useState } from "react";
import MoveBlockedToast from "@/components/MoveBlockedToast";
import { PIPELINE_DRAG_CSS, dropZoneStyle, usePipelineDrag } from "@/components/usePipelineDrag";
import { iniciales } from "@/lib/format";
import type { EstadoPostulacion, PostulacionEnLista } from "@/lib/types";

/**
 * Tablero de candidatos con el diseño original (columnas sin fondo, tarjetas redondas, verde oscuro
 * para match alto, «Sin candidatos» punteado, Rechazados abajo como zona para soltar).
 * Sólo dibuja y arrastra: qué pasa al soltar lo decide quien lo usa (`onMover` abre la ventana del
 * paso, que llama al backend). Mover desde el teclado: se abre la tarjeta y se usan sus botones.
 */

export const COLUMNAS: EstadoPostulacion[] = ["interesado", "invitado", "aplico", "entrevista", "oferta", "contratado"];
export const CERRADOS: EstadoPostulacion[] = ["rechazado", "declinado", "retirado"];
// Por si una columna está vacía y no hay tarjeta de donde leer su etiqueta: la misma tabla G2 del backend
export const G2: Record<EstadoPostulacion, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró" };
/** A qué columnas puede mover la empresa (cada una tiene su llamada); a las demás las mueve el estudiante. */
export const MOVIBLES: EstadoPostulacion[] = ["invitado", "entrevista", "oferta"];
export const SIN_LLAMADA: Partial<Record<EstadoPostulacion, string>> = {
  interesado: "«Mostró interés» lo pone el estudiante desde la app.",
  aplico: "Pasa a «Aplicó» cuando el estudiante manda su aplicación.",
  contratado: "Pasa a «Contratado» cuando el estudiante acepta la oferta.",
};

/** Match (CLAUDE.md): Alta ≥ 85 · Media 70–84 · Baja < 70; el backend manda la compatibilidad */
const TIER = {
  alta: { label: "Alta", dot: "#3f7a1c" },
  media: { label: "Media", dot: "#f0a500" },
  baja: { label: "Baja", dot: "#a3a39d" },
} as const;

type Drag = { id: number };

export function Tablero({
  items,
  onOpen,
  onMover,
  conVacante,
  filtrando,
}: {
  items: PostulacionEnLista[];
  onOpen: (p: PostulacionEnLista) => void;
  /** Soltó la tarjeta en otra columna (o en Rechazados): abre la ventana de ese paso */
  onMover: (p: PostulacionEnLista, destino: EstadoPostulacion) => void;
  /** En el Panel (varias vacantes): el nombre de la vacante en cada tarjeta */
  conVacante?: Record<number, string>;
  filtrando?: boolean;
}) {
  const [bloqueado, setBloqueado] = useState<{ title: string; detail: string; at: number } | null>(null);
  const titulo = (e: EstadoPostulacion) => items.find((p) => p.estado === e)?.etiqueta_reclutador ?? G2[e];

  const drag = usePipelineDrag<Drag>({
    onDrop: (item, fromCol, toCol) => {
      const p = items.find((x) => x.id === item.id);
      if (!p || toCol === null) return false;
      if (toCol === "reject") {
        onMover(p, "rechazado");
        return true;
      }
      const destino = COLUMNAS[toCol];
      if (destino === p.estado) return false;
      if (!MOVIBLES.includes(destino)) {
        setBloqueado({ title: `No puedes mover a ${p.estudiante.nombre_completo.split(" ")[0]} a ${titulo(destino)}`, detail: SIN_LLAMADA[destino] ?? "", at: Date.now() });
        return false;
      }
      onMover(p, destino);
      return true;
    },
  });
  const desde = drag.dragFrom !== null ? COLUMNAS[drag.dragFrom] : null;
  const estado = (col: EstadoPostulacion) => (!desde || desde === col ? "none" : MOVIBLES.includes(col) ? "allowed" : "blocked");
  const cerrados = items.filter((p) => CERRADOS.includes(p.estado));

  return (
    <>
      <style>{PIPELINE_DRAG_CSS}</style>
      <div className="m-kanban" ref={drag.gridRef} role="list" aria-label="Tablero de candidatos" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNAS.length}, minmax(0, 1fr))`, gap: 16, alignItems: "stretch", ["--kanban-cols" as string]: COLUMNAS.length }}>
        {COLUMNAS.map((col, i) => {
          const xs = items.filter((p) => p.estado === col);
          return (
            <section key={col} data-testid={`col-${col}`} aria-label={titulo(col)} ref={drag.colRef(i)} style={{ minWidth: 0, ...dropZoneStyle(estado(col), drag.over === i) }}>
              <h3 style={{ margin: "0 0 12px", padding: "0 2px 8px", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, borderBottom: "1px solid rgba(13,13,13,0.12)" }}>
                <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-0.01em" }}>{titulo(col)}</span>
                <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{xs.length}</span>
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {xs.length === 0 ? (
                  <div style={{ minHeight: 96, border: "1px dashed #c9c9c3", borderRadius: 25, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#a3a39d", textAlign: "center", padding: 8 }}>
                    {filtrando ? "Ninguno con este filtro" : "Sin candidatos"}
                  </div>
                ) : (
                  xs.map((p) => (
                    <Tarjeta key={p.id} p={p} vacante={conVacante?.[p.vacante_id]} arrastrando={drag.dragFrom !== null} onOpen={() => onOpen(p)} onDragStart={(e) => drag.startDrag(e, { id: p.id }, i)} />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Rechazados (y quien declinó o se retiró): también la zona para soltar y rechazar */}
      <section
        data-testid="zona-rechazar"
        aria-labelledby="rechazados-t"
        ref={(el) => {
          drag.rejectRef.current = el;
        }}
        style={{ margin: "24px -8px -8px", padding: 8, borderRadius: 16, outline: drag.over === "reject" ? "2px dashed #c0392b" : "2px solid transparent", background: drag.over === "reject" ? "rgba(192,57,43,0.06)" : "transparent", transition: "outline-color .1s, background .1s" }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <h3 id="rechazados-t" style={{ margin: 0, fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: drag.over === "reject" ? "#c0392b" : "#6b6b6b" }}>Fuera del proceso</h3>
          <span style={{ fontSize: 11, color: "#a3a39d" }}>Arrastra aquí para rechazar</span>
        </div>
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 12 }}>
          {cerrados.length === 0 ? (
            <div style={{ flex: 1, minHeight: 72, border: `1px dashed ${drag.dragFrom !== null ? "#e8a79d" : "#c9c9c3"}`, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: drag.dragFrom !== null ? "#c0392b" : "#a3a39d" }}>
              {drag.dragFrom !== null ? "Suelta aquí para rechazar" : filtrando ? "Nadie fuera del proceso con este filtro" : "Nadie fuera del proceso"}
            </div>
          ) : (
            cerrados.map((p) => (
              <button
                key={p.id}
                type="button"
                className="kc"
                onClick={() => onOpen(p)}
                aria-label={`Ver a ${p.estudiante.nombre_completo}, ${p.etiqueta_reclutador}`}
                style={{ background: "#f5f5f0", border: "1px solid #e8e8e3", borderRadius: 14, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer", fontFamily: "inherit", textAlign: "left", color: "#0d0d0d" }}
              >
                <span aria-hidden style={{ flex: "none", width: 36, height: 36, borderRadius: "50%", background: "#e8e8e3", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>{iniciales(p.estudiante.nombre_completo)}</span>
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{p.estudiante.nombre_completo}</span>
                  <span style={{ fontSize: 12, color: "#6b6b6b" }}>{[p.etiqueta_reclutador, conVacante?.[p.vacante_id]].filter(Boolean).join(" · ")}</span>
                </span>
                {p.porcentaje_match != null && <span style={{ marginLeft: "auto", paddingLeft: 12, fontSize: 14, fontWeight: 700, color: "#6b6b6b" }}>{p.porcentaje_match}%</span>}
              </button>
            ))
          )}
        </div>
      </section>

      {bloqueado && <MoveBlockedToast key={bloqueado.at} title={bloqueado.title} detail={bloqueado.detail} onClose={() => setBloqueado(null)} />}
    </>
  );
}

function Tarjeta({ p, vacante, arrastrando, onOpen, onDragStart }: { p: PostulacionEnLista; vacante?: string; arrastrando: boolean; onOpen: () => void; onDragStart: (e: React.PointerEvent<HTMLElement>) => void }) {
  const dark = p.compatibilidad === "alta";
  const sub = dark ? "rgba(245,245,240,0.6)" : "#6b6b6b";
  const tier = p.compatibilidad ? TIER[p.compatibilidad] : null;
  const datos = [vacante, p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º sem.` : null].filter(Boolean).join(" · ");
  return (
    <article
      data-testid={`tarjeta-${p.id}`}
      role="button"
      tabIndex={0}
      aria-label={`Ver a ${p.estudiante.nombre_completo}${p.porcentaje_match != null ? `, ${p.porcentaje_match}% de match` : ""}. Arrastra para moverlo de etapa.`}
      className={`kc${dark ? " kc-dark" : ""}`}
      onClick={onOpen}
      onPointerDown={onDragStart}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{ background: dark ? "#103713" : "#ffffff", color: dark ? "#f5f5f0" : "#0d0d0d", border: `1px solid ${dark ? "transparent" : "#e8e8e3"}`, borderRadius: 25, padding: 16, cursor: arrastrando ? "grabbing" : "grab", touchAction: "none", userSelect: "none" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span aria-hidden style={{ flex: "none", width: 32, height: 32, borderRadius: 16, background: dark ? "#1a4a1e" : "#e8e8e3", color: dark ? "#abeb68" : "#0d0d0d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600 }}>{iniciales(p.estudiante.nombre_completo)}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.estudiante.nombre_completo}</span>
        {p.es_super_like && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill={dark ? "#abeb68" : "#103713"} aria-label="Super like" role="img" style={{ flex: "none" }}>
            <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
          </svg>
        )}
      </div>
      {datos && <p style={{ margin: "8px 0 0", fontSize: 12, color: sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{datos}</p>}
      <p style={{ margin: "10px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
        {tier && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: dark ? "#abeb68" : tier.dot, flexShrink: 0 }} />}
        {p.porcentaje_match != null && <span style={{ fontWeight: 700 }}>{p.porcentaje_match}%</span>}
        {tier && <span style={{ color: sub }}>· {tier.label}</span>}
        {!p.revisada_en && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: dark ? "#abeb68" : "#3f7a1c" }}>Nuevo</span>}
      </p>
    </article>
  );
}
