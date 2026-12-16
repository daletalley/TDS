/** Draws the inside of each kind of tile. */
import { h, icon } from '../app-kit/ui.js';
import * as spaces from './domain.js';
import { markShapes } from './marks.js';
import { keepDraft, dropDraft } from './drafts.js';

/* Icons the shared set doesn't have. */
const GLYPHS = {
  dots: '<circle cx="5" cy="12" r="1.100"/><circle cx="12" cy="12" r="1.100"/><circle cx="19" cy="12" r="1.100"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'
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
    h('a', { class: 'tile-title', href: tile.url, target: email ? null : '_blank', rel: 'noopener noreferrer', draggable: 'false', key: `open-${tile.id}`, onclick: () => opened(tile.id) }, tile.title),
    h('p', { class: 'tile-meta' }, tile.notes || (email ? `Email ${domain}` : domain)))];
}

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

function listView(tile, { toggleItem, addItem }) {
  const left = tile.items.filter(item => !item.done).length;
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
  const items = h('div', { class: 'list-items', key: `items-${tile.id}` }, tile.items.map(item => h('label', { class: 'item' },
    h('input', { type: 'checkbox', checked: item.done, key: `item-${item.id}`, onchange: () => toggleItem(tile.id, item.id) }), h('span', {}, item.text))));
  const more = h('button', { type: 'button', class: 'list-more', hidden: true, onclick: () => { items.scrollTop += items.clientHeight * .8; } });
  /** Show whole rows only, and say how many are further down. */
  const showMore = () => {
    const top = items.scrollTop, bottom = top + items.clientHeight;
    const rows = [...items.children].map(item => ({ top: item.offsetTop, bottom: item.offsetTop + item.offsetHeight }));
    const whole = rows.filter(row => row.top >= top - 1 && row.bottom <= bottom + 1);
    const hidden = rows.filter(row => row.bottom > bottom + 1).length;
    items.style.clipPath = whole.length ? `inset(${Math.max(0, whole[0].top - top)}px 0 ${Math.max(0, bottom - whole.at(-1).bottom)}px)` : '';
    more.hidden = !hidden;
    more.textContent = `${hidden} more`;
  };
  items.addEventListener('scroll', showMore, { passive: true });
  new ResizeObserver(showMore).observe(items);
  // Pressing Add must not take focus from the field, or a phone would close its keyboard.
  const add = h('button', { type: 'button', class: 'list-save', onmousedown: event => event.preventDefault(), onclick: () => { submit(); field.focus(); } }, 'Add');
  return [h('div', { class: 'list-head' }, h('h2', { class: 'tile-title' }, spaces.titleOf(tile)), h('span', { class: 'tile-meta' }, tile.items.length ? (left ? `${left} left` : 'All done') : '')),
    items, h('div', { class: 'list-foot' }, field, add, more)];
}

/** Put a name field over a tile's title. Saves on Enter or on leaving the field, and Escape keeps the old name. */
export function nameField(element, tile, { save, pasted }) {
  const title = element.querySelector('.tile-title');
  if (!title) return;
  const field = h('input', { class: 'rename', type: 'text', 'aria-label': `Name for ${tile.title}`, maxlength: 120, value: tile.title, enterkeyhint: 'done' });
  let finished = false;
  const finish = keep => {
    if (finished) return;
    finished = true;
    const name = field.value.trim();
    field.remove();
    title.hidden = false;
    if (keep && name && name !== tile.title) save(tile.id, name);
  };
  field.addEventListener('blur', () => finish(true));
  field.addEventListener('keydown', event => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault(); event.stopPropagation();
    finish(event.key === 'Enter');
    title.focus({ preventScroll: true });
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
  title.before(field);
  field.focus({ preventScroll: true });
  field.select();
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
export function setClock(element, tile, now = new Date()) {
  const { hour, minute, night, otherDay } = zoneTime(tile.zone, now);
  element.querySelector('.clock').classList.toggle('night', night);
  element.querySelector('.hour').setAttribute('transform', `rotate(${(hour % 12) * 30 + minute / 2} 48 48)`);
  element.querySelector('.minute').setAttribute('transform', `rotate(${minute * 6} 48 48)`);
  element.querySelector('time').textContent = new Intl.DateTimeFormat(undefined, { timeZone: tile.zone, hour: 'numeric', minute: '2-digit' }).format(now);
  element.querySelector('.day').textContent = otherDay ? ` ${new Intl.DateTimeFormat(undefined, { timeZone: tile.zone, weekday: 'short' }).format(now)}` : '';
}

const VIEWS = { link: linkView, note: noteView, list: listView, clock: clockView };
export const tileBody = (tile, actions) => [
  ...VIEWS[spaces.kindOf(tile)](tile, actions),
  h('button', { type: 'button', class: 'tile-menu', key: `menu-${tile.id}`, 'aria-label': `Options for ${spaces.titleOf(tile)}`, 'aria-haspopup': 'dialog', onclick: event => actions.menu(tile.id, event.currentTarget) }, glyph('dots')),
  h('span', { class: 'grip', 'aria-hidden': 'true' })
];
