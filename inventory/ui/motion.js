/**
 * Motion between one drawing of a screen and the next. The page is always redrawn at once; this only looks at
 * what was there before and lets the new pieces travel from it, so input and focus never wait.
 *
 *   moves(id, how)  a piece that travels, arrives and leaves. Put the text in the id and a changed line cross-fades.
 *   lasts(id, how)  the same, and it stays in the page through a redraw, so a press or hover on it carries on
 *   rolls(id)       a whole number whose digits roll when it changes
 *   flies(id)       words that carry over from one screen to another, such as a part’s name
 *   fills(id)       something holding --fill, which settles at its new level
 */
import { h } from '../../app-kit/ui.js';

export const moves = (id, how = 'rise') => ({ 'data-move': id, 'data-how': how });
export const lasts = (id, how) => ({ keep: id, ...moves(id, how) });
export const rolls = id => ({ 'data-roll': id });
export const flies = id => ({ 'data-fly': id });
export const fills = id => ({ 'data-fill': id });

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const still = () => calm.matches || document.hidden;

const EASE = 'cubic-bezier(.2, .8, .2, 1)';
const SPRING = 'cubic-bezier(.3, 1.4, .5, 1)';
const ROLL = 320;
const RAPID = 110;
const STEP = 24;
const FLIGHT = 380;
const DISTANCE = 22;
const CROWD = 600;

// ---- Running animations, by element, so a redraw can pick up from where a piece is
const running = new Map();
/** One frame on its own is where to start from; the piece then settles as its styles say. */
function animate(node, frames, options) {
  const animation = node.animate(frames.length > 1 ? frames : [{ ...frames[0], offset: 0 }], { easing: EASE, fill: 'backwards', ...options });
  const own = running.get(node) ?? new Set();
  running.set(node, own.add(animation));
  animation.finished.catch(() => {}).then(() => { own.delete(animation); if (!own.size && running.get(node) === own) running.delete(node); });
  return animation;
}
const halt = node => { running.get(node)?.forEach(animation => animation.cancel()); running.delete(node); };
const opacityOf = node => (running.has(node) ? Number(getComputedStyle(node).opacity) : 1);

// ---- Reading the screen
const near = ({ top, bottom, width }) => width > 0 && bottom > -80 && top < window.innerHeight + 80;
const outer = node => node.parentElement?.closest('[data-move]');
const all = (roots, selector) => roots.flatMap(root => [...root.querySelectorAll(selector)]);

// One for everything: each live range is updated with every change to the page.
const range = document.createRange();
/** The box around the words themselves, whatever the box they sit in. */
function wordsOf(node) {
  range.selectNodeContents(node);
  const { left, top, height } = range.getBoundingClientRect();
  range.selectNodeContents(document.head);
  return { left, top, height, size: parseFloat(getComputedStyle(node).fontSize) };
}

/** Everything that can move and where it is, but the costly details only for what can be seen. */
function look(roots, screen) {
  const pieces = new Map();
  const inView = node => near(node.getBoundingClientRect());
  for (const node of all(roots, '[data-move]')) {
    const id = node.dataset.move;
    if (pieces.has(id)) continue;
    const piece = { node, inside: outer(node)?.dataset.move, box: node.getBoundingClientRect() };
    if (near(piece.box)) Object.assign(piece, { context: [node.parentElement, node.parentElement.parentElement].map(parent => parent.className).join(' '), tag: node.parentElement.localName, opacity: opacityOf(node) });
    pieces.set(id, piece);
  }
  const words = new Map(screen ? all(roots, '[data-fly]').filter(inView).map(node => [node.dataset.fly, { node, ...wordsOf(node) }]) : []);
  for (const node of all(roots, '[data-roll]')) if (inView(node)) Object.assign(numbers.get(node.dataset.roll) ?? {}, { colour: getComputedStyle(node).color });
  for (const node of all(roots, '[data-fill]')) levels.set(node.dataset.fill, levelOf(node));
  return { pieces, words };
}

// ---- Leaving: the old piece stays a moment in a layer of its own, where nothing can reach it
const layerOf = kind => document.body.appendChild(h('div', { class: `motion-layer ${kind}`, 'aria-hidden': 'true', inert: true }));
const layer = layerOf('behind');
// Words that give way to others sit on a card that stays, so they fade in front of it.
const front = layerOf('front');
const ghosts = new Map();

function strip(root) {
  for (const node of [root, ...root.querySelectorAll('[id], [data-key]')]) { node.removeAttribute('id'); node.removeAttribute('data-key'); }
}

function leave(id, { node, box, opacity, context, tag }, direction, [behind, ahead] = [layer, front]) {
  // Its styles come partly from what it sat in.
  const shell = h(tag, { class: `${context} ghost`, style: { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` } });
  const words = node.dataset.how === 'fade';
  halt(node);
  strip(node);
  shell.append(node);
  (words ? ahead : behind).append(shell);
  ghosts.set(id, { shell, node: shell });
  for (const row of node.querySelectorAll('li[data-move]')) ghosts.set(row.dataset.move, { shell, node: row });
  const slide = direction ? `translateX(${-direction * DISTANCE}px)` : words ? 'none' : 'scale(.985)';
  animate(shell, [{ opacity }, { opacity: 0, transform: slide }], { duration: words ? 110 : 170, fill: 'both' }).finished.catch(() => {}).then(() => {
    shell.remove();
    ghosts.forEach((ghost, key) => { if (ghost.shell === shell) ghosts.delete(key); });
  });
}

/** A piece that comes back, or turns up on the next screen, carries on from where its old self had got to. */
/** `node` is its new self. */
function recall(id, node) {
  const ghost = ghosts.get(id);
  if (!ghost) return null;
  const found = { box: ghost.node.getBoundingClientRect(), opacity: Number(getComputedStyle(ghost.shell).opacity) };
  // A whole card that comes back as one line goes on fading while the line appears.
  if (found.box.height < node.offsetHeight * 1.6) ghost.node.style.visibility = 'hidden'; else found.opacity = 0;
  ghosts.delete(id);
  return found;
}

// ---- Arriving and moving
const ARRIVE = {
  rise: { opacity: 0, transform: 'translateY(10px)' },
  drop: { opacity: 0, transform: 'translateY(-10px)' },
  pop: { opacity: 0, transform: 'scale(.6)' },
  fade: { opacity: 0 },
  slide: { opacity: 0 },
  stay: { opacity: 0 }
};
function arrive(node, { direction = 0, order = 0, wait = 0, start = 0 } = {}) {
  const { how } = node.dataset;
  const from = direction && how !== 'pop' ? { opacity: 0, transform: `translateX(${direction * DISTANCE}px)` } : ARRIVE[how ?? 'rise'];
  animate(node, [{ ...from, opacity: start }], { duration: how === 'pop' ? 320 : 280, easing: how === 'pop' ? SPRING : EASE, delay: wait + Math.min(order, 7) * STEP });
}

/** A short amber light on something that has just landed. It burns out by itself, whatever is drawn meanwhile. */
const light = node => node.animate([{ backgroundColor: 'rgb(255 194 26 / .09)', boxShadow: '-8px 0 rgb(255 194 26 / .09), 8px 0 rgb(255 194 26 / .09)' }, { backgroundColor: 'rgb(255 194 26 / 0)', boxShadow: '-8px 0 rgb(255 194 26 / 0), 8px 0 rgb(255 194 26 / 0)' }], { duration: 1000 });

function settle(roots, before, { direction = 0, changed = false, shifts = new Map() }) {
  const found = new Set();
  const now = [];
  for (const node of all(roots, '[data-move]')) {
    const id = node.dataset.move;
    if (found.has(id)) continue;
    found.add(id);
    halt(node);
    now.push({ node, id, was: before.pieces.get(id) ?? recall(id, node) });
  }
  const boxes = new Map(now.map(({ node }) => [node, node.getBoundingClientRect()]));
  let order = 0;
  for (const { node, id, was } of now) {
    const box = boxes.get(node);
    const around = shifts.get(outer(node)) ?? [0, 0];
    if (around === 'new') { shifts.set(node, 'new'); continue; }
    if (!was) {
      shifts.set(node, 'new');
      if (!near(box)) continue;
      arrive(node, { direction, order: Math.min(order++ / 2, 3), wait: node.dataset.how === 'fade' ? 70 : 0 });
      if (changed && node.matches('li')) light(node);
      continue;
    }
    const shift = [was.box.left - box.left, was.box.top - box.top];
    shifts.set(node, shift);
    if (!near(box) && !near(was.box)) continue;
    const [x, y] = [shift[0] - around[0], shift[1] - around[1]];
    const slides = node.dataset.how === 'slide';
    const stretch = slides && box.width ? was.box.width / box.width : 1;
    if (Math.abs(x) + Math.abs(y) > 0.5 || Math.abs(stretch - 1) > 0.01) animate(node, [{ transform: `translate(${x}px, ${y}px) scaleX(${stretch})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: slides ? 340 : 320 });
    if (was.opacity < 1) animate(node, [{ opacity: was.opacity }], { duration: 200 });
    if (node.matches('.card') && box.height - was.box.height > 4) animate(node, [{ clipPath: `inset(0 0 ${box.height - was.box.height}px round 6px)` }, { clipPath: 'inset(0 round 6px)' }], { duration: 320 });
  }
  // A window sits above the page's layers, so it leaves things in layers of its own.
  const host = roots[0]?.closest('dialog');
  const layers = host && [':scope > .motion-layer.behind', ':scope > .motion-layer.front'].map((selector, index) => host.querySelector(selector) ?? host.appendChild(h('div', { class: `motion-layer ${index ? 'front' : 'behind'}`, 'aria-hidden': 'true', inert: true })));
  if (host) {
    // What leaves stays inside the window, even when the window has just grown shorter.
    const { top, right, bottom, left } = host.getBoundingClientRect();
    layers.forEach(own => { own.style.clipPath = `inset(${top}px ${window.innerWidth - right}px ${window.innerHeight - bottom}px ${left}px)`; });
  }
  for (const [id, piece] of before.pieces) {
    if (found.has(id) || piece.node.isConnected || !near(piece.box) || (piece.inside && !found.has(piece.inside)) || ['slide', 'pop'].includes(piece.node.dataset.how)) continue;
    leave(id, piece, direction, layers || undefined);
  }
}

// ---- A whole new screen
/** The pieces that arrive one after another: whatever is marked, or else the plain elements between. */
const unitsOf = (root, busy) => [...root.children].flatMap(node => {
  if (busy.has(node)) return [];
  const holds = [...busy].some(piece => node.contains(piece));
  if (holds) animate(node, [{ backgroundColor: 'transparent', borderColor: 'transparent' }], { duration: 280 });
  return holds || (!node.matches('[data-move]') && node.querySelector('[data-move]')) ? unitsOf(node, busy) : [node];
});

/** Words shrink or grow into their new place, if they still wrap the same way. */
function matchWords(roots, words) {
  const flights = new Map();
  const nodes = all(roots, '[data-fly]');
  // Only one part at a time: a whole list of names in the air is a mess.
  if (Math.min(nodes.length, words.size) > 2) return flights;
  for (const node of nodes) {
    const from = words.get(node.dataset.fly);
    const to = from && wordsOf(node);
    if (!from || !near({ ...from, bottom: from.top + from.height, width: 1 }) || Math.abs(from.height / from.size - to.height / to.size) > 0.5) continue;
    flights.set(node, { from, to });
  }
  return flights;
}

function fly(node, { from, to }) {
  const { left, top } = node.getBoundingClientRect();
  const origin = `${to.left - left}px ${to.top - top}px`;
  animate(node, [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.size / to.size})`, transformOrigin: origin }, { transform: 'none', transformOrigin: origin }], { duration: FLIGHT });
}

function leaveScreen(old, { box, padding, gap }, flights, direction) {
  const nodes = old.filter(node => !node.isConnected);
  if (!nodes.length) return;
  flights.forEach(({ from }) => { from.node.style.visibility = 'hidden'; });
  const shell = h('div', { class: 'ghost ghost-screen', style: { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, padding, gap } }, nodes);
  strip(shell);
  for (const [node, own] of running) if (shell.contains(node)) own.forEach(animation => animation.pause());
  layer.append(shell);
  animate(shell, [{ opacity: 1 }, { opacity: 0, transform: `translateX(${-direction * DISTANCE}px)` }], { duration: 100, fill: 'both' }).finished.catch(() => {}).then(() => {
    shell.remove();
    for (const node of running.keys()) if (shell.contains(node)) halt(node);
  });
}

function changeScreen(root, before, old, frame, flights, direction) {
  leaveScreen(old, frame, flights, direction);
  const landed = [];
  for (const node of all([root], '[data-move]')) {
    const from = recall(node.dataset.move, node);
    if (from && near(node.getBoundingClientRect())) landed.push([node, from]);
  }
  for (const [node, { box, opacity }] of landed) {
    const to = node.getBoundingClientRect();
    animate(node, [{ opacity, transform: `translate(${box.left - to.left}px, ${box.top - to.top}px)` }], { duration: 460 });
    light(node);
  }
  flights.forEach((flight, node) => fly(node, flight));
  // Something both screens share, like the order stages, holds still while what is inside it moves.
  const held = all([root], '[data-how=stay]').filter(node => before.pieces.has(node.dataset.move));
  for (const node of held) {
    const { box: was } = before.pieces.get(node.dataset.move);
    const box = node.getBoundingClientRect();
    settle([node], { pieces: new Map([...before.pieces].filter(([, { inside }]) => inside === node.dataset.move)) }, { shifts: new Map([[node, [was.left - box.left, was.top - box.top]]]) });
  }
  const units = unitsOf(root, new Set([...flights.keys(), ...held, ...landed.map(([node]) => node)])).filter(node => near(node.getBoundingClientRect()));
  // Close together and already faintly there, so the screen is never empty while the old one goes.
  units.forEach((node, order) => arrive(node, { direction, order: order / 2, start: 0.35 }));
}

// ---- Numbers: each digit is a short strip that rolls to its new place
const numbers = new Map();
const BLANK = '\u2007';
const digit = (value, column) => (value >= 10 ** column || !column ? String(Math.floor(value / 10 ** column) % 10) : BLANK);

/** What one column shows on its way from its old digit to the new one, a few steps at most. */
function stripFor(view, from, to, column) {
  if (view && from === to) return view;
  const unit = 10 ** column;
  const [start, end] = [Math.floor(from / unit), Math.floor(to / unit)];
  const way = Math.sign(end - start);
  const steps = Array.from({ length: Math.min(4, Math.abs(end - start)) }, (_, index) => digit((end - way * index) * unit, column)).reverse();
  if (!view) return { cells: [digit(from, column), ...steps], start: 0 };
  const [first, second = first] = view.cells;
  if (steps.at(-1) === first) return { cells: [second, first], start: 1 - view.start };
  return { cells: [first, second, ...steps.filter((step, index) => index || step !== second)], start: view.start };
}

/** Where a moving column is, as a strip of what it still has to show. */
function viewOf({ cells, start, animation }) {
  const at = start + (cells.length - 1 - start) * (animation.effect.getComputedTiming().progress ?? 1);
  const first = Math.min(Math.floor(at), Math.max(0, cells.length - 2));
  return { cells: cells.slice(first), start: at - first };
}

function stopRoll(node) {
  node.querySelector(':scope > .reel')?.remove();
  node.classList.remove('rolling');
}

function roll(node, known, from, to, { up, duration, delay, views = [] }) {
  const more = String(to).length - String(from).length;
  const count = String(to).length + Math.max(0, -more);
  const columns = Array.from({ length: count }, (_, column) => stripFor(views[column], from, to, column));
  // The last column is drawn first. Counting up brings each digit from below, counting down from above.
  const strips = columns.map(({ cells }) => h('b', { 'data-strip': (up ? cells : [...cells].reverse()).join('\n') }));
  const reel = h('span', { class: 'reel', 'aria-hidden': 'true' }, strips.map((strip, column) => h('i', { class: column >= String(to).length && 'spare' }, strip)).reverse());
  node.append(reel);
  node.classList.add('rolling');
  columns.forEach((column, index) => {
    const { cells, start } = column;
    const place = at => ({ transform: `translateY(${(up ? -at : at - cells.length + 1) * 100 / cells.length}%)` });
    column.animation = animate(strips[index], [place(start), place(cells.length - 1)], { duration, delay, fill: 'both' });
  });
  if (more) {
    const share = getComputedStyle(node).textAlign === 'center' ? 0.5 : 1;
    animate(reel, [{ transform: `translateX(${-more * share * strips[0].getBoundingClientRect().width}px)` }], { duration, delay });
  }
  const own = { columns, up, ends: performance.now() + duration + delay };
  known.reel = own;
  Promise.all(columns.map(({ animation }) => animation.finished)).catch(() => {}).then(() => {
    if (known.reel === own) known.reel = null;
    if (reel.isConnected) stopRoll(node);
  });
}

function ring(node) {
  const { left, top, width, height } = node.getBoundingClientRect();
  const halo = h('span', { class: 'ghost halo', style: { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` } });
  layer.append(halo);
  animate(halo, [{ opacity: 0.8 }, { opacity: 0, transform: `scale(${1 + 20 / width}, ${1 + 20 / height})` }], { duration: 700, fill: 'both' }).finished.catch(() => {}).then(() => halo.remove());
}

function rollNumbers(roots, arriving, flights) {
  const now = performance.now();
  for (const node of all(roots, '[data-roll]')) {
    const id = node.dataset.roll;
    const value = Number(node.textContent.replace(/,/g, ''));
    const known = numbers.get(id);
    stopRoll(node);
    if (!known) { numbers.set(id, { value, at: -Infinity }); continue; }
    const { value: from, reel, colour, at } = known;
    const fresh = value !== from;
    Object.assign(known, { value, reel: null, at: fresh ? now : at });
    if ((!fresh && !reel) || flights.has(node) || !near(node.getBoundingClientRect())) continue;
    // Digit reels roll plain digits; a count written with a thousands comma simply changes.
    if (Math.max(value, from) >= 1000) continue;
    // Pressed again and again, the number simply keeps up.
    if (fresh && now - at < RAPID) continue;
    const duration = fresh ? Math.min(ROLL, (now - at) * 0.9) : Math.max(60, reel.ends - now);
    roll(node, known, from, value, { up: fresh ? value > from : reel.up, views: reel?.columns.map(viewOf), duration, delay: fresh && arriving ? 140 : 0 });
    const after = getComputedStyle(node).color;
    if (colour && colour !== after && !node.matches('.tally')) animate(node, [{ color: colour }], { duration: 260 });
    if (!fresh) continue;
    if (node.matches('.tally')) animate(node, [{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'none' }], { duration: 420 });
    const banner = node.closest('.needs');
    if (banner) ring(banner);
  }
}

// ---- Levels: the first time from empty, then only when the amount has changed
const levels = new Map();
const canFill = 'registerProperty' in CSS;
const levelOf = node => Number((running.has(node) ? getComputedStyle(node) : node.style).getPropertyValue('--fill'));
function fillLevels(roots) {
  let order = 0;
  for (const node of all(roots, '[data-fill]')) {
    const id = node.dataset.fill;
    halt(node);
    const to = levelOf(node);
    const known = levels.has(id);
    const from = levels.get(id) ?? 0;
    levels.set(id, to);
    if (!canFill || Math.abs(from - to) < 0.004 || !near(node.getBoundingClientRect())) continue;
    animate(node, [{ '--fill': from }, { '--fill': to }], { duration: known ? 520 : 760, easing: SPRING, delay: known ? 0 : Math.min(order++, 12) * 36 });
  }
}

// ---- Drawing
let drawing = false;

/**
 * Run `paint`, then animate the difference. With `screen`, the last root shows something else entirely.
 * `direction` is 1 for further in or to the right, and -1 for back. `changed` means the stock itself changed.
 */
export function draw(roots, paint, { screen = false, direction = 0, changed = false } = {}) {
  const root = roots.at(-1);
  // A very long list is redrawn still: measuring every piece would make each tap wait.
  if (drawing || still() || root.querySelectorAll('[data-move]').length > CROWD) return paint();
  const before = look(roots, screen);
  const old = [...root.children];
  const { padding, gap } = getComputedStyle(root);
  const frame = { box: root.getBoundingClientRect(), padding, gap };
  drawing = true;
  paint();
  // Some screens finish drawing themselves straight afterwards, so wait for those.
  queueMicrotask(() => {
    drawing = false;
    const flights = screen ? matchWords([root], before.words) : new Map();
    if (screen) {
      settle(roots.slice(0, -1), { pieces: new Map([...before.pieces].filter(([, { node }]) => !old.some(child => child.contains(node)))) }, {});
      changeScreen(root, before, old, frame, flights, direction);
    } else settle(roots, before, { direction, changed });
    rollNumbers(roots, screen, flights);
    fillLevels(roots);
  });
}
