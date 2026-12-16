"use client";

import type { CSSProperties, ReactNode } from "react";
import { BANDAS, COLUMNAS } from "@/components/Tablero";

/**
 * Esqueletos de carga: la forma de lo que viene (mismos tamaños, radios y rellenos que las tarjetas
 * reales), para que nada brinque cuando llegan los datos. Brillo suave que se apaga con «reducir movimiento».
 * El lector de pantalla oye «Cargando…» una vez; las piezas van con aria-hidden.
 */
const CSS = `
@keyframes sk-brillo { from { background-position: 100% 0 } to { background-position: -100% 0 } }
.sk-hueso { background: linear-gradient(90deg, #e8e8e3 0%, #e8e8e3 35%, #f2f2ee 50%, #e8e8e3 65%, #e8e8e3 100%); background-size: 200% 100%; animation: sk-brillo 1.4s ease-in-out infinite; }
.sk-oscuro { background: linear-gradient(90deg, rgba(245,245,240,0.1) 0%, rgba(245,245,240,0.1) 35%, rgba(245,245,240,0.18) 50%, rgba(245,245,240,0.1) 65%, rgba(245,245,240,0.1) 100%); background-size: 200% 100%; }
@media (prefers-reduced-motion: reduce) { .sk-hueso { animation: none; } }
`;

/** Un bloque gris (línea, círculo o imagen). */
export function Hueso({ w = "100%", h = 12, r = 6, dark, style }: { w?: number | string; h?: number; r?: number; dark?: boolean; style?: CSSProperties }) {
  return <span className={`sk-hueso${dark ? " sk-oscuro" : ""}`} style={{ display: "block", width: w, height: h, borderRadius: r, flex: "none", ...style }} />;
}

/** Envoltura: anuncia «Cargando…» y esconde las piezas del lector de pantalla. */
export function Cargando({ children, label = "Cargando…" }: { children: ReactNode; label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <style>{CSS}</style>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>{label}</span>
      <div aria-hidden>{children}</div>
    </div>
  );
}

/** La tarjeta de un candidato en el tablero (Tablero › Tarjeta): avatar + nombre, datos, match. */
export function TarjetaEsqueleto({ ancho = "70%" }: { ancho?: string }) {
  return (
    <div style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 22, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Hueso w={32} h={32} r={16} />
        <Hueso w={ancho} h={12} />
      </div>
      <Hueso w="85%" h={9} style={{ marginTop: 12 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 12 }}>
        <Hueso w={8} h={8} r={4} />
        <Hueso w={56} h={10} />
      </div>
    </div>
  );
}

// Cuántas tarjetas de mentira por columna: de más a menos, como un embudo
const POR_COLUMNA = [3, 2, 2, 1, 1, 0];

/** El tablero de candidatos (columnas del proceso). `porBanda`: con las filas de compatibilidad de Detalle de vacante. */
export function TableroEsqueleto({ porBanda }: { porBanda?: boolean }) {
  const columnas = (
    <div className="m-kanban" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNAS.length}, minmax(0, 1fr))`, gap: 16, ["--kanban-cols" as string]: COLUMNAS.length }}>
      {COLUMNAS.map((c, i) => (
        <div key={c} style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "2px 2px 10px", borderBottom: "1px solid rgba(13,13,13,0.12)" }}>
            <Hueso w={[96, 120, 64, 84, 60, 92][i]} h={12} />
            <Hueso w={14} h={10} />
          </div>
          {!porBanda && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {Array.from({ length: POR_COLUMNA[i] }, (_, k) => <TarjetaEsqueleto key={k} ancho={["70%", "55%", "62%"][k % 3]} />)}
              {POR_COLUMNA[i] === 0 && <div style={{ minHeight: 96, border: "1px dashed #deded8", borderRadius: 25 }} />}
            </div>
          )}
        </div>
      ))}
    </div>
  );
  if (!porBanda) return <Cargando label="Cargando candidatos…">{columnas}</Cargando>;
  return (
    <Cargando label="Cargando candidatos…">
      {columnas}
      {BANDAS.slice(0, 2).map((b, fila) => (
        <div key={b.k}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "16px 2px 10px" }}>
            <Hueso w={8} h={8} r={4} />
            <Hueso w={150} h={10} />
          </div>
          <div className="m-kanban" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNAS.length}, minmax(0, 1fr))`, gap: 16, ["--kanban-cols" as string]: COLUMNAS.length }}>
            {COLUMNAS.map((c, i) => (
              <div key={c} style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                {fila === 0 && i < 2 ? <TarjetaEsqueleto ancho={i ? "55%" : "70%"} /> : fila === 1 && i < 3 ? <TarjetaEsqueleto ancho="62%" /> : <div style={{ height: 44, border: "1px dashed #deded8", borderRadius: 14 }} />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </Cargando>
  );
}

/** Una tarjeta de Mis vacantes: estado arriba, título, lugar y los números abajo. */
export function VacanteEsqueleto() {
  return (
    <div style={{ background: "#ffffff", border: "1px solid #e8e8e3", borderRadius: 10, padding: 24, minHeight: 290, boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Hueso w={130} h={9} />
        <Hueso w={20} h={20} r={10} />
      </div>
      <Hueso w="85%" h={20} style={{ marginTop: 20 }} />
      <Hueso w="55%" h={20} style={{ marginTop: 8 }} />
      <Hueso w="65%" h={9} style={{ marginTop: 14 }} />
      <div style={{ flex: 1, minHeight: 40 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, borderTop: "1px solid rgba(13,13,13,0.08)", paddingTop: 16 }}>
        {[0, 1, 2].map((k) => (
          <div key={k}>
            <Hueso w={36} h={22} />
            <Hueso w="70%" h={8} style={{ marginTop: 8 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function VacantesEsqueleto({ n = 6 }: { n?: number }) {
  return (
    <Cargando label="Cargando vacantes…">
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16, alignItems: "start" }}>
        {Array.from({ length: n }, (_, k) => <VacanteEsqueleto key={k} />)}
      </div>
    </Cargando>
  );
}

/** Panel › Tus vacantes: tarjetas verdes de dos en dos. */
export function VacantesPanelEsqueleto() {
  return (
    <Cargando label="Cargando vacantes…">
      <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
        {[0, 1].map((k) => (
          <div key={k} style={{ background: "#103713", borderRadius: 16, padding: 20, minHeight: 180, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10 }}>
            <Hueso w={90} h={9} dark />
            <Hueso w="80%" h={18} dark />
            <Hueso w="60%" h={9} dark />
            <div style={{ flex: 1 }} />
            <div style={{ borderTop: "1px solid rgba(245,245,240,0.12)", paddingTop: 14, display: "grid", gap: 8 }}>
              <Hueso w="100%" h={10} dark />
              <Hueso w="100%" h={10} dark />
            </div>
          </div>
        ))}
      </div>
    </Cargando>
  );
}

/** Panel › Últimas postulaciones: filas con avatar. */
export function FilasEsqueleto({ n = 4 }: { n?: number }) {
  return (
    <Cargando label="Cargando postulaciones…">
      <div>
        {Array.from({ length: n }, (_, k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid #e8e8e3" }}>
            <Hueso w={36} h={36} r={18} />
            <div style={{ flex: 1 }}>
              <Hueso w={["70%", "55%", "62%", "48%"][k % 4]} h={11} />
              <Hueso w="40%" h={8} style={{ marginTop: 8 }} />
            </div>
            <Hueso w={30} h={11} />
          </div>
        ))}
      </div>
    </Cargando>
  );
}

/**
 * Candidatos: filas con las mismas columnas que la lista real.
 * `postulaciones`: avatar · nombre y escuela · vacante · etapa · match. `estudiantes` (buscar, guardados): sin etapa, «Ver →».
 */
export function CandidatosEsqueleto({ tipo = "postulaciones", n = 6 }: { tipo?: "postulaciones" | "estudiantes"; n?: number }) {
  const conEtapa = tipo === "postulaciones";
  return (
    <Cargando label="Cargando candidatos…">
      <div style={{ borderTop: "1px solid #e8e8e3" }}>
        {Array.from({ length: n }, (_, k) => (
          <div
            key={k}
            className="cl-row"
            style={{ display: "grid", gridTemplateColumns: conEtapa ? "40px minmax(0, 1.6fr) minmax(0, 1fr) 170px 80px" : "40px minmax(0, 1.6fr) minmax(0, 1fr) 80px", alignItems: "center", gap: 16, padding: "14px 0", borderBottom: "1px solid #e8e8e3" }}
          >
            <Hueso w={40} h={40} r={20} />
            <div style={{ minWidth: 0 }}>
              <Hueso w={["60%", "45%", "52%", "38%", "56%", "48%"][k % 6]} h={13} />
              <Hueso w={["75%", "62%", "68%", "55%", "70%", "58%"][k % 6]} h={9} style={{ marginTop: 8 }} />
            </div>
            <div className="cl-vacancy" style={{ minWidth: 0 }}>
              <Hueso w={["70%", "55%", "80%", "60%", "65%", "50%"][k % 6]} h={11} />
            </div>
            {conEtapa && (
              <div className="cl-stage">
                <Hueso w={["90px", "110px", "70px", "100px", "84px", "96px"][k % 6]} h={11} />
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6 }}>
              {conEtapa && <Hueso w={7} h={7} r={4} />}
              <Hueso w={36} h={13} />
            </div>
          </div>
        ))}
      </div>
    </Cargando>
  );
}

/** Perfil de empresa: portada, logo, nombre, métricas y las dos columnas. Usa las clases cp-* de esa página (su CSS va junto). */
export function PerfilEmpresaEsqueleto() {
  return (
    <Cargando label="Cargando el perfil de tu empresa…">
      <div className="cp-hero" style={{ height: 220, background: "#103713" }} />
      <div className="m-stack m-pad" style={{ padding: "0 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: 24, alignItems: "end" }}>
        <div style={{ marginTop: -56, width: 112, height: 112, boxSizing: "border-box", borderRadius: 25, border: `4px solid ${"#f5f5f0"}`, background: "#fff", overflow: "hidden", position: "relative", zIndex: 1 }}>
          <Hueso w="100%" h={104} r={0} />
        </div>
        <div style={{ paddingTop: 18 }}>
          <Hueso w="min(420px, 80%)" h={34} r={8} />
          <Hueso w="min(280px, 60%)" h={13} style={{ marginTop: 12 }} />
        </div>
      </div>
      <div className="m-pad cp-strip" style={{ marginTop: 28, background: "#f0ece0", padding: "20px 40px", display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "center" }}>
        <Hueso w={170} h={11} style={{ marginRight: 28 }} />
        <div className="cp-metrics" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))" }}>
          {[0, 1, 2, 3].map((k) => (
            <div key={k} style={{ padding: "2px 24px", borderLeft: "1px solid #ddd8c8" }}>
              <Hueso w="70%" h={11} />
              <Hueso w={44} h={26} style={{ marginTop: 8 }} />
            </div>
          ))}
        </div>
      </div>
      <div className="m-stack m-pad" style={{ padding: "40px 40px 64px", display: "grid", gridTemplateColumns: "minmax(0,60fr) minmax(0,40fr)", gap: 56, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
          <div>
            <Hueso w={150} h={10} />
            <Hueso w="95%" h={14} style={{ marginTop: 18 }} />
            <Hueso w="70%" h={14} style={{ marginTop: 10 }} />
          </div>
          <div style={{ background: "#fff", border: `1px solid ${"#e8e8e3"}`, borderRadius: 16, padding: 24 }}>
            <Hueso w={240} h={20} />
            <Hueso w="90%" h={13} style={{ marginTop: 16 }} />
            <Hueso w="65%" h={13} style={{ marginTop: 10 }} />
            <div style={{ display: "flex", gap: 8, marginTop: 22 }}>
              {[84, 110, 72].map((w) => <Hueso key={w} w={w} h={30} r={15} />)}
            </div>
          </div>
          <div>
            <Hueso w={120} h={10} />
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              {[120, 96, 140, 88].map((w) => <Hueso key={w} w={w} h={32} r={16} />)}
            </div>
          </div>
        </div>
        <div>
          <Hueso w={170} h={10} />
          <div style={{ marginTop: 14 }}>
            {[90, 120, 80, 130, 100].map((w, k) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${"#e8e8e3"}` }}>
                <Hueso w={[70, 80, 60, 56, 90][k]} h={10} />
                <Hueso w={w} h={13} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Cargando>
  );
}
