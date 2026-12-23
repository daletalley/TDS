/** The shelves as they stand, and as they stood on any of the last 90 days. */
import { button, h, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { DAY } from '../rules/values.js';
import { currentTimeline, store } from './session.js';
import { countOf, longDate, whole } from './format.js';
import { backLink, emptyBin, statusWord } from './pieces.js';
import { bayForm } from './forms.js';
import { fills, flies, moves } from './motion.js';
import { isPlaying, playHistory, stopReplay } from './replay.js';
import { partArt } from './art.js';

let day = 0;
const find = id => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const dateOf = past => longDate(Date.now() + past * DAY);

/** Keeps “5W-30” on one line of a narrow spot. */
const wholeWords = text => text.split(' ').flatMap(word => [word.length < 9 ? h('span', { class: 'word-whole' }, word) : word, ' ']);

/** Fill every spot for the day shown. The spots stay in place, so the levels can move. */
function fillSpots() {
  for (const item of currentTimeline().itemsOn(day)) {
    const node = document.querySelector(`[data-part="${CSS.escape(item.id)}"]`);
    const here = item.quantity !== null;
    const status = here ? stock.itemStatus(item) : 'absent';
    const full = here ? stock.fullness(item) : 0;
    node.className = `spot ${status} ${full === null ? 'unmeasured' : ''}`;
    node.style.setProperty('--fill', full ?? 1);
    const words = here ? [`${countOf(item.quantity, item.unit)} left`, status !== 'ok' && stock.STATUS[status]] : ['not added yet'];
    node.setAttribute('aria-label', [item.name, ...words, day < 0 && `on ${dateOf(day)}`].filter(Boolean).join(', '));
    node.querySelector('.spot-count').replaceChildren(...(here ? [h('strong', {}, whole(item.quantity)), statusWord(item)].filter(Boolean) : [h('span', { class: 'quiet' }, 'Not added yet')]));
  }
}

function showDay(next) {
  day = Math.max(currentTimeline().first, Math.min(0, next));
  fillSpots();
  find('past-date').textContent = day === 0 ? `Today, ${dateOf(0)}` : dateOf(day);
  find('past-detail').textContent = day === 0 ? 'Drag back to see an earlier day.' : `${plural(-day, 'day')} ago. This is not what you have now.`;
  find('past-day').step = 1;
  find('past-day').value = day;
  find('past-day').setAttribute('aria-valuetext', find('past-date').textContent);
  find('past').classList.toggle('earlier', day < 0);
  document.querySelector('[data-key=play] span')?.replaceChildren(isPlaying() ? 'Stop' : 'Play');
}

/** Between whole days while playing. */
function glide(moment) {
  find('past-day').step = 'any';
  find('past-day').value = moment;
}

export function leavePast() {
  if (isPlaying()) stopReplay();
  day = 0;
}

function racks({ editable }) {
  const { data: workspace } = store;
  const held = stock.itemsByBin(workspace);
  const loose = stock.unshelved(workspace);
  const spot = item => (item
    ? h('a', { class: 'spot', href: `#/part/${item.id}${editable ? '' : '/past'}`, 'data-part': item.id, key: `spot-${item.id}`, ...moves(`spot-${item.id}`), ...fills(`spot-${item.id}`) }, h('span', { class: 'well' }, h('span', { class: 'fill' }), partArt(item.name)), h('span', { class: 'spot-name', ...flies(`name-${item.id}`) }, wholeWords(item.name)), h('span', { class: 'spot-count' }))
    : h('span', { class: 'spot free' }));
  return [
    h('div', { class: 'racks' }, workspace.bays.map(bay => h('section', { class: 'rack', 'aria-label': bay.name, ...moves(`rack-${bay.code}`) },
      h('header', {}, h('h2', moves(`rack-name-${bay.name}`, 'fade'), bay.name), editable && h('button', { type: 'button', class: 'text-button', key: `shelf-${bay.code}`, 'aria-label': `Edit ${bay.name}`, onclick: () => bayForm(bay) }, 'Edit')),
      h('div', { class: 'frame', style: { '--slots': bay.slots } }, stock.binsIn(bay).map(({ code }) => spot(held.get(code))))))),
    loose.length > 0 && h('section', { class: 'rack', 'aria-label': 'No shelf yet', ...moves('rack-none') }, h('header', {}, h('h2', {}, 'No shelf yet')), h('div', { class: 'loose' }, loose.map(spot)))
  ];
}

export function shelvesPage() {
  const { bays, items } = store.data;
  const add = kind => button('Add a shelf', () => bayForm(), { kind, key: 'add-shelf' });
  if (!bays.length && !items.length) return [h('h1', {}, 'Shelves'), h('div', { class: 'empty' }, emptyBin(), h('h2', {}, 'No shelves yet'), h('p', {}, 'Name one for each place you keep parts.'), add('primary'))];
  queueMicrotask(() => { if (document.body.dataset.page === 'shelves') fillSpots(); });
  return [h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Shelves'), h('p', { class: 'page-sub' }, 'Where each part lives in the shop.')), add()), ...racks({ editable: true })];
}

export function pastPage() {
  const { first } = currentTimeline();
  if (first > -2) return [backLink('#/parts', 'All parts'), h('div', { class: 'empty' }, emptyBin(), h('h1', {}, 'Nothing to look back on yet'), h('p', {}, 'Come back after a few days of use.'))];
  const toggle = () => (isPlaying() ? stopReplay() : playHistory(first, showDay, glide));
  queueMicrotask(() => { if (find('past')) showDay(day); });
  return [
    backLink('#/shelves', 'Back to today'), h('h1', {}, `The last ${-first} days`),
    h('section', { class: 'past', id: 'past', 'aria-label': 'Day shown' },
      h('div', {}, h('strong', { id: 'past-date' }), h('span', { id: 'past-detail' })),
      h('input', { type: 'range', id: 'past-day', min: first, max: 0, step: 1, 'aria-label': 'Day shown', oninput: event => showDay(Number(event.target.value)) }),
      !calm.matches && button('Play', toggle, { key: 'play' })),
    ...racks({ editable: false })
  ];
}
