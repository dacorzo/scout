/**
 * Student notifications. Mock until Supabase is connected; which ones are read lives in the
 * student store (`readNotifs`), so the bell on Inicio and this list stay in sync.
 */

export type Notif =
  | { id: string; type: "entrevista"; period: Period; jobId: string; company: string; role: string; dayName: string; dayNum: number; month: string; format: string; deadline: string; title?: string }
  | { id: string; type: "views"; period: Period; viewCount: number; viewDelta: string }
  | { id: string; type: "oferta"; period: Period; jobId: string; company: string; role: string; respDeadline: string }
  | { id: string; type: "invitacion"; period: Period; jobId: string; text: string; dueDate: string; ago: string }
  | { id: string; type: "para-ti"; period: Period; vacantCount: number; category: string; matchFrom: number; ago: string; careers: string[] } // careers → Descubrir filters
  | { id: string; type: "aviso"; period: Period; jobId?: string; kicker: string; title: string; body: string; ago: string }; // anything else from the backend

export type Period = "hoy" | "semana" | "antes";
export const PERIODS: { key: Period; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "semana", label: "Esta semana" },
  { key: "antes", label: "Antes" },
];

export const DEMO_NOTIFS: Notif[] = [
  { id: "n1", type: "entrevista", period: "hoy", jobId: "v4", company: "Raíz Energía", role: "Becario de Sostenibilidad", dayName: "MIÉ", dayNum: 26, month: "nov", format: "Videollamada de 30 min", deadline: "29 nov" },
  { id: "n2", type: "views", period: "hoy", viewCount: 12, viewDelta: "4 más que la semana pasada" },
  { id: "n3", type: "oferta", period: "hoy", jobId: "v3", company: "Nopal Analytics", role: "Analista de Datos", respDeadline: "2 dic" },
  { id: "n4", type: "invitacion", period: "semana", jobId: "v10", text: "Grupo Cenit te invitó a aplicar a Practicante de Finanzas Corporativas", dueDate: "30 nov", ago: "hace 2 días" },
  { id: "n5", type: "para-ti", period: "semana", vacantCount: 3, category: "Finanzas y Sostenibilidad", matchFrom: 81, ago: "hace 3 días", careers: ["Finanzas", "Economía"] },
];

export const unreadCount = (notifs: Notif[], read: string[]) => notifs.filter((n) => !read.includes(n.id)).length;
