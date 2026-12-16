/**
 * Render's free plan turns the backend off after 15 minutes without visits, and the next visit
 * takes about a minute (docs/publicar.md). When a call takes more than 5 seconds the app says
 * «Estamos prendiendo Scout» (components/WakingNotice.tsx) until it answers.
 * No call is cut before 90 seconds.
 */
export const NOTICE_MS = 5_000;
export const LIMIT_MS = 90_000;

let slow = 0;
const listeners = new Set<(on: boolean) => void>();
const emit = () => listeners.forEach((l) => l(slow > 0));

export function subscribeWaking(fn: (on: boolean) => void) {
  listeners.add(fn);
  fn(slow > 0);
  return () => {
    listeners.delete(fn);
  };
}

/** fetch with the notice above and a 90 s limit */
export async function fetchWithNotice(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  let marked = false;
  const notice = setTimeout(() => {
    marked = true;
    slow++;
    emit();
  }, NOTICE_MS);
  const limit = setTimeout(() => controller.abort(), LIMIT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(notice);
    clearTimeout(limit);
    if (marked) {
      slow--;
      emit();
    }
  }
}
