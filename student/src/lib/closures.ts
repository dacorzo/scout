/**
 * Applications the company closed (Postulación cerrada). Mock until Supabase is connected
 * (postulacion.estado = "rechazado" + the recruiter's note).
 */

export type Closure = {
  jobId: string;
  message: (firstName: string) => string; // the recruiter's note
  from: string; // "Mariana Ruiz · Reclutadora"
  date: string; // "18 nov"
  tip: string; // what would raise the student's match next time
  similar: string[]; // carreras for "Ver vacantes similares" (Descubrir → Filtros)
};

export const CLOSURES: Record<string, Closure> = {
  v5: {
    jobId: "v5",
    message: (name) =>
      `Gracias${name ? `, ${name}` : ""}. Tu portafolio nos gustó mucho, pero buscamos a alguien con más experiencia en redes sociales. Nos encantaría verte en futuras vacantes.`,
    from: "Mariana Ruiz · Reclutadora",
    date: "18 nov",
    tip: "agrega un proyecto de redes sociales a tu perfil para subir tu match en vacantes de marketing.",
    similar: ["Marketing"],
  },
};
