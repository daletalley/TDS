/**
 * Picking up, carrying, dropping and resizing tiles. A carried tile stays in the hand while worlds change
 * under it: rest on a space's name, or at the side of the screen, to travel there. Every action here also
 * has a button in the tile's menu and a key.
 */
import * as spaces from './domain.js';
import { landings, nearestSlot, sizeFromSpan } from './layout.js';
import { createSpring, play, reducedMotion } from './springs.js';
import { h } from '../app-kit/ui.js';

const HOLD_TO_LIFT = 300;
const HOLD_TO_TRAVEL = 420;
const EDGE = 30;
const SCROLL = 620; // Pixels a second, at the very top or bottom of the board.

export function createDrag({ stage, tray, board, world, getData, drop, resize, carried, released }) {
  let press = null;
  let carry = null;
  let sizing = null;
  let landing = null; // The tile on its way down, and how to set it down at once.
  const edges = [-1, 1].map(side => h('div', { class: `edge ${side < 0 ? 'left' : 'right'}`, 'aria-hidden': 'true' }));
  stage.append(...edges);

  /* Pressing */
  stage.addEventListener('pointerdown', event => {
    // A tile can be caught again before it has landed.
    const caught = landing?.under(event.clientX, event.clientY) && landing.element;
    if (caught) landing.finish();
    const element = caught || event.target.closest('.tile');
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
  window.addEventListener('pointercancel', event => { if (sizing?.pointer === event.pointerId) finishSizing(true); else if (carry?.pointer === event.pointerId) cancel(); else if (press?.id === event.pointerId) letGo(); });
  window.addEventListener('keydown', event => { if (event.key === 'Escape' && carry) { event.preventDefault(); event.stopPropagation(); cancel(); } }, true);
  // A tile in the hand was measured for the old window, so it goes back when the width changes.
  let width = innerWidth;
  window.addEventListener('resize', () => { if (carry && innerWidth !== width) cancel(); width = innerWidth; });
  stage.addEventListener('touchmove', event => { if (carry) event.preventDefault(); }, { passive: false });
  stage.addEventListener('dragstart', event => event.preventDefault());
  stage.addEventListener('contextmenu', event => { if (carry || (press && !press.mouse)) event.preventDefault(); });

  /* Carrying */
  function lift(x, y) {
    const { element, found, id } = press;
    landing?.finish();
    const box = element.getBoundingClientRect();
    const worn = element.firstElementChild.getBoundingClientRect(); // As it looks now, pressed or raised.
    const ghost = element.cloneNode(true);
    ghost.className = 'tile ready carried';
    ghost.inert = true;
    ghost.style.transform = 'none';
    ghost.style.width = `${box.width}px`;
    ghost.style.height = `${box.height}px`;
    const origin = press;
    // A very tall tile shrinks in the hand so the board stays visible around it.
    const shrink = Math.min(1, (stage.clientHeight * .62) / box.height);
    // It hangs from the point it was taken by, so nothing jumps as it grows, shrinks or swings.
    const grip = { x: x - box.left, y: y - box.top };
    ghost.style.transformOrigin = `${grip.x}px ${grip.y}px`;
    const pose = createSpring({ scale: 1, tilt: 0 }, ({ scale, tilt }) => { ghost.style.scale = scale.toFixed(4); ghost.style.rotate = `${tilt.toFixed(3)}deg`; }, { speed: 22, give: .34, near: .002 });
    letGo();
    carry = { pointer: id, element: origin.element, ghost, pose, grip, shrink, found, size: board.shownSize(found.tile), x, y, height: box.height * Math.min(1.03, shrink), left: box.left, top: box.top, speed: { x: 0, y: 0 }, startedAt: world.target, folder: null, index: null };
    document.activeElement?.blur?.();
    getSelection()?.removeAllRanges();
    document.body.append(ghost);
    const [list, held] = [element, ghost].map(node => node.querySelector('.list-items'));
    if (list) held.scrollTop = list.scrollTop;
    put(ghost, box.left, box.top);
    play(ghost.firstElementChild, [{ transform: `translate(${worn.left - box.left}px, ${worn.top - box.top}px) scale(${worn.width / box.width})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 160 });
    void ghost.offsetWidth;
    ghost.classList.add('up');
    pose.to({ scale: shrink < 1 ? shrink : 1.05 });
    element.classList.add('away');
    stage.dataset.carrying = '';
    document.documentElement.classList.add('carrying');
    if (!origin.mouse) navigator.vibrate?.(8);
    enter(found.folder, found.index);
    carry.before = performance.now();
    requestAnimationFrame(step);
  }
  const put = (ghost, x, y) => { ghost.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`; };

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

  function step(now) {
    if (!carry) return;
    const { x, y, ghost, grip, shrink } = carry;
    const passed = Math.min(.05, Math.max(.001, (now - carry.before) / 1000));
    carry.before = now;
    // The tile stops at the edge of the board, so it never hides the space name being aimed for.
    const bounds = stage.getBoundingClientRect();
    const floor = Math.min(bounds.bottom, tray.getBoundingClientRect().top || Infinity);
    const high = Math.max(bounds.top + 8, Math.min(floor - carry.height - 24, y - grip.y * shrink));
    const left = x - grip.x, top = high + grip.y * shrink - grip.y;
    const ease = 1 - Math.exp(-passed * 18);
    carry.speed.x += ((left - carry.left) / passed - carry.speed.x) * ease;
    carry.speed.y += ((top - carry.top) / passed - carry.speed.y) * ease;
    carry.left = left; carry.top = top;
    put(ghost, left, top);
    carry.pose.to({ tilt: Math.max(-8, Math.min(8, carry.speed.x * .0085)) });
    const over = document.elementFromPoint(x, y)?.closest('[data-drop-space]') ?? null;
    if (over !== carry.over) { carry.over?.classList.remove('over'); over?.classList.add('over'); carry.over = over; }
    travel(over);
    if (!world.moving && !over) hover(x - grip.x * shrink, y - grip.y * shrink, passed);
    requestAnimationFrame(step);
  }

  /** Rest over a space's name or against the side of the screen to change worlds without letting go. */
  function travel(over) {
    const box = stage.getBoundingClientRect();
    const onBoard = carry.y > box.top && carry.y < box.bottom;
    const side = !onBoard || over ? 0 : carry.x < box.left + EDGE ? -1 : carry.x > box.right - EDGE ? 1 : 0;
    const goal = over ? getData().folders.findIndex(folder => folder.id === over.dataset.dropSpace) : world.target + side;
    const wanted = goal !== world.target && folderAt(goal) ? `${goal}` : null;
    edges.forEach((edge, index) => edge.classList.toggle('near', Boolean(side && wanted) && side === [-1, 1][index]));
    over?.classList.toggle('dwelling', wanted !== null);
    if (wanted !== carry.wanted) { carry.wanted = wanted; carry.since = performance.now(); return; }
    if (wanted === null || performance.now() - carry.since < HOLD_TO_TRAVEL) return;
    carry.wanted = null;
    stage.dispatchEvent(new CustomEvent('travel', { detail: world.go(goal) }));
    enter(folderAt(goal));
  }

  function hover(left, top, passed) {
    const panel = board.panel(carry.folder.id);
    const box = stage.getBoundingClientRect();
    // The closer to the edge, the faster it scrolls.
    const push = carry.y > box.top ? Math.max(0, Math.min(1, (carry.y - box.bottom + 72) / 60)) - Math.max(0, Math.min(1, (box.top + 52 - carry.y) / 44)) : 0;
    if (push) { carry.scroll = (carry.scroll ?? 0) + push * SCROLL * passed; const whole = Math.trunc(carry.scroll); carry.scroll -= whole; panel.element.scrollTop += whole; }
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
    land(held, named && moved ? named : null);
  }
  function cancel() {
    const held = carry;
    release();
    if (world.target !== held.startedAt) stage.dispatchEvent(new CustomEvent('travel', { detail: world.go(held.startedAt) }));
    board.relayout();
    land(held, null);
  }
  function release() {
    carry.over?.classList.remove('over', 'dwelling');
    edges.forEach(edge => edge.classList.remove('near'));
    carry = null;
    delete stage.dataset.carrying;
    document.documentElement.classList.remove('carrying');
    swallowClick();
    released();
  }
  /** Set the carried copy down in its cell, with the speed it had in the hand, then show the real tile there. */
  function land(held, spaceId) {
    const { ghost, pose, found } = held;
    const tileId = found.tile.id;
    if (spaceId) { sendTo(held, spaceId); return; }
    const element = board.tile(tileId);
    const show = () => { element?.classList.remove('away'); held.element.classList.remove('away'); };
    if (!element || reducedMotion.matches) { pose.stop(); ghost.remove(); show(); return; }
    // In another space the tile was only just made. It stays out of sight, at rest, until its copy has landed.
    element.classList.add('away');
    element.firstElementChild.getAnimations().forEach(animation => animation.cancel());
    const cap = speed => Math.max(-1400, Math.min(1400, speed));
    const { w, h: high } = board.entryOf(tileId).entry.spring.goal;
    let thumped = false;
    const fall = createSpring({ x: held.left, y: held.top, w: ghost.offsetWidth, h: ghost.offsetHeight }, ({ x, y, w: wide, h: tall }, resting) => {
      put(ghost, x, y);
      ghost.style.width = `${wide.toFixed(2)}px`; ghost.style.height = `${tall.toFixed(2)}px`;
      const spot = board.tile(tileId) && board.spot(tileId); // The board may scroll or move on while it falls.
      if (!spot || landing?.ghost !== ghost) return;
      fall.goal.x = spot.x; fall.goal.y = spot.y;
      const left = Math.hypot(x - spot.x, y - spot.y);
      if (!thumped && left < 14) { thumped = true; board.thump(tileId); }
      if (resting || (left < .6 && Math.abs(pose.now.scale - 1) < .003)) finish();
    }, { speed: 26, give: .14, near: .3 });
    /** The tile itself takes over exactly where its copy is. */
    const finish = () => {
      if (landing?.ghost !== ghost) return;
      landing = null;
      fall.stop(); pose.stop();
      const entry = board.entryOf(tileId)?.entry;
      const spot = entry && board.spot(tileId);
      ghost.remove();
      show();
      if (!entry) return;
      const { x, y } = fall.now;
      const { goal, now, pace } = entry.spring;
      Object.assign(now, { x: goal.x + x - spot.x, y: goal.y + y - spot.y });
      Object.assign(pace, { x: fall.pace.x, y: fall.pace.y });
      entry.spring.wake();
      play(entry.element.querySelector('.tile-menu'), { opacity: [0, getComputedStyle(entry.element.querySelector('.tile-menu')).opacity] }, { duration: 180 });
    };
    landing = {
      element, ghost, finish,
      under(x, y) { const box = ghost.getBoundingClientRect(); return x > box.left && x < box.right && y > box.top && y < box.bottom; }
    };
    Object.assign(fall.pace, { x: cap(held.speed.x), y: cap(held.speed.y) });
    // In another space it takes on that space's colors on the way down.
    for (const name of ['face', 'main', 'second', 'ink', 'muted']) ghost.style.setProperty(`--${name}`, element.style.getPropertyValue(`--${name}`));
    ghost.classList.remove('up');
    pose.to({ scale: 1, tilt: 0 }, { speed: 28, give: .42 });
    fall.to({ ...board.spot(tileId), w, h: high });
    fall.wake();
  }
  /** Dropped on a space's name: the tile shrinks into it, and the name takes it in. */
  function sendTo({ ghost, pose, element, left, top, grip }, spaceId) {
    pose.stop();
    element.classList.remove('away');
    const name = [...document.querySelectorAll(`[data-drop-space="${CSS.escape(spaceId)}"]`)].find(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
    if (!name || reducedMotion.matches) { ghost.remove(); return; }
    const box = name.getBoundingClientRect();
    const { scale, rotate } = getComputedStyle(ghost);
    ghost.classList.remove('up');
    const translate = `${(box.left + box.width / 2 - grip.x).toFixed(1)}px ${(box.top + box.height / 2 - grip.y).toFixed(1)}px`;
    ghost.animate([{ translate: `${left}px ${top}px`, scale, rotate, opacity: 1 }, { opacity: 1, offset: .6 }, { translate, scale: .08, rotate: '0deg', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
    play(name.querySelector('.tab-name, .truncate'), { transform: ['none', 'scale(1.09)', 'scale(.985)', 'none'] }, { duration: 420, delay: 190, easing: 'ease-out' });
  }

  /* Resizing */
  function startSizing(event, element, found) {
    event.preventDefault();
    const { entry } = board.entryOf(found.tile.id);
    const { w, h: high } = entry.spring.now;
    sizing = { pointer: event.pointerId, element, entry, found, x: event.clientX, y: event.clientY, width: w, height: high, size: spaces.sizeOf(found.tile) };
    entry.held = true;
    element.classList.add('sizing');
  }
  /** The corner follows the pointer. Underneath, the board shows the size it will snap to. */
  function trySize(event) {
    const { cell, gap } = board.metrics;
    const { entry, found } = sizing;
    const one = cell, two = cell * 2 + gap;
    const wide = sizing.width + event.clientX - sizing.x, tall = sizing.height + event.clientY - sizing.y;
    const soften = length => (length < one ? one + (length - one) * .18 : length > two ? two + (length - two) * .12 : length);
    entry.spring.to({ ...entry.spring.goal, w: Math.max(one * .85, soften(wide)), h: Math.max(one * .85, soften(tall)) }, { speed: 48, give: 0 });
    const cells = length => Math.max(1, Math.min(2, Math.round((length + gap) / (cell + gap))));
    const size = sizeFromSpan(cells(wide), cells(tall));
    if (size === sizing.size || !spaces.sizesFor(found.tile).includes(size)) return;
    sizing.size = size;
    sizing.element.dataset.size = size;
    board.place(found.folder.id, { resize: found.tile.id, size });
  }
  async function finishSizing(cancelled = false) {
    const { element, entry, found, size } = sizing;
    sizing = null;
    entry.held = false;
    element.classList.remove('sizing');
    swallowClick();
    const kept = spaces.sizeOf(found.tile);
    if (!cancelled && size !== kept && await resize(found.tile.id, size)) return;
    element.dataset.size = kept;
    board.relayout();
  }

  return { get active() { return Boolean(carry || sizing); } };
}

/** The click that follows a drag isn't a click on the link. */
export function swallowClick() {
  const stop = event => { event.preventDefault(); event.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 60);
}
