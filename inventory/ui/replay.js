/** Plays the stock history up to today, only when asked. Any input ends it at today. */
const LENGTH = 4000;
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

let finish = null;
export const isPlaying = () => finish !== null;
export const stopReplay = () => finish?.();

/** `show` is called with each day, ending on 0 however it was stopped. */
export function playHistory(first, show) {
  let frame = 0;
  let shown = first;
  const started = performance.now();
  const step = now => {
    const day = Math.min(0, Math.round(first * (1 - (now - started) / LENGTH)));
    if (day === 0) return stopReplay();
    if (day !== shown) { shown = day; show(day); }
    frame = requestAnimationFrame(step);
  };
  finish = () => {
    finish = null;
    cancelAnimationFrame(frame);
    INPUTS.forEach(name => window.removeEventListener(name, interrupt, true));
    show(0);
  };
  INPUTS.forEach(name => window.addEventListener(name, interrupt, { capture: true, passive: true }));
  show(first);
  frame = requestAnimationFrame(step);
}

/** The Play button stops it by itself; stopping here as well would start it again. */
const interrupt = event => { if (!event.target.closest?.('[data-key=play]')) stopReplay(); };
