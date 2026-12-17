/** Counting the shelves: pick a shelf, count each part, then review the differences before anything changes. */
import { button, h, plural, render } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { change } from './changes.js';
import { notify, store } from './session.js';
import { shortDate, signed, unitFor } from './format.js';
import { backLink, emptyBin, nameTile, readWhole } from './pieces.js';
import { itemForm } from './forms.js';
import { draw, moves } from './motion.js';

const KEY = 'tds:inventory:count:v1';
let count = null;
let position = 0;
let loaded = false;
let shown = -1;

/** A count in progress is kept, so it survives a reload or a customer at the counter. */
async function keep(next) {
  count = next;
  const saved = next ? await window.TDSStorage.set(KEY, { ...next, position }).catch(() => false) : await window.TDSStorage.remove(KEY).catch(() => false);
  if (!saved && next) notify('This count can’t be saved on this device. Finish it before closing the page.');
}

function paint() {
  const root = document.getElementById('count');
  if (!root) return;
  const route = count ? stock.countRoute(store.data, count) : [];
  const step = !count ? -1 : Math.min(position, route.length);
  const part = at => at >= 0 && at < route.length;
  draw([root], () => render(root, !loaded ? null : !count ? setup() : part(step) ? counting(route) : review(route)), { screen: !part(step) || !part(shown), direction: Math.sign(step - shown) });
  shown = step;
}

function go(to) {
  position = Math.max(0, to);
  keep(count);
  paint();
  document.getElementById('counted')?.focus();
}

const discard = () => { keep(null); paint(); notify('Count thrown away. Nothing was changed.'); };

function setup() {
  const held = stock.itemsByBin(store.data);
  if (!store.data.items.length) return [backLink('#/parts', 'All parts'), h('div', { class: 'empty' }, emptyBin(), h('h1', {}, 'Nothing to count yet'), h('p', {}, 'Add the parts on your shelves, and counting them starts here.'), button('Add a part', () => itemForm(), { kind: 'primary', key: 'add' }))];
  const choice = (code, title, size, detail) => size > 0 && h('li', {}, h('button', { type: 'button', key: `count-${code || 'all'}`, onclick: () => { count = stock.startCount(code); go(0); } }, h('strong', { class: 'part-name' }, title), h('span', { class: 'quiet' }, [plural(size, 'part'), detail].filter(Boolean).join(', '))));
  return [
    backLink('#/parts', 'All parts'), h('h1', {}, 'Count the shelves'), h('p', { class: 'quiet' }, 'Nothing changes until you check it at the end.'),
    h('ul', { class: 'choices' }, choice('', 'Every shelf', store.data.items.length),
      store.data.bays.map(bay => choice(bay.code, bay.name, stock.binsIn(bay).filter(bin => held.has(bin.code)).length, bay.countedAt && `counted ${shortDate(bay.countedAt)}`)))
  ];
}

function counting(route) {
  const item = route[position];
  const submit = event => {
    event.preventDefault();
    const input = event.currentTarget.elements.counted;
    const amount = readWhole(input.value);
    if (amount === null) {
      event.currentTarget.querySelector('small').textContent = input.value.trim() ? 'Enter a whole number.' : 'Enter a number, or skip this one.';
      input.setAttribute('aria-invalid', 'true');
      return input.focus();
    }
    count = stock.enterCount(count, item, amount);
    return go(position + 1);
  };
  return [backLink('#/parts', 'All parts'), h('form', { class: 'count-card', keep: 'count-card', novalidate: true, onsubmit: submit },
    h('p', { class: 'count-where', ...moves(`count-at-${position}`, 'fade') }, `${stock.bayOf(store.data, item)?.name ?? 'No shelf yet'}, ${position + 1} of ${route.length}`),
    h('span', { class: 'count-progress', 'aria-hidden': 'true', style: { '--done': (position) / route.length } }),
    h('span', { class: 'count-art', ...moves(`count-art-${item.id}`, 'pop') }, nameTile(item.name, 'large')),
    h('h1', moves(`count-${item.id}`, 'fade'), item.name),
    h('label', { for: 'counted', ...moves(`count-unit-${item.unit}`, 'fade') }, `How many ${item.unit === 'each' ? '' : `${unitFor(2, item.unit)} `}are there?`),
    h('input', { id: 'counted', name: 'counted', type: 'text', inputmode: 'numeric', autocomplete: 'off', enterkeyhint: 'next', key: `counted-${item.id}`, value: count.entries[item.id]?.counted ?? '', 'aria-describedby': 'counted-problem' }),
    h('small', { id: 'counted-problem', role: 'alert' }),
    h('button', { type: 'submit', class: 'button primary', key: 'next', keep: 'next' }, position + 1 < route.length ? 'Next' : 'Finish'),
    h('div', { class: 'actions', keep: 'count-actions' }, button('Back', () => go(position - 1), { key: 'count-back', keep: 'count-back', disabled: position === 0 }), button('Skip', () => { count = stock.skipCount(count, item.id); go(position + 1); }, { key: 'skip', keep: 'skip' }), button('Stop and check', () => go(route.length), { key: 'finish', keep: 'finish' })))];
}

function review(route) {
  const { differences, matched, skipped } = stock.reviewCount(store.data, count);
  const entered = differences.length + matched.length;
  const apply = () => change(workspace => stock.applyCount(workspace, count), `Count saved. ${plural(differences.length, 'part')} corrected.`, { onSaved: () => { keep(null); location.hash = '#/parts'; } });
  return [
    backLink('#/parts', 'All parts'), h('h1', {}, 'Check the count'), h('p', {}, `${matched.length} right, ${differences.length} different, ${skipped.length} not counted.`),
    differences.length > 0 && h('ul', { class: 'log' }, differences.map(row => h('li', moves(`difference-${row.item.id}`), h('span', { class: 'delta' }, signed(row.difference)), h('span', {}, h('strong', { class: 'part-name' }, row.item.name), h('span', { class: 'quiet' }, `Was ${row.entry.expected}, you counted ${row.entry.counted}`)),
      button('Recount', () => go(route.indexOf(row.item)), { key: `recount-${row.item.id}`, 'aria-label': `Recount ${row.item.name}` })))),
    h('div', { class: 'actions' }, button('Save the count', apply, { kind: 'primary', key: 'apply', disabled: !entered }), button('Keep counting', () => go(route.length - 1), { key: 'resume' }), button('Throw away', discard, { key: 'discard' }))
  ];
}

export function countPage() {
  queueMicrotask(async () => {
    if (!loaded) {
      const saved = await window.TDSStorage.get(KEY);
      if (saved?.entries) { position = saved.position ?? 0; count = saved; }
      loaded = true;
    }
    paint();
    document.getElementById('counted')?.focus();
  });
  return h('div', { id: 'count', class: 'narrow-page' });
}
