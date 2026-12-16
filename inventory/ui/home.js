/** The front page: find a part, see how many are left, and change the count by one. */
import { button, h, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { tapStock } from './changes.js';
import { refresh, store, view } from './session.js';
import { countOf } from './format.js';
import { levelBar, statusWord } from './pieces.js';
import { itemForm } from './forms.js';
import { importDialog, startOwn } from './files.js';
import { hasSample } from '../demo.js';

function partRow(item) {
  const coming = stock.onTheWay(store.data, item.id);
  return h('li', { class: 'part-row' },
    h('a', { class: 'part-link', href: `#/part/${item.id}`, key: `part-${item.id}` },
      h('span', { class: 'part-name' }, item.name),
      view.query.trim() && h('span', { class: 'quiet' }, [stock.partNumber(item), item.supplier].filter(Boolean).join(', ')),
      h('span', { class: 'part-level' }, levelBar(item), statusWord(item), coming > 0 && h('span', { class: 'quiet' }, `${coming} coming`))),
    h('div', { class: 'count-by-one' },
      h('button', { type: 'button', key: `less-${item.id}`, 'aria-label': `Use one: ${item.name}`, disabled: item.quantity === 0, onclick: () => tapStock(item.id, -1) }, '−'),
      h('strong', { class: `figure ${stock.itemStatus(item)}`, 'aria-label': `${countOf(item.quantity, item.unit)} left` }, item.quantity),
      h('button', { type: 'button', key: `more-${item.id}`, 'aria-label': `Add one: ${item.name}`, onclick: () => tapStock(item.id, 1) }, '+')));
}

function shelfList(items) {
  const group = (name, here) => here.length > 0 && h('section', { 'aria-label': name }, h('h2', {}, name), h('ul', {}, here.map(partRow)));
  return h('div', { class: 'shelf-lists' }, store.data.bays.map(bay => group(bay.name, items.filter(item => stock.bayOf(store.data, item) === bay))), group('No shelf yet', items.filter(item => !item.bin)));
}

export function homePage() {
  const { data: workspace } = store;
  const items = stock.itemsInWalkingOrder(workspace).filter(item => stock.matchesQuery(workspace, item, view.query));
  const needed = stock.toOrder(workspace).length;
  const search = event => { view.query = event.target.value; refresh(); };
  const openOnly = event => { if (event.key === 'Enter' && items.length === 1 && view.query.trim()) location.hash = `#/part/${items[0].id}`; };
  if (!workspace.items.length) {
    return [h('h1', { class: 'sr-only' }, 'Parts'), h('div', { class: 'empty' }, h('h2', {}, 'No parts yet'), h('p', {}, 'Add the first thing on your shelf, or bring in a list you already have.'),
      h('div', { class: 'actions' }, button('Add a part', () => itemForm(), { kind: 'primary', key: 'add' }), button('Load a list', importDialog, { key: 'import' })))];
  }
  return [
    h('h1', { class: 'sr-only' }, 'Parts'),
    hasSample(workspace) && h('p', { class: 'sample' }, 'These are sample parts. ', h('button', { type: 'button', class: 'text-button', key: 'start-own', onclick: startOwn }, 'Start with your own')),
    h('div', { class: 'home-top' },
      h('input', { type: 'search', key: 'search', class: 'big-search', 'aria-label': 'Find a part', placeholder: 'Find a part', autocomplete: 'off', value: view.query, oninput: search, onkeydown: openOnly }),
      button('Add a part', () => itemForm(null, { name: items.length ? '' : view.query.trim() }), { key: 'add' }),
      needed ? h('a', { class: 'button primary needs', href: '#/order', key: 'needs' }, `${plural(needed, 'part')} ${needed === 1 ? 'needs' : 'need'} ordering`) : h('p', { class: 'quiet' }, 'Nothing needs ordering.')),
    items.length ? shelfList(items) : h('div', { class: 'empty', role: 'status' }, h('h2', {}, `No parts match “${view.query.trim()}”`), button('Show all parts', () => { view.query = ''; refresh(); document.querySelector('[data-key=search]').focus(); }, { key: 'clear-search' }))
  ];
}
