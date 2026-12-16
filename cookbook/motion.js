/**
 * How the cookbook moves. Screens are redrawn whole, so each draw is compared with what was on show just before it:
 * whatever is still there glides to its new place, new things arrive, and old ones leave. The page itself is always
 * already in its final state, so nothing here delays a tap, the keyboard or a screen reader.
 *
 *   data-move    a name for a thing that can change place, arrive or leave
 *   data-enter   how it arrives, when rising into place does not suit it
 *   data-fit     it also grows or shrinks to its new size
 *   data-reset   its words change size, so it fades a little as it moves
 *   data-frame   leaving things inside it never show past its edges
 *   data-roll    a value that rolls over when it changes, with data-at saying which way is up
 *   data-ink     words that fade back in when they are rewritten
 *   data-strike  words that are crossed off with a pen
 *   data-arrive  a part of a page that comes in when the page opens
 */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => calm.matches || document.hidden;

/** The book's two curves, as in cookbook.css: small touches settle, large moves ease in and out. */
const SETTLE = 'cubic-bezier(.2, .7, .2, 1)';
export const MOVE = 'cubic-bezier(.6, 0, .2, 1)';
const DEPART = MOVE;
const TURN = 44;
const ENTER = {
  rise: { opacity: 0, transform: 'translateY(14px)' }, fade: { opacity: 0 }, up: { transform: 'translateY(100%)' },
  pop: { opacity: 0, transform: 'scale(.4)' }, wipe: { clipPath: 'inset(0 100% 0 0)' }
};

const running = new WeakMap();
export function play(node, frames, options = {}) {
  if (still()) return null;
  running.get(node)?.cancel();
  const animation = node.animate(frames, { duration: 340, easing: SETTLE, fill: 'backwards', ...options });
  running.set(node, animation);
  return animation;
}

let way = 0;
let launch = null;
/** The next draw turns to a later page (1) or an earlier one (-1). */
export const turnTo = next => { way = Math.sign(next); };
/** The next thing called `key` comes from where `node` is now. */
export const launchFrom = (node, key) => { launch = node && { key, box: node.getBoundingClientRect() }; };

/** A picture as it was first drawn, before anything was added to it. */
const looks = new WeakMap();
function lookOf(drawing) {
  if (!looks.has(drawing)) looks.set(drawing, drawing.innerHTML);
  return looks.get(drawing);
}
const inView = ({ width, top, bottom, left, right }) => width > 0 && bottom > -40 && top < innerHeight + 40 && right > 0 && left < innerWidth;
const fadeOf = node => (running.get(node)?.playState === 'running' ? Number(getComputedStyle(node).opacity) : 1);
const named = name => document.querySelectorAll(`body > :not(dialog, .going) [data-${name}], body > [data-${name}]`);

/** Everything on show that could change, as it looks at this moment, part-way through a move or not. */
export function remember() {
  if (still()) return null;
  const spots = new Map();
  for (const node of named('move')) {
    const box = node.getBoundingClientRect();
    if (!box.width) continue;
    const path = [];
    for (let parent = node.parentElement; parent !== document.body && parent; parent = parent.parentElement) path.push(parent);
    spots.set(node.dataset.move, { node, box, path, kids: [...node.childNodes], fade: fadeOf(node), frame: node.closest('[data-frame]')?.getBoundingClientRect() });
  }
  return {
    spots,
    rolls: new Map([...named('roll')].map(node => [node.dataset.roll, { text: node.textContent, at: Number(node.dataset.at), width: node.offsetWidth, fade: fadeOf(node.firstChild) }])),
    words: new Set([...named('ink')].map(node => node.dataset.ink)),
    strokes: new Map([...named('strike')].map(node => [node.dataset.strike, getComputedStyle(node).backgroundSize])),
    rings: new Map([...named('ring')].map(node => [node.dataset.ring, getComputedStyle(node).strokeDashoffset])),
    pictures: new Map([...named('picture')].map(node => [node.dataset.picture, node.firstChild]))
  };
}

/** Move on from what was there before to what is there now. */
export function settle(before) {
  const turning = way;
  const thrown = launch;
  way = 0;
  launch = null;
  if (!before) return;
  for (const node of named('move')) running.get(node)?.cancel();
  const now = remember();
  if (!now) return;
  const isNew = key => !before.spots.has(key);
  const isGone = key => !now.spots.has(key);
  const holder = path => path.find(parent => parent.dataset.move);

  const leaving = [...before.spots].filter(([key, { box, path, node }]) => isGone(key) && inView(box) && (!node.isConnected || node.hidden) && !(holder(path) && isGone(holder(path).dataset.move)));
  const arriving = [...now.spots].filter(([key, { box, path }]) => isNew(key) && inView(box) && !(holder(path) && isNew(holder(path).dataset.move)));
  const shifts = new Map();
  for (const [key, { node, box, path }] of now.spots) {
    const old = before.spots.get(key);
    if (!old) continue;
    const shift = { x: old.box.left - box.left, y: old.box.top - box.top };
    shifts.set(node, shift);
    const carried = shifts.get(holder(path)) ?? { x: 0, y: 0 };
    const [x, y] = [shift.x - carried.x, shift.y - carried.y];
    const resized = Math.abs(old.box.width - box.width) > 2;
    const size = node.hasAttribute('data-fit') && resized ? old.box.width / box.width : 1;
    if ((Math.abs(x) < .5 && Math.abs(y) < .5 && size === 1 && old.fade > .98) || (!inView(box) && !inView(old.box))) continue;
    play(node, [{ opacity: resized && node.hasAttribute('data-reset') ? Math.min(old.fade, .35) : old.fade, transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${size})` }, { opacity: 1, transformOrigin: '0 0', transform: 'none' }], { duration: 420 });
  }

  const order = (index, count) => Math.min((turning < 0 ? count - 1 - index : index) * (turning ? 14 : 22), 200);
  leaving.forEach(([, spot], index) => leave(spot, turning, turning ? 0 : order(index, leaving.length) / 3));
  arriving.forEach(([key, { node, box }], index) => {
    if (thrown?.key === key) { land(node, box, thrown.box); return; }
    const how = node.dataset.enter ?? 'rise';
    const from = turning && how === 'rise' ? { opacity: 0, transform: `translateX(${turning * TURN}px)` } : ENTER[how];
    play(node, [from, how === 'wipe' ? { clipPath: 'inset(0)' } : {}], { delay: (turning && leaving.length ? 60 : 0) + order(index, arriving.length), duration: how === 'up' ? 460 : 380 });
  });

  let rolled = 0;
  for (const node of named('roll')) {
    const was = before.rolls.get(node.dataset.roll);
    if (was && was.text !== node.textContent && inView(node.getBoundingClientRect())) roll(node, was, Math.min(rolled++ * 14, 200));
  }
  for (const node of named('ink')) if (before.words.size && !before.words.has(node.dataset.ink)) play(node, [{ opacity: .3 }, { opacity: 1 }], { duration: 360 });
  for (const node of named('strike')) {
    const drawn = before.strokes.get(node.dataset.strike);
    const full = getComputedStyle(node).backgroundSize;
    if (drawn && drawn !== full) play(node, [{ backgroundSize: drawn }, { backgroundSize: full }], { duration: 360, easing: MOVE });
  }
  for (const node of named('ring')) {
    const drawn = before.rings.get(node.dataset.ring);
    if (drawn && Math.abs(parseFloat(drawn) - parseFloat(getComputedStyle(node).strokeDashoffset)) > .004) play(node, [{ strokeDashoffset: drawn }, {}], { duration: 600 });
  }
  for (const node of named('picture')) {
    const was = before.pictures.get(node.dataset.picture);
    if (was && !was.isConnected && lookOf(was) !== lookOf(node.firstChild)) uncover(node, was);
  }
}

/** Holds everything that is on its way out. It cannot be tapped, focused or read aloud. */
function goingLayer() {
  const layer = document.querySelector('.going') ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'going', inert: true }));
  layer.setAttribute('aria-hidden', 'true');
  return layer;
}
export const clearGoing = () => document.querySelector('.going')?.replaceChildren();

function strip(node) {
  for (const { name } of [...node.attributes]) if (/^(id|href|for|name|data-(?!enter).*)$/.test(name)) node.removeAttribute(name);
  node.classList.remove('entry'); // What is leaving is no longer one of the recipes on show.
}
/** The old element itself, held where it was inside empty copies of what was around it, so it keeps its look. */
function leave({ node, box, path, kids, fade, frame }, turning, delay) {
  if (node.isConnected) { // Only hidden, so what was in it leaves in a copy.
    node = node.cloneNode(false);
    node.hidden = false;
    node.append(...kids.filter(kid => !kid.isConnected));
  }
  const edge = frame ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const holder = document.createElement('div');
  Object.assign(holder.style, { left: `${edge.left}px`, top: `${edge.top}px`, width: `${edge.width}px`, height: `${edge.height}px` });
  const how = node.dataset.enter;
  const around = path.reduceRight((outer, parent) => { const copy = parent.cloneNode(false); strip(copy); copy.style.setProperty('display', 'contents', 'important'); outer.append(copy); return copy; }, holder);
  [node, ...node.querySelectorAll('*')].forEach(strip);
  around.append(node);
  Object.assign(node.style, { position: 'absolute', margin: 0, translate: 'none', left: `${box.left - edge.left}px`, top: `${box.top - edge.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  if (path.some(parent => parent.matches('.dock, .stage, .timer-strip')) || node.matches('.dock, .timer')) holder.className = 'above';
  goingLayer().append(holder);
  const to = how === 'up' ? { transform: 'translateY(100%)' } : { opacity: 0, transform: turning && how !== 'fade' ? `translateX(${-turning * TURN}px)` : how === 'fade' ? 'none' : 'scale(.96)' };
  node.animate([{ opacity: fade, transform: 'none' }, to], { duration: how === 'up' ? 260 : turning ? 150 : 200, delay, easing: DEPART, fill: 'both' }).finished.catch(() => {}).finally(() => holder.remove());
}
/** Something picked elsewhere is set down here. */
function land(node, box, from) {
  const picture = node.querySelector('.picture')?.getBoundingClientRect() ?? box;
  node.style.zIndex = 2;
  play(node, [{ transformOrigin: '0 0', transform: `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(${from.width / picture.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 640 })
    ?.finished.catch(() => {}).finally(() => { node.style.zIndex = ''; });
}

/** The old value rolls away and the new one follows it in. Only the new one is ever in the page as text. */
function roll(node, was, delay) {
  const up = Number(node.dataset.at) < was.at ? -1 : 1;
  node.dataset.was = was.text;
  node.animate([{ opacity: was.fade, transform: 'none' }, { opacity: 0, transform: `translateY(${up * -.6}em)` }], { pseudoElement: '::before', duration: 200, delay, easing: DEPART, fill: 'both' })
    .finished.catch(() => {}).finally(() => { delete node.dataset.was; });
  // What follows on the line slides over by however much wider or narrower the value became.
  const after = node.nextElementSibling;
  const shift = after?.hasAttribute('data-trail') ? was.width - node.offsetWidth : 0;
  const broken = after?.getClientRects().length > 1;
  // A wider value is only shown as far as those words have moved out of its way.
  const edge = shift < 0 && !broken ? [`inset(-1em ${-shift}px -1em 0)`, 'inset(-1em 0 -1em 0)'] : ['none', 'none'];
  play(node.firstChild, [{ opacity: 0, transform: `translateY(${up * .6}em)`, clipPath: edge[0] }, { opacity: 1, transform: 'none', clipPath: edge[1] }], { delay });
  if (!shift) return;
  if (broken) { play(after, [{ opacity: .3 }, { opacity: 1 }], { delay }); return; }
  after.style.display = 'inline-block';
  play(after, [{ transform: `translateX(${shift}px)` }, {}], { delay }).finished.catch(() => {}).finally(() => { after.style.display = ''; });
}

/** A new picture is uncovered from the side the words are on, as if the old page were being turned off it. */
function uncover(node, old) {
  old.classList.add('turning-off');
  node.append(old);
  old.animate([{ clipPath: 'inset(0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: 560, easing: MOVE, fill: 'forwards' }).finished.catch(() => {}).finally(() => old.remove());
  spread(node.firstChild);
}

/** A page opens: its parts come in one after another, and the ingredients slide out from under the dish. */
export function arrive(root, { served = false, except } = {}) {
  if (still()) return;
  const parts = [...root.querySelectorAll('[data-arrive]')].filter(node => node !== except && inView(node.getBoundingClientRect()));
  const groups = new Set(); // A recipe's picture, number and name come in as one.
  for (const node of parts) {
    groups.add(node.closest('li') ?? node);
    play(node, [{ opacity: 0, transform: 'translateY(18px)' }, {}], { duration: 520, delay: 40 + Math.min((groups.size - 1) * 28, 240) });
  }
  for (const picture of root.querySelectorAll('[data-picture]')) { lookOf(picture.firstChild); if (inView(picture.getBoundingClientRect())) spread(picture.firstChild, served); }
}
/** Where a piece sits, in the units of its drawing: "translate(x y) rotate(turn) scale(size)". */
const spotOf = piece => piece.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
const placeAt = (x, y, turn, size) => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${size})`;
const isDish = piece => piece.dataset.piece === 'dish';
function spread(drawing, served) {
  const pieces = [...drawing.querySelectorAll('[data-piece]')];
  const [middleX, middleY] = spotOf(pieces.at(-1));
  pieces.forEach((piece, index) => {
    const [x, y, turn, size] = spotOf(piece);
    const side = Math.floor(index / 2); // A shadow and its piece go together.
    if (!isDish(piece)) play(piece, [{ opacity: 0, transform: placeAt(x + (middleX - x) * .4, y + (middleY - y) * .4, turn + (side % 2 ? -24 : 24), size * .8) }, {}], { duration: 720, delay: 90 + side * 36 });
    else if (served) play(piece, [{ opacity: 0, transform: placeAt(x, y, turn - 7, size * 1.05) }, {}], { duration: 620 });
  });
}

const lookNow = piece => { const { opacity, transform } = getComputedStyle(piece); return { opacity, transform }; };
/** The same cover with something added, taken away or moved: pieces slide from where they were. */
export function rearrange(old, drawing) {
  if (still() || !old) return;
  play(drawing.firstChild, [{ fill: getComputedStyle(old.firstChild).fill }, {}], { duration: 600, easing: SETTLE }); // With the colour beside it.
  const before = {};
  for (const piece of old.querySelectorAll('[data-piece]')) (before[piece.dataset.piece] ??= []).push({ piece, look: lookNow(piece) });
  const fadeAway = ({ piece, look }) => { delete piece.dataset.piece; piece.animate([look, { ...look, opacity: 0 }], { duration: 300, easing: SETTLE, fill: 'forwards' }).finished.catch(() => {}).finally(() => piece.remove()); };
  for (const piece of drawing.querySelectorAll('[data-piece]')) {
    const was = before[piece.dataset.piece]?.shift();
    const [x, y, turn, size] = spotOf(piece);
    play(piece, [was?.look ?? { opacity: 0, transform: placeAt(x, y - 60, turn + 18, size * 1.25) }, {}], { duration: 520 });
    if (was && was.piece.innerHTML !== piece.innerHTML) { piece.after(was.piece); fadeAway(was); }
  }
  const dish = drawing.querySelector('[data-piece=dish]');
  for (const was of Object.values(before).flat()) { dish.before(was.piece); fadeAway(was); }
}

// Paper gets the finished page, never one that is part-way through a move.
window.addEventListener('beforeprint', () => {
  for (const animation of document.getAnimations()) if (Number.isFinite(animation.effect.getComputedTiming().endTime)) animation.finish();
});
