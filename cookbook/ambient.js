import { dishNamed } from './dish.js';
import { anyRecipe } from './state.js';

/** Quiet background motion. Nothing here holds data or blocks input. It lays moving copies over pictures already on the
 *  page and never changes the drawing underneath, which is what prints and what anyone preferring less motion sees. */
const PICTURES = '.cover .picture, .plate, .entry .picture, .today .meal .picture, .pulled.bare .picture';
const FEATURED = '.cover .picture, .plate';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Positions are in the units of the drawings: a dish has a radius of 100. Drinks never steam or swirl here: they stand side-on in their glass, hot ones with their own steam.
const STEAMING = { pasta: [[-30, 4], [26, -8], [-2, -30]], soup: [[-26, -4], [24, 10], [2, -26]], stew: [[-26, -4], [24, 10], [2, -26]], rice: [[-28, -2], [22, 14]], sauce: [[-34, 2], [4, -22], [30, 14]], skillet: [[-32, 6], [28, -6]], pancakes: [[-22, 22], [20, 30]], tray: [[-62, 4], [4, -14], [66, 8]] };
const COLD = /gazpacho|\biced?\b|\bcold\b|chilled|frozen|salsa|\bno[- ]cook/i;
const LIQUID = { soup: 81, stew: 81, sauce: 80 };
const BUBBLES = { sauce: [[-58, 22, 6], [-26, 54, 4.5], [48, 34, 5.5], [-12, -62, 4]], skillet: [[-78, 12, 3.5], [60, 54, 4], [-6, -79, 3.5], [76, -22, 3]] };
const LEAFY = '[data-piece^="herb "], [data-piece^="basil "], [data-piece^="sprig "], [data-piece^="greens "]';
const CRUMBS = [[.46, .36], [.925, .355], [.66, .97]]; // Gaps between the things on the table, on both the cover and the recipe page.
const MOTES = [[46, 62, -2], [62, 78, -9], [70, 44, -16], [55, 34, -21], [82, 60, -13]];

const layers = new Map(); // Each picture on the page with its drawing, and what was laid over it.
const met = new Set(); // Pictures already seen on this visit appear as they were, without fading in.
const pointer = { x: 0, y: 0, toX: 0, toY: 0, frame: 0, last: 0 };

const part = (className, values = {}, ...children) => {
  const element = document.createElement('span');
  element.className = className;
  for (const [name, value] of Object.entries(values)) element.style.setProperty(`--${name}`, value);
  element.append(...children);
  return element;
};
/** Every piece is drawn as a shadow and then itself, each with its own "translate(x y) rotate(turn) scale(size)". */
const spotOf = piece => piece.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
const isHot = ({ title, tags }, kind) => STEAMING[kind] && !COLD.test([title, ...tags].join(' '));

/** Steam over a dish. On a small picture two ribbons are enough, and each dish waits its turn. */
function steam(recipe, kind, where, small) {
  const wait = [...recipe.id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0) >>> 0, 0) % 24;
  return part(small ? 'steam turns' : 'steam', { ...where, wait: `${-wait}s` }, ...STEAMING[kind].slice(0, small ? 2 : 3).map(([left, down], index) =>
    part('ribbon', { left, up: -down, rise: `${[9, 11.5, 14][index]}s`, sway: `${[7, 9.5, 8][index]}s` }, document.createElement('i'))));
}
const surface = (kind, where) => part('surface', where,
  ...(LIQUID[kind] ? [part('liquid', { r: LIQUID[kind] })] : []),
  ...(kind === 'pancakes' ? [part('syrup')] : []),
  ...(BUBBLES[kind] ?? []).map(([left, up, r], index) => part('bubble', { left, up, r, wait: `${index * -2.3}s` })));

/** The breeze reaches things further right a little later. */
const gust = (left, width, length) => `${(left / width * 1.8 - length).toFixed(2)}s`;
function stirring(piece, width) {
  const [x, y, turn, scale] = spotOf(piece);
  const reach = scale * 60;
  const leaf = piece.ownerSVGElement.cloneNode(false);
  leaf.setAttribute('class', `stirring ${piece.parentElement.classList}`);
  leaf.setAttribute('viewBox', `${x - reach} ${y - reach} ${reach * 2} ${reach * 2}`);
  leaf.append(piece.cloneNode(true));
  for (const [name, value] of Object.entries({ x, y, reach, gust: gust(x, width, 13) })) leaf.style.setProperty(`--${name}`, value);
  const stem = turn * Math.PI / 180;
  leaf.style.transformOrigin = `${50 - Math.sin(stem) * 38}% ${50 + Math.cos(stem) * 38}%`;
  return leaf;
}

/** Runs once nothing inside the drawing is still arriving. */
function whenStill(art, run) {
  const moving = art.getAnimations({ subtree: true });
  if (moving.length) Promise.allSettled(moving.map(animation => animation.finished)).then(() => whenStill(art, run)); else run();
}

function dress(picture) {
  const art = picture.firstElementChild;
  const dish = art?.querySelector(':scope > g:last-child');
  const id = picture.dataset.art ?? decodeURIComponent((picture.closest('a')?.hash || location.hash).split('/')[1] ?? '');
  const recipe = anyRecipe(id);
  if (!dish || !recipe) return;
  const { width, height } = art.viewBox.baseVal;
  const [x, y, turn, size] = spotOf(dish);
  const kind = recipe.dish || dishNamed(recipe.title) || dishNamed(recipe.category ?? '');
  const where = { x, y, size, turn: `${turn}deg` };
  const featured = picture.matches(FEATURED);
  const hot = isHot(recipe, kind);
  if (!featured && !hot) return;
  const known = `${id} ${width}`;
  const fresh = met.has(known) ? '' : ' fresh';
  met.add(known);
  const layer = (name, ...children) => {
    const element = part(`picture-${name}`, { w: width, h: height, from: art.getAttribute('preserveAspectRatio').startsWith('xMax') ? 1 : .5 }, ...children);
    element.setAttribute('aria-hidden', 'true');
    added.push(element);
    return element;
  };
  const added = [];
  const air = layer(`air${fresh}`, ...(hot ? [steam(recipe, kind, where, !featured)] : []), ...(featured ? [part('window'), ...MOTES.map(([left, up, wait]) => part('mote', { left, up, wait: `${wait}s` }))] : []));
  art.after(air);
  layers.set(picture, { art, added });
  unsynced = true;
  nearby.observe(picture);
  if (!featured) return;

  // The dish gets a copy of its own above the table, so the two can shift apart.
  whenStill(art, () => {
    if (layers.get(picture)?.art !== art) return;
    const crumb = art.querySelector(':scope > circle').getAttribute('fill');
    const table = layer('table', ...[...art.querySelectorAll(':is(.loose, .beside-title) > g:last-child')].filter(piece => piece.matches(LEAFY)).map(piece => stirring(piece, width)),
      ...CRUMBS.map(([left, up], index) => part('crumb', { x: left * width, y: up * height, r: 5 + index, crumb, roll: index % 2 ? 1.1 : .7, gust: gust(left, 1, 26) })));
    const plate = art.cloneNode(false);
    plate.append(dish.cloneNode(true));
    const top = surface(kind, where);
    if (fresh) { top.classList.add('fresh'); pointer.x = pointer.y = 0; }
    unsynced = true;
    art.after(table, layer('dish', plate, top));
    picture.classList.add('lifted');
    lean(picture);
    aim(pointer.toX, pointer.toY);
  });
}
function undress(picture) {
  nearby.unobserve(picture);
  picture.classList.remove('live', 'moves', 'lifted');
  layers.get(picture).added.forEach(element => element.remove());
  layers.delete(picture);
}

// ---- What runs, and when: only pictures on or near the screen, only while the page is showing
const MARGIN = 80;
const nearby = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) if (layers.has(target)) layers.get(target).near = isIntersecting;
  wake();
}, { rootMargin: `${MARGIN}px` });
const isNear = picture => { const { top, bottom, width } = picture.getBoundingClientRect(); return width > 0 && bottom > -MARGIN && top < innerHeight + MARGIN; };

let unsynced = true; // Something new may have started its own clock since the last time they were all set together.
function wake() {
  const awake = !document.hidden && !calm.matches;
  if (document.documentElement.hasAttribute('data-kitchen') !== awake) unsynced = true;
  document.documentElement.toggleAttribute('data-kitchen', awake);
  for (const [picture, { near }] of layers) if (picture.classList.contains('live') !== (awake && near)) { picture.classList.toggle('live', awake && near); unsynced = true; }
  // One clock for everything, so a picture drawn again carries on from where it was. Asking the page for every
  // animation is slow, so it is only done when something could have started one: not on every key typed in search.
  if (unsynced || document.querySelector('.timer.running')) for (const animation of document.getAnimations()) if (animation.animationName?.startsWith('kitchen-') && animation.startTime !== 0) animation.startTime = 0;
  unsynced = false;
  if (!awake) rest();
}
function look() {
  for (const [picture, { art }] of layers) if (!picture.isConnected || picture.firstElementChild !== art) undress(picture);
  if (!calm.matches) for (const picture of document.querySelectorAll(PICTURES)) if (!layers.has(picture)) dress(picture);
  for (const [picture, layer] of layers) layer.near ??= isNear(picture);
  wake();
  changes.takeRecords();
}

// ---- The dish stands a little above the table, and its steam above that, so they shift apart as the pointer moves
const DEPTHS = { '.picture-table': 2, '.picture-dish': 7, '.picture-air > .steam': 12 };
function lean(picture) {
  for (const [name, depth] of Object.entries(DEPTHS)) {
    const layer = picture.querySelector(`:scope > ${name}`);
    if (layer) layer.style.translate = `${(-pointer.x * depth).toFixed(2)}px ${(-pointer.y * depth * .7).toFixed(2)}px`;
  }
}
const featured = () => [...layers.keys()].filter(picture => picture.matches(`.live:is(${FEATURED})`));
function follow(now) {
  const step = 1 - Math.exp(-Math.min(Math.max(0, now - pointer.last), 50) / 160);
  pointer.last = now;
  pointer.x += (pointer.toX - pointer.x) * step;
  pointer.y += (pointer.toY - pointer.y) * step;
  const settled = Math.hypot(pointer.toX - pointer.x, pointer.toY - pointer.y) < .002;
  const pictures = featured();
  for (const picture of pictures) { picture.classList.toggle('moves', !settled); lean(picture); }
  pointer.frame = settled || !pictures.length ? 0 : requestAnimationFrame(follow);
}
function aim(x, y) {
  pointer.toX = x;
  pointer.toY = y;
  if (pointer.frame || document.hidden || calm.matches || !featured().length) return;
  pointer.last = performance.now();
  pointer.frame = requestAnimationFrame(follow);
}
function rest() { cancelAnimationFrame(pointer.frame); pointer.frame = 0; }

const changes = new MutationObserver(records => { if (records.some(({ addedNodes }) => [...addedNodes].some(node => node.nodeType === 1))) look(); });
changes.observe(document.body, { childList: true, subtree: true });
window.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') aim(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => aim(0, 0));
document.addEventListener('visibilitychange', wake);
calm.addEventListener('change', () => { [...layers.keys()].forEach(undress); look(); });
look();
