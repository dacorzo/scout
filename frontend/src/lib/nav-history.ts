/**
 * Minimal in-app navigation history (per browser tab, via sessionStorage), so
 * "back" buttons can return to wherever the recruiter came from — but only when
 * that place is inside Scout. Landing directly on a page (new tab, shared link)
 * leaves nothing to go back to, and callers fall back to a sensible route.
 */

const KEY = "scout.nav.stack";
const MAX = 50;

function read(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function write(stack: string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-MAX)));
  } catch {
    // storage unavailable — back buttons will use their fallback
  }
}

/** Call on every route change (the recruiter layout does this). */
export function recordNavigation(path: string) {
  const stack = read();
  if (stack[stack.length - 1] === path) return; // reload or same page
  if (stack.length >= 2 && stack[stack.length - 2] === path) stack.pop(); // browser/app back
  else stack.push(path);
  write(stack);
}

/** The in-app page before the current one, if any. */
export function previousPath(): string | null {
  const stack = read();
  return stack.length > 1 ? stack[stack.length - 2] : null;
}

type BackRouter = { back: () => void; push: (href: string) => void };

/** Go to the previous in-app page, or to `fallback` when there isn't one. */
export function goBack(router: BackRouter, fallback: string) {
  if (previousPath()) router.back();
  else router.push(fallback);
}
