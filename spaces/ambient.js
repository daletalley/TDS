/**
 * Quiet background motion: the drawings on the tiles each have one small habit, and now and then one of them
 * does it. Nothing here holds data or blocks input, and text never moves.
 */
import { MARK_NAMES, drawingShapes } from './marks.js';
import { drawing } from './tile-views.js';

const stage = document.getElementById('main');
const sky = document.getElementById('sky');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(.45, 0, .35, 1)';
const AT_ONCE = 2; // Drawings moving at the same time, at most.

/* Poses, in the drawing's own 96 by 96 units. Each starts and ends at rest unless it comes full circle. */
const around = (x, y, change) => ({ transform: `translate(${x}px, ${y}px) ${change} translate(${-x}px, ${-y}px)` });
const spin = (x, y, angle) => [0, angle].map(turned => around(x, y, `rotate(${turned}deg)`));
const turn = (x, y, ...angles) => [0, ...angles, 0].map(angle => around(x, y, `rotate(${angle}deg)`));
const grow = (x, y, ...sizes) => [[1, 1], ...sizes, [1, 1]].map(([wide, high]) => around(x, y, `scale(${wide}, ${high})`));
const swell = (x, y, ...sizes) => grow(x, y, ...sizes.map(size => [size, size]));
const move = (...places) => [[0, 0], ...places, [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` }));
const fade = (...levels) => [1, ...levels, 1].map(opacity => ({ opacity }));
const after = (delay, poses) => Object.assign(poses, { delay });

const sway = (...angles) => turn(48, 10, ...angles);
const SWING = sway(5, -4, 2.5, -1.2);
const TILT = turn(48, 48, -4, 3, -1.5);
const LOOK = move([6, -4], [9, 3], [2, 6]);
const BEAT = swell(48, 54, 1.08, .99, 1.05);
/** The tick wipes away and is drawn again. It is hidden for a moment so the round line end never shows as a dot. */
const TICK = [[0, 1, 0], [-56, 1, .34], [-56, 0, .35, 'step-end'], [56, 0, .42, 'step-end'], [55, 1, .43], [0, 1, 1]].map(([strokeDashoffset, opacity, offset, easing = EASE]) => ({ strokeDasharray: '56 70', strokeDashoffset, opacity, offset, easing }));

/** How long each drawing takes, then the poses of its parts, counted in the order they are drawn. */
const HABITS = {
  mail: [2200, { 1: grow(48, 18, [.9, .3], [.87, .22], [1, 1.04]) }],
  calendar: [900, Object.fromEntries([2, 3, 4, 5, 6].map((part, index) => { const [x, y] = [[29, 52], [48, 52], [67, 52], [29, 71], [48, 71]][index]; return [part, after(index * 130, swell(x, y, part === 6 ? 1.35 : .6))]; }))],
  files: [2400, { 0: move([0, -6], [0, -5], [0, 1]) }],
  money: [1800, { 3: grow(62, 62, [0, 1.05], [-1, 1.1], [0, 1.05]) }],
  design: [2600, { 0: move([-2, 2], [-2, 1]), 1: move([3, -3], [3, -2]) }],
  weather: [5200, { 0: move([3, -4], [1, -5]), 1: move([-5, 0], [-3, 1]) }],
  music: [2400, { 0: grow(15, 53, [1, 1.35], [1, .7], [1, 1.2]), 1: grow(34, 49, [1, .6], [1, 1.1], [1, .75]), 2: grow(53, 48, [1, .8], [1, .5], [1, .95]), 3: grow(72, 50, [1, 1.3], [1, .7], [1, 1.25]), 4: after(120, swell(89, 49, .75, 1.15)) }],
  books: [2600, { 1: after(1500, turn(48, 88, -1.5, .5)), 2: turn(65.6, 90, 11, 12, -1.5) }],
  learning: [2400, { 1: turn(48, 38, -5, 3).map((pose, index) => ({ transform: `translate(0, ${[0, -6, -2, 0][index]}px) ${pose.transform}` })) }],
  code: [2600, { 1: move([-2, 0], [0, 0]), 2: fade(.15, .15, 1, 1, .15, .15) }],
  sheet: [900, Object.fromEntries([[26, 19], [69, 19], [26, 47], [69, 47], [26, 76], [69, 76]].map(([x, y], part) => [part, after(((part >> 1) + (part % 2)) * 140, swell(x, y, .9))]))],
  map: [2800, { 0: grow(48, 78, [.78, .78], [.8, .8], [1.06, 1.06]), 1: move([0, -7], [0, -6], [0, 1]), 2: move([0, -7], [0, -6], [0, 1]) }],
  video: [1700, { 1: swell(50, 48, .84, 1.12, .98) }],
  news: [1300, { 2: grow(52, 28, [.3, 1]), 3: after(160, grow(52, 44, [.45, 1])), 4: after(320, grow(18, 68, [.6, 1])) }],
  shop: [3000, { 0: SWING, 1: SWING }],
  chat: [1200, { 1: swell(16, 70, 1.07, .99), 0: after(700, swell(85, 87, 1.09, .99)) }],
  photos: [4200, { 1: move([-7, -4], [-13, -1], [-6, -4]) }],
  food: [1500, { 1: move([0, -8], [0, 0], [0, -3]), 2: after(220, turn(54, 39, 9, -5, 2)) }],
  health: [1500, { 0: BEAT, 1: BEAT }],
  home: [2600, { 1: grow(34, 88, [.42, 1], [.42, 1], [1.02, 1]) }],
  outdoors: [5200, { 0: move([-4, 12], [-5, 14], [-1, 3]) }],
  garden: [3600, { 0: turn(48, 90, 2.4, -2, 1), 1: turn(48, 90, 4, -3, 1.5), 2: turn(48, 90, 3.4, -2.6, 1.2) }],
  tickets: [2400, { 0: TILT, 1: TILT, 2: TILT, 3: TILT, 4: TILT }],
  tasks: [1500, { 1: TICK }],
  search: [3000, { 0: LOOK, 1: LOOK, 2: LOOK }],
  chart: [1700, { 0: grow(19, 88, [1, .6], [1, 1.08]), 1: after(140, grow(48, 88, [1, .7], [1, 1.06])), 2: after(280, grow(77, 88, [1, .8], [1, 1.03])) }]
};

/** Patterns are told apart by what they are built from: g, then the first letter of each shape. */
const PATTERN_HABITS = [
  [/^gpppp$/, () => [3600, { group: spin(48, 48, 180) }]],
  [/^gccp$/, () => [4200, { group: spin(48, 48, 360) }]],
  [/^gppp$/, () => [2400, { 1: swell(48, 89, .94, .95), 2: after(140, swell(48, 89, .8, .84)) }]],
  [/^pppp$/, () => { const part = Math.floor(Math.random() * 4); return [2600, { [part]: spin(26.5 + (part % 2) * 43, 26.5 + (part >> 1) * 43, 360) }]; }],
  [/^ppp$/, () => [2400, { 0: move([5, 0], [-2, 0]), 1: after(120, move([-5, 0], [2, 0])), 2: after(240, move([5, 0], [-2, 0])) }]],
  [/^e+c$/, svg => [3400, Object.fromEntries([...svg.children].slice(0, -1).map((_, part) => [part, spin(48, 48, svg.children.length === 7 ? 120 : 90)]))]],
  [/^[cr]+$/, svg => [1000, Object.fromEntries([...svg.children].map((shape, part) => { const { x, y, width, height } = shape.getBBox(); return [part, after(((x + y) / 29) * 110, swell(x + width / 2, y + height / 2, .78))]; }))]]
];

const plain = new Map(MARK_NAMES.map(name => [drawing(drawingShapes(name)).innerHTML, name]));
const known = new WeakMap(); // Drawing → its habit.
const LOOSE = new Set(['weather', 'design', 'chat', 'food', 'outdoors', 'music', 'books', 'photos']); // Parts that can drift apart.
function habitOf(svg) {
  if (!known.has(svg)) {
    const name = plain.get(svg.innerHTML);
    const group = svg.querySelector(':scope > g');
    const built = (group ? 'g' : '') + [...(group ?? svg).children].map(shape => shape.localName[0]).join('');
    known.set(svg, { name, habit: name ? () => HABITS[name] : PATTERN_HABITS.find(([pattern]) => pattern.test(built))?.[1] });
  }
  return known.get(svg);
}

/* One drawing at a time */

const isDrawn = svg => svg.getClientRects().length > 0; // commitStyles fails on anything that isn't.
const active = new Map(); // Drawing → its running animations.
function perform(svg) {
  const habit = habitOf(svg).habit?.(svg);
  if (!habit || active.has(svg) || active.size >= AT_ONCE) return;
  const [duration, parts] = habit;
  const group = svg.querySelector(':scope > g');
  const shapes = (group ?? svg).children;
  const running = Object.entries(parts).map(([part, poses]) => {
    const shape = part === 'group' ? group : shapes[part];
    const own = getComputedStyle(shape).transform; // Some shapes are drawn turned. Keep that under the pose.
    const frames = poses.map(pose => ({ easing: EASE, ...pose, ...(pose.transform && own !== 'none' && { transform: `${pose.transform} ${own}` }) }));
    return shape.animate(frames, { duration, delay: poses.delay ?? 0 });
  });
  active.set(svg, running);
  Promise.all(running.map(animation => animation.finished)).then(() => active.delete(svg), () => {});
}
const shapesIn = running => running.map(animation => animation.effect.target);
/** Ease back to rest from wherever the pose had got to. */
function settle(svg) {
  const running = active.get(svg);
  if (!running) return;
  active.delete(svg);
  shapesIn(running).forEach((shape, index) => {
    shape.removeAttribute('style');
    const { transform, opacity, strokeDasharray, strokeDashoffset } = getComputedStyle(shape);
    const dashed = strokeDasharray !== 'none';
    running[index].cancel();
    if (!reducedMotion.matches) shape.animate([{ transform, opacity, ...(dashed && { strokeDasharray, strokeDashoffset }) }, dashed ? { strokeDasharray, strokeDashoffset: 0 } : {}], { duration: 280, easing: 'ease-out' });
  });
}

/* Clocks: the second hand is a drawing of its own laid over the dial, so it turns without repainting the tile. */

const HAND = '<rect class="b" x="47" y="12" width="2" height="46" rx="1"/><circle class="b" cx="48" cy="48" r="3"/>';
const BEATS = 8; // Steps a second, like a mechanical watch.
const CATCH_UP = 700;
const hands = new Map(); // Second hand → its animation.
const angleAt = time => (time % 60000) * .006;
function runHand(hand) {
  const shown = parseFloat(getComputedStyle(hand).rotate) || 0;
  hands.get(hand)?.cancel();
  hand.style.removeProperty('rotate');
  const from = angleAt(Date.now() + CATCH_UP);
  const start = from - ((from - shown) % 360 + 360) % 360;
  const reach = hand.animate([{ rotate: `${start}deg` }, { rotate: `${from}deg` }], { duration: CATCH_UP, easing: 'cubic-bezier(.3, 0, .2, 1)' });
  hands.set(hand, reach);
  reach.finished.then(() => {
    if (hands.get(hand) !== reach) return;
    const now = angleAt(Date.now());
    hands.set(hand, hand.animate([{ rotate: `${now}deg` }, { rotate: `${now + 360}deg` }], { duration: 60000, iterations: Infinity, easing: `steps(${60 * BEATS})` }));
  }, () => {});
}
function holdHand(hand) {
  const animation = hands.get(hand);
  if (!animation) return;
  if (isDrawn(hand)) animation.commitStyles(); // So the hand, and a carried copy of it, stays at this angle.
  animation.cancel();
  hands.delete(hand);
}

/* The sky: the large shape wanders in a slow figure of eight, a few pixels a second at most. */

const DRIFT = { seconds: 72, samples: 48 };
function wander(sheet, index) {
  const path = (wide, high, lean, phase) => Array.from({ length: DRIFT.samples + 1 }, (_, step) => {
    const angle = (step / DRIFT.samples) * 2 * Math.PI;
    return { translate: `${(wide * Math.sin(angle)).toFixed(3)}vmin ${(high * Math.sin(2 * angle + phase) - high * Math.sin(phase)).toFixed(3)}vmin`, rotate: `${(lean * Math.sin(angle)).toFixed(3)}deg`, easing: 'steps(12)' };
  });
  const time = { duration: (DRIFT.seconds + index * 7) * 1000, iterations: Infinity };
  return [
    sheet.querySelector('.scene').animate(path(-4, 2.2, 5, 0), time),
    sheet.animate(path(5, 3, 0, .6), { ...time, duration: time.duration * 1.3, pseudoElement: '::before' })
  ];
}
const sheets = new Map(); // Sheet → its drifting. Sheets are kept between changes, so each is started once.
const drifting = () => [...sheets.values()].flat();
function meetSheets() {
  for (const sheet of sheets.keys()) if (!sheet.isConnected) sheets.delete(sheet);
  [...sky.children].forEach((sheet, index) => {
    if (sheets.has(sheet)) return;
    sheets.set(sheet, wander(sheet, index));
    if (resting) sheets.get(sheet).forEach(animation => animation.pause());
  });
}

/* Large tiles have depth: the drawing leans a little toward the pointer, its loose parts further. */

const leans = new Map(); // Drawing → how far it leans across and down, from -1 to 1, then the same for its loose parts.
let leaning = null;
let leanFrame = 0;
let pointer = { x: 0, y: 0 };
function leanStep() {
  leanFrame = 0;
  if (resting) return;
  const box = leaning?.closest('.tile').getBoundingClientRect();
  for (const [svg, lean] of leans) {
    const goal = svg === leaning ? [((pointer.x - box.left) / box.width) * 2 - 1, ((pointer.y - box.top) / box.height) * 2 - 1] : [0, 0];
    const free = active.has(svg) ? 2 : 4; // Parts in the middle of a pose wait, since browsers may not redraw both moves.
    for (let axis = 0; axis < free; axis += 1) lean[axis] += (goal[axis % 2] - lean[axis]) * .09;
    if (svg !== leaning && Math.hypot(...lean) < .004) {
      svg.classList.remove('leaning', 'loose');
      svg.removeAttribute('style');
      leans.delete(svg);
      continue;
    }
    ['--lean-x', '--lean-y', '--loose-x', '--loose-y'].forEach((name, axis) => svg.style.setProperty(name, lean[axis].toFixed(3)));
    if (lean.some((value, axis) => Math.abs(goal[axis % 2] - value) > .004)) wakeLean();
  }
}
const wakeLean = () => { leanFrame ||= requestAnimationFrame(leanStep); };
let hovered = null;
let greeting;
stage.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  pointer = { x: event.clientX, y: event.clientY };
  const tile = event.target.closest?.('.tile');
  const svg = tile?.querySelector('.mark:not(.clock, .second)') ?? null;
  if (svg !== hovered) {
    hovered = svg;
    clearTimeout(greeting);
    if (svg) greeting = setTimeout(() => { if (!resting) perform(svg); }, 220); // Resting on a tile is answered.
  }
  leaning = svg && tile.dataset.size !== 'small' ? svg : null;
  if (leaning && !leans.has(leaning)) {
    leans.set(leaning, [0, 0, 0, 0]);
    leaning.classList.add('leaning');
    leaning.classList.toggle('loose', LOOSE.has(habitOf(leaning).name));
  }
  if (leans.size) wakeLean();
}, { passive: true });
stage.addEventListener('pointerleave', () => { hovered = leaning = null; clearTimeout(greeting); if (leans.size) wakeLean(); });

/* When to move, and when to keep still */

const visible = new Set(); // Tiles at least partly on screen, in any space.
const inSight = tile => visible.has(tile) && !tile.closest('.offstage');
const watch = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) visible.add(target);
    else {
      visible.delete(target);
      [...active.keys()].filter(svg => target.contains(svg)).forEach(settle);
      if (!target.isConnected) watch.unobserve(target);
    }
  }
  if (!resting) keepTime();
}, { root: stage });

let resting = true;
let pressed = false;
let timer;
let waiting = []; // The order drawings will move in. Refilled once everyone has had a turn.
const EDITING = 'dialog[open], .menu:popover-open, #main :is(.note, .list-add, .rename):focus';
const HELD = '.carried, .tile.sizing';

function keepTime() {
  for (const hand of hands.keys()) if (!hand.isConnected || !inSight(hand.closest('.tile'))) holdHand(hand);
  for (const tile of [...visible].filter(inSight)) {
    const dial = tile.querySelector('.clock');
    if (!dial) continue;
    let hand = tile.querySelector('.second');
    if (!hand) { hand = drawing(HAND, 'mark second'); dial.after(hand); }
    if (!hands.has(hand)) runHand(hand);
  }
}

function nextDrawing() {
  const marks = [...visible].filter(inSight).map(tile => tile.querySelector('.mark:not(.clock, .second)')).filter(svg => svg && !active.has(svg));
  if (!marks.some(svg => waiting.includes(svg))) waiting = marks.map(svg => [Math.random(), svg]).sort(([one], [two]) => one - two).map(([, svg]) => svg);
  const next = waiting.find(svg => marks.includes(svg));
  waiting = waiting.filter(svg => svg !== next);
  if (next) perform(next);
}

function rest(editing) {
  resting = true;
  drifting().forEach(animation => animation.pause());
  [...hands.keys()].forEach(holdHand);
  if (editing || reducedMotion.matches) [...active.keys()].forEach(settle);
  // Held mid-pose, with the pose written down, so a carried copy of the tile looks the same.
  else for (const [svg, running] of active) {
    if (!isDrawn(svg)) { active.delete(svg); continue; }
    running.filter(animation => animation.playState === 'running').forEach(animation => {
      animation.pause();
      animation.currentTime = animation.currentTime; // Stops now, not at the next frame.
      animation.commitStyles();
    });
  }
}
function resume() {
  resting = false;
  drifting().forEach(animation => animation.play());
  for (const running of active.values()) { shapesIn(running).forEach(shape => shape.removeAttribute('style')); running.filter(animation => animation.playState === 'paused').forEach(animation => animation.play()); }
  keepTime();
  wakeLean();
}

/** Decides, at every event that matters and every few seconds, whether to keep still or let one drawing move. */
function check() {
  clearTimeout(timer);
  const editing = document.querySelector(EDITING);
  const still = reducedMotion.matches || document.hidden || pressed || editing || document.querySelector(HELD);
  if (still && !resting) rest(editing);
  else if (still && editing) [...active.keys()].forEach(settle);
  if (reducedMotion.matches) { document.querySelectorAll('.tile .second').forEach(hand => hand.remove()); return; }
  if (document.hidden) return;
  if (!still && resting) resume();
  timer = setTimeout(() => { check(); if (!resting) nextDrawing(); }, resting ? 500 : 1500 + Math.random() * 1900);
}

function press(event) { if (event.target.closest('.tile')) { pressed = true; check(); } }
function release() { if (pressed) { pressed = false; check(); } }
stage.addEventListener('pointerdown', press, { capture: true });
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
document.addEventListener('focusin', check);
document.addEventListener('visibilitychange', check);
reducedMotion.addEventListener('change', check);

function meetTiles() {
  stage.querySelectorAll('.tile').forEach(tile => watch.observe(tile));
  [...active.keys()].filter(svg => svg.closest('.offstage')).forEach(settle);
  if (!resting) keepTime();
}
// New tiles, redrawn tiles, and another space coming on stage.
new MutationObserver(changes => { if (changes.some(({ type, target }) => type === 'childList' || target.matches('.panel'))) meetTiles(); })
  .observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
new MutationObserver(meetSheets).observe(sky, { childList: true });
meetTiles();
meetSheets();
check();
