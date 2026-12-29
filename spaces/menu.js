/** Small panels that open from a button: next to it on a wide screen, from the bottom on a phone. */
import { h, button, icon, render, toast } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { world } from './palette.js';
import { glyph, optionsLabel } from './tile-views.js';
import { play, GLIDE } from './springs.js';

let open = null;
// A press outside an open menu only closes it. Nothing underneath may be pressed, picked up or opened.
let closing = false;
for (const type of ['pointerdown', 'mousedown', 'click']) window.addEventListener(type, event => {
  if (type === 'pointerdown') { closing = Boolean(open && !open.element.contains(event.target)); if (closing) closeMenu(); }
  if (!closing) return;
  event.stopPropagation();
  if (type !== 'pointerdown') event.preventDefault();
  if (type === 'click') closing = false;
}, true);
window.addEventListener('keydown', () => { closing = false; }, true);
const closeMenu = () => open?.close();
export const refreshMenu = () => open?.refresh();

/** When only a choice changed, keep the buttons, so the mark can ease from one to the other. */
function patch(menu, rows) {
  const fresh = h('div', {}, rows);
  const [old, next] = [menu, fresh].map(root => [...root.querySelectorAll('[data-key]')]);
  if (!old.length || menu.textContent !== fresh.textContent || old.length !== next.length || old.some((node, index) => node.dataset.key !== next[index].dataset.key || node.disabled !== next[index].disabled)) return false;
  old.forEach((node, index) => { if (next[index].ariaPressed) node.ariaPressed = next[index].ariaPressed; });
  return true;
}

function openMenu(anchor, label, build) {
  closeMenu();
  const anchorKey = anchor.dataset.key;
  document.querySelector('.menu')?.remove(); // One that is still closing.
  const element = h('div', { class: 'menu', role: 'dialog', 'aria-label': label });
  element.popover = 'auto';
  const close = () => element.matches(':popover-open') && element.hidePopover();
  /** Beside its button, moved up when there is no room below. Choices that open later can make it taller. */
  const position = () => {
    const from = (anchor.isConnected ? anchor : document.querySelector(`[data-key="${CSS.escape(anchorKey)}"]`) ?? anchor).getBoundingClientRect();
    const below = from.bottom + 8;
    const left = Math.max(12, Math.min(innerWidth - element.offsetWidth - 12, from.right - element.offsetWidth)), top = Math.max(12, Math.min(below, innerHeight - element.offsetHeight - 12));
    element.style.setProperty('--left', `${left}px`);
    element.style.setProperty('--top', `${top}px`);
    element.style.setProperty('--from-x', `${from.left + from.width / 2 - left}px`);
    element.style.setProperty('--from-y', `${from.top + from.height / 2 - top}px`);
  };
  const refresh = () => {
    const rows = build({ close, refresh, unfold: name => openDrawer(element, name, position) });
    if (!rows) { close(); return; }
    if (!patch(element, rows)) render(element, rows);
    if (element.matches(':popover-open')) position();
  };
  element.addEventListener('toggle', event => {
    if (event.newState === 'open') return;
    const returnFocus = element.contains(document.activeElement) || document.activeElement === document.body;
    if (open?.element === element) open = null;
    // Already closed. What is still seen fading holds nothing that can be used.
    element.inert = true;
    Promise.allSettled(element.getAnimations().map(animation => animation.finished)).then(() => element.remove());
    if (returnFocus) [...document.querySelectorAll('[data-key]')].find(node => node.dataset.key === anchorKey)?.focus({ preventScroll: true });
  });
  element.addEventListener('keydown', event => {
    // Tab stays inside, as in the app's dialogs, so the open menu never sits over the page with focus elsewhere.
    if (event.key === 'Tab') {
      const stops = [...element.querySelectorAll('button:not(:disabled), input:not(:disabled), select, a[href]')].filter(item => !item.closest('[inert]') && item.getClientRects().length);
      const edge = event.shiftKey ? stops[0] : stops.at(-1);
      if (stops.length && document.activeElement === edge) { event.preventDefault(); (event.shiftKey ? stops.at(-1) : stops[0]).focus(); }
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...element.querySelectorAll('button:not(:disabled)')].filter(item => !item.closest('[inert]'));
    items.at((items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)) % items.length)?.focus();
  });
  document.body.append(element);
  open = { element, close, refresh };
  refresh();
  element.showPopover();
  position();
  element.querySelector('button:not(:disabled):not([data-key=menu-close])')?.focus({ preventScroll: true });
}

const row = (label, onclick, props = {}) => button(label, onclick, { ...props, kind: `row ${props.kind ?? ''}` });
const choice = (label, pressed, onclick, key, face = label) => h('button', { type: 'button', class: 'choice', 'aria-pressed': pressed === null ? null : String(pressed), onclick, key }, face);
const choices = (label, ...children) => h('div', { class: 'menu-choices', role: 'group', 'aria-label': label }, children);
/** A row that opens its choices underneath, so the menu starts short. Opening one closes the other, and the menu grows to fit. */
const drawer = (label, name, opened, toggle, ...children) => [
  h('button', { type: 'button', class: 'button row', key: name, 'aria-expanded': String(opened), onclick: toggle }, name === 'size' ? icon('overview') : glyph('move'), h('span', {}, label), icon('down')),
  h('div', { class: 'drawer-inside', inert: !opened, 'data-drawer': name }, children)];
function openDrawer(menu, name, place) {
  const drawers = [...menu.querySelectorAll('.drawer-inside')];
  const before = drawers.map(inside => inside.offsetHeight), top = menu.offsetTop;
  for (const inside of drawers) {
    const opened = inside.dataset.drawer === name;
    inside.inert = !opened;
    menu.querySelector(`[data-key="${inside.dataset.drawer}"]`).setAttribute('aria-expanded', String(opened));
  }
  place();
  drawers.forEach((inside, index) => {
    const now = inside.offsetHeight;
    if (now === before[index]) return;
    play(inside, { height: [`${before[index]}px`, `${now}px`], visibility: ['visible', 'visible'], opacity: now ? [0, 1] : [1, 0] }, { duration: 280, easing: GLIDE });
  });
  if (menu.offsetTop !== top && getComputedStyle(menu).bottom !== '8px') play(menu, { transform: [`translateY(${top - menu.offsetTop}px)`, 'none'] }, { duration: 280, easing: GLIDE });
}

export function addMenu(anchor, { dialogs, folder, addTile, tiles = [] }) {
  // Each kind wears one of the space's tile colors, as a small block of its own.
  const wear = index => tiles[index] && { style: { '--chip': tiles[index].face, '--chip-ink': tiles[index].ink } };
  openMenu(anchor, 'Add', ({ close }) => {
    const then = run => () => { close(); run(); };
    /** Each kind says in a few words what it is for. The name alone is the button's name; the words describe it. */
    const kind = (key, face, label, about, run, look) => h('button', { type: 'button', class: 'button row kind', key, onclick: then(run), 'aria-describedby': `${key}-about`, ...look },
      face, h('span', { class: 'kind-text' }, h('span', { class: 'kind-name' }, label), h('span', { class: 'kind-about', id: `${key}-about`, 'aria-hidden': 'true' }, about)));
    return [
      // A plain way out, the same round × as every Spaces dialog, so the sheet never has to be dismissed by guessing.
      h('div', { class: 'menu-head' }, h('p', { class: 'menu-title' }, folder ? `Add to ${folder.name}` : 'Add'),
        button('', close, { kind: 'quiet square', icon: 'close', 'aria-label': 'Close', key: 'menu-close' })),
      h('div', { class: 'menu-rows' },
        kind('add-link', icon('link'), 'Link', 'A website you visit often', () => dialogs.link(folder), wear(2)),
        kind('add-note', icon('edit'), 'Note', 'A few lines to keep in sight', () => addTile({ kind: 'note', text: '' }), wear(4)),
        // A new checklist starts one row tall where the board is wide, so it isn't a big empty block. On a phone a tall one is the narrow one.
        kind('add-list', icon('check'), 'Checklist', 'Things to tick off', () => addTile({ kind: 'list', title: 'Checklist', items: [], ...(matchMedia('(min-width: 632px)').matches && { size: 'wide' }) }), wear(3)),
        kind('add-clock', glyph('clock'), 'Clock', 'The time somewhere else', () => dialogs.clock(folder), wear(1)))];
  });
}

const SIZE_LABELS = { small: 'Small', wide: 'Wide', tall: 'Tall', large: 'Large' };

/** The short list of things a tile needs. Moving and sizing here do the same as dragging. */
export function tileMenu(anchor, tileId, { getData, change, sizeIsFixed, edit, travelTo }) {
  const find = () => spaces.findTile(getData(), tileId);
  let opened = null;
  openMenu(anchor, optionsLabel(find().tile), ({ close, unfold }) => {
    const found = find();
    if (!found) return null;
    const { tile, folder } = found;
    const title = spaces.titleOf(tile);
    const data = getData();
    const toggle = name => () => { opened = opened === name ? null : name; unfold(opened); };
    return [h('p', { class: 'menu-title', 'aria-hidden': 'true' }, title), h('div', { class: 'menu-rows' },
      row('Edit', () => { close(); edit(tile, folder); }, { icon: 'edit', key: 'edit' }),
      data.folders.length > 1 && drawer('Move to another space', 'move', opened === 'move', toggle('move'),
        choices('Spaces', data.folders.filter(entry => entry.id !== folder.id).map(entry => choice(entry.name, null, async () => {
          close();
          if (await change(current => spaces.placeTile(current, tileId, entry.id), `${title} moved to ${entry.name}.`)) travelTo(tileId);
        }, `move-${entry.id}`, [h('span', { class: 'dot', style: { background: world(spaces.colorOf(data, entry)).page } }), h('span', { class: 'truncate' }, entry.name)])))),
      !sizeIsFixed(tile) && drawer('Size', 'size', opened === 'size', toggle('size'),
        choices('Size', spaces.sizesFor(tile).map(size => choice(SIZE_LABELS[size], spaces.sizeOf(tile) === size, () => { close(); change(current => spaces.patchTile(current, tileId, { size }), null, { label: `${title} resized` }); }, `size-${size}`)))),
      row('Delete', () => { close(); change(current => spaces.removeTile(current, tileId), `${title} deleted.`); }, { icon: 'close', kind: 'danger', key: 'delete' }))];
  });
}

/** Browsers allow one new tab per click unless the person has allowed pop-ups here. */
function openLinks(links, change) {
  const opened = links.filter(link => {
    const tab = window.open(link.url, '_blank');
    if (tab) tab.opener = null;
    return tab;
  });
  if (opened.length < links.length) toast(`Your browser opened ${opened.length} of ${links.length}. Allow pop-ups for this page to open them all.`);
  if (opened.length) change(data => spaces.markOpened(data, opened.map(link => link.id)), null, { quiet: true });
}

export function spaceMenu(anchor, folder, { getData, change, dialogs }) {
  openMenu(anchor, `Options for ${folder.name}`, ({ close }) => {
    const found = getData().folders.find(entry => entry.id === folder.id);
    if (!found) return null;
    const links = found.links.filter(tile => tile.url && !spaces.isEmail(tile.url));
    const then = run => () => { close(); run(); };
    return [h('p', { class: 'menu-title', 'aria-hidden': 'true' }, found.name), h('div', { class: 'menu-rows' },
      row('Rename or change color', then(() => dialogs.folder(found)), { icon: 'edit', key: 'edit-space' }),
      row('Open all links', then(() => openLinks(links, change)), { icon: 'external', key: 'open-all', disabled: !links.length }),
      // A whole space goes in one tap, so the first tap only says what will go; the second does it.
      row('Delete this space', event => {
        const pressed = event.currentTarget;
        if (pressed.dataset.armed) { close(); change(data => spaces.removeFolder(data, folder.id), `${folder.name} and its tiles deleted.`); return; }
        pressed.dataset.armed = 'yes';
        const count = found.links.length;
        pressed.lastChild.textContent = `Tap again to delete ${found.name}${count ? ` and its ${count} ${count === 1 ? 'tile' : 'tiles'}` : ''}`;
      }, { icon: 'close', kind: 'danger', key: 'delete-space' }))];
  });
}

const THEMES = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
export function appMenu(anchor, { getData, change, dialogs, backup }) {
  openMenu(anchor, 'Settings', ({ close }) => {
    const { settings } = getData();
    const then = run => () => { close(); run(); };
    return [
      h('div', { class: 'menu-group' }, h('span', { class: 'menu-label', 'aria-hidden': 'true' }, 'Appearance'),
        choices('Appearance', THEMES.map(([value, label]) => choice(label, (settings.theme ?? 'auto') === value, () => change(data => spaces.saveSetting(data, 'theme', value), null, { quiet: true }), `theme-${value}`)))),
      h('div', { class: 'menu-rows' },
        row('Recently deleted', then(dialogs.deleted), { icon: 'undo', key: 'deleted' }),
        row('Backup and restore', then(backup), { icon: 'download', key: 'backup', id: 'backup' }),
        window.TDSShell?.canInstall() && h('button', { type: 'button', class: 'button row', key: 'install', onclick: then(() => window.TDSShell.install()) }, glyph('install'), h('span', {}, 'Install app')),
        matchMedia('(hover: hover) and (min-width: 801px)').matches && row('Save pages as you browse', then(dialogs.savePages), { icon: 'link', key: 'save-pages' }),
        row('Keyboard shortcuts', then(dialogs.shortcuts), { icon: 'columns', kind: 'keys-row', key: 'shortcuts' }))
    ];
  });
}
