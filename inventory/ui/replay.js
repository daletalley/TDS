/** Plays the stock history up to today, only when asked. Any input ends it at today. */
const LENGTH = 4000;
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

let finish = null;
export const isPlaying = () => finish !== null;
export const stopReplay = () => finish?.();

/** `show` is called with each day, ending on 0 however it was stopped. `glide` gets the moment between days, for the slider. */
export function playHistory(first, show, glide) {
  let frame = 0;
  let shown = first;
  const started = performance.now();
  const step = now => {
    const moment = first * (1 - (now - started) / LENGTH);
    const day = Math.min(0, Math.round(moment));
    if (day === 0) return stopReplay();
    if (day !== shown) { shown = day; show(day); }
    glide(moment);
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
