/** Draws the inside of each kind of tile. */
import { h, icon } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { markShapes } from './marks.js';
import { keepDraft, dropDraft } from './drafts.js';
import { play, fadeAway, swapText, BOUNCE, GLIDE } from './springs.js';

/** A few blocks of foam in a space's colors, with room left for one more. Shown where nothing has been added yet. */
export const blocks = tiles => h('div', { class: 'blocks', 'aria-hidden': 'true' }, [2, 4, 1].map(index => h('i', { style: { background: tiles[index].face } })), h('i', { class: 'room' }));

/* Icons the shared set doesn't have. */
const GLYPHS = {
  dots: '<circle cx="5" cy="12" r="1.100"/><circle cx="12" cy="12" r="1.100"/><circle cx="19" cy="12" r="1.100"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  // An arrow into another place: moving, not opening.
  move: '<path d="M3.500 12h12M11 7l5 5-5 5M20.500 5v14"/>',
  // A screen with an arrow coming down into it: putting the app on this device.
  install: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M12 7v7m0 0-3-3m3 3 3-3M10 18h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.650 1.650 0 0 0 .33 1.820l.06.06a2 2 0 1 1-2.830 2.830l-.06-.06a1.650 1.650 0 0 0-1.820-.33 1.650 1.650 0 0 0-1 1.510V21a2 2 0 1 1-4 0v-.09A1.650 1.650 0 0 0 9 19.400a1.650 1.650 0 0 0-1.820.33l-.06.06a2 2 0 1 1-2.830-2.830l.06-.06a1.650 1.650 0 0 0 .33-1.820 1.650 1.650 0 0 0-1.510-1H3a2 2 0 1 1 0-4h.09A1.650 1.650 0 0 0 4.600 9a1.650 1.650 0 0 0-.33-1.820l-.06-.06a2 2 0 1 1 2.830-2.830l.06.06a1.650 1.650 0 0 0 1.820.33H9a1.650 1.650 0 0 0 1-1.510V3a2 2 0 1 1 4 0v.09a1.650 1.650 0 0 0 1 1.510 1.650 1.650 0 0 0 1.820-.33l.06-.06a2 2 0 1 1 2.830 2.830l-.06.06a1.650 1.650 0 0 0-.33 1.820V9a1.650 1.650 0 0 0 1.510 1H21a2 2 0 1 1 0 4h-.09a1.650 1.650 0 0 0-1.510 1Z"/>'
};
export function glyph(name) {
  const svg = icon('plus');
  svg.innerHTML = GLYPHS[name];
  svg.classList.add(name);
  return svg;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Mark drawings are our own constants, never user text. */
export function drawing(shapes, className = 'mark') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 96 96');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = shapes;
  return svg;
}
export const mark = link => drawing(markShapes(link));

function linkView(tile, { opened }) {
  const domain = spaces.domainOf(tile.url);
  const email = spaces.isEmail(tile.url);
  return [mark(tile), h('div', { class: 'caption' },
    h('a', { class: !/\s/.test(tile.title) && tile.title.length <= 18 ? 'tile-title whole' : 'tile-title', style: longest(tile.title) > 7 ? { '--chars': String(longest(tile.title)) } : null, href: tile.url, target: email ? null : '_blank', rel: 'noopener noreferrer', draggable: 'false', key: `open-${tile.id}`, onclick: () => opened(tile.id) }, breakable(tile.title)),
    // A link named after its own address would say it twice; the second line is left empty.
    h('p', { class: 'tile-meta' }, tile.notes || (email ? `Email ${domain}` : tile.title.toLowerCase() === domain.toLowerCase() ? '' : domain)))];
}

/** A web address used as a name may wrap after its dots, so “acmesupply.com” reads as “acmesupply.” then “com”, never cut off. */
// A short address like squareup.com stays whole and shrinks to fit; only a long one may break after a dot.
const breakable = title => (/\s/.test(title) || title.length <= 18 ? title : title.split(/(?<=\.)/).flatMap((part, index) => (index ? [h('wbr'), part] : [part])));
/** How many letters the longest unbreakable piece of a one-word name has, so a small tile can size it to fit. */
const longest = title => (/\s/.test(title) ? null : title.length <= 18 ? title.length : Math.max(...title.split(/(?<=\.)/).map(part => part.length)));

function noteView(tile, { saveNote, say }) {
  const area = h('textarea', { class: 'note', 'aria-label': 'Note', key: `note-${tile.id}`, maxlength: spaces.NOTE_LIMIT, placeholder: 'Write something', value: tile.text });
  const saved = [tile.text]; // What storage may hold: the last confirmed text, then any still on their way.
  const stretch = `${tile.id} ${Date.now()}`;
  let timer;
  const save = async () => {
    clearTimeout(timer);
    const text = area.value;
    if (text === saved.at(-1)) return;
    saved.push(text);
    if (!await saveNote(tile.id, text, stretch)) { saved.splice(saved.lastIndexOf(text), 1); return; }
    saved.splice(0, saved.lastIndexOf(text));
    if (area.value === text) dropDraft(tile.id);
  };
  // Another tab saved this note while it is open here: take its text, unless there is typing here not yet saved.
  area.syncFrom = text => {
    if (text === area.value || saved.length > 1 || area.value !== saved[0]) return;
    const [start, end] = [area.selectionStart, area.selectionEnd];
    area.value = text;
    saved.splice(0, saved.length, text);
    area.setSelectionRange(Math.min(start, text.length), Math.min(end, text.length));
  };
  area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 600); });
  area.addEventListener('blur', save);
  area.addEventListener('leaving', () => { if (area.value !== saved[0]) keepDraft(tile.id, { text: area.value, over: [...saved] }); save(); });
  area.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); area.blur(); } });
  area.addEventListener('paste', event => {
    const pasted = event.clipboardData.getData('text/plain').length;
    const room = spaces.NOTE_LIMIT - area.value.length + (area.selectionEnd - area.selectionStart);
    if (pasted > room) say(cutMessage(pasted, room));
  });
  return [area];
}
export const cutMessage = (length, kept) => `A note holds ${spaces.NOTE_LIMIT.toLocaleString()} characters. The first ${kept.toLocaleString()} of ${length.toLocaleString()} pasted were kept.`;

const countOf = ({ items }) => { const left = items.filter(item => !item.done).length; return items.length ? (left ? `${left} left` : 'All done') : ''; };
const itemView = (tile, item, toggleItem) => h('label', { class: 'item', 'data-item': item.id },
  h('input', { type: 'checkbox', checked: item.done, key: `item-${item.id}`, onchange: () => toggleItem(tile.id, item.id) }), h('span', {}, h('span', { class: 'words' }, item.text)));

/** Bring a checklist up to date row by row, so a tick can draw itself and what is being typed is left alone. */
function patchList(body, tile, { toggleItem }) {
  const list = body.querySelector('.list-items');
  const rows = new Map([...list.children].filter(row => !row.inert).map(row => [row.dataset.item, row]));
  const before = new Map([...rows.values()].map(row => [row, row.offsetTop]));
  const order = tile.items.map(item => {
    const row = rows.get(item.id) ?? itemView(tile, item, toggleItem);
    rows.delete(item.id);
    row.querySelector('input').checked = item.done;
    const words = row.querySelector('.words');
    if (words.textContent !== item.text) { words.textContent = item.text; play(words, { opacity: [0, 1] }, { duration: 260 }); }
    return row;
  });
  for (const row of rows.values()) {
    Object.assign(row.style, { position: 'absolute', top: `${before.get(row)}px`, left: '6px', right: '6px' });
    fadeAway(row, { opacity: [1, 0], transform: ['none', 'translateX(-14px)'] });
  }
  order.forEach((row, index) => { if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null); });
  for (const row of order) {
    if (!before.has(row)) play(row, { opacity: [0, 1], transform: ['translateY(-10px)', 'none'] }, { duration: 380, easing: BOUNCE });
    else if (before.get(row) !== row.offsetTop) play(row, { transform: [`translateY(${before.get(row) - row.offsetTop}px)`, 'none'] }, { duration: 380, easing: BOUNCE });
  }
  const count = body.querySelector('.list-head .tile-meta');
  const finished = count.textContent !== 'All done' && countOf(tile) === 'All done';
  swapText(count, countOf(tile));
  // The last tick runs down the whole list.
  if (finished) order.forEach((row, index) => play(row, { transform: ['none', 'translateX(7px)', 'none'] }, { duration: 420, delay: 220 + index * 45, easing: 'ease-in-out' }));
  list.dispatchEvent(new Event('scroll')); // How many rows are further down may have changed.
}

function listView(tile, { toggleItem, addItem }) {
  const field = h('input', { class: 'list-add', type: 'text', 'aria-label': `Add to ${spaces.titleOf(tile)}`, placeholder: 'Add an item', maxlength: 200, key: `add-${tile.id}`, enterkeyhint: 'done' });
  let itemId = crypto.randomUUID();
  // The field is emptied before saving, so the next item can be typed right away.
  const submit = async () => {
    const item = { id: itemId, text: field.value.trim() };
    if (!item.text) return;
    itemId = crypto.randomUUID();
    field.value = '';
    if (await addItem(tile.id, item)) { dropDraft(tile.id); return; }
    const now = document.querySelector(`[data-key="${CSS.escape(field.dataset.key)}"]`) ?? field;
    now.value = [item.text, now.value].filter(Boolean).join(' ');
  };
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape') field.blur();
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    submit();
  });
  field.addEventListener('blur', () => { if (field.isConnected) submit(); });
  field.addEventListener('leaving', () => { const text = field.value.trim(); if (text) keepDraft(tile.id, { item: { id: itemId, text } }); else dropDraft(tile.id); });
  const items = h('div', { class: 'list-items', key: `items-${tile.id}` }, tile.items.map(item => itemView(tile, item, toggleItem)));
  const more = h('button', { type: 'button', class: 'list-more', hidden: true, onclick: () => { items.scrollTop += items.clientHeight * .8; } });
  /** The field's hint is shortened rather than cut off when a narrow tile also shows how many more there are. */
  let fittedTo = null;
  const fitPlaceholder = () => {
    const room = field.clientWidth;
    if (room === fittedTo) return;
    fittedTo = room;
    const style = getComputedStyle(field);
    const pen = (fitPlaceholder.pen ??= document.createElement('canvas').getContext('2d'));
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const words = room - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    field.placeholder = !room || pen.measureText('Add an item').width <= words ? 'Add an item' : 'Add item';
  };
  /** Show whole rows only, and say how many are further down. */
  const showMore = () => {
    const top = items.scrollTop, bottom = top + items.clientHeight;
    const rows = [...items.children].map(item => ({ top: item.offsetTop, bottom: item.offsetTop + item.offsetHeight }));
    const whole = rows.filter(row => row.top >= top - 1 && row.bottom <= bottom + 1);
    const hidden = rows.filter(row => row.bottom > bottom + 1).length;
    items.style.clipPath = whole.length ? `inset(${Math.max(0, whole[0].top - top)}px 0 ${Math.max(0, bottom - whole.at(-1).bottom)}px)` : '';
    more.hidden = !hidden;
    // A narrow tile shows +3 instead of 3 more, so the field keeps room for its words.
    if (more.dataset.count !== String(hidden)) { more.dataset.count = hidden; more.setAttribute('aria-label', `${hidden} more ${hidden === 1 ? 'item' : 'items'}`); more.replaceChildren(h('span', { class: 'more-plus' }, '+'), String(hidden), h('span', { class: 'more-word' }, ' more')); }
    fitPlaceholder();
  };
  items.addEventListener('scroll', showMore, { passive: true });
  new ResizeObserver(showMore).observe(items);
  new ResizeObserver(fitPlaceholder).observe(field);
  // Pressing Add must not take focus from the field, or a phone would close its keyboard. Keys use Enter, so Tab passes
  // over it: it hides as the field loses focus, and a Tab that landed on it would lose its place.
  const add = h('button', { type: 'button', class: 'list-save', tabindex: -1, onmousedown: event => event.preventDefault(), onclick: () => { submit(); field.focus(); } }, 'Add');
  return [h('div', { class: 'list-head' }, h('h2', { class: 'tile-title' }, spaces.titleOf(tile)), h('span', { class: 'tile-meta' }, countOf(tile))),
    items, h('div', { class: 'list-foot' }, field, add, more)];
}

/** Put a name field over a tile's title. Saves on Enter or on leaving the field, and Escape keeps the old name. */
export function nameField(element, tile, { save, pasted, done, hint: words = 'Tile name' }) {
  const title = element.querySelector('.tile-title');
  if (!title) return;
  const field = h('input', { class: 'rename', type: 'text', 'aria-label': `Name for ${spaces.titleOf(tile)}`, maxlength: 120, value: tile.title, enterkeyhint: 'done', placeholder: 'Name this tile' });
  const hint = h('span', { class: 'rename-hint', 'aria-hidden': 'true' }, words);
  let finished = false;
  const finish = keep => {
    if (finished) return;
    finished = true;
    const name = field.value.trim();
    field.remove();
    hint.remove();
    title.hidden = false;
    play(title, { opacity: [0, 1], transform: ['translateX(6px)', 'none'] }, { duration: 260 });
    if (keep && name && name !== tile.title) save(tile.id, name);
  };
  field.addEventListener('blur', () => finish(true));
  field.addEventListener('keydown', event => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault(); event.stopPropagation();
    finish(event.key === 'Enter');
    if (done) done(); else title.focus({ preventScroll: true });
  });
  // Someone pasting links one after another is adding the next one, not naming this one.
  field.addEventListener('paste', event => {
    const source = event.clipboardData.getData('text/plain');
    if (!spaces.isAddressList(source)) return;
    event.preventDefault(); event.stopPropagation();
    finish(true);
    pasted(source);
  });
  title.hidden = true;
  title.before(hint, field);
  field.focus({ preventScroll: true });
  field.select();
  play(field, { clipPath: ['inset(0 70% 0 0 round 10px)', 'inset(0 0 0 0 round 10px)'], opacity: [.2, 1] }, { duration: 300 });
}

/** Focus a note with the cursor where it was pressed, or at the end. */
export function writeInNote(area, point) {
  area.focus({ preventScroll: true });
  const place = point && document.caretPositionFromPoint?.(point.x, point.y);
  const at = place?.offsetNode === area ? place.offset : area.value.length;
  area.setSelectionRange(at, at);
}

const TICKS = Array.from({ length: 12 }, (_, index) => `<rect class="tick" x="46.500" y="${index % 3 ? 8 : 7}" width="3" height="${index % 3 ? 5 : 9}" rx="1.500" transform="rotate(${index * 30} 48 48)"/>`).join('');
function clockView(tile) {
  return [drawing(`<circle class="dial" cx="48" cy="48" r="46"/>${TICKS}<rect class="hand hour" x="44.500" y="25" width="7" height="27" rx="3.500"/><rect class="hand minute" x="45.500" y="13" width="5" height="39" rx="2.500"/><circle class="b" cx="48" cy="48" r="5"/>`, 'mark clock'),
    h('div', { class: 'caption' }, h('h2', { class: 'tile-title' }, spaces.titleOf(tile)), h('p', { class: 'tile-meta' }, h('time', {}), h('span', { class: 'day' })))];
}

/** Reads a zone's wall time, and whether it is a different day there than on this device. */
function zoneTime(zone, now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map(part => [part.type, Number(part.value)]));
  return { hour: parts.hour, minute: parts.minute, night: parts.hour < 6 || parts.hour >= 19, otherDay: parts.day !== now.getDate() };
}
/** Turn a hand the short way round, also past twelve. A clock that has just been drawn sweeps up to its time. */
function turnHand(hand, angle) {
  const from = hand.turned ?? angle - 70;
  if (hand.turned === angle) return;
  const to = hand.turned === undefined ? angle : from + ((angle - from) % 360 + 540) % 360 - 180;
  hand.turned = to;
  hand.style.transform = `rotate(${to}deg)`;
  play(hand, { transform: [`rotate(${from}deg)`, `rotate(${to}deg)`] }, { duration: Math.abs(to - from) < 10 ? 520 : 1100, easing: BOUNCE });
}
export function setClock(element, tile, now = new Date()) {
  const { hour, minute, night, otherDay } = zoneTime(tile.zone, now);
  element.querySelector('.clock').classList.toggle('night', night);
  turnHand(element.querySelector('.hour'), (hour % 12) * 30 + minute / 2);
  turnHand(element.querySelector('.minute'), minute * 6);
  swapText(element.querySelector('time'), new Intl.DateTimeFormat(undefined, { timeZone: tile.zone, hour: 'numeric', minute: '2-digit' }).format(now));
  element.querySelector('.day').textContent = otherDay ? ` ${new Intl.DateTimeFormat(undefined, { timeZone: tile.zone, weekday: 'short' }).format(now)}` : '';
}

const VIEWS = { link: linkView, note: noteView, list: listView, clock: clockView };
/** What a tile's options button is called. A note says it is one, and its first line loses trailing punctuation, so it reads as a name. */
const KIND_WORDS = { note: 'note', list: 'checklist' };
export function optionsLabel(tile) {
  const title = spaces.titleOf(tile).replace(/[\s:;,.!?–—-]+$/u, '') || spaces.titleOf(tile);
  const kind = KIND_WORDS[spaces.kindOf(tile)];
  return kind ? `Options for ${kind} “${title}”` : `Options for ${title}`;
}
export const tileBody = (tile, actions) => [
  ...VIEWS[spaces.kindOf(tile)](tile, actions),
  h('button', { type: 'button', class: 'tile-menu', key: `menu-${tile.id}`, 'aria-label': optionsLabel(tile), 'aria-haspopup': 'dialog', onclick: event => actions.menu(tile.id, event.currentTarget) }, glyph('dots')),
  h('span', { class: 'grip', 'aria-hidden': 'true' })
];

/**
 * Update a tile's inside without drawing it again. Returns false when it has to be drawn anew. `before` is what it
 * shows now. A new name or picture takes the old one's place in one movement.
 */
export function patchBody(body, tile, before, actions) {
  const kind = spaces.kindOf(tile);
  if (kind !== spaces.kindOf(before)) return false;
  const options = body.querySelector('.tile-menu');
  if (kind === 'list') patchList(body, tile, actions);
  else if (kind !== 'link') return false;
  else {
    const fresh = linkView(tile, actions);
    const [old, drawn] = [body.querySelector('.mark'), fresh[0]];
    const [from, to] = [body.querySelector('.caption'), fresh[1]];
    if (tile.url !== before.url || tile.mark !== before.mark || markShapes(tile) !== markShapes(before)) {
      old.after(drawn);
      play(drawn, { opacity: [0, 1], transform: ['scale(.5) rotate(-24deg)', 'none'] }, { duration: 520, easing: BOUNCE });
      fadeAway(old, { opacity: [1, 0], transform: ['none', 'scale(.6) rotate(16deg)'] });
    }
    const link = from.querySelector('.tile-title');
    for (const name of ['href', 'target']) { const value = to.querySelector('.tile-title').getAttribute(name); if (value === null) link.removeAttribute(name); else link.setAttribute(name, value); }
    for (const part of ['.tile-title', '.tile-meta']) {
      const [shown, next] = [from, to].map(side => side.querySelector(part));
      if (shown.textContent !== next.textContent) { shown.textContent = next.textContent; play(shown, { opacity: [0, 1], transform: ['translateY(35%)', 'none'] }, { duration: 340, easing: GLIDE }); }
    }
  }
  const title = body.querySelector('.list-head .tile-title');
  if (title && title.textContent !== spaces.titleOf(tile)) swapText(title, spaces.titleOf(tile));
  options.setAttribute('aria-label', optionsLabel(tile));
  body.querySelector('.list-add')?.setAttribute('aria-label', `Add to ${spaces.titleOf(tile)}`);
  return true;
}
