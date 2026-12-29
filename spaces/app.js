import { h, icon, button, toast, plural } from '../app-kit/ui.js';
import { backupDialog } from '../app-kit/backup.js';
import * as spaces from './domain.js';
import { createBoardStore } from './store.js';
import { starter } from './starter.js';
import { world as colorsFor, mix } from './palette.js';
import { createSpring, play, fadeAway, reducedMotion, BOUNCE } from './springs.js';
import { createWorld } from './world.js';
import { createBoard } from './board.js';
import { createDrag, swallowClick } from './drag.js';
import { createDialogs } from './dialogs.js';
import { createLauncher } from './launcher.js';
import { listenForKeys, listenForArrivals } from './input.js';
import { addMenu, tileMenu, spaceMenu, appMenu, refreshMenu } from './menu.js';
import { createAdding } from './adding.js';
import { readDrafts, dropDraft, listenForLeaving } from './drafts.js';
import { writeInNote, blocks, glyph } from './tile-views.js';
import { createSky } from './scenes.js';
import './ambient.js';

const find = id => document.getElementById(id);
const [shell, stage, strip, tray] = ['shell', 'main', 'strip', 'tray'].map(find);
const sky = createSky(find('sky'));
const darkScreen = matchMedia('(prefers-color-scheme: dark)');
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
const worlds = new Map(); // space id → { id, key, page, ink }, also for a deleted space until it has left the screen.
let fixtures = []; // Things outside the panels that must stay readable while the color changes behind them.
let stripBox = { left: 0, top: 0, height: 0, bottom: 0 };
const marker = h('span', { class: 'marker', 'aria-hidden': 'true' });
// On a phone the names run past the edge. A chevron at the end says there are more, and a press scrolls to them.
// It repeats what scrolling the names already does, so it is left out of the tab order and of what a screen reader reads.
const moreNames = h('button', { type: 'button', class: 'strip-more', tabindex: '-1', 'aria-hidden': 'true', hidden: true, onclick: () => strip.scrollBy({ left: strip.clientWidth * .7, behavior: reducedMotion.matches ? 'instant' : 'smooth' }) }, icon('down'));
strip.after(moreNames);
const showMoreNames = () => { const hide = strip.scrollWidth - strip.clientWidth - strip.scrollLeft < 8; if (moreNames.hidden !== hide) moreNames.hidden = hide; };
strip.addEventListener('scroll', showMoreNames, { passive: true });

/** The color to read by at a point: each space's ink, in the share its own color has there. */
const inkAt = layers => layers.reduce((ink, { id, share }) => { const own = worlds.get(id)?.ink ?? ink; return ink && share < 1 ? mix(ink, own, share) : own; }, null);
const worn = new WeakMap();
function tint(element, color, property = 'color') { if (worn.get(element) !== color) { worn.set(element, color); element.style[property] = color; } }

/** Where the line under the names belongs. The end in front arrives first and the other catches up. */
function lineAt({ at, tail }) {
  const blend = (name, position) => {
    const place = Math.max(0, Math.min(tabs.length - 1, position)), from = Math.floor(place), to = Math.min(tabs.length - 1, from + 1);
    return tabs[from][name] + (tabs[to][name] - tabs[from][name]) * (place - from);
  };
  return { left: blend('left', Math.min(at, tail)), right: blend('right', Math.max(at, tail)), scroll: blend('scroll', at) };
}

let line = { left: 0, right: 0 }; // Where the line was last drawn.
function draw() {
  const covered = sky.draw(world.views, { width: innerWidth, height: innerHeight });
  for (const id of worlds.keys()) board.travel(id, world.away(id), id === world.id);
  if (!palette.length) return;
  const ink = (x, y) => inkAt(covered(x, y));
  for (const { element, x, y } of fixtures) tint(element, ink(x, y));
  const start = stripBox.left - strip.scrollLeft;
  tabs.forEach((tab, index) => {
    tab.element.style.setProperty('--on', Math.max(0, 1 - Math.abs(index - world.names.at)).toFixed(3));
    tint(tab.element, ink(start + (tab.left + tab.right) / 2, stripBox.top + stripBox.height / 2));
  });
  const belongs = lineAt(world.names);
  const left = belongs.left + shift.now.left, width = Math.max(8, belongs.right + shift.now.right - left);
  line = { left, right: left + width };
  marker.style.transform = `translateX(${left.toFixed(2)}px) scaleX(${(width / 100).toFixed(4)})`;
  marker.style.borderRadius = `${(300 / width).toFixed(2)}px / 3px`;
  tint(marker, ink(start + left + width / 2, stripBox.bottom), 'backgroundColor');
  followNames(belongs.scroll, !world.moving);
}

/** Bring the open space's name into view. Names hold still while a tile is carried, and where a finger left them. */
let restedAt = null;
function followNames(wanted, arrived) {
  if (document.documentElement.classList.contains('carrying')) return;
  if (!arrived) { strip.scrollLeft += (wanted - strip.scrollLeft) * .2; restedAt = null; return; }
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
  if (!folder) fixtures.forEach(({ element }) => { worn.delete(element); element.style.removeProperty('color'); });
  const colors = palette[world.target] ?? colorsFor('iris', isDark());
  const root = document.documentElement;
  if (worn.get(root) === colors.surface + colors.page) return;
  worn.set(root, colors.surface + colors.page);
  root.classList.toggle('dark', isDark());
  const names = { surface: 'surface', ink: 'surfaceInk', muted: 'surfaceMuted', line: 'line', 'brand-soft': 'soft', brand: 'accent', 'brand-dark': 'accent', 'on-brand': 'onAccent', world: 'page', 'world-ink': 'ink' };
  for (const [name, source] of Object.entries(names)) root.style.setProperty(`--${name}`, colors[source]);
  document.querySelector('meta[name=theme-color]').content = colors.page;
}

const world = createWorld({ stage, draw });
/** When the names themselves move, the line keeps its place and slides over to them. */
const shift = createSpring({ left: 0, right: 0 }, () => draw(), { speed: 20, give: .1 });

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
  draw(); // So the new space can take focus at once.
  return rememberSpace();
}
stage.addEventListener('travel', () => { swallowClick(); rememberSpace(); });
// A board scrolled down fades out under the names instead of being cut off by them.
stage.addEventListener('scroll', ({ target }) => { if (target.classList?.contains('panel')) target.classList.toggle('scrolled', target.scrollTop > 2); }, { capture: true, passive: true });

/** Open a tile's space and bring the tile into view with focus on it. */
function revealTile(tileId, { write = false } = {}) {
  const found = spaces.findTile(getData(), tileId);
  if (!found) return;
  goTo(getData().folders.indexOf(found.folder));
  board.welcome(tileId);
  board.tile(tileId).querySelector(write ? '.note, .list-add, .tile-menu' : 'a, .note, .item input, .tile-menu')?.focus({ preventScroll: true });
}

const { addTile, addAddresses, addNote, receiveCapture } = createAdding({ getData, change, say: toast, currentId: () => current()?.id, revealTile, board: { welcome: id => board.welcome(id), rename: id => board.rename(id, naming), nameList: id => board.rename(id, listNaming(id)) } });
const naming = { save: (tileId, title) => change(data => spaces.patchTile(data, tileId, { title }), null, { label: `Link renamed to ${title}` }), pasted: source => addAddresses(source, { name: true }) };
const listNaming = tileId => ({
  hint: 'Checklist name', pasted: source => addAddresses(source, { name: true }),
  save: (id, title) => change(data => spaces.patchTile(data, id, { title }), null, { label: `Checklist renamed to ${title}` }),
  done: () => board.tile(tileId)?.querySelector('.list-add')?.focus({ preventScroll: true })
});
const dialogs = createDialogs({ getData, change, isDark, revealTile, addTile, addAddresses });
const openAdd = anchor => addMenu(anchor, { dialogs, folder: current(), addTile, tiles: palette[world.target]?.tiles });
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
  stage, tray, board, world, getData, carried: dismissHint, released: draw,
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
const leftOf = element => element.getBoundingClientRect().left;
/** Touched only when a name, color or the order changes, so a scroll of the names is never cut short. Names are kept and slide to their new places. */
function drawTabs(data) {
  const names = JSON.stringify(data.folders.map((folder, index) => [folder.id, folder.emoji, folder.name, palette[index].page]));
  if (names === namesShown) return;
  const first = !namesShown;
  namesShown = names;
  // The first names replace a stand-in that held their row's height. Nothing slides then, so nothing is measured.
  if (first) strip.querySelector('.tab-wait')?.remove();
  const moving = first ? [] : [...tabs.map(({ element }) => element), find('new-space')].map(element => [element, leftOf(element)]);
  const wide = first ? 0 : strip.offsetWidth;
  const known = new Map(tabs.map(({ element }) => [element.dataset.dropSpace, element]));
  const elements = data.folders.map(({ id, emoji, name }) => {
    const label = `${emoji ? `${emoji} ` : ''}${name}`;
    const element = known.get(id) ?? h('button', { type: 'button', class: 'tab', 'data-drop-space': id, key: `space-${id}`, onclick: () => goTo(getData().folders.findIndex(folder => folder.id === id)) }, h('span', { class: 'tab-name' }));
    const text = element.firstElementChild;
    if (text.textContent !== label) { if (text.textContent) play(text, { opacity: [0, 1], transform: ['translateY(30%)', 'none'] }, { duration: 320 }); text.textContent = label; }
    return element;
  });
  let gone = false;
  for (const [id, element] of known) {
    if (elements.includes(element)) continue;
    gone = true;
    const { offsetLeft: left, offsetTop: top } = element;
    element.className = 'tab-gone';
    delete element.dataset.dropSpace;
    Object.assign(element.style, { left: `${left}px`, top: `${top}px` });
    fadeAway(element, { opacity: [1, 0], transform: ['none', 'translateY(8px) scale(.9)'] }, { duration: 90, easing: 'ease-out' });
  }
  if (!marker.isConnected) strip.prepend(marker);
  const focused = strip.contains(document.activeElement) ? document.activeElement : null;
  elements.reduce((before, element) => { if (before.nextElementSibling !== element) before.after(element); return element; }, marker);
  if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
  tabs = elements.map(element => ({ element }));
  tray.replaceChildren(...data.folders.map((folder, index) => h('span', { class: 'tray-space', 'data-drop-space': folder.id, style: { background: palette[index].page, color: palette[index].ink } }, h('span', { class: 'truncate' }, folder.name))));
  // A shorter row keeps its width while the names slide into it, so none is cut off on the way.
  if (!first && strip.offsetWidth < wide) play(strip, { minWidth: [`${wide}px`, `${strip.offsetWidth}px`] }, { duration: 460, delay: gone ? 55 : 0, easing: BOUNCE });
  measureTabs();
  if (first || !tabs.length) return;
  for (const [element, left] of moving) {
    const moved = element.getClientRects().length ? left - leftOf(element) : 0;
    if (Math.abs(moved) > .5) play(element, { transform: [`translateX(${moved}px)`, 'none'] }, { duration: 460, delay: gone ? 55 : 0, easing: BOUNCE }); // Never across a name that is still fading.
  }
  for (const { element } of tabs) if (!moving.some(([known]) => known === element)) play(element, { opacity: [0, element.style.getPropertyValue('--on') || 1], transform: ['translateY(12px) scale(.86)', 'none'] }, { duration: 420, delay: 150, easing: BOUNCE });
  const now = lineAt(world.names);
  Object.assign(shift.now, { left: line.left - now.left, right: line.right - now.right });
  shift.to({ left: 0, right: 0 });
}
const PEEK = 20; // How much of a neighboring name stays in view, in pixels.
const FADE = 18; // The soft end of the row of names, and a little air.
function measureTabs() {
  const pad = tabs.length ? parseFloat(getComputedStyle(tabs[0].element).paddingLeft) : 0;
  stripBox = strip.getBoundingClientRect();
  showMoreNames();
  fixtures = [...document.querySelectorAll('.logo, #find, .top .byline, #settings, #space-menu, #new-space, .strip-more')].map(element => { const box = element.getBoundingClientRect(); return { element, x: box.left + box.width / 2, y: box.top + box.height / 2 }; });
  tabs.forEach(tab => { tab.left = tab.element.offsetLeft + pad; tab.right = tab.left + tab.element.firstElementChild.offsetWidth; });
  // Scroll no further than needed, and leave part of the name on each side showing.
  const peek = 2 * pad + 8 + PEEK, furthest = strip.scrollWidth - strip.clientWidth;
  tabs.forEach((tab, index) => {
    const end = tab.right + FADE + (index < tabs.length - 1 ? peek : 0);
    tab.scroll = Math.max(0, Math.min(furthest, end - strip.clientWidth, index ? tab.left - peek : 0));
  });
}
new ResizeObserver(() => { measureTabs(); draw(); }).observe(strip);

let shown = null; // The data on screen.
let recoloring;
function update(data) {
  const dark = isDark();
  const before = shown;
  // Opening a space changes nothing on the boards, so the move is not held up by drawing them again.
  if (before && before.dark === dark && Object.keys(data).every(name => name === 'activeFolderId' || data[name] === before.data[name])) {
    before.data = data;
    if (!travelling) { world.go(data.folders.findIndex(folder => folder.id === data.activeFolderId)); arrive(); }
    return;
  }
  shown = { data, dark };
  if (before && tileCount(data) > tileCount(before.data)) dismissHint();
  palette = data.folders.map(folder => colorsFor(spaces.colorOf(data, folder), dark));
  if (before && data.folders.some((folder, index) => worlds.has(folder.id) && worlds.get(folder.id).page !== palette[index].page)) {
    // New colors soak in everywhere at once.
    document.documentElement.classList.add('recoloring');
    clearTimeout(recoloring);
    recoloring = setTimeout(() => document.documentElement.classList.remove('recoloring'), 520);
  }
  shell.classList.toggle('no-spaces', !data.folders.length);
  if (!data.folders.length) document.querySelector('.first .blocks').replaceWith(blocks(colorsFor('iris', dark).tiles));
  const leaving = [...worlds.values()].filter(({ id }) => world.away(id) !== null && !data.folders.some(folder => folder.id === id));
  worlds.clear();
  for (const one of leaving) worlds.set(one.id, one);
  data.folders.forEach((folder, index) => worlds.set(folder.id, { id: folder.id, key: spaces.colorOf(data, folder), page: palette[index].page, ink: palette[index].ink }));
  sky.sync([...worlds.values()]);
  board.sync(data);
  panels = board.inOrder(data);
  world.sync(data.folders.map(folder => folder.id));
  drawTabs(data);
  const index = data.folders.findIndex(folder => folder.id === data.activeFolderId);
  if (!travelling || !data.folders.some(folder => folder.id === world.id)) world.go(Math.max(0, index), { instant: !before });
  draw();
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

/* A first visit shows, once, that tiles can be picked up. It goes by itself after a few seconds, or once something is added, so it never sits over the board. */
let hintTimer;
const tileCount = data => data.folders.reduce((sum, folder) => sum + folder.links.length, 0);
function showHint() {
  const touch = matchMedia('(pointer: coarse)').matches;
  find('hint').replaceChildren(h('span', {}, touch ? 'Press and hold a tile to move it.' : 'Drag a tile to move it.'), h('button', { type: 'button', onclick: dismissHint }, 'Got it'));
  find('hint').hidden = false;
  play(find('hint'), { opacity: [0, 1], transform: ['translateY(24px)', 'none'] }, { duration: 560, delay: 700, easing: BOUNCE });
  const example = board.tile(current().links.find(tile => tile.title === 'Drive')?.id ?? ''); // Clear of the top edge, so the lift shows.
  example?.classList.add('beckon');
  example?.addEventListener('animationend', () => example.classList.remove('beckon'), { once: true });
  hintTimer = setTimeout(dismissHint, 8700); // Eight seconds once it has arrived.
}
function dismissHint() {
  clearTimeout(hintTimer);
  const hint = find('hint');
  if (hint.hidden || hint.inert) return;
  fadeAway(hint, [{}, { opacity: 0, transform: 'translateY(14px)' }], {}, () => { hint.hidden = true; });
}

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
stage.append(h('div', { class: 'first' }, h('div', { class: 'blocks' }), h('h2', {}, 'Make your first space'), h('p', {}, 'A space holds things that belong together, like work or home.'), button('New space', () => dialogs.folder(), { kind: 'solid', icon: 'plus', key: 'first-space' })));
find('find').setAttribute('aria-label', 'Search every space, or paste a link');
find('find').append(icon('search'), h('span', { class: 'find-label', 'aria-hidden': 'true' }, h('span', { class: 'long' }, 'Search or paste a link'), h('span', { class: 'short' }, 'Search or paste')), h('kbd', { 'aria-hidden': 'true' }, /Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K'));
find('add').append(icon('plus'), h('span', {}, 'Add'));
find('settings').append(glyph('gear'), h('span', { class: 'settings-word' }, 'Settings'));
find('new-space').append(icon('plus'), h('span', {}, 'New space'));
find('new-space').addEventListener('click', () => dialogs.folder());
// One name everywhere: Edit space. Narrow screens show the first word, and the whole name is still what is read out.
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
