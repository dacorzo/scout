/**
 * Interviews a company scheduled with the student (Entrevista screen). Mock until Supabase is
 * connected; whether the student already booked lives in the student store (`interviews`).
 */

export type InterviewStatus = "pending" | "waiting" | "booked"; // not opened · calendar opened · student says it's booked

export type Interview = {
  jobId: string;
  message: (firstName: string) => string; // from the recruiter
  duration: string;
  platform: string;
  deadline: string; // "29 nov"
  bookingUrl: string; // the company's calendar (Calendly, Google Calendar…)
  tips: string[];
};

export const INTERVIEWS: Record<string, Interview> = {
  v4: {
    jobId: "v4",
    message: (name) =>
      `¡Hola${name ? `, ${name}` : ""}! Nos encantó tu perfil. Elige el horario que mejor te quede para una videollamada de 30 min con el equipo.`,
    duration: "30 min",
    platform: "Google Meet",
    deadline: "29 nov",
    bookingUrl: "https://calendly.com/", // demo
    tips: ["Repasa la vacante y tu proyecto de huella de carbono", "Ten lista una pregunta para el equipo", "Conéctate 5 min antes"],
  },
  v9: {
    jobId: "v9",
    message: (name) =>
      `Hola${name ? ` ${name}` : ""}, nos gustaría platicar contigo sobre la vacante. Agenda 45 min con nuestra líder de impacto; te contaremos cómo medimos el portafolio.`,
    duration: "45 min",
    platform: "Zoom",
    deadline: "4 dic",
    bookingUrl: "https://calendly.com/", // demo
    tips: ["Lee un reporte ESG reciente de alguna empresa mexicana", "Prepara un ejemplo de análisis que hayas hecho", "Conéctate 5 min antes"],
  },
};
