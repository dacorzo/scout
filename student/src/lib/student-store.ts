import { useSyncExternalStore } from "react";

import type { InterviewStatus } from "@/lib/interviews";
import type { Job } from "@/lib/jobs";
import { declineInvite, live, markNotificationsRead, type Activity, type Invite } from "@/lib/live";
import type { Notif } from "@/lib/notifications";
import type { OfferResponse } from "@/lib/offers";
import { DEMO_PROFILE, EMPTY_PROFILE, type Profile } from "@/lib/profile-data";

/**
 * What the student has done with vacancies, shared by Descubrir, the vacancy detail and
 * (later) Guardadas / Postulaciones. In memory for now: resets when the app restarts.
 * Will become `guardada` / `postulacion` rows in Supabase.
 */

export type Draft = { text: string; priority: boolean; at: number };
type Application = { stage: number; priority: boolean; text: string; at: number };

/** demo: Ana's example account · new: a local account (no backend) · live: signed in with Supabase */
export type Account = "demo" | "new" | "live";

type State = {
  account: Account;
  saved: Record<string, { priority: boolean; at: number }>;
  apps: Record<string, Application>; // postulaciones; stage 1 = "Te interesa"
  declined: string[]; // invitations rejected
  discarded: string[]; // X on Descubrir (Descubrir › Descartadas), newest first
  invites: Record<string, Invite>; // live: invitations waiting for an answer, by vacancy id
  pids: Record<string, number>; // live: vacancy id → postulación id
  views: number[] | null; // live: profile views of the last 7 days, oldest → today
  notifs: Notif[]; // live: notifications from the backend (the demo uses DEMO_NOTIFS)
  closed: string[]; // applications the company closed (rechazado)
  drafts: Record<string, Draft>; // unsent "¿Por qué te interesa?" text, kept 30 min
  superLikes: { week: number; used: number };
  readNotifs: string[]; // notification ids already read
  profile: Profile;
  photo: string | null; // profile photo uri
  cover: string | null; // cover photo uri
  completionCardClosed: boolean; // the student closed "Nivel de perfil" on Inicio
  interviews: Record<string, InterviewStatus>; // by job id; missing = "pending"
  offers: Record<string, OfferResponse>; // by job id; missing = no answer yet
  feed: Job[] | null; // live accounts: Descubrir's vacancies from the backend (null = not loaded yet)
  error: string | null; // live accounts: the last action the backend refused, shown once
};

export type StudentState = State;

export const SUPER_LIKES_PER_WEEK = 5;
const DRAFT_TTL = 30 * 60 * 1000;
const week = () => Math.floor(Date.now() / 604_800_000);

/** Ana's demo account: saved vacancies, applications, an offer, an interview… */
const demoState = (): State => {
  const t = Date.now();
  const app = (stage: number, priority = false, ago = 0) => ({ stage, priority, text: "", at: t - ago });
  return {
    account: "demo",
    // Newest first in Guardadas: Nopal, Volcán | Cenit, Raíz, Ceiba
    saved: {
      v3: { priority: true, at: t - 1 },
      v6: { priority: true, at: t - 2 },
      v7: { priority: false, at: t - 3 },
      v8: { priority: false, at: t - 4 },
      v9: { priority: false, at: t - 5 },
    },
    // v4 (Raíz Energía · Sostenibilidad) is the interview from Inicio and Notificaciones
    apps: { v3: app(4, true, 1), v8: app(2, false, 4), v9: app(3, false, 5), v4: app(3, false, 6) },
    declined: [],
    discarded: [],
    invites: {},
    pids: {},
    views: null,
    notifs: [],
    closed: ["v5"], // Colibrí Studio said no (Inicio → Postulaciones → Cerrada)
    drafts: {},
    superLikes: { week: week(), used: 1 },
    readNotifs: ["n4", "n5"],
    profile: DEMO_PROFILE,
    photo: null,
    cover: null,
    completionCardClosed: false,
    interviews: {},
    offers: {},
    feed: null,
    error: null,
  };
};

/** A brand-new account: only the profile from registration */
const newState = (profile: Profile = EMPTY_PROFILE, photo: string | null = null, account: Account = "new", cover: string | null = null): State => ({
  account,
  saved: {},
  apps: {},
  declined: [],
  discarded: [],
  invites: {},
  pids: {},
  views: null,
  notifs: [],
  closed: [],
  drafts: {},
  superLikes: { week: week(), used: 0 },
  readNotifs: [],
  profile,
  photo,
  cover,
  completionCardClosed: false,
  interviews: {},
  offers: {},
  feed: null,
  error: null,
});

// Opening the app straight on a tab (dev / web preview) lands in the demo account
let state: State = demoState();
const listeners = new Set<() => void>();
const set = (fn: (s: State) => State) => {
  state = fn(state);
  listeners.forEach((l) => l());
};

export function useStudent() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export const superLikesLeft = (s: State = state) => SUPER_LIKES_PER_WEEK - (s.superLikes.week === week() ? s.superLikes.used : 0);

/** Super like / prioridad: the saved flag wins; otherwise whether it was sent with a Super like */
export const isPriority = (s: State, id: string) => (s.saved[id] ? s.saved[id].priority : !!s.apps[id]?.priority);

/** Ids shown in Guardadas (saved or applied), newest first */
export const savedIds = (s: State) =>
  [...new Set([...Object.keys(s.saved), ...Object.keys(s.apps)])]
    .filter((id) => !s.declined.includes(id))
    .sort((a, b) => (s.saved[b]?.at ?? s.apps[b].at) - (s.saved[a]?.at ?? s.apps[a].at));

export const store = {
  /** The current state, outside React */
  get: () => state,
  /** "Iniciar sesión": the demo account, fresh */
  startDemo: () => set(() => demoState()),
  /** End of registration: a new, empty account with the student's profile */
  startNew: (profile: Profile, photo: string | null) => set(() => newState(profile, photo)),
  /** Signed in with Supabase: the profile comes from the backend */
  startLive: (profile: Profile, photo: string | null, cover: string | null) => set(() => newState(profile, photo, "live", cover)),
  /** Saved vacancies and applications from the backend (live accounts, on sign in) */
  setActivity: (a: Activity) =>
    set((s) => ({
      ...s,
      discarded: a.discarded,
      declined: a.declined,
      invites: a.invites,
      pids: a.pids,
      saved: a.saved,
      apps: a.apps,
      closed: a.closed,
      offers: Object.fromEntries(a.accepted.map((id) => [id, "accepted" as OfferResponse])),
      superLikes: { week: week(), used: a.superLikesUsed },
    })),
  /** Descubrir's vacancies from the backend */
  setFeed: (feed: Job[] | null) => set((s) => ({ ...s, feed })),
  clearError: () => set((s) => ({ ...s, error: null })),
  /** "Cerrar sesión": forget everything */
  signOut: () => set(() => newState()),
  save: (id: string) => {
    if (state.account === "live" && !state.saved[id]) live.save(id);
    set((s) => ({ ...s, saved: { ...s.saved, [id]: s.saved[id] ?? { priority: false, at: Date.now() } } }));
  },
  /** X on Descubrir (and its "Deshacer") */
  discard: (id: string) => {
    if (state.account === "live") live.discard(id);
    set((s) => ({ ...s, discarded: [id, ...s.discarded.filter((x) => x !== id)] }));
  },
  undoDiscard: (id: string) => {
    if (state.account === "live") live.undoDiscard(id);
    set((s) => ({ ...s, discarded: s.discarded.filter((x) => x !== id) }));
  },
  /** Opened a vacancy's detail (counts as a view for the company) */
  viewed: (id: string) => state.account === "live" && live.view(id),
  remove: (id: string) =>
    set((s) => {
      if (s.account === "live") live.unsave(id);
      const saved = { ...s.saved };
      delete saved[id];
      return { ...s, saved };
    }),
  togglePriority: (id: string) =>
    set((s) => ({ ...s, saved: { ...s.saved, [id]: { priority: !isPriority(s, id), at: s.saved[id]?.at ?? s.apps[id]?.at ?? Date.now() } } })),

  /** "Me interesa" sent. Returns the Super likes left this week. */
  apply: (id: string, text: string, priority: boolean) => {
    set((s) => {
      const used = (s.superLikes.week === week() ? s.superLikes.used : 0) + (priority ? 1 : 0);
      const drafts = { ...s.drafts };
      delete drafts[id];
      return {
        ...s,
        apps: { ...s.apps, [id]: { stage: 1, priority, text, at: Date.now() } },
        drafts,
        superLikes: { week: week(), used },
      };
    });
    // Live: the backend creates the postulación; if it refuses (e.g. 5 prioridades), undo it here
    if (state.account === "live") {
      live.interest(id, text, priority).catch((e: Error) =>
        set((s) => {
          const apps = { ...s.apps };
          delete apps[id];
          const usedNow = Math.max(0, (s.superLikes.week === week() ? s.superLikes.used : 0) - (priority ? 1 : 0));
          return { ...s, apps, superLikes: { week: week(), used: usedNow }, error: e.message || "No pudimos enviar tu interés." };
        }),
      );
    }
    return superLikesLeft();
  },
  /** Invited student completed the company's form → "Aplicaste" (stage 2) */
  submitApplication: (id: string, answers: Record<string, string>) =>
    set((s) => ({ ...s, invites: Object.fromEntries(Object.entries(s.invites).filter(([k]) => k !== id)), apps: { ...s.apps, [id]: { stage: 2, priority: s.apps[id]?.priority ?? false, text: Object.values(answers).join("\n\n"), at: Date.now() } } })),
  setProfile: (v: { profile?: Profile; photo?: string | null; cover?: string | null }) => set((s) => ({ ...s, ...v })),
  /** null = take the answer back (Deshacer) */
  respondOffer: (jobId: string, response: OfferResponse | null) =>
    set((s) => {
      const offers = { ...s.offers };
      if (response) offers[jobId] = response;
      else delete offers[jobId];
      return { ...s, offers };
    }),
  setInterview: (jobId: string, status: InterviewStatus) => set((s) => ({ ...s, interviews: { ...s.interviews, [jobId]: status } })),
  closeCompletionCard: () => set((s) => ({ ...s, completionCardClosed: true })),
  markRead: (...ids: string[]) => {
    const fresh = ids.filter((i) => !state.readNotifs.includes(i));
    if (state.account === "live" && fresh.length) void markNotificationsRead(fresh);
    set((s) => ({ ...s, readNotifs: [...new Set([...s.readNotifs, ...ids])] }));
  },
  /** Live: the backend's notifications and which ones are already read */
  setViews: (views: number[]) => set((s) => ({ ...s, views })),
  setNotifs: (notifs: Notif[], read: string[]) => set((s) => ({ ...s, notifs, readNotifs: [...new Set([...s.readNotifs, ...read])] })),
  /** Rejected an invitation (live: the backend declines it; if it can't, it comes back) */
  decline: (id: string) => {
    const invite = state.invites[id];
    set((s) => {
      const invites = { ...s.invites };
      delete invites[id];
      return { ...s, invites, declined: [...s.declined, id] };
    });
    if (state.account === "live" && invite)
      declineInvite(invite.pid).catch((e: Error) =>
        set((s) => ({ ...s, invites: { ...s.invites, [id]: invite }, declined: s.declined.filter((x) => x !== id), error: e.message || "No pudimos rechazar la invitación." })),
      );
  },

  setDraft: (id: string, draft: Draft | null) =>
    set((s) => {
      const drafts = { ...s.drafts };
      if (draft) drafts[id] = draft;
      else delete drafts[id];
      return { ...s, drafts };
    }),
  /** The draft if it's less than 30 minutes old */
  draft: (id: string): Draft | null => {
    const d = state.drafts[id];
    return d && Date.now() - d.at < DRAFT_TTL ? d : null;
  },
};
