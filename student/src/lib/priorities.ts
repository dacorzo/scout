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

/** Lo que hace activa cada preferencia (lo mismo que mira el backend). */
export type Llenas = { areas: number; tipos: number; modalidades: number; ciudades: number; sueldo: boolean; disponibilidad: boolean };

/** Las preferencias que el estudiante llenó, en el orden de arriba. El backend sólo deja ordenar éstas. */
export function activas(l: Llenas): Prioridad[] {
  const on: Record<Prioridad, boolean> = {
    area_interes: l.areas > 0, tipo_puesto: l.tipos > 0, modalidad: l.modalidades > 0,
    ciudad: l.ciudades > 0, sueldo: l.sueldo, disponibilidad: l.disponibilidad,
  };
  return PRIORIDADES.map((p) => p.key).filter((k) => on[k]);
}

/** Sólo las activas: primero las que ya ordenó (en su orden), luego las demás, como están arriba. */
export function ordenDe(saved: Prioridad[] | undefined, activasAhora: Prioridad[]): Prioridad[] {
  const first = (saved ?? []).filter((k) => activasAhora.includes(k));
  return [...first, ...activasAhora.filter((k) => !first.includes(k))];
}

/** Con menos de 2 no hay nada que ordenar (el paso del registro se salta). */
export const MINIMO_PARA_ORDENAR = 2;
