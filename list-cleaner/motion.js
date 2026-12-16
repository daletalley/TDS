/** Movement for the list cleaner. The page is already right before any of this starts, so it can be cut short at any point. */
import { h, icon } from '../app-kit/ui.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => calm.matches || document.hidden;
/** The same four curves as list-cleaner.css: big moves, small touches, things let go, and a spring. */
export const MOVE = 'cubic-bezier(.6, 0, .2, 1)';
const TOUCH = 'cubic-bezier(.2, .7, .2, 1)';
export const FALL = 'cubic-bezier(.5, 0, .75, .5)';

export function play(element, frames, options) {
  return still() ? null : element.animate(frames, { duration: 300, easing: TOUCH, fill: 'backwards', ...options });
}
const after = (animation, run) => { if (animation) animation.finished.then(run, run); else run(); };

// ---------- Coming and going ----------

/** Fade something out where it stood, already out of reach of keys, clicks and screen readers. `to` is how it ends up. */
export function leave(element, to, { into = element.parentElement, lift = 0, ...options } = {}) {
  if (still()) { element.remove(); return; }
  const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = element;
  const sheet = element.querySelector('.sheet');
  const scrolled = sheet && [sheet.scrollLeft, sheet.scrollTop];
  for (const name of ['id', 'name', 'data-key']) element.querySelectorAll(`[${name}]`).forEach(node => node.removeAttribute(name));
  element.inert = true;
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, { position: 'absolute', top: `${offsetTop - lift}px`, left: `${offsetLeft}px`, width: `${offsetWidth}px`, height: `${offsetHeight}px`, margin: 0, pointerEvents: 'none' });
  if (into !== element.parentElement) into.append(element);
  if (sheet) sheet.scrollTo(...scrolled);
  after(play(element, { opacity: 0, ...to }, { duration: 130, easing: FALL, fill: 'both', ...options }), () => element.remove());
}

/** Change something in place, and let whatever had to move glide to its new spot. */
export function glide(elements, change) {
  if (still()) { change(); return; }
  const tops = elements.map(element => element.getBoundingClientRect().top);
  elements.forEach(element => element.getAnimations().forEach(animation => animation.id === 'glide' && animation.cancel()));
  change();
  const shifts = elements.map((element, index) => (element.isConnected ? tops[index] - element.getBoundingClientRect().top : 0));
  elements.forEach((element, index) => { if (Math.abs(shifts[index]) > 1) play(element, { transform: [`translateY(${shifts[index]}px)`, 'none'] }, { id: 'glide' }); });
}

/** Let a box grow or shrink smoothly while it changes. Its edge has to be drawn on the pseudo-elements named. */
export function stretch(box, edges, change) {
  const height = box.offsetHeight;
  change();
  const scale = height / box.offsetHeight;
  if (Math.abs(scale - 1) > .01) edges.forEach(pseudoElement => play(box, { transform: [`scaleY(${scale})`, 'none'], transformOrigin: ['top', 'top'] }, { pseudoElement }));
}

export const appear = (element, options) => play(element, { opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, options);

/**
 * One screen makes way for the next. `direction` is 1 forward, -1 back and 0 for a plain swap.
 * Back, the step and the sample note are on most screens, so they stay and only glide if their place differs.
 */
export function turnPage({ main, exits, from, to, direction, draw }) {
  const newHead = to.querySelector('.step-head');
  const pairs = !direction ? [] : ['.button', '.step-place', '.made-up'].map(name => [from?.querySelector(`.step-head ${name}`), newHead?.querySelector(name)]).filter(([old, next]) => old && next);
  const places = pairs.map(([old]) => old.getBoundingClientRect());
  pairs.forEach(([old]) => { old.style.visibility = 'hidden'; });
  if (from && direction) leave(from, { transform: `translateX(${-20 * direction}px)` }, { into: exits, lift: scrollY }); else from?.remove();
  main.prepend(to);
  draw();
  if (from && !direction) return;
  pairs.forEach(([old, next], index) => {
    const place = next.getBoundingClientRect();
    const [across, down] = [places[index].left - place.left, places[index].top - place.top];
    if (across || down) play(next, { transform: [`translate(${across}px, ${down}px)`, 'none'] }, { duration: 420, easing: MOVE });
    if (next.matches('.step-place') && next.textContent !== old.textContent) stroke(next, 260);
  });
  [...to.querySelectorAll(':scope > :not(.whole-head, .next), .whole-head > *, .next > *')].filter(part => !pairs.length || part !== newHead).forEach((part, index) => {
    const turn = Math.min(index, 5);
    if (from) play(part, { opacity: [0, 1], transform: [`translateX(${28 * direction}px)`, 'none'] }, { duration: 420, easing: MOVE, delay: 40 + turn * 22 });
    else play(part, { opacity: [0, 1], transform: ['translateY(14px)', 'none'] }, { duration: 700, easing: MOVE, delay: turn * 70 });
  });
}

// ---------- Numbers ----------

/** A number whose digits can roll. It always reads as the final number, also while it moves. */
export const tally = number => h('span', { class: 'tally' }, [...number.toLocaleString()].map(sign => (/\d/.test(sign) ? h('span', { class: 'digit' }, sign) : sign)));

/** Roll to the number shown from the one before it. Extra turns are for a number seen for the first time. */
export function roll(element, from, { turns = 0, duration = 420, delay = 0 } = {}) {
  if (still()) return;
  const digits = [...element.querySelectorAll('.digit')];
  const to = digits.map(digit => digit.textContent).join('');
  const up = Number(to) >= from;
  const old = String(from).padStart(to.length, '0').slice(-to.length);
  digits.forEach((digit, index) => {
    const [first, last] = [Number(old[index]), Number(to[index])];
    const steps = ((up ? last - first : first - last) + 10) % 10 + (index ? turns * 10 : 0);
    if (!steps) return;
    const strip = Array.from({ length: steps + 1 }, (_, step) => (first + (up ? step : 100 - step)) % 10);
    // The strip ends exactly where the digit itself is, whatever the line height.
    digit.classList.add(up ? 'up' : 'down');
    digit.dataset.roll = (up ? strip : strip.reverse()).join('\n');
    const rolling = play(digit, { transform: [`translateY(${(up ? 100 : -100) * steps / (steps + 1)}%)`, 'none'] }, { pseudoElement: '::after', duration: duration + index * 50, delay, fill: 'both' });
    after(rolling, () => { delete digit.dataset.roll; rolling.cancel(); });
  });
}

/** Words after a number slide over when it gains or loses a digit. Only on one line, where that is all that moves. */
export function followNumber(words, change) {
  const start = words?.getBoundingClientRect().left;
  const next = change();
  const shift = start - next.getBoundingClientRect().left;
  if (!shift || still() || next.parentElement.offsetHeight > next.getBoundingClientRect().height * 1.6) return;
  next.style.display = 'inline-block';
  after(play(next, { transform: [`translateX(${shift}px)`, 'none'] }), () => next.style.removeProperty('display'));
}

// ---------- The highlighter ----------

/** A highlighter passes over a line of text and moves on. */
export function stroke(element, delay = 0) {
  play(element, [
    { backgroundSize: '0 100%', backgroundPosition: '0 0', easing: TOUCH },
    { backgroundSize: '100% 100%', backgroundPosition: '0 0', offset: .3 },
    { backgroundSize: '100% 100%', backgroundPosition: '100% 0', offset: .7, easing: MOVE },
    { backgroundSize: '0 100%', backgroundPosition: '100% 0' }
  ], { duration: 1500, delay, easing: 'linear' });
}

/** Changed cells get their green one after another, from the top left. */
export function highlightCells(cells) {
  cells.slice(0, 120).forEach(cell => {
    const { row = 0, column = 0 } = cell.dataset;
    play(cell.firstChild, { backgroundSize: ['0 100%', '100% 100%'] }, { duration: 320, delay: 160 + Math.min(row * 22 + column * 34, 700) });
  });
}

/** New text is drawn in behind a slanted edge, like a marker. */
export const writeIn = (element, options) => play(element, { clipPath: ['polygon(0 0, 0 0, -.5em 100%, 0 100%)', 'polygon(0 0, calc(100% + .5em) 0, 100% 100%, 0 100%)'] }, options);

/** The table as it was slides off behind a green line, showing the table as it is now. Call this before changing it. */
export function wipeTable(frame, direction) {
  frame.querySelector('.wipe')?.remove();
  if (still()) return;
  const sheet = frame.querySelector('.sheet');
  const copy = sheet.cloneNode(true);
  const inner = h('div', { class: 'wipe-inner' }, copy);
  const cover = h('div', { class: `wipe ${direction > 0 ? 'right' : 'left'}`, 'aria-hidden': 'true', inert: true }, inner);
  frame.append(cover);
  copy.scrollTo(sheet.scrollLeft, sheet.scrollTop);
  const timing = { duration: 520, easing: MOVE, fill: 'both' };
  play(inner, { transform: ['none', `translateX(${-100 * direction}%)`] }, timing);
  after(play(cover, { transform: ['none', `translateX(${100 * direction}%)`] }, timing), () => cover.remove());
  // Scrolling moves the real table only, so the copy steps aside.
  for (const type of ['wheel', 'touchmove']) frame.addEventListener(type, () => cover.remove(), { once: true, passive: true });
}

// ---------- The list as a sheet of paper ----------

export const paper = kind => h('span', { class: `paper ${kind}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));

function flyPaper(kind, x, y, frames, options) {
  if (still()) return;
  const sheet = paper(`${kind} flying`);
  Object.assign(sheet.style, { left: `${x}px`, top: `${y}px` });
  document.body.append(sheet);
  after(play(sheet, frames, options), () => sheet.remove());
}

/** The dropped file goes into the drop zone. */
export function swallowFile(x, y, zone) {
  const box = zone.getBoundingClientRect();
  const [across, down] = [box.left + box.width / 2 - x, box.top + box.height / 2 - y];
  flyPaper('messy', x, y, [
    { transform: 'rotate(-7deg)', opacity: 1 },
    { transform: `translate(${across * .75}px, ${down * .75}px) rotate(-2deg) scale(.85)`, opacity: 1, offset: .55 },
    { transform: `translate(${across}px, ${down}px) scale(.2)`, opacity: 0 }
  ], { duration: 340, easing: FALL });
}

/** The clean file drops out of the button that saved it, and a download icon turns into a check for a moment. */
export function handOver(button) {
  const box = button.getBoundingClientRect();
  flyPaper('clean', Math.min(box.right + 34, innerWidth - 30), box.top + box.height / 2, [
    { transform: 'translateX(-60px) scale(.3)', opacity: 0, easing: TOUCH },
    { transform: 'rotate(-4deg)', opacity: 1, offset: .4 },
    { transform: 'rotate(-4deg)', opacity: 1, offset: .55, easing: FALL },
    { transform: 'translateY(130px) rotate(5deg) scale(.9)', opacity: 0 }
  ], { duration: 1000, easing: 'linear' });
  const art = button.querySelector('.icon');
  if (!art || still()) return;
  art.querySelector('.tick')?.remove();
  const tick = icon('check').firstChild;
  tick.setAttribute('class', 'tick');
  tick.setAttribute('pathLength', 1);
  art.append(tick);
  const timing = { duration: 2000, fill: 'both', easing: 'linear' };
  play(art.firstChild, [
    { transform: 'none', opacity: 1, easing: FALL }, { transform: 'translateY(7px)', opacity: 0, offset: .1 },
    { transform: 'translateY(-6px)', opacity: 0, offset: .86, easing: TOUCH }, { transform: 'none', opacity: 1 }
  ], { ...timing, fill: 'none' });
  after(play(tick, [
    { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 1, opacity: 0, offset: .1 }, { strokeDashoffset: .9, opacity: 1, offset: .11, easing: TOUCH },
    { strokeDashoffset: 0, opacity: 1, offset: .26 }, { strokeDashoffset: 0, opacity: 1, offset: .78 }, { strokeDashoffset: 0, opacity: 0, offset: .86 }, { strokeDashoffset: 0, opacity: 0 }
  ], timing), () => tick.remove());
}
