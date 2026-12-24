/** Keeps one panel per space on screen, and every tile in its cell. Tiles are reused, so any change can animate. */
import { h, render, icon } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { world } from './palette.js';
import { pack, columnsForScreen } from './layout.js';
import { tileBody, patchBody, setClock, nameField } from './tile-views.js';
import { createSpring, play, fadeAway, BOUNCE, LEAVE } from './springs.js';

const CAPTION_FIELDS = new Set(['order', 'lastOpened', 'opens', 'size', 'tint', 'createdAt', 'pinned', 'sample']);
const contentOf = tile => JSON.stringify(tile, (key, value) => (CAPTION_FIELDS.has(key) ? undefined : value));
const TRAIL = 64; // How far a tile trails per cell when the world changes, in pixels.
const OUT_OF_SIGHT = .985;

export function createBoard({ stage, actions, isDark }) {
  const panels = new Map(); // space id → { element, list, well, tiles, folder, hole, room }
  const retired = new Map(); // Spaces already deleted whose panel is still sliding away.
  let metrics = { columns: 6, cell: 186, gap: 16 };

  /** A phone's cells are too small for a checklist, so there it is two wide and grows with its items. */
  const sizeIsFixed = tile => metrics.columns < 4 && tile.kind === 'list';
  const shownSize = tile => {
    if (!sizeIsFixed(tile)) return spaces.sizeOf(tile);
    const needed = 124 + tile.items.length * 44; // Padding, title and the add field, then one row per item.
    return [2, Math.max(2, Math.min(5, Math.ceil(needed / (metrics.cell + metrics.gap))))];
  };
  const sizeName = tile => (sizeIsFixed(tile) ? 'large' : spaces.sizeOf(tile));
  /** Returns whether the number of columns changed. */
  function measure() {
    const list = panels.values().next().value?.list;
    const width = list?.clientWidth || stage.clientWidth;
    const columns = columnsForScreen(width, innerHeight);
    const gap = width < 600 ? 12 : 16;
    const changed = columns !== metrics.columns;
    metrics = { columns, gap, cell: (width - gap * (columns - 1)) / columns };
    // The blocks on an empty screen are drawn on the same grid.
    stage.style.setProperty('--cell', `${metrics.cell.toFixed(2)}px`);
    stage.style.setProperty('--gap', `${gap}px`);
    stage.dataset.columns = columns;
    return changed;
  }
  const toPixels = cells => cells * (metrics.cell + metrics.gap);
  /** Whole pixels, so a tile that comes to rest stays sharp. */
  function boxOf({ x, y, w, h: high }) {
    const left = Math.round(toPixels(x)), top = Math.round(toPixels(y));
    return { x: left, y: top, w: Math.round(toPixels(x + w) - metrics.gap) - left, h: Math.round(toPixels(y + high) - metrics.gap) - top };
  }

  /** A spring that keeps an element in its box. */
  function boxSpring(element) {
    let wide, high;
    return createSpring({ x: 0, y: 0, w: 0, h: 0 }, ({ x, y, w, h: tall }, resting) => {
      element.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      if (w !== wide) { wide = w; element.style.width = `${w.toFixed(2)}px`; }
      if (tall !== high) { high = tall; element.style.height = `${tall.toFixed(2)}px`; }
      element.classList.toggle('gliding', !resting);
    });
  }

  function createPanel(folder) {
    const well = h('li', { class: 'well', hidden: true, 'aria-hidden': 'true' });
    const list = h('ul', { class: 'board' }, well);
    const empty = h('div', { class: 'blank', hidden: true });
    const element = h('section', { class: 'panel offstage', 'data-space': folder.id, tabindex: '-1' }, h('div', { class: 'panel-inner' }, empty, list,
      h('p', { class: 'panel-foot' }, h('span', { class: 'sample', hidden: true }, h('span', { class: 'sample-text' }), h('button', { type: 'button', class: 'text-button', key: `clear-${folder.id}`, onclick: () => actions.clearSample() }, 'Remove all samples')), h('span', { class: 'saved' }, 'Saved on this device.'), h('button', { type: 'button', class: 'text-button', 'data-install': '', hidden: !window.TDSShell?.canInstall() }, 'Install app'), h('a', { class: 'byline', href: '../?interest=software#contact' }, 'Want one built for you?'), h('a', { class: 'byline', href: '../#app-spaces' }, 'By Talley Digital Studio'))));
    stage.append(element);
    return {
      element, list, well, empty, tiles: new Map(), leaving: new Map(), folder,
      hole: boxSpring(well),
      room: createSpring({ height: 0 }, ({ height }) => { list.style.height = `${height.toFixed(1)}px`; }, { give: 0 }),
      scroll: createSpring({ top: 0 }, ({ top }) => { element.scrollTop = top; }, { give: 0, speed: 18, near: .5 })
    };
  }
  const isOpen = panel => !panel.element.inert && !panel.element.classList.contains('offstage');

  /** Redraw a tile's inside, keeping a half-typed checklist item and the list's scroll position. */
  function redraw(body, tile) {
    const typed = body.querySelector('.list-add');
    const scrolled = body.querySelector('.list-items')?.scrollTop;
    const cursor = typed && [typed.selectionStart, typed.selectionEnd];
    const text = typed?.value;
    if (typed) typed.value = ''; // So the old field's blur has nothing left to save.
    const note = body.querySelector('.note')?.value;
    // A new tile has nothing to keep, and skipping the checks keeps a board of thousands quick to open.
    if (body.firstChild) render(body, tileBody(tile, actions)); else body.append(...[tileBody(tile, actions)].flat().filter(Boolean));
    if (note !== undefined && note !== tile.text) play(body.querySelector('.note'), { opacity: [0, 1] }, { duration: 320 });
    const field = body.querySelector('.list-add');
    if (!field) return;
    if (text) { field.value = text; if (document.activeElement === field) field.setSelectionRange(...cursor); }
    if (scrolled) body.querySelector('.list-items').scrollTop = scrolled;
  }

  function syncTile(panel, tile, index, colors) {
    let entry = panel.tiles.get(tile.id);
    const content = contentOf(tile);
    if (!entry) entry = comeBack(panel, tile.id);
    if (!entry) {
      const element = h('li', { class: 'tile ready', 'data-tile': tile.id }, h('div', { class: 'tile-body' }));
      entry = { element, spring: boxSpring(element), fresh: true };
      panel.tiles.set(tile.id, entry);
    }
    const { element } = entry;
    const body = element.firstElementChild;
    const writing = element.contains(document.activeElement) && document.activeElement.matches('.note, .rename');
    if (writing && tile.kind === 'note') document.activeElement.syncFrom?.(tile.text);
    if (entry.content !== content && !writing) {
      if (!entry.content || !patchBody(body, tile, entry.drawn, actions)) redraw(body, tile);
      entry.content = content;
      entry.drawn = tile;
    }
    element.dataset.size = sizeName(tile);
    element.dataset.kind = spaces.kindOf(tile);
    if (tile.kind === 'note') element.dataset.length = tile.text.length > 110 || tile.text.split('\n').length > 3 ? 'long' : 'short';
    const look = colors.tiles[spaces.tintOf(tile, index)];
    const paint = [look.face, look.main, look.second, look.ink, look.muted].join();
    if (entry.paint !== paint) { entry.paint = paint; for (const name of ['face', 'main', 'second', 'ink', 'muted']) element.style.setProperty(`--${name}`, look[name]); }
    if (tile.kind === 'clock') setClock(element, tile);
    entry.tile = tile;
    return element;
  }

  /** A tile comes up out of the board. Several at once follow one another across it. */
  function arrive(entry, order = 0) {
    play(entry.element.firstElementChild, [{ opacity: 0, transform: 'translateY(26px) scale(.82)' }, { opacity: 1, offset: .35 }, { opacity: 1, transform: 'none' }], { duration: 520, delay: order * 26, easing: BOUNCE });
  }
  /** A deleted tile stays a moment while it sinks away. */
  function depart(panel, tileId, entry, order) {
    panel.tiles.delete(tileId);
    const { element } = entry;
    if (element.contains(document.activeElement)) lost = { panel, tileId, index: panel.order.indexOf(tileId), at: null };
    if (!isOpen(panel) || element.classList.contains('away')) { entry.spring.stop(); element.remove(); return; }
    element.removeAttribute('data-tile');
    element.classList.add('leaving');
    const done = () => { panel.leaving.delete(tileId); entry.spring.stop(); element.remove(); };
    const sinking = fadeAway(element.firstElementChild, [{}, { opacity: 0, transform: 'translateY(10px) scale(.7)' }], { duration: 210, delay: Math.min(order * 14, 160), easing: LEAVE }, done);
    if (sinking) panel.leaving.set(tileId, { entry, sinking });
  }
  /** Undo can catch a tile that has not finished leaving. */
  function comeBack(panel, tileId) {
    const found = panel.leaving.get(tileId);
    if (!found) return undefined;
    panel.leaving.delete(tileId);
    const { entry, sinking } = found;
    const body = entry.element.firstElementChild;
    const { opacity, transform } = getComputedStyle(body);
    sinking.cancel();
    body.inert = false;
    body.removeAttribute('aria-hidden');
    entry.element.classList.remove('leaving');
    entry.element.dataset.tile = tileId;
    play(body, [{ opacity, transform }, {}], { duration: 420, easing: BOUNCE });
    panel.tiles.set(tileId, entry);
    return entry;
  }

  /**
   * Lay out a panel. A preview changes the picture without changing the data:
   * `hide` leaves out a carried tile, `index` and `size` hold a gap for it, `resize` tries a size on a tile.
   * Tiles make room as a ripple: the ones nearest the gap answer first.
   */
  function place(panel, { hide, index = null, size, resize, instant = false } = {}) {
    const tiles = panel.folder.links.filter(tile => tile.id !== hide);
    const sizes = tiles.map(tile => (tile.id === resize ? size : shownSize(tile)));
    if (index !== null) sizes.splice(index, 0, size);
    const { cells, rows } = pack(sizes, metrics.columns);
    const still = instant || !isOpen(panel);
    panel.away = undefined; // Tiles may need a new trail.
    const sized = resize ? tiles.findIndex(tile => tile.id === resize) : -1;
    const source = cells[index ?? sized];
    const pace = cell => (source ? Math.max(13, 23 - 1.9 * Math.hypot(cell.x - source.x, cell.y - source.y)) : 18);
    const settle = (spring, box, feel) => (still ? spring.jump(box) : spring.to(box, feel));

    const hole = source && boxOf(source);
    if (hole) {
      if (panel.well.hidden || still) { panel.well.hidden = false; panel.hole.jump(hole); }
      else panel.hole.to(hole, { speed: 26, give: .12 });
    } else panel.well.hidden = true;
    let next = 0;
    cells.forEach((cell, position) => {
      if (position === index) return;
      const entry = panel.tiles.get(tiles[next].id);
      next += 1;
      entry.cell = cell;
      const box = boxOf(cell);
      if (entry.held) return; // Its corner is in the hand.
      if (entry.fresh || entry.element.classList.contains('away')) entry.spring.jump(box);
      else settle(entry.spring, box, { speed: pace(cell), give: .22 });
    });
    settle(panel.room, { height: Math.max(0, Math.round(toPixels(rows) - metrics.gap)) });
  }

  const insert = 'moveBefore' in Element.prototype ? (list, element, next) => (element.isConnected ? list.moveBefore(element, next) : list.insertBefore(element, next)) : (list, element, next) => list.insertBefore(element, next);
  function keepFocus(element, move) {
    const active = element.contains(document.activeElement) ? document.activeElement : null;
    move();
    if (active && document.activeElement !== active) active.focus({ preventScroll: true });
  }

  /** Focus never falls off the board: when its tile goes, it moves to the one that takes the place, and undo takes it back. */
  let lost = null;
  function keepPlace() {
    if (!lost) return;
    const { panel, tileId, index, at } = lost;
    const active = document.activeElement;
    if (at && active !== at && active !== document.body) { lost = null; return; }
    const returned = entryOf(tileId);
    if (at && !returned) return;
    const links = panel.folder.links;
    const next = returned?.entry ?? panel.tiles.get(links[Math.min(index, links.length - 1)]?.id);
    const goal = next?.element.querySelector('.tile-menu') ?? panel.element;
    if (isOpen(returned?.panel ?? panel)) goal.focus({ preventScroll: true });
    lost = returned ? null : { ...lost, at: goal };
  }

  let opened = false; // The first tiles to be shown come in across the whole board.
  function sync(data) {
    for (const [folderId, panel] of panels) if (!data.folders.some(folder => folder.id === folderId)) { panels.delete(folderId); retired.set(folderId, panel); panel.element.inert = true; }
    measure();
    data.folders.forEach(folder => {
      let panel = panels.get(folder.id) ?? retired.get(folder.id);
      retired.delete(folder.id);
      if (!panel) panel = createPanel(folder);
      panels.set(folder.id, panel);
      panel.order = panel.folder.links.map(tile => tile.id);
      panel.folder = folder;
      const colors = world(spaces.colorOf(data, folder), isDark());
      panel.element.style.color = colors.ink;
      panel.element.style.setProperty('--focus', colors.ink);
      panel.element.setAttribute('aria-label', folder.name);
      const samples = folder.links.filter(tile => tile.sample).length;
      panel.element.querySelector('.sample').hidden = !samples;
      panel.element.querySelector('.sample-text').textContent = samples === folder.links.length ? 'These are sample tiles. ' : 'Some of these are sample tiles. ';
      let leaving = 0;
      for (const [tileId, entry] of panel.tiles) if (!folder.links.some(tile => tile.id === tileId)) { depart(panel, tileId, entry, leaving); leaving += 1; }
      const order = folder.links.map((tile, index) => syncTile(panel, tile, index, colors));
      // Keep reading and tab order in step with the board, moving only what changed so focus survives.
      const following = node => { while (node?.classList.contains('leaving')) node = node.nextElementSibling; return node ?? null; };
      let next = following(panel.well.nextElementSibling);
      for (const element of order) {
        if (element === next) next = following(next.nextElementSibling);
        else keepFocus(element, () => insert(panel.list, element, next));
      }
      const blank = !folder.links.length;
      if (blank && panel.empty.hidden) play(panel.empty, { opacity: [0, 1], transform: ['translateY(14px)', 'none'] }, { duration: 420, delay: leaving ? 160 : 0 });
      panel.empty.hidden = !blank;
      // An open place, shaped like a tile, where the first one will go. It is the button, so it reads as an invitation rather than something loading.
      if (blank) render(panel.empty, h('h2', {}, 'Nothing here yet'), h('p', {}, 'Add the sites you visit most, or a note, a checklist, or a clock.'),
        h('button', { type: 'button', class: 'slot', key: `blank-${folder.id}`, 'aria-haspopup': 'dialog', onclick: event => actions.add(event.currentTarget) }, h('span', { class: 'slot-plus' }, icon('plus')), h('span', {}, 'Add your first tile')));
    });
    measure();
    for (const panel of panels.values()) {
      place(panel);
      const here = opened ? isOpen(panel) : panel.folder.id === data.activeFolderId;
      const fresh = [...panel.tiles.values()].filter(entry => entry.fresh);
      fresh.forEach((entry, order) => { entry.fresh = false; if (here) arrive(entry, opened ? Math.min(order, 14) : Math.min(entry.cell.x + entry.cell.y * 1.6, 16)); });
    }
    opened = true;
    keepPlace();
  }

  function relayout({ instant = false } = {}) {
    measure();
    for (const panel of panels.values()) {
      for (const { element, tile } of panel.tiles.values()) element.dataset.size = sizeName(tile);
      place(panel, { instant });
    }
  }
  /** While a window is being resized, tiles stay glued to it. They only glide when the columns change. */
  new ResizeObserver(() => requestAnimationFrame(() => { const before = metrics.columns; measure(); relayout({ instant: metrics.columns === before }); })).observe(stage);

  (function everyMinute() {
    setTimeout(() => {
      for (const panel of panels.values()) for (const { element, tile } of panel.tiles.values()) if (tile.kind === 'clock') setClock(element, tile);
      everyMinute();
    }, 60000 - (Date.now() % 60000) + 20);
  })();

  /** Slide a space's panel, with its tiles strung out behind it. `away` is in screens, or null when it is out of view. */
  function travel(folderId, away, isTarget) {
    const panel = panels.get(folderId) ?? retired.get(folderId);
    if (!panel) return;
    const { element } = panel;
    const visible = away !== null && (isTarget || Math.abs(away) < OUT_OF_SIGHT);
    element.classList.toggle('offstage', !visible);
    if (!visible) {
      element.classList.remove('travelling');
      panel.away = undefined;
      if (retired.delete(folderId)) element.remove();
      return;
    }
    if (panel.away === away) return;
    panel.away = away;
    element.classList.toggle('travelling', away !== 0);
    element.style.transform = away ? `translateX(${(away * 100).toFixed(3)}%)` : '';
    for (const { element: tile, cell } of panel.tiles.values()) {
      if (!cell) continue;
      const behind = (away > 0 ? cell.x : metrics.columns - cell.x) + cell.y * .35;
      tile.style.transform = away ? `translateX(${(away * behind * TRAIL).toFixed(2)}px)` : '';
    }
  }

  /** Scroll a tile's panel just enough to show it, by where it will be once it stops moving. */
  function reveal(tileId) {
    for (const panel of panels.values()) {
      const entry = panel.tiles.get(tileId);
      if (!entry) continue;
      const top = panel.list.offsetTop + entry.spring.goal.y;
      const bottom = top + entry.spring.goal.h;
      const view = panel.element;
      const from = view.scrollTop;
      // Leave room below for the message that usually follows.
      const goal = top < from + 8 ? top - 8 : bottom > from + view.clientHeight - 76 ? Math.min(top - 8, bottom - view.clientHeight + 76) : from;
      if (goal === from) continue;
      panel.scroll.stop();
      panel.scroll.now.top = from;
      panel.scroll.pace.top = 0;
      if (isOpen(panel)) panel.scroll.to({ top: Math.max(0, goal) });
      else { panel.room.jump(); panel.scroll.jump({ top: Math.max(0, goal) }); }
    }
  }
  for (const type of ['wheel', 'pointerdown']) stage.addEventListener(type, () => { for (const panel of panels.values()) panel.scroll.stop(); }, { passive: true });

  /** Show a tile that was just added and mark it for a moment. */
  function welcome(tileId) {
    reveal(tileId);
    const element = tileOf(tileId);
    if (!element) return;
    element.classList.add('new');
    setTimeout(() => element.classList.remove('new'), 1500);
  }
  const tileOf = tileId => document.querySelector(`.tile[data-tile="${CSS.escape(tileId)}"]`);
  const entryOf = tileId => { for (const panel of panels.values()) if (panel.tiles.has(tileId)) return { panel, entry: panel.tiles.get(tileId) }; return null; };

  return {
    reveal, welcome, sync, travel, relayout, shownSize, sizeIsFixed, entryOf,
    rename: (tileId, handlers) => { const found = entryOf(tileId); if (found) nameField(found.entry.element, found.entry.tile, handlers); },
    get metrics() { return metrics; },
    panel: folderId => panels.get(folderId),
    place: (folderId, preview) => panels.has(folderId) && place(panels.get(folderId), preview),
    /** Where a tile's cell is on the screen once its space is open, whatever is still moving. */
    spot(tileId) {
      const { panel: { element, list }, entry: { spring: { goal } } } = entryOf(tileId);
      const box = stage.getBoundingClientRect();
      return { x: box.left + list.offsetLeft + list.offsetParent.offsetLeft + goal.x, y: box.top + list.offsetTop + list.offsetParent.offsetTop - element.scrollTop + goal.y };
    },
    /** A tile set down presses its neighbors outward a little. */
    thump(tileId) {
      const { panel, entry: { cell, element } } = entryOf(tileId);
      for (const other of panel.tiles.values()) {
        if (other.element === element) continue;
        const x = other.cell.x + other.cell.w / 2 - cell.x - cell.w / 2, y = other.cell.y + other.cell.h / 2 - cell.y - cell.h / 2;
        const distance = Math.hypot(x, y);
        if (distance < 3.2) other.spring.push({ x: (x / distance) * (230 / distance), y: (y / distance) * (230 / distance) });
      }
    },
    tile: tileOf,
    inOrder: data => data.folders.map(folder => panels.get(folder.id))
  };
}
