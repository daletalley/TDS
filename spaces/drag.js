/**
 * Picking up, carrying, dropping and resizing tiles. A carried tile stays in the hand while worlds change
 * under it: rest on a space's name, or at the side of the screen, to travel there. Every action here also
 * has a button in the tile's menu and a key.
 */
import * as spaces from './domain.js';
import { landings, nearestSlot, sizeFromSpan } from './layout.js';

const HOLD_TO_LIFT = 300;
const HOLD_TO_TRAVEL = 420;
const EDGE = 30;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function createDrag({ stage, tray, board, world, getData, drop, resize, carried, released }) {
  let press = null;
  let carry = null;
  let sizing = null;

  /* Pressing */
  stage.addEventListener('pointerdown', event => {
    const element = event.target.closest('.tile');
    if (!element || event.button !== 0 || !event.isPrimary || carry || event.target.closest('.tile-menu, .list-foot, .rename, textarea:focus')) return;
    const found = spaces.findTile(getData(), element.dataset.tile);
    if (!found) return;
    if (event.target.closest('.grip')) { startSizing(event, element, found); return; }
    press = { id: event.pointerId, element, found, x: event.clientX, y: event.clientY, mouse: event.pointerType === 'mouse' };
    if (!press.mouse) press.timer = setTimeout(() => lift(press.x, press.y), HOLD_TO_LIFT);
    element.classList.add('pressed');
  });
  function letGo() { clearTimeout(press?.timer); press?.element.classList.remove('pressed'); press = null; }

  window.addEventListener('pointermove', event => {
    if (sizing?.pointer === event.pointerId) { trySize(event); return; }
    if (carry?.pointer === event.pointerId) { carry.x = event.clientX; carry.y = event.clientY; return; }
    if (press?.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (moved > (press.mouse ? 6 : 10)) { if (press.mouse) lift(event.clientX, event.clientY); else letGo(); }
  });
  window.addEventListener('pointerup', event => {
    if (sizing?.pointer === event.pointerId) finishSizing();
    else if (carry?.pointer === event.pointerId) putDown();
    else if (press?.id === event.pointerId) letGo();
  });
  window.addEventListener('pointercancel', event => { if (carry?.pointer === event.pointerId) cancel(); else if (press?.id === event.pointerId) letGo(); });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && carry) { event.preventDefault(); event.stopPropagation(); cancel(); } }, true);
  stage.addEventListener('touchmove', event => { if (carry) event.preventDefault(); }, { passive: false });
  stage.addEventListener('dragstart', event => event.preventDefault());
  stage.addEventListener('contextmenu', event => { if (carry || (press && !press.mouse)) event.preventDefault(); });

  /* Carrying */
  function lift(x, y) {
    const { element, found, id } = press;
    const box = element.getBoundingClientRect();
    const ghost = element.cloneNode(true);
    ghost.className = 'tile ready carried';
    ghost.inert = true;
    for (const [name, value] of Object.entries({ '--w': `${box.width}px`, '--h': `${box.height}px`, '--x': `${box.left}px`, '--y': `${box.top}px` })) ghost.style.setProperty(name, value);
    const writing = ghost.querySelector('textarea');
    if (writing) writing.value = element.querySelector('textarea').value;
    const origin = press;
    // A very tall tile shrinks in the hand so the board stays visible around it.
    const shrink = Math.min(1, (stage.clientHeight * .62) / box.height);
    ghost.style.setProperty('--lift', shrink < 1 ? shrink : 1.05);
    if (shrink < 1) ghost.style.transformOrigin = '0 0';
    letGo();
    carry = { pointer: id, element: origin.element, ghost, found, size: board.shownSize(found.tile), x, y, dx: (x - box.left) * shrink, dy: (y - box.top) * shrink, height: box.height * Math.min(1.03, shrink), left: box.left, top: box.top, tilt: 0, startedAt: world.target, folder: null, index: null };
    document.activeElement?.blur?.();
    getSelection()?.removeAllRanges();
    document.body.append(ghost);
    element.classList.add('away');
    stage.dataset.carrying = '';
    document.documentElement.classList.add('carrying');
    if (!origin.mouse) navigator.vibrate?.(8);
    enter(found.folder, found.index);
    requestAnimationFrame(step);
  }

  const folderAt = index => getData().folders[index];
  function enter(folder, index = null) {
    if (carry.folder && carry.folder.id !== folder.id) board.place(carry.folder.id, { hide: carry.found.tile.id });
    const sizes = folder.links.filter(tile => tile.id !== carry.found.tile.id).map(board.shownSize);
    carry.folder = folder;
    carry.cells = landings(sizes, carry.size, board.metrics.columns);
    carry.index = index ?? sizes.length;
    showGap();
  }
  const showGap = () => board.place(carry.folder.id, { hide: carry.found.tile.id, index: carry.index, size: carry.size });

  function step() {
    if (!carry) return;
    const { x, y, ghost } = carry;
    const left = x - carry.dx, top = y - carry.dy;
    const lean = reducedMotion.matches ? 0 : Math.max(-7, Math.min(7, (left - carry.left) * .5));
    carry.tilt += (lean - carry.tilt) * .18;
    carry.left = left; carry.top = top;
    // The tile stops at the edge of the board, so it never hides the space name being aimed for.
    const bounds = stage.getBoundingClientRect();
    const floor = Math.min(bounds.bottom, tray.getBoundingClientRect().top || Infinity);
    const shown = Math.max(bounds.top + 8, Math.min(floor - carry.height - 24, top));
    ghost.style.setProperty('--x', `${left}px`);
    ghost.style.setProperty('--y', `${shown}px`);
    ghost.style.setProperty('--tilt', `${carry.tilt.toFixed(2)}deg`);
    const over = document.elementFromPoint(x, y)?.closest('[data-drop-space]') ?? null;
    if (over !== carry.over) { carry.over?.classList.remove('over'); over?.classList.add('over'); carry.over = over; }
    travel(over);
    if (!world.moving && !over) hover(left, top);
    requestAnimationFrame(step);
  }

  /** Rest over a space's name or against the side of the screen to change worlds without letting go. */
  function travel(over) {
    const box = stage.getBoundingClientRect();
    const onBoard = carry.y > box.top && carry.y < box.bottom;
    const side = !onBoard || over ? 0 : carry.x < box.left + EDGE ? -1 : carry.x > box.right - EDGE ? 1 : 0;
    const goal = over ? getData().folders.findIndex(folder => folder.id === over.dataset.dropSpace) : world.target + side;
    const wanted = goal !== world.target && folderAt(goal) ? `${goal}` : null;
    if (wanted !== carry.wanted) { carry.wanted = wanted; carry.since = performance.now(); return; }
    if (wanted === null || performance.now() - carry.since < HOLD_TO_TRAVEL) return;
    carry.wanted = null;
    stage.dispatchEvent(new CustomEvent('travel', { detail: world.go(goal) }));
    enter(folderAt(goal));
  }

  function hover(left, top) {
    const panel = board.panel(carry.folder.id);
    const box = stage.getBoundingClientRect();
    const speed = carry.y > box.bottom - 56 ? 9 : carry.y < box.top + 40 && carry.y > box.top ? -9 : 0;
    if (speed) panel.element.scrollTop += speed;
    const origin = panel.list.getBoundingClientRect();
    const unit = board.metrics.cell + board.metrics.gap;
    const index = nearestSlot(carry.cells, { x: (left - origin.left) / unit, y: (top - origin.top) / unit }, carry.index);
    if (index !== carry.index) { carry.index = index; showGap(); }
  }

  async function putDown() {
    const held = carry;
    const { tile } = held.found;
    const named = held.over && held.over.dataset.dropSpace !== held.folder.id ? held.over.dataset.dropSpace : null;
    release();
    carried();
    const moved = await drop(tile.id, named ?? held.folder.id, named ? Infinity : held.index);
    if (!moved) board.relayout();
    land(held, named && moved ? held.over : null);
  }
  function cancel() {
    const held = carry;
    release();
    if (world.target !== held.startedAt) stage.dispatchEvent(new CustomEvent('travel', { detail: world.go(held.startedAt) }));
    board.relayout();
    land(held, null);
  }
  function release() {
    carry.over?.classList.remove('over');
    carry = null;
    delete stage.dataset.carrying;
    document.documentElement.classList.remove('carrying');
    swallowClick();
    released();
  }
  /** Glide the carried copy into its final cell, then show the real tile there. */
  function land(held, tab) {
    const { ghost, found } = held;
    const element = board.tile(found.tile.id);
    const done = () => { ghost.remove(); element?.classList.remove('away'); held.element.classList.remove('away'); };
    const list = element?.closest('.board').getBoundingClientRect();
    if (!element || reducedMotion.matches || (!tab && world.moving)) { done(); return; }
    const tabBox = tab?.getBoundingClientRect();
    const x = tab ? tabBox.left + tabBox.width / 2 - ghost.offsetWidth / 2 : list.left + parseFloat(element.style.getPropertyValue('--x'));
    const y = tab ? tabBox.top + tabBox.height / 2 - ghost.offsetHeight / 2 : list.top + parseFloat(element.style.getPropertyValue('--y'));
    const { translate, scale, rotate } = getComputedStyle(ghost);
    ghost.animate([{ translate, scale, rotate }, { translate: `${x}px ${y}px`, scale: tab ? '.12' : '1', rotate: '0deg', opacity: tab ? 0 : 1 }], { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' }).finished.then(done, done);
  }

  /* Resizing */
  function startSizing(event, element, found) {
    event.preventDefault();
    const box = element.getBoundingClientRect();
    sizing = { pointer: event.pointerId, element, found, x: event.clientX, y: event.clientY, width: box.width, height: box.height, size: spaces.sizeOf(found.tile) };
    element.classList.add('sizing');
  }
  function trySize(event) {
    const { cell, gap } = board.metrics;
    const cells = length => Math.max(1, Math.min(2, Math.round((length + gap) / (cell + gap))));
    const size = sizeFromSpan(cells(sizing.width + event.clientX - sizing.x), cells(sizing.height + event.clientY - sizing.y));
    if (size === sizing.size || !spaces.sizesFor(sizing.found.tile).includes(size)) return;
    sizing.size = size;
    sizing.element.dataset.size = size;
    board.place(sizing.found.folder.id, { resize: sizing.found.tile.id, size });
  }
  async function finishSizing() {
    const { element, found, size } = sizing;
    sizing = null;
    element.classList.remove('sizing');
    swallowClick();
    if (size !== spaces.sizeOf(found.tile) && !await resize(found.tile.id, size)) { element.dataset.size = spaces.sizeOf(found.tile); board.relayout(); }
  }

  return { get active() { return Boolean(carry || sizing); } };
}

/** The click that follows a drag isn't a click on the link. */
export function swallowClick() {
  const stop = event => { event.preventDefault(); event.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60);
}
