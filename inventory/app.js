/** Starts the app, picks the screen for the address, and handles the keys that work everywhere. */
import { h, render } from '../app-kit/ui.js';
import { toOrder } from './domain.js';
import { clearOldMessage, onRefresh, store, view } from './ui/session.js';
import { undo } from './ui/changes.js';
import { homePage } from './ui/home.js';
import { partPage } from './ui/part.js';
import { orderingPage } from './ui/ordering.js';
import { paperPage } from './ui/paper.js';
import { leavePast, pastPage, shelvesPage } from './ui/shelves.js';
import { historyPage } from './ui/history.js';
import { countPage } from './ui/count.js';
import { labelsPage } from './ui/labels.js';
import { openMenu } from './ui/menu.js';
import { tools } from './ui/tools.js';
import { openPalette } from './ui/palette.js';

const main = document.querySelector('#main');
const STAGES = ['ordered', 'arrived'];
const PAGES = { parts: homePage, part: partPage, order: orderPage, shelves: shelvesPage, past: pastPage, history: historyPage, count: countPage, labels: labelsPage };
const PLACES = [['parts', 'Parts'], ['order', 'Orders'], ['shelves', 'Shelves']];
// Addresses used by earlier versions.
const RENAMED = { items: 'parts', overview: 'parts', orders: 'order', stockroom: 'shelves', activity: 'history' };

function orderPage(detail) {
  const order = store.data.orders.find(entry => entry.id === detail && entry.status !== 'draft');
  return order ? paperPage(order) : orderingPage(STAGES.includes(detail) ? detail : 'list');
}

function currentRoute() {
  const [name, detail, from] = location.hash.replace('#/', '').split('/');
  const known = RENAMED[name] ?? name;
  return Object.hasOwn(PAGES, known) ? { name: known, detail, from } : { name: 'parts' };
}

function paint() {
  if (!store.data) return;
  const { name, detail, from } = currentRoute();
  const waiting = toOrder(store.data).length;
  document.body.dataset.page = name;
  if (name !== 'past') leavePast();
  render(document.querySelector('#nav'), PLACES.map(([key, label]) => h('a', { href: `#/${key}`, key: `nav-${key}`, 'aria-current': (name === key || (name === 'part' && key === 'parts')) && 'page' }, label, key === 'order' && waiting > 0 && h('span', { class: 'tally' }, waiting))));
  render(main, PAGES[name](detail, from));
  document.title = `${main.querySelector('h1')?.textContent || 'Count'} · TDS Inventory`;
}

const typing = target => target.closest('input:not([type=range]), select, textarea');

document.querySelector('#more').addEventListener('click', () => openMenu('More', tools()));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

/** Coming back to the list puts it where it was left. */
let listTop = 0;
let previous = currentRoute().name;
window.addEventListener('scroll', () => { if (document.body.dataset.page === 'parts') listTop = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#/')) return;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  clearOldMessage();
  const top = previous === 'part' && currentRoute().name === 'parts' ? listTop : 0;
  previous = currentRoute().name;
  view.amount = '1';
  if (previous !== 'part' && previous !== 'parts') view.query = '';
  paint();
  window.scrollTo(0, top);
});
document.addEventListener('keydown', event => {
  const command = event.metaKey || event.ctrlKey;
  if (command && event.key.toLowerCase() === 'k') { event.preventDefault(); openPalette(); }
  else if (command && !event.shiftKey && event.key.toLowerCase() === 'z' && !typing(event.target)) { event.preventDefault(); undo(); }
  else if (event.key === '/' && !command && !typing(event.target) && !event.target.closest('dialog')) {
    const search = main.querySelector('[data-key=search]');
    event.preventDefault();
    if (search) search.focus(); else openPalette();
  }
});

// A number is nearly always replaced, not added to, so tapping its box selects it and typing starts over.
for (const name of ['focusin', 'click']) document.addEventListener(name, event => { if (event.target.matches?.('input[inputmode=numeric], input[inputmode=decimal]')) event.target.select(); });

onRefresh(paint);
store.subscribe(paint);
store.load();
