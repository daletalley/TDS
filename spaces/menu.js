/** Small panels that open from a button: next to it on a wide screen, from the bottom on a phone. */
import { h, button, icon, render, toast } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { world } from './palette.js';
import { glyph } from './tile-views.js';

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

function openMenu(anchor, label, build) {
  closeMenu();
  const anchorKey = anchor.dataset.key;
  const element = h('div', { class: 'menu', role: 'dialog', 'aria-label': label });
  element.popover = 'auto';
  const close = () => element.matches(':popover-open') && element.hidePopover();
  /** Beside its button, moved up when there is no room below. Choices that open later can make it taller. */
  const position = () => {
    const from = (anchor.isConnected ? anchor : document.querySelector(`[data-key="${CSS.escape(anchorKey)}"]`) ?? anchor).getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const below = from.bottom + 8;
    element.style.setProperty('--left', `${Math.max(12, Math.min(innerWidth - box.width - 12, from.right - box.width))}px`);
    element.style.setProperty('--top', `${Math.max(12, Math.min(below, innerHeight - box.height - 12))}px`);
  };
  const refresh = () => {
    const rows = build({ close, refresh });
    if (!rows) { close(); return; }
    render(element, rows);
    if (element.matches(':popover-open')) position();
  };
  element.addEventListener('toggle', event => {
    if (event.newState === 'open') return;
    const returnFocus = element.contains(document.activeElement) || document.activeElement === document.body;
    element.remove();
    if (open?.element === element) open = null;
    if (returnFocus) [...document.querySelectorAll('[data-key]')].find(node => node.dataset.key === anchorKey)?.focus({ preventScroll: true });
  });
  element.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...element.querySelectorAll('button:not(:disabled)')];
    items.at((items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)) % items.length)?.focus();
  });
  document.body.append(element);
  open = { element, close, refresh };
  refresh();
  element.showPopover();
  position();
  element.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

const row = (label, onclick, props = {}) => button(label, onclick, { ...props, kind: `row ${props.kind ?? ''}` });
const choice = (label, pressed, onclick, key, face = label) => h('button', { type: 'button', class: 'choice', 'aria-pressed': pressed === null ? null : String(pressed), onclick, key }, face);
const choices = (label, ...children) => h('div', { class: 'menu-choices', role: 'group', 'aria-label': label }, children);
/** A row that opens its choices underneath, so the menu starts short. */
const drawer = (label, name, opened, toggle, ...children) => [
  h('button', { type: 'button', class: 'button row', key: name, 'aria-expanded': String(opened), onclick: toggle }, icon(name === 'size' ? 'overview' : 'external'), h('span', {}, label), icon('down')),
  opened && children];

export function addMenu(anchor, { dialogs, folder, addTile }) {
  openMenu(anchor, 'Add', ({ close }) => {
    const then = run => () => { close(); run(); };
    return [h('div', { class: 'menu-rows' },
      row('Link', then(() => dialogs.link(folder)), { icon: 'link', key: 'add-link' }),
      row('Note', then(() => addTile({ kind: 'note', text: '' })), { icon: 'edit', key: 'add-note' }),
      row('Checklist', then(() => addTile({ kind: 'list', title: 'Checklist', items: [] })), { icon: 'check', key: 'add-list' }),
      h('button', { type: 'button', class: 'button row', key: 'add-clock', onclick: then(() => dialogs.clock(folder)) }, glyph('clock'), h('span', {}, 'Clock')))];
  });
}

const SIZE_LABELS = { small: 'Small', wide: 'Wide', tall: 'Tall', large: 'Large' };

/** The short list of things a tile needs. Moving and sizing here do the same as dragging. */
export function tileMenu(anchor, tileId, { getData, change, sizeIsFixed, edit, travelTo }) {
  const find = () => spaces.findTile(getData(), tileId);
  let opened = null;
  openMenu(anchor, `Options for ${spaces.titleOf(find().tile)}`, ({ close, refresh }) => {
    const found = find();
    if (!found) return null;
    const { tile, folder } = found;
    const title = spaces.titleOf(tile);
    const data = getData();
    const toggle = name => () => { opened = opened === name ? null : name; refresh(); };
    return [h('div', { class: 'menu-rows' },
      row('Edit', () => { close(); edit(tile, folder); }, { icon: 'edit', key: 'edit' }),
      data.folders.length > 1 && drawer('Move to', 'move', opened === 'move', toggle('move'),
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
    return [h('div', { class: 'menu-rows' },
      row('Rename or change color', then(() => dialogs.folder(found)), { icon: 'edit', key: 'edit-space' }),
      row('Open all links', then(() => openLinks(links, change)), { icon: 'external', key: 'open-all', disabled: !links.length }),
      row('Delete', then(() => change(data => spaces.removeFolder(data, folder.id), `${folder.name} and its tiles deleted.`)), { icon: 'close', kind: 'danger', key: 'delete-space' }))];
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
        window.TDSShell?.canInstall() && row('Install app', then(() => window.TDSShell.install()), { icon: 'plus', key: 'install' }),
        matchMedia('(hover: hover) and (min-width: 801px)').matches && row('Save pages as you browse', then(dialogs.savePages), { icon: 'link', key: 'save-pages' }),
        row('Keyboard shortcuts', then(dialogs.shortcuts), { icon: 'columns', kind: 'keys-row', key: 'shortcuts' }))
    ];
  });
}
