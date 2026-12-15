/**
 * Preferencias que cuentan para el match, en el orden de importancia del estudiante (tabla
 * `estudiante_prioridad`, `PUT /v1/estudiante/perfil/prioridades`). La 1 pesa más; sin orden, pesan igual.
 * Sólo cuentan las que el estudiante llenó en su perfil.
 */
export type Prioridad = "area_interes" | "tipo_puesto" | "modalidad" | "ciudad" | "sueldo" | "disponibilidad";

export const PRIORIDADES: { key: Prioridad; label: string; hint: string }[] = [
  { key: "area_interes", label: "Área de interés", hint: "Que la vacante sea de un área que te interesa" },
  { key: "tipo_puesto", label: "Tipo de puesto", hint: "Prácticas, medio tiempo, tiempo completo o proyecto" },
  { key: "modalidad", label: "Modalidad", hint: "Híbrido, remoto o presencial" },
  { key: "ciudad", label: "Ciudad", hint: "Que sea en una de tus ciudades (las remotas cuentan)" },
  { key: "sueldo", label: "Sueldo", hint: "Que pague al menos lo que buscas" },
  { key: "disponibilidad", label: "Disponibilidad", hint: "Tus horas y desde cuándo puedes empezar" },
];

/** Las seis, con las que ya ordenó primero (en su orden) y las demás después, como están arriba. */
export function ordenCompleto(saved: Prioridad[] | undefined): Prioridad[] {
  const first = (saved ?? []).filter((k) => PRIORIDADES.some((p) => p.key === k));
  return [...first, ...PRIORIDADES.map((p) => p.key).filter((k) => !first.includes(k))];
}
