/**
 * What a company asks for when it invites a student to apply ("Completar postulación").
 * Mock until Supabase is connected (preguntas y documentos por vacante).
 */

export type Question =
  | { id: string; kind: "text"; label: string; max: number }
  | { id: string; kind: "choice"; label: string; options: string[]; stretch?: boolean }; // stretch: options share the row (Sí / No)

export type DocKind = "cv" | "carta" | "kardex";
export const DOC_LABELS: Record<DocKind, string> = { cv: "CV", carta: "Carta de motivación", kardex: "Kardex o historial académico" };

export type ApplicationForm = { questions: Question[]; docs: DocKind[] };

export const APPLICATION_FORMS: Record<string, ApplicationForm> = {
  v10: {
    questions: [
      { id: "q1", kind: "text", label: "¿Por qué te interesa finanzas corporativas?", max: 400 },
      { id: "q2", kind: "choice", label: "¿Qué tanto manejas Excel?", options: ["Básico", "Intermedio", "Avanzado"] },
      { id: "q3", kind: "choice", label: "¿Puedes ir a la oficina 2 días por semana?", options: ["Sí", "No"], stretch: true },
    ],
    docs: ["cv", "carta", "kardex"],
  },
};

/** Minimum characters for an open answer to count as answered */
export const MIN_TEXT = 10;
