/** Keeps one panel per space on screen, and every tile in its cell. Tiles are reused, so any change can animate. */
import { h, render, button } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { world } from './palette.js';
import { pack, columnsFor } from './layout.js';
import { tileBody, setClock, nameField } from './tile-views.js';

const CAPTION_FIELDS = new Set(['order', 'lastOpened', 'opens', 'size', 'tint', 'createdAt', 'pinned', 'sample']);
const contentOf = tile => JSON.stringify(tile, (key, value) => (CAPTION_FIELDS.has(key) ? undefined : value));

export function createBoard({ stage, actions, isDark }) {
  const panels = new Map(); // space id → { element, list, well, tiles, folder }
  let metrics = { columns: 6, cell: 186, gap: 16 };

  /** A phone's cells are too small for a checklist, so there it is two wide and grows with its items. */
  const sizeIsFixed = tile => metrics.columns < 4 && tile.kind === 'list';
  const shownSize = tile => {
    if (!sizeIsFixed(tile)) return spaces.sizeOf(tile);
    const needed = 124 + tile.items.length * 44; // Padding, title and the add field, then one row per item.
    return [2, Math.max(2, Math.min(5, Math.ceil(needed / (metrics.cell + metrics.gap))))];
  };
  const sizeName = tile => (sizeIsFixed(tile) ? 'large' : spaces.sizeOf(tile));
  function measure() {
    const list = panels.values().next().value?.list;
    const width = list?.clientWidth || stage.clientWidth;
    const columns = columnsFor(width);
    const gap = width < 600 ? 12 : 16;
    metrics = { columns, gap, cell: (width - gap * (columns - 1)) / columns };
  }
  const toPixels = cells => cells * (metrics.cell + metrics.gap);

  function createPanel(folder) {
    const well = h('li', { class: 'well', hidden: true, 'aria-hidden': 'true' });
    const list = h('ul', { class: 'board' }, well);
    const empty = h('div', { class: 'blank', hidden: true });
    const element = h('section', { class: 'panel', 'data-space': folder.id, tabindex: '-1' }, h('div', { class: 'panel-inner' }, empty, list,
      h('p', { class: 'panel-foot' }, h('span', { class: 'sample', hidden: true }, h('span', { class: 'sample-text' }), h('button', { type: 'button', class: 'text-button', key: `clear-${folder.id}`, onclick: () => actions.clearSample() }, 'Remove all samples')), h('span', {}, 'Saved on this device.'), h('a', { class: 'byline', href: '../#work' }, 'By Talley Digital Studio'))));
    stage.append(element);
    return { element, list, well, empty, tiles: new Map(), folder };
  }

  /** Redraw a tile's inside, keeping a half-typed checklist item and the list's scroll position. */
  function redraw(body, tile) {
    const typed = body.querySelector('.list-add');
    const scrolled = body.querySelector('.list-items')?.scrollTop;
    const cursor = typed && [typed.selectionStart, typed.selectionEnd];
    const text = typed?.value;
    if (typed) typed.value = ''; // So the old field's blur has nothing left to save.
    render(body, tileBody(tile, actions));
    const field = body.querySelector('.list-add');
    if (!field) return;
    if (text) { field.value = text; if (document.activeElement === field) field.setSelectionRange(...cursor); }
    if (scrolled) body.querySelector('.list-items').scrollTop = scrolled;
  }

  function syncTile(panel, tile, index, colors) {
    let entry = panel.tiles.get(tile.id);
    const content = contentOf(tile);
    if (!entry) {
      entry = { element: h('li', { class: 'tile', 'data-tile': tile.id }, h('div', { class: 'tile-body' })), fresh: true };
      panel.tiles.set(tile.id, entry);
    }
    const { element } = entry;
    const body = element.firstElementChild;
    const writing = element.contains(document.activeElement) && document.activeElement.matches('.note, .rename');
    if (entry.content !== content && !writing) { redraw(body, tile); entry.content = content; }
    element.dataset.size = sizeName(tile);
    element.dataset.kind = spaces.kindOf(tile);
    if (tile.kind === 'note') element.dataset.length = tile.text.length > 110 || tile.text.split('\n').length > 3 ? 'long' : 'short';
    const { face, main, second, ink, muted } = colors.tiles[spaces.tintOf(tile, index)];
    for (const [name, value] of Object.entries({ face, main, second, ink, muted })) element.style.setProperty(`--${name}`, value);
    if (tile.kind === 'clock') setClock(element, tile);
    entry.tile = tile;
    return element;
  }

  /**
   * Lay out a panel. A preview changes the picture without changing the data:
   * `hide` leaves out a carried tile, `index` and `size` hold a gap for it, `resize` tries a size on a tile.
   */
  function place(panel, { hide, index = null, size, resize } = {}) {
    const tiles = panel.folder.links.filter(tile => tile.id !== hide);
    const sizes = tiles.map(tile => (tile.id === resize ? size : shownSize(tile)));
    if (index !== null) sizes.splice(index, 0, size);
    const { cells, rows } = pack(sizes, metrics.columns);
    const put = (element, cell) => {
      element.style.setProperty('--x', `${toPixels(cell.x)}px`);
      element.style.setProperty('--y', `${toPixels(cell.y)}px`);
      element.style.setProperty('--w', `${toPixels(cell.w) - metrics.gap}px`);
      element.style.setProperty('--h', `${toPixels(cell.h) - metrics.gap}px`);
      // How far behind this tile trails when the world changes, from each side.
      element.style.setProperty('--trail-in', cell.x + cell.y * .35);
      element.style.setProperty('--trail-out', metrics.columns - cell.x + cell.y * .35);
    };
    panel.well.hidden = index === null;
    let next = 0;
    cells.forEach((cell, position) => {
      if (position === index) { put(panel.well, cell); return; }
      put(panel.tiles.get(tiles[next].id).element, cell);
      next += 1;
    });
    panel.list.style.height = `${Math.max(0, toPixels(rows) - metrics.gap)}px`;
  }

  function sync(data) {
    for (const [folderId, panel] of panels) if (!data.folders.some(folder => folder.id === folderId)) { panel.element.remove(); panels.delete(folderId); }
    measure();
    data.folders.forEach(folder => {
      let panel = panels.get(folder.id);
      if (!panel) { panel = createPanel(folder); panels.set(folder.id, panel); }
      panel.folder = folder;
      const key = spaces.colorOf(data, folder);
      const colors = world(key, isDark());
      panel.element.style.color = colors.ink;
      panel.element.style.setProperty('--focus', colors.ink);
      panel.element.setAttribute('aria-label', folder.name);
      const samples = folder.links.filter(tile => tile.sample).length;
      panel.element.querySelector('.sample').hidden = !samples;
      panel.element.querySelector('.sample-text').textContent = samples === folder.links.length ? 'These are sample tiles. ' : 'Some of these are sample tiles. ';
      for (const [tileId, entry] of panel.tiles) if (!folder.links.some(tile => tile.id === tileId)) { entry.element.remove(); panel.tiles.delete(tileId); }
      const order = folder.links.map((tile, index) => syncTile(panel, tile, index, colors));
      // Keep reading and tab order in step with the board, moving only what changed so focus survives.
      order.forEach((element, index) => { if (panel.list.children[index + 1] !== element) keepFocus(element, () => panel.list.insertBefore(element, panel.list.children[index + 1] ?? null)); });
      panel.empty.hidden = folder.links.length > 0;
      if (!panel.empty.hidden) render(panel.empty, h('h2', {}, 'Nothing here yet'), h('p', {}, 'Add a link, a note, a checklist or a clock.'), button('Add', event => actions.add(event.currentTarget), { icon: 'plus', key: `blank-${folder.id}` }));
    });
    measure();
    for (const panel of panels.values()) {
      place(panel);
      for (const entry of panel.tiles.values()) if (entry.fresh) { entry.fresh = false; void entry.element.offsetWidth; entry.element.classList.add('ready'); }
    }
  }
  function keepFocus(element, move) {
    const active = element.contains(document.activeElement) ? document.activeElement : null;
    move();
    if (active && document.activeElement !== active) active.focus({ preventScroll: true });
  }

  function relayout() {
    measure();
    for (const panel of panels.values()) {
      for (const { element, tile } of panel.tiles.values()) element.dataset.size = sizeName(tile);
      place(panel);
    }
  }
  new ResizeObserver(() => requestAnimationFrame(relayout)).observe(stage);

  (function everyMinute() {
    setTimeout(() => {
      for (const panel of panels.values()) for (const { element, tile } of panel.tiles.values()) if (tile.kind === 'clock') setClock(element, tile);
      everyMinute();
    }, 60000 - (Date.now() % 60000) + 20);
  })();

  /** Scroll a tile's panel just enough to show it, by where it will be once it stops moving. */
  function reveal(tileId) {
    for (const panel of panels.values()) {
      const element = panel.tiles.get(tileId)?.element;
      if (!element) continue;
      const top = panel.list.offsetTop + parseFloat(element.style.getPropertyValue('--y'));
      const bottom = top + parseFloat(element.style.getPropertyValue('--h'));
      const view = panel.element;
      // Leave room below for the message that usually follows.
      if (top < view.scrollTop + 8) view.scrollTop = top - 8;
      else if (bottom > view.scrollTop + view.clientHeight - 76) view.scrollTop = Math.min(top - 8, bottom - view.clientHeight + 76);
    }
  }

  /** Show a tile that was just added and mark it for a moment. */
  function welcome(tileId) {
    reveal(tileId);
    const element = tileOf(tileId);
    if (!element) return;
    element.classList.add('new');
    setTimeout(() => element.classList.remove('new'), 1800);
  }
  const tileOf = tileId => document.querySelector(`.tile[data-tile="${CSS.escape(tileId)}"]`);

  return {
    reveal, welcome, sync,
    rename: (tileId, handlers) => { for (const panel of panels.values()) { const entry = panel.tiles.get(tileId); if (entry) nameField(entry.element, entry.tile, handlers); } }, relayout, shownSize, sizeIsFixed,
    get metrics() { return metrics; },
    panel: folderId => panels.get(folderId),
    place: (folderId, preview) => panels.has(folderId) && place(panels.get(folderId), preview),
    tile: tileOf,
    inOrder: data => data.folders.map(folder => panels.get(folder.id))
  };
}
