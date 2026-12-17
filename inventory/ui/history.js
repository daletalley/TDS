/** Everything that changed the stock, grouped by day. */
import { button, h } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { refresh, store } from './session.js';
import { clock, dayName } from './format.js';
import { backLink, changeCells, emptyBin, nameTile } from './pieces.js';
import { moves } from './motion.js';

const PAGE = 60;
let limit = PAGE;

export function historyPage(itemId) {
  const item = stock.findItem(store.data, itemId);
  const entries = store.data.movements.filter(entry => !item || entry.itemId === itemId);
  const days = new Map();
  entries.slice(0, limit).forEach(entry => { const name = dayName(entry.at); days.set(name, [...(days.get(name) ?? []), entry]); });
  const row = entry => h('li', { class: `reason-${entry.reason} ${item ? '' : 'with-art'}`, ...moves(`log-${entry.id}`) }, !item && nameTile(entry.itemName, 'tiny'), changeCells(entry, !item && entry.itemName),
    h('span', { class: 'quiet' }, h('time', { datetime: entry.at }, clock(entry.at)), h('span', {}, `${entry.balance} left`)));
  return [
    backLink(item ? `#/part/${item.id}` : '#/parts', item ? item.name : 'All parts'), h('h1', {}, 'History'),
    entries.length ? [...days].map(([name, list]) => h('section', moves(`day-${name}`), h('h2', {}, name), h('ul', { class: 'log' }, list.map(row)))) : h('div', { class: 'empty' }, emptyBin(), h('h2', {}, 'Nothing has changed yet'), h('p', {}, 'Every part used, added or counted is listed here.'), h('a', { class: 'button', href: '#/parts', key: 'to-parts' }, 'Go to parts')),
    entries.length > limit && button('Show more', () => { limit += PAGE; refresh(); }, { key: 'more' })
  ].flat();
}
