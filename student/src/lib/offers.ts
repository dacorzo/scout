/**
 * Job offers (Oferta). Mock until Supabase is connected (postulacion.estado = "oferta" + terms).
 * Whether the student accepted or declined lives in the student store (`offers`).
 */

export type OfferResponse = "accepted" | "declined";

export type Offer = {
  jobId: string;
  pay: number; // monthly support, MXN
  payNote: string; // "MXN · pago quincenal"
  start: string;
  duration: string;
  hours: string;
  modality: string;
  daysLeft: number;
  deadline: string; // "2 de diciembre"
  message: string; // from the company
};

export const OFFERS: Record<string, Offer> = {
  v3: {
    jobId: "v3",
    pay: 12000,
    payNote: "MXN · pago quincenal",
    start: "12 ene 2027",
    duration: "6 meses",
    hours: "20 h/semana",
    modality: "Híbrido · CDMX",
    daysLeft: 7,
    deadline: "2 de diciembre",
    message: "Nos encantó tu caso de segmentación. ¡Queremos que te unas al equipo!",
  },
};

/** How long the student can take back an accepted offer */
export const UNDO_ACCEPT_MS = 10_000;
