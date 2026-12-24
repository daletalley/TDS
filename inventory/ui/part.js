/** One part: how many, used some, got more, when it runs out, and what happened before. */
import { button, h } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { change, moveStock } from './changes.js';
import { currentTimeline, notify, refresh, store, view } from './session.js';
import { dateOn, longDate, shortDate, unitFor, whole } from './format.js';
import { backLink, changeCells, emptyBin, partTile, readWhole, statusWord, stepper } from './pieces.js';
import { amountForm, itemForm, minimumForm, moveForm } from './forms.js';
import { openMenu } from './menu.js';
import { flies, lasts, moves, rolls } from './motion.js';

const RECENT = 6;

/** The part's own menu: three dots and its name, set apart from the bar's “More”, which is for the whole shop. */
function optionsButton(item) {
  const dots = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  dots.setAttribute('viewBox', '0 0 24 24');
  dots.setAttribute('class', 'icon dots');
  dots.setAttribute('aria-hidden', 'true');
  dots.innerHTML = '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>';
  const control = button('Part options', () => moreMenu(item), { kind: 'part-options', key: 'part-more', keep: 'part-more', 'aria-haspopup': 'dialog' });
  control.prepend(dots);
  return control;
}

function outlook(item) {
  const { days } = currentTimeline().parts.get(item.id);
  const coming = stock.onTheWay(store.data, item.id);
  const supply = coming ? `${coming} more on the way.` : stock.itemStatus(item) === 'ok' ? '' : 'Time to order more.';
  const pace = item.quantity === 0 ? '' : days === null ? 'Not enough use yet to say when it runs out.' : days > 180 ? 'Enough for more than six months.' : `At this rate, it runs out around ${dateOn(days)}.`;
  return [pace, supply].filter(Boolean).join(' ');
}

const adjust = (item, reason) => moveStock(item, reason, readWhole(view.amount), { onSaved: () => { view.amount = '1'; refresh(); } }).catch(error => notify(error.message));

function moreMenu(item) {
  const fix = () => amountForm({
    title: 'Fix the count', label: 'How many are there now?', value: item.quantity, unchanged: item.quantity, submit: 'Save count',
    save: (amount, options) => change(workspace => stock.recordMovement(workspace, { itemId: item.id, delta: amount - stock.findItem(workspace, item.id).quantity, reason: 'counted' }), `Count fixed. ${item.name}: ${whole(amount)}, was ${whole(item.quantity)}.`, { ...options, itemId: item.id, label: `fixed the count of ${item.name}` })
  });
  const lose = () => amountForm({
    title: 'Lost or broken', label: 'How many?', value: 1, unchanged: 0, submit: 'Take off the shelf',
    save: (amount, options) => moveStock(item, 'damaged', amount, options)
  });
  openMenu(item.name, [
    ['Edit this part', () => itemForm(item)],
    ['Fix the count', fix],
    item.quantity > 0 && ['Lost or broken', lose],
    !stock.toOrder(store.data).some(entry => entry.item.id === item.id) && ['Add to the order list', () => change(workspace => stock.draftOrders(workspace, [item], { more: true }), `${item.name} is on the order list.`)],
    ['Move to another spot', () => moveForm(item)],
    ['Print a label', () => { location.hash = `#/labels/${item.id}`; }]
  ]);
}

function history(item) {
  const entries = store.data.movements.filter(entry => entry.itemId === item.id);
  return h('section', { class: 'part-history', ...lasts('part-history') }, h('h2', {}, 'History'),
    !entries.length && h('p', { class: 'quiet' }, 'Nothing has changed yet.'),
    h('ul', { class: 'log', keep: 'part-log' }, entries.slice(0, RECENT).map(entry => h('li', { class: `reason-${entry.reason}`, ...lasts(`log-${entry.id}`, 'drop') }, changeCells(entry), h('time', { class: 'quiet', datetime: entry.at }, shortDate(entry.at))))),
    entries.length > RECENT && h('a', { class: 'link', href: `#/history/${item.id}`, key: 'all-history' }, 'See all history'));
}

export function partPage(itemId, from) {
  const item = stock.findItem(store.data, itemId);
  if (!item) return [backLink('#/parts', 'All parts'), h('div', { class: 'empty' }, emptyBin(), h('h1', {}, 'That part is no longer here'))];
  const amount = readWhole(view.amount);
  const pace = outlook(item);
  const least = item.minimum ? `Order more when down to ${whole(item.minimum)}` : 'Tell me when I’m down to…';
  const problem = amount === null ? (/^\d{8,}$/.test(view.amount.trim()) ? 'Enter a number up to 9,999,999.' : 'Enter a whole number.') : amount === 0 ? 'Enter 1 or more.' : amount > item.quantity && item.quantity > 0 ? `Only ${whole(item.quantity)} left to use.` : '';
  const kind = [item.category !== 'General' && item.category, item.supplier !== 'No supplier' && item.supplier].filter(Boolean).join(' · ');
  return [h('div', { class: 'part-page', keep: `page-${item.id}` },
    h('div', { class: 'part-top' }, from === 'past' ? backLink('#/past', 'Back to the last 90 days') : backLink('#/parts', 'All parts'), optionsButton(item)),
    from === 'past' && h('p', { class: 'notice calm' }, `This is what you have today, ${longDate(Date.now())}.`),
    h('section', { class: 'part-hero', 'aria-label': 'Stock', ...lasts('part-hero', 'stay') },
      h('div', { class: 'hero-top' },
        partTile(item, 'large'),
        h('div', { class: 'hero-words' },
          kind && h('p', { class: 'part-kind' }, kind),
          h('h1', { ...flies(`name-${item.id}`), ...moves(`title-${item.name}`, 'fade') }, item.name),
          h('p', { class: `big-count ${stock.itemStatus(item)}` }, h('strong', { class: item.quantity >= 10000 ? 'long' : null, ...flies(`count-${item.id}`), ...rolls(`left-${item.id}`) }, whole(item.quantity)), h('span', {}, `${unitFor(item.quantity, item.unit)} left`.trim()), statusWord(item)))),
      h('div', { class: 'outlook', ...lasts('outlook') }, h('p', moves(`pace-${pace}`, 'fade'), pace), h('button', { type: 'button', class: 'text-button', key: 'minimum', keep: 'minimum', onclick: () => minimumForm(item) }, h('span', moves(least, 'fade'), least))),
      h('form', { class: 'adjust', ...lasts('adjust'), novalidate: true, onsubmit: event => { event.preventDefault(); if (amount && amount <= item.quantity) adjust(item, 'used'); } },
        stepper({ value: view.amount, label: 'How many', key: 'amount', least: 1, onset: text => { view.amount = text; refresh(); } }),
        h('button', { type: 'submit', class: 'button primary', key: 'used', keep: 'used', disabled: !amount || amount > item.quantity }, amount ? `Used ${whole(amount)}` : 'Used'),
        button(amount ? `Got ${whole(amount)} more` : 'Got more', () => adjust(item, 'received'), { key: 'got-more', keep: 'got-more', disabled: !amount }),
        h('p', { class: 'problem', keep: 'problem', role: 'status' }, problem && h('span', moves(problem, 'drop'), problem)))),
    history(item))];
}
