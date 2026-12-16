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
import { draw, lasts, rolls } from './ui/motion.js';
import './ambient.js';

const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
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

// Where each screen sits: across the three tabs, then how far in. Screens slide the way that leads.
const SPOTS = { parts: [0, 0], part: [0, 1], count: [0, 1], history: [0, 2], labels: [0, 2], order: [1, 0], shelves: [2, 0], past: [2, 1] };
function spotOf({ name, detail }) {
  const [across, depth] = SPOTS[name];
  if (name !== 'order' || !detail) return [across, depth];
  return STAGES.includes(detail) ? [across + (STAGES.indexOf(detail) + 1) / 10, depth] : [across, depth + 1];
}
let drawn = {};
function change(route) {
  const address = [route.name, route.detail, route.from].join('/');
  const [across, depth] = spotOf(route);
  const last = drawn;
  drawn = { address, across, depth, data: store.data };
  return { screen: last.address !== address, direction: last.address ? Math.sign(depth - last.depth) || Math.sign(across - last.across) : 0, changed: last.data !== store.data };
}

function paint() {
  if (!store.data) return;
  const route = currentRoute();
  draw([nav, main], () => paintRoute(route), change(route));
}

function paintRoute({ name, detail, from }) {
  const waiting = toOrder(store.data).length;
  document.body.dataset.page = name;
  if (name !== 'past') leavePast();
  render(nav, PLACES.map(([key, label]) => {
    const here = name === key || (name === 'part' && key === 'parts');
    return h('a', { href: `#/${key}`, key: `nav-${key}`, keep: `nav-${key}`, 'aria-current': here && 'page' }, h('span', { class: 'nav-name' }, label),
      key === 'order' && waiting > 0 && h('span', { class: 'tally', ...lasts('nav-tally', 'pop'), ...rolls('nav-tally') }, waiting), here && h('i', { class: 'here', ...lasts('nav-here', 'slide') }));
  }));
  render(main, PAGES[name](detail, from));
  document.title = `${main.querySelector('h1')?.textContent || 'Count'} · TDS Inventory`;
}

const typing = target => target.closest('input:not([type=range]), select, textarea');

document.querySelector('#more').addEventListener('click', () => openMenu('More', tools()));
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

/** Coming back to the list puts it where it was left. */
let listTop = 0;
let previous = currentRoute();
window.addEventListener('scroll', () => { if (document.body.dataset.page === 'parts') listTop = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  // The bare address is the parts list too: going back to where the visit started must show it.
  if (location.hash && !location.hash.startsWith('#/')) return;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  clearOldMessage();
  const route = currentRoute();
  const back = previous.name === 'part' && route.name === 'parts';
  const from = previous.detail;
  previous = route;
  view.amount = '1';
  if (route.name !== 'part' && route.name !== 'parts') view.query = '';
  paint();
  window.scrollTo(0, back ? listTop : 0);
  // Focus that fell with the old screen goes to the new one: the row someone came back to, or the heading.
  if (document.activeElement !== document.body || route.name === 'count') return;
  const target = (back && main.querySelector(`[data-key="part-${CSS.escape(from ?? '')}"]`)) || main.querySelector('h1');
  if (target?.localName === 'h1') target.tabIndex = -1;
  target?.focus({ preventScroll: true });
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
