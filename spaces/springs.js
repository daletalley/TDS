/**
 * Springs. Anything that can be caught, turned around or pushed mid-move runs on one of these, so it keeps its
 * speed when its goal changes. One loop steps them all, and stops when everything has come to rest.
 */
import { h } from '../app-kit/ui.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** The same feel for one-off animations: quick out, a small overshoot, a soft stop. */
export const BOUNCE = CSS.supports('transition-timing-function', 'linear(0, 1)') ? 'linear(0, .049, .166, .313, .466, .608, .731, .831, .907, .962, .998, 1.021, 1.032, 1.036, 1.034, 1.029, 1.023, 1.017, 1.012, 1.007, 1.004, 1.002, 1, 1)' : 'cubic-bezier(.3, 1.3, .6, 1)';
export const GLIDE = 'cubic-bezier(.2, .9, .3, 1)';
export const LEAVE = 'cubic-bezier(.5, 0, .9, .5)';

const STEP = 1 / 240;
const awake = new Set();
let frame = 0;
let before = 0;
function tick(time) {
  const steps = Math.max(1, Math.round(Math.min(.04, (time - before) / 1000) / STEP));
  before = time;
  frame = 0;
  for (const spring of [...awake]) spring.step(steps);
  if (awake.size) frame = requestAnimationFrame(tick);
}

/**
 * `draw(now, resting)` runs on every frame something changed. `speed` is how quickly it answers, `give` from 0 to 1
 * is how far it swings past, and `near` is how close counts as there.
 */
export function createSpring(now, draw, { speed = 20, give = .2, near = .05 } = {}) {
  const names = Object.keys(now);
  const goal = { ...now };
  const pace = Object.fromEntries(names.map(name => [name, 0]));
  const spring = {
    now, goal, pace,
    to(next, feel = {}) {
      Object.assign(goal, next);
      ({ speed = speed, give = give } = feel);
      if (reducedMotion.matches) return spring.jump();
      spring.wake();
    },
    jump(next) {
      Object.assign(goal, next);
      const moved = names.some(name => now[name] !== goal[name]);
      names.forEach(name => { now[name] = goal[name]; pace[name] = 0; });
      if (awake.delete(spring) || moved) draw(now, true);
    },
    push(force) {
      if (reducedMotion.matches) return;
      for (const [name, value] of Object.entries(force)) pace[name] += value;
      spring.wake();
    },
    wake() {
      if (awake.has(spring) || names.every(name => now[name] === goal[name] && !pace[name])) return;
      awake.add(spring);
      if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); }
    },
    stop() { awake.delete(spring); },
    step(steps) {
      const drag = 2 * speed * (1 - give);
      let resting = true;
      for (const name of names) {
        for (let left = steps; left > 0; left -= 1) {
          pace[name] += ((goal[name] - now[name]) * speed * speed - pace[name] * drag) * STEP;
          now[name] += pace[name] * STEP;
        }
        if (Math.abs(goal[name] - now[name]) > near || Math.abs(pace[name]) > near * speed) resting = false;
      }
      if (resting) { names.forEach(name => { now[name] = goal[name]; pace[name] = 0; }); awake.delete(spring); }
      draw(now, resting);
    }
  };
  return spring;
}

/** One animation that leaves nothing behind, or nothing at all when motion is turned off. */
export const play = (element, frames, options) => (reducedMotion.matches || !element ? null : element.animate(frames, { easing: GLIDE, fill: 'backwards', ...options }));

/** Let something already removed from the data fade where it stands. It can no longer be pressed, focused or read. */
export function fadeAway(element, frames, options, done = () => element.remove()) {
  element.inert = true;
  element.setAttribute('aria-hidden', 'true');
  const leaving = play(element, frames, { duration: 180, easing: LEAVE, fill: 'forwards', ...options });
  if (leaving) leaving.finished.then(done, () => {}); else done();
  return leaving;
}

/** Change a short text at once, and let the old words slip out as the new ones rise into place. */
export function swapText(element, text) {
  if (element.textContent === text) return;
  const old = element.textContent;
  if (element.nextElementSibling?.matches('.slip')) element.nextElementSibling.remove();
  element.textContent = text;
  if (!old || !text || !element.isConnected || reducedMotion.matches) { if (text) play(element, { opacity: [0, 1] }, { duration: 200 }); return; }
  const look = getComputedStyle(element);
  const ghost = h('span', { class: 'slip', style: { left: `${element.offsetLeft}px`, top: `${element.offsetTop}px` } }, old);
  for (const name of ['color', 'font-size', 'font-weight', 'font-variant-numeric', 'letter-spacing', 'line-height']) ghost.style.setProperty(name, look.getPropertyValue(name));
  element.after(ghost);
  fadeAway(ghost, { opacity: [1, 0], transform: ['none', 'translateY(-45%)'] }, { duration: 140 });
  play(element, { opacity: [0, 1], transform: ['translateY(45%)', 'none'] }, { duration: 260, delay: 60 });
}
