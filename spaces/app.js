import { h, icon, button, toast, plural } from '../app-kit/ui.js';
import { backupDialog } from '../app-kit/backup.js';
import * as spaces from './domain.js';
import { createBoardStore } from './store.js';
import { starter } from './starter.js';
import { world as colorsFor } from './palette.js';
import { createWorld } from './world.js';
import { createBoard } from './board.js';
import { createDrag, swallowClick } from './drag.js';
import { createDialogs } from './dialogs.js';
import { createLauncher } from './launcher.js';
import { listenForKeys, listenForArrivals } from './input.js';
import { addMenu, tileMenu, spaceMenu, appMenu, refreshMenu } from './menu.js';
import { createAdding } from './adding.js';
import { readDrafts, dropDraft, listenForLeaving } from './drafts.js';
import { writeInNote } from './tile-views.js';
import { createSky } from './scenes.js';

const find = id => document.getElementById(id);
const [shell, stage, strip, tray] = ['shell', 'main', 'strip', 'tray'].map(find);
const sky = createSky(find('sky'));
const darkScreen = matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const store = createBoardStore({ storage: window.TDSStorage, key: 'spaces_v1', initial: starter, restore: spaces.normalize, bringBack: spaces.bringBack });
const getData = () => store.data;
const isDark = () => ({ dark: true, light: false })[getData()?.settings.theme] ?? darkScreen.matches;
const current = () => getData().folders[world.target] ?? null;

const hideToast = () => document.querySelector('.toast:popover-open')?.hidePopover();
/** Undo and redo say what they did, and where, when that is in another space. */
async function retrace(step, done, nothing, back) {
  const from = getData().activeFolderId;
  try {
    const result = await step();
    if (!result) { toast(nothing); return; }
    const { id, name } = spaces.activeFolder(getData()) ?? {};
    toast(`${done}: ${result.label}.${id && id !== from ? ` You’re in ${name} now.` : ''}`, back);
  } catch (error) { toast(error.message); }
}
const undo = () => retrace(store.undo, 'Undone', 'Nothing to undo.', { label: 'Redo', run: () => redo() });
const redo = () => retrace(store.redo, 'Redone', 'Nothing to redo.', { label: 'Undo', run: undo });
/** Save a change. `message` is shown with an Undo button. Without one, `label` still names the change for undo. */
async function change(update, message, options) {
  try {
    await store.commit(update, { ...(message && { label: message.replace(/\.$/, '') }), ...options });
    if (message) toast(message, { label: 'Undo', run: undo });
    else if (!options?.quiet) hideToast(); // Its Undo belonged to an earlier change.
    return true;
  } catch (error) { toast(error.message); return false; }
}

/* Drawing the world: every frame of a move passes through here. */

let panels = [];
let palette = [];
let tabs = [];
let fixtures = []; // Things outside the panels that must stay readable while the color changes behind them.
let stripBox = { left: 0, top: 0, height: 0, bottom: 0 };
const marker = h('span', { class: 'marker', 'aria-hidden': 'true' });

function draw(position, target) {
  if (!palette.length) return;
  const at = Math.max(0, Math.min(palette.length - 1, position));
  const from = Math.floor(at), to = Math.min(palette.length - 1, from + 1), share = at - from;
  const covered = sky.draw(from, to, share, { width: innerWidth, height: innerHeight });
  const scroll = strip.scrollLeft;
  const ink = (x, y) => palette[covered(x, y) ? to : from].ink;
  for (const { element, x, y } of fixtures) element.style.color = ink(x, y);
  panels.forEach((panel, index) => {
    const away = index - position;
    const visible = Math.abs(away) < .9999 || index === target;
    panel.element.classList.toggle('offstage', !visible);
    if (!visible) return;
    panel.element.style.setProperty('--away', away.toFixed(4));
    panel.element.style.setProperty('--behind', Math.max(0, away).toFixed(4));
    panel.element.style.setProperty('--ahead', Math.min(0, away).toFixed(4));
  });
  const blend = name => tabs[from][name] + (tabs[to][name] - tabs[from][name]) * share;
  tabs.forEach((tab, index) => tab.element.style.setProperty('--on', Math.max(0, 1 - Math.abs(index - at)).toFixed(3)));
  const start = stripBox.left - scroll;
  tabs.forEach(tab => { tab.element.style.color = ink(start + tab.left + tab.width / 2, stripBox.top + stripBox.height / 2); });
  marker.style.backgroundColor = ink(start + blend('left') + blend('width') / 2, stripBox.bottom);
  marker.style.transform = `translateX(${blend('left')}px) scaleX(${blend('width') / 100})`;
  followNames(blend('scroll'), position === target);
}

/** Bring the open space's name into view. Names hold still while a tile is carried, and where a finger left them. */
let restedAt = null;
function followNames(wanted, arrived) {
  if (document.documentElement.classList.contains('carrying')) return;
  if (!arrived) { strip.scrollLeft += (wanted - strip.scrollLeft) * .3; restedAt = null; return; }
  const place = `${tabs[world.target].element.dataset.key} ${Math.round(wanted)}`;
  if (place === restedAt) return;
  restedAt = place;
  strip.scrollTo({ left: wanted, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

/** Settings that follow the space you are in, or heading to: labels, focus, dialogs and browser color. */
function arrive() {
  const folder = current();
  find('title').textContent = folder ? folder.name : 'TDS Spaces';
  find('space-menu').hidden = find('new-space').hidden = !folder;
  tabs.forEach(({ element }, index) => (index === world.target ? element.setAttribute('aria-current', 'page') : element.removeAttribute('aria-current')));
  panels.forEach((panel, index) => {
    const here = index === world.target;
    if (!here && panel.element.contains(document.activeElement)) document.activeElement.blur();
    panel.element.inert = !here;
  });
  if (!folder) fixtures.forEach(({ element }) => element.style.removeProperty('color'));
  const colors = palette[world.target] ?? colorsFor('iris', isDark());
  const root = document.documentElement;
  root.classList.toggle('dark', isDark());
  const names = { surface: 'surface', ink: 'surfaceInk', muted: 'surfaceMuted', line: 'line', 'brand-soft': 'soft', brand: 'accent', 'brand-dark': 'accent', 'on-brand': 'onAccent', world: 'page', 'world-ink': 'ink' };
  for (const [name, source] of Object.entries(names)) root.style.setProperty(`--${name}`, colors[source]);
  document.querySelector('meta[name=theme-color]').content = colors.page;
}

const world = createWorld({ stage, count: () => getData()?.folders.length ?? 0, draw });

let travelling = 0;
/** Remember the open space. This is a convenience, so a refused save stays quiet. */
async function rememberSpace() {
  const folder = current();
  arrive();
  if (!folder) return;
  find('announce').textContent = `${folder.name}, ${plural(folder.links.length, 'tile')}`;
  travelling += 1;
  try { await store.commit(data => spaces.selectFolder(data, folder.id), { quiet: true }); } catch { /* The space still opens. */ }
  travelling -= 1;
}
function goTo(index) {
  restedAt = null;
  world.go(index);
  draw(world.position, world.target);
  return rememberSpace();
}
stage.addEventListener('travel', () => { swallowClick(); rememberSpace(); });

/** Open a tile's space and bring the tile into view with focus on it. */
function revealTile(tileId, { write = false } = {}) {
  const found = spaces.findTile(getData(), tileId);
  if (!found) return;
  goTo(getData().folders.indexOf(found.folder));
  board.welcome(tileId);
  board.tile(tileId).querySelector(write ? '.note, .list-add, .tile-menu' : 'a, .note, .item input, .tile-menu')?.focus({ preventScroll: true });
}

const { addTile, addAddresses, addNote, receiveCapture } = createAdding({ getData, change, say: toast, currentId: () => current()?.id, revealTile, board: { welcome: id => board.welcome(id), rename: id => board.rename(id, naming) } });
const naming = { save: (tileId, title) => change(data => spaces.patchTile(data, tileId, { title }), null, { label: `Link renamed to ${title}` }), pasted: source => addAddresses(source, { name: true }) };
const dialogs = createDialogs({ getData, change, isDark, revealTile, addTile, addAddresses });
const openAdd = anchor => addMenu(anchor, { dialogs, folder: current(), addTile });
const menuTools = { getData, sizeIsFixed: tile => board.sizeIsFixed(tile), change, dialogs, edit: dialogs.edit, travelTo: revealTile, backup: openBackup };
const opened = tileId => change(data => spaces.markOpened(data, [tileId]), null, { quiet: true });

const board = createBoard({ stage, isDark, actions: {
  opened,
  say: toast,
  add: openAdd,
  menu: (tileId, anchor) => tileMenu(anchor, tileId, menuTools),
  saveNote: (tileId, text, stretch) => change(data => spaces.patchTile(data, tileId, { text }), null, { merge: stretch, label: 'Note edited' }),
  toggleItem: (tileId, itemId) => change(data => spaces.toggleItem(data, tileId, itemId), null, { label: 'Checklist item ticked or unticked' }),
  addItem: (tileId, item) => change(data => spaces.addItem(data, tileId, item), null, { label: `${item.text} added` }),
  clearSample: () => change(spaces.removeSamples, 'Sample tiles moved to Recently deleted.')
} });

createDrag({
  stage, tray, board, world, getData, carried: dismissHint, released: () => draw(world.position, world.target),
  async drop(tileId, folderId, index) {
    const from = spaces.findTile(getData(), tileId);
    if (!from) return false;
    if (from.folder.id === folderId && from.index === index) { board.relayout(); return true; }
    const target = getData().folders.find(folder => folder.id === folderId);
    return change(data => spaces.placeTile(data, tileId, folderId, index), from.folder.id !== folderId && `${spaces.titleOf(from.tile)} moved to ${target.name}.`, { label: from.folder.id === folderId ? `${spaces.titleOf(from.tile)} moved` : `${spaces.titleOf(from.tile)} moved to ${target.name}` });
  },
  resize: (tileId, size) => change(data => spaces.patchTile(data, tileId, { size }), null, { label: `${spaces.titleOf(spaces.findTile(getData(), tileId).tile)} resized` })
});

function goToSpace(folderId, tileId) {
  if (tileId) revealTile(tileId);
  else goTo(getData().folders.findIndex(folder => folder.id === folderId));
}
const launcher = createLauncher({ getData, isDark, opened, goTo: goToSpace, add: source => addAddresses(source, { name: true }) });

/* Keeping the page in step with the data */

let namesShown = '';
/** Rebuilt only when a name, color or the order changes, so a scroll of the names is never cut short. */
function drawTabs(data) {
  const names = JSON.stringify(data.folders.map((folder, index) => [folder.id, folder.emoji, folder.name, palette[index].page]));
  if (names === namesShown) return;
  namesShown = names;
  const focused = strip.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const elements = data.folders.map((folder, index) => h('button', { type: 'button', class: 'tab', 'data-drop-space': folder.id, key: `space-${folder.id}`, onclick: () => goTo(index) },
    h('span', { class: 'tab-name' }, folder.emoji && `${folder.emoji} `, folder.name)));
  strip.replaceChildren(marker, ...elements);
  if (focused) [...strip.children].find(node => node.dataset.key === focused)?.focus({ preventScroll: true });
  tabs = elements.map(element => ({ element }));
  tray.replaceChildren(...data.folders.map((folder, index) => h('span', { class: 'tray-space', 'data-drop-space': folder.id, style: { background: palette[index].page, color: palette[index].ink } }, h('span', { class: 'truncate' }, folder.name))));
  measureTabs();
}
const PEEK = 20; // How much of a neighboring name stays in view, in pixels.
const FADE = 18; // The soft end of the row of names, and a little air.
function measureTabs() {
  const pad = tabs.length ? parseFloat(getComputedStyle(tabs[0].element).paddingLeft) : 0;
  stripBox = strip.getBoundingClientRect();
  fixtures = [...document.querySelectorAll('.logo, #find, .top .byline, #settings, #space-menu, #new-space')].map(element => { const box = element.getBoundingClientRect(); return { element, x: box.left + box.width / 2, y: box.top + box.height / 2 }; });
  tabs.forEach(tab => { tab.left = tab.element.offsetLeft + pad; tab.width = tab.element.firstElementChild.offsetWidth; });
  // Scroll no further than needed, and leave part of the name on each side showing.
  const peek = 2 * pad + 8 + PEEK, furthest = strip.scrollWidth - strip.clientWidth;
  tabs.forEach((tab, index) => {
    const end = tab.left + tab.width + FADE + (index < tabs.length - 1 ? peek : 0);
    tab.scroll = Math.max(0, Math.min(furthest, end - strip.clientWidth, index ? tab.left - peek : 0));
  });
}
new ResizeObserver(() => { measureTabs(); draw(world.position, world.target); }).observe(strip);

let shown = null;
function update(data) {
  palette = data.folders.map(folder => colorsFor(spaces.colorOf(data, folder), isDark()));
  shell.classList.toggle('no-spaces', !data.folders.length);
  sky.sync(palette, data.folders.map(folder => spaces.colorOf(data, folder)));
  board.sync(data);
  panels = board.inOrder(data);
  drawTabs(data);
  const index = data.folders.findIndex(folder => folder.id === data.activeFolderId);
  const followed = shown === data.activeFolderId;
  if (!travelling || index < 0) world.go(Math.max(0, index), { instant: shown === null || (followed && index !== world.target) });
  shown = data.folders[world.target]?.id ?? null;
  draw(world.position, world.target);
  arrive();
  refreshMenu();
}

function openBackup() {
  backupDialog({
    name: 'TDS Spaces', data: getData(),
    read: file => {
      const restored = spaces.normalize(file);
      return { summary: `This backup has ${plural(restored.folders.length, 'space')} and ${plural(restored.folders.reduce((sum, folder) => sum + folder.links.length, 0), 'tile')}. It replaces what’s here now.`, apply: () => change(() => restored, 'Backup restored.') };
    }
  });
}

/* A first visit shows, once, that tiles can be picked up. */
function showHint() {
  const touch = matchMedia('(pointer: coarse)').matches;
  find('hint').replaceChildren(h('span', {}, touch ? 'Press and hold a tile to move it.' : 'Drag a tile to move it.'), h('button', { type: 'button', onclick: dismissHint }, 'Got it'));
  find('hint').hidden = false;
  const example = board.tile(current().links.find(tile => tile.title === 'Drive')?.id ?? ''); // Clear of the top edge, so the lift shows.
  example?.classList.add('beckon');
  example?.addEventListener('animationend', () => example.classList.remove('beckon'), { once: true });
}
function dismissHint() { find('hint').hidden = true; }

async function recoverDrafts() {
  const drafts = readDrafts();
  if (!drafts.length) return;
  const saved = await change(data => drafts.reduce((next, { tileId, draft }) => spaces.applyDraft(next, tileId, draft), data), null, { quiet: true });
  if (saved) drafts.forEach(({ tileId }) => dropDraft(tileId));
}

// A press that wasn't a drag starts writing. Drags swallow the click that follows them.
stage.addEventListener('click', event => {
  const area = event.target.closest('[data-kind=note] .tile-body')?.querySelector('.note');
  if (area && area !== document.activeElement && !event.target.closest('button')) writeInNote(area, { x: event.clientX, y: event.clientY });
});
stage.append(h('div', { class: 'first' }, h('h2', {}, 'Make your first space'), h('p', {}, 'A space holds things that belong together, like work or home.'), button('New space', () => dialogs.folder(), { kind: 'solid', icon: 'plus', key: 'first-space' })));
find('find').append(icon('search'), h('span', { class: 'find-label' }, 'Search or paste a web address'), h('kbd', { 'aria-hidden': 'true' }, /Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K'));
find('add').append(icon('plus'), h('span', {}, 'Add'));
find('settings').append('Settings');
find('new-space').append(icon('plus'), h('span', {}, 'New space'));
find('new-space').addEventListener('click', () => dialogs.folder());
find('space-menu').append(icon('edit'), h('span', {}, 'Edit', h('span', { class: 'wide-only' }, ' space')));
find('find').addEventListener('click', () => launcher.show());
find('add').addEventListener('click', event => openAdd(event.currentTarget));
find('settings').addEventListener('click', event => appMenu(event.currentTarget, menuTools));
find('space-menu').addEventListener('click', event => spaceMenu(event.currentTarget, current(), menuTools));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); panels[world.target]?.element.focus(); });
darkScreen.addEventListener('change', () => getData() && update(getData()));

listenForKeys({ getData, change, undo, redo, launcher, reveal: board.reveal, world, goTo });
listenForArrivals({ stage, addAddresses, addNote });
store.subscribe(update);
listenForLeaving();
store.load().then(async isFirstVisit => {
  await recoverDrafts();
  await receiveCapture();
  if (isFirstVisit) showHint();
});
