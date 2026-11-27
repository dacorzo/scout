/**
 * Lock page scrolling while a modal/drawer is open — without the layout jump.
 *
 * Setting `overflow: hidden` on <body> removes the scrollbar, which makes the page
 * behind the modal a few pixels wider. We compensate by padding <body> by the
 * scrollbar's width. Locks are counted, so nested overlays (e.g. a confirmation
 * dialog over a drawer) release correctly.
 *
 * Usage (in an effect): `const release = lockScroll(); return release;`
 */

let locks = 0;
let saved = { overflow: "", paddingRight: "" };
let lastScrollbar = 0; // remembered for back-to-back locks, when the browser hasn't redrawn the scrollbar yet

export function lockScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  const body = document.body;
  if (locks === 0) {
    const measured = window.innerWidth - document.documentElement.clientWidth;
    const scrollable = document.documentElement.scrollHeight > window.innerHeight;
    const scrollbar = measured > 0 ? measured : scrollable ? lastScrollbar : 0;
    if (measured > 0) lastScrollbar = measured;
    saved = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = "hidden";
    if (scrollbar > 0) {
      const current = parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${current + scrollbar}px`;
    }
  }
  locks++;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0) {
      body.style.overflow = saved.overflow;
      body.style.paddingRight = saved.paddingRight;
    }
  };
}
