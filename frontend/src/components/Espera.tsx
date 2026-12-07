"use client";

import type { Espera, NivelDeEspera } from "@/lib/types";

/**
 * Cuánto lleva un candidato esperando a la empresa (versión 8). El backend da los días y el nivel:
 * 7+ atención (ámbar), 14+ urgente (naranja), 21+ por cerrarse (rojo); a los 30 se cierra solo.
 */
export const NIVEL_DE_ESPERA: Record<NivelDeEspera, { color: string; fondo: string; tinte: string; borde: string; titulo: string }> = {
  atencion: { color: "#9a6a00", fondo: "rgba(240,165,0,0.14)", tinte: "#fbf1d6", borde: "#f1dfa6", titulo: "Esperando" },
  urgente: { color: "#c2410c", fondo: "rgba(217,72,15,0.12)", tinte: "#fde9dd", borde: "#f6cdb4", titulo: "Urgente" },
  por_cerrar: { color: "#b42318", fondo: "rgba(192,57,43,0.12)", tinte: "#fbe3e0", borde: "#f2c0b9", titulo: "Por cerrarse" },
};

export function textoDeEspera(e: Espera): string {
  const dias = e.dias === 1 ? "1 día" : `${e.dias} días`;
  const cierra = e.cierra_en_dias === 0 ? "se cierra hoy" : e.cierra_en_dias === 1 ? "se cierra mañana" : `se cierra sola en ${e.cierra_en_dias} días`;
  return `Espera tu respuesta hace ${dias} · ${cierra}`;
}

/** La pastilla con reloj y días («15 d»); en tarjeta oscura usa colores claros */
export function EsperaChip({ espera, dark = false }: { espera: Espera; dark?: boolean }) {
  if (!espera.nivel) return null;
  const n = NIVEL_DE_ESPERA[espera.nivel];
  return (
    <span
      title={textoDeEspera(espera)}
      aria-label={textoDeEspera(espera)}
      style={{ display: "inline-flex", alignItems: "center", gap: 4, height: 22, padding: "0 8px", borderRadius: 11, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", background: dark ? "rgba(245,245,240,0.12)" : n.fondo, color: dark ? (espera.nivel === "atencion" ? "#f0c24b" : "#ff8a65") : n.color }}
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {espera.dias} d
    </span>
  );
}
