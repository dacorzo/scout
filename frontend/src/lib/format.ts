/**
 * Fechas, dinero y etiquetas. Las fechas siempre en hora de México (D18): nunca en hora universal.
 */
import type { EstadoVacante, Modalidad, TipoDocumento, TipoPuesto } from "@/lib/types";

const TZ = "America/Mexico_City";

/** Una fecha sola del backend ("2026-12-23") es un día de calendario: no se mueve de zona. */
const isDateOnly = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const toDate = (s: string) => (isDateOnly(s) ? new Date(`${s}T12:00:00Z`) : new Date(s));
const tz = (s: string) => (isDateOnly(s) ? "UTC" : TZ);

/** "5 dic" (y el año si no es el actual). */
export function fecha(s: string | null | undefined): string {
  if (!s) return "";
  const d = toDate(s);
  const year = new Intl.DateTimeFormat("es-MX", { timeZone: tz(s), year: "numeric" }).format(d);
  const thisYear = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, year: "numeric" }).format(new Date());
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: tz(s),
    day: "numeric",
    month: "short",
    ...(year !== thisYear ? { year: "numeric" } : {}),
  })
    .format(d)
    .replace(".", "");
}

/** "5 dic, 17:30" en hora de México. */
export function fechaHora(s: string | null | undefined): string {
  if (!s) return "";
  const d = new Date(s);
  const dia = fecha(s);
  const hora = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${dia}, ${hora}`;
}

/** Hoy en México, como "AAAA-MM-DD". */
export function hoyMx(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

/** "AAAA-MM-DD" + n días. */
export function masDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "hace 3 h", "hace 2 días", con la hora de México. */
export function hace(s: string | null | undefined): string {
  if (!s) return "";
  const min = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.round(h / 24);
  if (dias < 8) return `hace ${dias} ${dias === 1 ? "día" : "días"}`;
  return fecha(s);
}

/** Un datetime-local ("2026-12-10T17:00") en hora de México, con su zona ("-06:00"). */
export function conZonaMx(local: string): string {
  // México dejó el horario de verano en 2022: siempre UTC-6
  return `${local}:00-06:00`;
}

export const dinero = (n: string | number | null | undefined) =>
  n === null || n === undefined || n === "" ? "" : `$${Number(n).toLocaleString("es-MX", { maximumFractionDigits: 0 })}`;

export function sueldo(min: string | null, max: string | null, visible: boolean | null): string {
  if (!min && !max) return "";
  const rango = min && max && Number(min) !== Number(max) ? `${dinero(min)}–${dinero(max).slice(1)}` : dinero(min ?? max);
  return `${rango} MXN al mes${visible === false ? " (oculto a estudiantes)" : ""}`;
}

/** "$10k–50k" (como en la app del estudiante); un solo valor, "$12k"; "$12.5k" si hay decimal. */
export function sueldoCorto(min: string | null, max: string | null): string {
  const k = (s: string) => `${Math.round(Number(s) / 100) / 10}`.replace(/\.0$/, "");
  const a = min && Number(min) > 0 ? min : null;
  const b = max && Number(max) > 0 ? max : null;
  if (!a && !b) return "";
  if (a && b && Number(a) !== Number(b)) return `$${k(a)}k–${k(b)}k`;
  return `$${k((a ?? b)!)}k`;
}

export const MODALIDAD: Record<Modalidad, string> = { hibrido: "Híbrido", remoto: "Remoto", presencial: "Presencial" };
export const TIPO_PUESTO: Record<TipoPuesto, string> = {
  practicas_profesionales: "Prácticas",
  medio_tiempo: "Medio tiempo",
  tiempo_completo: "Tiempo completo",
  proyecto: "Proyecto",
};
export const ESTADO_VACANTE: Record<EstadoVacante, string> = { borrador: "Borrador", activa: "Publicada", pausada: "Pausada", cerrada: "Cerrada" };
export const DOCUMENTO: Record<TipoDocumento, string> = {
  cv: "CV",
  carta_motivacion: "Carta de motivación",
  carta_recomendacion: "Carta de recomendación",
  kardex: "Kardex",
  portafolio: "Portafolio",
  comprobante_inscripcion: "Comprobante de inscripción",
};

/** Lo que dice el backend en `faltan_para_publicar` / `campos`, en palabras. */
export const CAMPO_VACANTE: Record<string, string> = {
  titulo: "el título",
  descripcion: "la descripción",
  modalidad: "la modalidad",
  tipo: "el tipo de puesto",
  ciudad_id: "la ciudad",
  fecha_limite: "la fecha límite",
  sueldo_minimo: "el sueldo mínimo",
  sueldo_maximo: "el sueldo máximo",
};

/** "Ciudad de México · Híbrido · Prácticas", sólo con lo que la vacante sí tiene. */
export function lugarYTipo(v: { ciudad: { nombre: string } | null; modalidad: Modalidad | null; tipo: TipoPuesto | null }): string {
  return [v.modalidad === "remoto" ? null : v.ciudad?.nombre, v.modalidad ? MODALIDAD[v.modalidad] : null, v.tipo ? TIPO_PUESTO[v.tipo] : null]
    .filter(Boolean)
    .join(" · ");
}

export function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "?";
}
