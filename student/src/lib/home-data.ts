/**
 * What Inicio still can't compute: profile views and the invitation banner. Mock until Supabase
 * is connected. Applications, interviews and "Vacantes para ti" come from the student store.
 */

export type HomeInvitation = {
  jobId: string; // the invited vacancy; "Completar" opens its application form
  title: string;
  company: string;
  deadline: string; // e.g. "Quedan 3 días"
};

export type HomeData = {
  invitation: HomeInvitation | null; // an employer invited the student to apply
  views: { total: number; byDay: number[]; today: number }; // byDay: Mon–Sun, today: index
};

export const DEMO_HOME: HomeData = {
  // The artboard doesn't show the banner; set this to see it:
  // { jobId: "v10", title: "Practicante de Finanzas Corporativas", company: "Grupo Cenit", deadline: "Quedan 3 días" }
  invitation: null,
  views: { total: 48, byDay: [36, 64, 45, 82, 55, 100, 55], today: 5 },
};

export const EMPTY_HOME: HomeData = {
  invitation: null,
  views: { total: 0, byDay: [0, 0, 0, 0, 0, 0, 0], today: 5 },
};
