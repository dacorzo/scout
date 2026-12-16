"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { NIVEL_DE_ESPERA, textoDeEspera } from "@/components/Espera";
import MoveBlockedToast from "@/components/MoveBlockedToast";
import { PIPELINE_DRAG_CSS, dropZoneStyle, usePipelineDrag } from "@/components/usePipelineDrag";
import { iniciales } from "@/lib/format";
import type { Compatibilidad, EstadoPostulacion, PostulacionEnLista, Requisito } from "@/lib/types";

/**
 * Tablero de candidatos con el diseño original (columnas sin fondo, tarjetas redondas, verde oscuro
 * para match alto, «Sin candidatos» punteado, Rechazados abajo como zona para soltar).
 * Sólo dibuja y arrastra: qué pasa al soltar lo decide quien lo usa (`onMover` abre la ventana del
 * paso, que llama al backend). Mover desde el teclado: se abre la tarjeta y se usan sus botones.
 */

export const COLUMNAS: EstadoPostulacion[] = ["interesado", "invitado", "aplico", "entrevista", "oferta", "contratado"];
export const CERRADOS: EstadoPostulacion[] = ["rechazado", "declinado", "retirado", "cerrado"];
// Por si una columna está vacía y no hay tarjeta de donde leer su etiqueta: la misma tabla G2 del backend
export const G2: Record<EstadoPostulacion, string> = { interesado: "Mostró interés", invitado: "Invitado a aplicar", aplico: "Aplicó", entrevista: "Entrevista", oferta: "Oferta", contratado: "Contratado", rechazado: "Rechazado", declinado: "Declinó", retirado: "Se retiró", cerrado: "Cerrada" };
export const SIN_LLAMADA: Partial<Record<EstadoPostulacion, string>> = {
  interesado: "«Mostró interés» lo pone el estudiante desde la app.",
  aplico: "Pasa a «Aplicó» cuando el estudiante manda su aplicación.",
  contratado: "Pasa a «Contratado» cuando el estudiante acepta la oferta.",
};

/**
 * A dónde puede arrastrar la empresa cada tarjeta, según la etapa en la que está (los mismos cambios que
 * permite el backend y que tienen una ventana en Pasos). Nunca hacia atrás; contratado no se mueve.
 */
const PUEDE_IR: Record<EstadoPostulacion, EstadoPostulacion[]> = {
  interesado: ["invitado", "rechazado"],
  invitado: ["rechazado"],
  aplico: ["entrevista", "rechazado"],
  entrevista: ["oferta", "rechazado"],
  oferta: [],
  contratado: [],
  rechazado: [],
  declinado: [],
  retirado: [],
  cerrado: [],
};

/** null si se puede; si no, por qué (lo que dice el aviso) */
export function porQueNo(desde: EstadoPostulacion, destino: EstadoPostulacion): string | null {
  if (PUEDE_IR[desde].includes(destino)) return null;
  if (desde === "contratado") return "Ya está contratado: su proceso terminó.";
  if (desde === "oferta") return destino === "rechazado" ? "Tiene una oferta pendiente: primero retírala desde su ficha." : destino === "entrevista" ? "Para regresarlo a Entrevista, retira la oferta desde su ficha." : "Tiene una oferta pendiente: la decisión ahora es del estudiante.";
  if (SIN_LLAMADA[destino]) return SIN_LLAMADA[destino]!;
  if (COLUMNAS.indexOf(destino) < COLUMNAS.indexOf(desde)) return "Las tarjetas no regresan a una etapa anterior.";
  if (desde === "interesado") return "Primero invítalo a aplicar.";
  if (desde === "invitado") return "Primero tiene que mandar su aplicación.";
  if (desde === "aplico") return "Primero agenda una entrevista.";
  return "Ese cambio no se puede hacer desde el tablero.";
}

/** Match (CLAUDE.md, versión 10): Alta 70–100 · Media 50–69 · Baja 0–49; el backend manda la compatibilidad */
const TIER = {
  alta: { label: "Alta", dot: "#3f7a1c" },
  media: { label: "Media", dot: "#f0a500" },
  baja: { label: "Baja", dot: "#6b6b6b" },
} as const;

/** Las tres filas del tablero cuando se agrupa por match (de izquierda a derecha cruzan todas las columnas) */
export const BANDAS: { k: Compatibilidad; label: string; rango: string }[] = [
  { k: "alta", label: "Alta compatibilidad", rango: "70–100%" },
  { k: "media", label: "Compatibilidad media", rango: "50–69%" },
  { k: "baja", label: "Baja compatibilidad", rango: "0–49%" },
];

/** Requisito mínimo que no cumple, como se dice en la tarjeta */
export const REQUISITO: Record<Requisito, string> = { semestre: "semestre mínimo", promedio: "promedio mínimo", carrera: "carrera", universidad: "universidad" };

/** Sin match (null) o sin cumplir un requisito (0 %) van a Baja: se ven, no se esconden */
export const bandaDe = (p: PostulacionEnLista): Compatibilidad => (p.compatibilidad === "alta" || p.compatibilidad === "media" ? p.compatibilidad : "baja");

const fechaDe = (p: PostulacionEnLista) => Date.parse(p.aplico_en ?? p.creada_en);
/** Dentro de una sección: super like primero, luego el match más alto, luego quien llegó antes */
export const ordenEnBanda = (a: PostulacionEnLista, b: PostulacionEnLista) =>
  Number(b.es_super_like) - Number(a.es_super_like) || (b.porcentaje_match ?? -1) - (a.porcentaje_match ?? -1) || fechaDe(a) - fechaDe(b) || a.id - b.id;

type Drag = { id: number };

export function Tablero({
  items,
  onOpen,
  onMover,
  conVacante,
  filtrando,
  agruparPorMatch,
}: {
  items: PostulacionEnLista[];
  onOpen: (p: PostulacionEnLista) => void;
  /** Soltó la tarjeta en otra columna (o en Rechazados): abre la ventana de ese paso */
  onMover: (p: PostulacionEnLista, destino: EstadoPostulacion) => void;
  /** En el Panel (varias vacantes): el nombre de la vacante en cada tarjeta */
  conVacante?: Record<number, string>;
  filtrando?: boolean;
  /** Detalle de vacante: filas por banda de match que cruzan todas las columnas (Alta y Media siempre abiertas,
   *  Baja plegable). Rechazados no se agrupan. */
  agruparPorMatch?: boolean;
}) {
  const [bloqueado, setBloqueado] = useState<{ title: string; detail: string; at: number } | null>(null);
  // Fila Baja: plegada si hay alguien en Alta o Media; si no, abierta (para no dejar el tablero vacío). El clic manda.
  const [bajaElegida, setBajaElegida] = useState<boolean | null>(null);
  const reducir = useReducedMotion();
  const titulo = (e: EstadoPostulacion) => items.find((p) => p.estado === e)?.etiqueta_reclutador ?? G2[e];

  const drag = usePipelineDrag<Drag>({
    onDrop: (item, fromCol, toCol) => {
      const p = items.find((x) => x.id === item.id);
      if (!p || toCol === null) return false;
      const destino = toCol === "reject" ? "rechazado" : COLUMNAS[toCol];
      if (destino === p.estado) return false;
      const motivo = porQueNo(p.estado, destino);
      if (motivo) {
        setBloqueado({ title: `No puedes mover a ${p.estudiante.nombre_completo.split(" ")[0]} a ${destino === "rechazado" ? "Rechazado" : titulo(destino)}`, detail: motivo, at: Date.now() });
        return false;
      }
      onMover(p, destino);
      return true;
    },
  });
  const desde = drag.dragFrom !== null ? COLUMNAS[drag.dragFrom] : null;
  const estado = (col: EstadoPostulacion) => (!desde || desde === col ? "none" : porQueNo(desde, col) ? "blocked" : "allowed");
  const rechazoBloqueado = !!desde && !!porQueNo(desde, "rechazado");
  const cerrados = items.filter((p) => CERRADOS.includes(p.estado));

  return (
    <>
      <style>{PIPELINE_DRAG_CSS + `
        .tb-banda:hover > span:nth-child(2), .tb-banda:hover > span:nth-child(5) { color: #0d0d0d; }
        .tb-banda:focus-visible { outline: 2px solid #103713; outline-offset: 2px; border-radius: 8px; }
      `}</style>
      {agruparPorMatch ? (
        <TableroPorBanda
          items={items}
          titulo={titulo}
          drag={drag}
          estado={estado}
          filtrando={filtrando}
          conVacante={conVacante}
          onOpen={onOpen}
          bajaAbierta={bajaElegida ?? !items.some((p) => !CERRADOS.includes(p.estado) && bandaDe(p) !== "baja")}
          onBaja={(v) => setBajaElegida(v)}
          reducir={!!reducir}
        />
      ) : (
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
      )}

      {/* Rechazados (y quien declinó o se retiró): también la zona para soltar y rechazar */}
      <section
        data-testid="zona-rechazar"
        aria-labelledby="rechazados-t"
        ref={(el) => {
          drag.rejectRef.current = el;
        }}
        style={{ margin: "24px -8px -8px", padding: 8, borderRadius: 16, outline: drag.over === "reject" ? `2px dashed ${rechazoBloqueado ? "#e8a79d" : "#c0392b"}` : "2px solid transparent", background: drag.over === "reject" ? "rgba(192,57,43,0.06)" : "transparent", cursor: drag.over === "reject" && rechazoBloqueado ? "not-allowed" : undefined, transition: "outline-color .1s, background .1s" }}
      >
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <h3 id="rechazados-t" style={{ margin: 0, fontSize: 11, fontWeight: 400, letterSpacing: "0.18em", textTransform: "uppercase", color: drag.over === "reject" ? "#c0392b" : "#6b6b6b" }}>Fuera del proceso</h3>
          <span style={{ fontSize: 11, color: "#a3a39d" }}>Arrastra aquí para rechazar</span>
        </div>
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 12 }}>
          {cerrados.length === 0 ? (
            <div style={{ flex: 1, minHeight: 72, border: `1px dashed ${drag.dragFrom !== null ? "#e8a79d" : "#c9c9c3"}`, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: drag.dragFrom !== null ? "#c0392b" : "#a3a39d" }}>
              {drag.dragFrom !== null ? (rechazoBloqueado ? "No se puede rechazar desde esta etapa" : "Suelta aquí para rechazar") : filtrando ? "Nadie fuera del proceso con este filtro" : "Nadie fuera del proceso"}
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

/**
 * Tablero de Detalle de vacante: una fila por banda (Alta, Media, Baja) que cruza todas las columnas.
 * Las columnas siguen siendo una sola caja de arriba abajo (subgrid) para que arrastrar entre columnas funcione igual.
 */
function TableroPorBanda({ items, titulo, drag, estado, filtrando, conVacante, onOpen, bajaAbierta, onBaja, reducir }: {
  items: PostulacionEnLista[];
  titulo: (e: EstadoPostulacion) => string;
  drag: ReturnType<typeof usePipelineDrag<Drag>>;
  estado: (col: EstadoPostulacion) => "none" | "blocked" | "allowed";
  filtrando?: boolean;
  conVacante?: Record<number, string>;
  onOpen: (p: PostulacionEnLista) => void;
  bajaAbierta: boolean;
  onBaja: (v: boolean) => void;
  reducir: boolean;
}) {
  const activos = items.filter((p) => COLUMNAS.includes(p.estado));
  const cuantos = (k: Compatibilidad) => activos.filter((p) => bandaDe(p) === k).length;
  // Sólo las filas que tienen a alguien. Sin nadie en el proceso (todos fuera), una fila vacía para que se vean las columnas.
  const conGente = BANDAS.filter((b) => cuantos(b.k) > 0);
  const filas = conGente.length ? conGente : null;
  // Filas de la cuadrícula: 1 títulos de columna; luego, por banda, su encabezado y sus tarjetas
  const fila = (k: Compatibilidad, parte: "titulo" | "tarjetas") => 2 + (filas ?? []).findIndex((b) => b.k === k) * 2 + (parte === "tarjetas" ? 1 : 0);
  return (
    <div
      className="m-kanban"
      ref={drag.gridRef}
      role="list"
      aria-label="Tablero de candidatos"
      style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNAS.length}, minmax(0, 1fr))`, gridTemplateRows: filas ? `auto repeat(${filas.length}, auto auto)` : "auto auto", columnGap: 16, rowGap: 0, ["--kanban-cols" as string]: COLUMNAS.length }}
    >
      {COLUMNAS.map((col, i) => {
        const xs = items.filter((p) => p.estado === col);
        return (
          <section
            key={col}
            data-testid={`col-${col}`}
            aria-label={titulo(col)}
            ref={drag.colRef(i)}
            style={{ gridColumn: i + 1, gridRow: "1 / -1", display: "grid", gridTemplateRows: "subgrid", minWidth: 0, ...dropZoneStyle(estado(col), drag.over === i) }}
          >
            <h3 style={{ gridRow: 1, margin: 0, padding: "0 2px 8px", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, borderBottom: "1px solid rgba(13,13,13,0.12)" }}>
              <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-0.01em" }}>{titulo(col)}</span>
              <span style={{ fontSize: 13, fontWeight: 400, color: "#6b6b6b" }}>{xs.length}</span>
            </h3>
            {!filas && (
              <div style={{ gridRow: 2, minHeight: 96, marginTop: 12, border: "1px dashed #c9c9c3", borderRadius: 25, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#a3a39d" }}>
                {filtrando ? "Ninguno con este filtro" : "Sin candidatos"}
              </div>
            )}
            {(filas ?? []).map(({ k }, n) => {
              const ys = xs.filter((p) => bandaDe(p) === k).sort(ordenEnBanda);
              const visible = k !== "baja" || bajaAbierta;
              return (
                <div key={k} data-testid={`banda-${col}-${k}`} style={{ gridRow: fila(k, "tarjetas"), minWidth: 0 }}>
                  <AnimatePresence initial={false}>
                    {visible && ys.length > 0 && (
                      <motion.div
                        key="lista"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: reducir ? 0 : 0.22, ease: [0.2, 0.85, 0.25, 1] }}
                        style={{ overflow: "hidden" }}
                      >
                        {/* padding: que la sombra y el -1px del hover no se corten */}
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "2px 2px 8px" }}>
                          {ys.map((p) => (
                            <Tarjeta key={p.id} p={p} vacante={conVacante?.[p.vacante_id]} arrastrando={drag.dragFrom !== null} onOpen={() => onOpen(p)} onDragStart={(e) => drag.startDrag(e, { id: p.id }, i)} />
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {visible && ys.length === 0 && (
                    <div style={{ height: 44, margin: "2px 2px 8px", border: "1px dashed #deded8", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#b5b5af" }}>
                      {xs.length === 0 && n === 0 ? "Sin candidatos" : "—"}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}

      {/* El encabezado de cada fila cruza todas las columnas (encima de ellas en la cuadrícula) */}
      {(filas ?? []).map(({ k, label, rango }) => {
        const n = cuantos(k);
        const contenido = (
          <>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: TIER[k].dot, flexShrink: 0 }} />
            <span style={{ fontSize: 11, fontWeight: 400, letterSpacing: "0.14em", textTransform: "uppercase", color: "#6b6b6b", whiteSpace: "nowrap" }}>{label}</span>
            <span style={{ fontSize: 11, color: "#a3a39d", whiteSpace: "nowrap" }}>{rango}</span>
            <span style={{ fontSize: 12, fontWeight: 800, color: "#0d0d0d" }}>{n}</span>
          </>
        );
        return (
          <div key={k} style={{ gridColumn: "1 / -1", gridRow: fila(k, "titulo"), position: "relative", zIndex: 1, padding: "14px 0 8px", pointerEvents: "none" }}>
            {k === "baja" ? (
              <button
                type="button"
                className="tb-banda"
                aria-expanded={bajaAbierta}
                onClick={() => onBaja(!bajaAbierta)}
                style={{ position: "sticky", left: 0, pointerEvents: "auto", border: 0, background: "transparent", padding: "2px 2px", display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "inherit", cursor: "pointer", textAlign: "left" }}
              >
                {contenido}
                <span style={{ fontSize: 12, color: "#6b6b6b", textDecoration: "underline", textUnderlineOffset: 3 }}>{bajaAbierta ? "Ocultar" : "Mostrar"}</span>
                <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b6b6b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: bajaAbierta ? "rotate(180deg)" : "none", transition: reducir ? undefined : "transform .2s" }}>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            ) : (
              <div style={{ position: "sticky", left: 0, display: "inline-flex", alignItems: "center", gap: 8, padding: "2px 2px" }}>{contenido}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Tarjeta({ p, vacante, arrastrando, onOpen, onDragStart }: { p: PostulacionEnLista; vacante?: string; arrastrando: boolean; onOpen: () => void; onDragStart: (e: React.PointerEvent<HTMLElement>) => void }) {
  // TODO(decisión 4): la tarjeta oscura va en toda la banda Alta (≥ 70). Alternativa: sólo una franja de arriba.
  const dark = p.compatibilidad === "alta";
  // No cumple un requisito mínimo: sale en Baja (0 %) y la tarjeta dice cuál
  const falta = p.match && !p.match.elegible ? p.match.faltantes.map((r) => REQUISITO[r]).join(", ") : "";
  const sub = dark ? "rgba(245,245,240,0.6)" : "#6b6b6b";
  const tier = p.compatibilidad ? TIER[p.compatibilidad] : null;
  // Espera (versión 8): un marco de color suave con una franja arriba, como las prioridades de un tablero
  const nivel = p.espera?.nivel ? NIVEL_DE_ESPERA[p.espera.nivel] : null;
  const datos = [vacante, p.estudiante.universidad, p.estudiante.carrera, p.estudiante.semestre ? `${p.estudiante.semestre}.º sem.` : null].filter(Boolean).join(" · ");
  const cuerpo = (
    <>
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
      {falta && <p style={{ margin: "8px 0 0", fontSize: 12, fontWeight: 800, color: "#c0392b" }}>No cumple: {falta}</p>}
      <p style={{ margin: "10px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
        {tier && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: dark ? "#abeb68" : tier.dot, flexShrink: 0 }} />}
        {p.porcentaje_match != null && <span style={{ fontWeight: 700 }}>{p.porcentaje_match}%</span>}
        {tier && <span style={{ color: sub }}>· {tier.label}</span>}
        {!p.revisada_en && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, color: dark ? "#abeb68" : "#3f7a1c" }}>Nuevo</span>}
      </p>
    </>
  );
  const fondoTarjeta = dark ? "#103713" : "#ffffff";
  return (
    <article
      data-testid={`tarjeta-${p.id}`}
      role="button"
      tabIndex={0}
      title={p.espera?.nivel ? textoDeEspera(p.espera) : undefined}
      aria-label={`Ver a ${p.estudiante.nombre_completo}${p.porcentaje_match != null ? `, ${p.porcentaje_match}% de match` : ""}${falta ? `. No cumple: ${falta}` : ""}${p.espera?.nivel ? `. ${textoDeEspera(p.espera)}` : ""}. Arrastra para moverlo de etapa.`}
      className={`kc${dark ? " kc-dark" : ""}`}
      onClick={onOpen}
      onPointerDown={onDragStart}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{
        ...(nivel
          ? { background: nivel.tinte, border: `1px solid ${nivel.borde}`, borderRadius: 22, padding: "0 4px 4px" }
          : { background: fondoTarjeta, border: `1px solid ${dark ? "transparent" : "#e8e8e3"}`, borderRadius: 22, padding: 16 }),
        color: dark ? "#f5f5f0" : "#0d0d0d",
        cursor: arrastrando ? "grabbing" : "grab",
        touchAction: "none",
        userSelect: "none",
      }}
    >
      {nivel && p.espera ? (
        <>
          <div aria-hidden style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 10px 7px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: nivel.color }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span>{nivel.titulo}</span>
            <span style={{ marginLeft: "auto", fontWeight: 600 }}>{p.espera.dias} días</span>
          </div>
          <div style={{ background: fondoTarjeta, borderRadius: 18, padding: 14, boxShadow: dark ? "none" : "0 1px 2px rgba(13,13,13,0.05)" }}>{cuerpo}</div>
        </>
      ) : (
        cuerpo
      )}
    </article>
  );
}
