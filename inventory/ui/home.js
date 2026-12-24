/** The front page: find a part, see how many are left, and change the count by one. */
import { button, h, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { tapStock } from './changes.js';
import { refresh, store, view } from './session.js';
import { countOf, whole } from './format.js';
import { emptyBin, partTile, statusWord, usable } from './pieces.js';
import { flies, lasts, moves, rolls } from './motion.js';
import { itemForm } from './forms.js';
import { importDialog, showSamples, startOwn } from './files.js';
import { hasSample } from '../demo.js';

function partRow(item) {
  const coming = stock.onTheWay(store.data, item.id);
  const status = stock.itemStatus(item);
  return h('li', { class: `part-row ${status}`, ...lasts(`part-${item.id}`) },
    h('a', { class: 'part-link', href: `#/part/${item.id}`, key: `part-${item.id}`, keep: `part-${item.id}` },
      partTile(item),
      h('span', { class: 'part-text' },
        h('span', { class: 'part-name', ...flies(`name-${item.id}`) }, item.name),
        view.query.trim() && h('span', { class: 'quiet', ...moves(`code-${item.id}`, 'fade') }, [stock.partNumber(item), item.supplier !== 'No supplier' && item.supplier].filter(Boolean).join(', ')),
        (status !== 'ok' || coming > 0) && h('span', { class: 'part-level' }, statusWord(item), coming > 0 && h('span', { class: 'coming', ...moves(`coming-${item.id}-${coming}`, 'fade') }, `${coming} coming`)))),
    h('div', { class: 'count-by-one', keep: `count-${item.id}` },
      h('button', { type: 'button', class: 'less', key: `less-${item.id}`, keep: `less-${item.id}`, 'aria-label': `Use one: ${item.name}`, ...usable(item.quantity > 0, () => tapStock(item.id, -1)) }, '−'),
      h('strong', { class: `figure ${status}`, style: { '--digits': String(whole(item.quantity).length) }, 'aria-label': `${countOf(item.quantity, item.unit)} left`, ...flies(`count-${item.id}`), ...rolls(`left-${item.id}`) }, whole(item.quantity)),
      h('button', { type: 'button', class: 'more', key: `more-${item.id}`, keep: `more-${item.id}`, 'aria-label': `Add one: ${item.name}`, onclick: () => tapStock(item.id, 1) }, '+')));
}

function shelfList(items) {
  const group = (name, here, code) => here.length > 0 && h('section', { class: 'shelf-group', 'aria-label': name, ...lasts(`shelf-${code}`) },
    h('header', {}, h('h2', {}, name), h('span', { class: 'shelf-size', ...moves(`size-${code}-${here.length}`, 'fade') }, plural(here.length, 'part'))),
    h('ul', { keep: `shelf-${code}` }, here.map(partRow)));
  // Sorted onto shelves in one pass, so a long list stays quick to redraw.
  const onBay = new Map();
  for (const item of items) { const code = item.bin.split('-')[0]; if (!onBay.has(code)) onBay.set(code, []); onBay.get(code).push(item); }
  return h('div', { class: 'shelf-lists', keep: 'shelves' }, store.data.bays.map(bay => group(bay.name, onBay.get(bay.code) ?? [], bay.code)), group('No shelf yet', onBay.get('') ?? [], ''));
}

const ARROW = '<path d="M5 12h14m-6-6 6 6-6 6"/>';
const CHECK = '<path d="m5 12.5 4.5 4.5L19 7.5"/>';
function glyph(paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

/** What needs ordering, as a little hand of the parts themselves. The whole card is the way to the order list. */
function needsCard(workspace) {
  const waiting = stock.toOrder(workspace);
  const needed = waiting.length;
  if (!needed) return h('p', { class: 'needs calm', ...lasts('needs-nothing', 'fade') }, h('span', { class: 'needs-mark' }, glyph(CHECK)), h('span', { class: 'needs-words' }, 'Nothing needs ordering.'));
  return h('a', { class: 'needs', href: '#/order', key: 'needs', ...lasts('needs', 'fade') },
    h('span', { class: 'needs-fan', 'aria-hidden': 'true', 'data-size': Math.min(needed, 3) }, waiting.slice(0, 3).map(({ item }) => partTile(item, 'small'))),
    h('span', { class: 'needs-text' }, h('span', { class: 'needs-count', ...rolls('needs') }, needed), ' ', h('span', { class: 'needs-words' }, `${needed === 1 ? 'part needs' : 'parts need'} ordering`)),
    h('span', { class: 'needs-go', 'aria-hidden': 'true' }, glyph(ARROW)));
}

/** What was searched for, written as a part's name. */
const asName = query => query.trim().replace(/\s+/g, ' ').replace(/^\p{Ll}/u, letter => letter.toUpperCase());

/** What a search found, for anyone who can't see the list change. Quiet when nothing is searched for. */
const searchSaid = count => {
  const query = view.query.trim();
  if (!query) return '';
  return `${plural(count, 'part')} ${count === 1 ? 'matches' : 'match'} “${query}”`;
};

export function homePage() {
  const { data: workspace } = store;
  const items = stock.itemsInWalkingOrder(workspace).filter(item => stock.matchesQuery(workspace, item, view.query));
  const search = event => { view.query = event.target.value; refresh(); };
  const openOnly = event => { if (event.key === 'Enter' && items.length === 1 && view.query.trim()) location.hash = `#/part/${items[0].id}`; };
  if (!workspace.items.length) {
    return [h('h1', { class: 'sr-only' }, 'Parts'), h('div', { class: 'empty' }, emptyBin(), h('h2', {}, 'No parts yet'), h('p', {}, 'Add the first thing on your shelf, or bring in a list you already have.'),
      h('div', { class: 'actions' }, button('Add a part', () => itemForm(), { kind: 'primary', key: 'add' }), button('Load a list', importDialog, { key: 'import' })),
      h('button', { type: 'button', class: 'text-button', key: 'show-samples', onclick: showSamples }, 'Or look around the sample shop'))];
  }
  return [
    h('h1', { class: 'sr-only' }, 'Parts'),
    hasSample(workspace) && h('p', { class: 'sample', ...moves('sample') }, h('span', { class: 'sample-tag' }, 'Sample shop'), h('span', { class: 'sample-dot', 'aria-hidden': 'true' }, '·'), h('button', { type: 'button', class: 'text-button', key: 'start-own', onclick: startOwn }, 'Start with your own')),
    h('div', { class: 'home', keep: 'home' },
      // What needs ordering leads, and stays in view beside the list on a wide screen.
      h('div', { class: 'home-rail', keep: 'home-rail' },
        needsCard(workspace),
        h('p', { class: 'bin-key', 'aria-hidden': 'true' }, h('span', { class: 'key-bin' }), 'Every bin fills to show how much is left on the shelf.')),
      h('div', { class: 'home-list', keep: 'home-list' },
        h('input', { type: 'search', key: 'search', keep: 'search', class: 'big-search', 'aria-label': 'Find a part', placeholder: 'Find a part', autocomplete: 'off', value: view.query, oninput: search, onkeydown: openOnly }),
        button('Add a part', () => itemForm(null, { name: items.length ? '' : asName(view.query) }), { key: 'add', keep: 'add', icon: 'plus' }),
        // Always here, so a screen reader hears each new search: only its words change.
        h('p', { class: 'sr-only', role: 'status', key: 'search-said', keep: 'search-said' }, searchSaid(items.length)),
        items.length ? shelfList(items) : h('div', { class: 'empty', ...moves('no-match') }, emptyBin(), h('h2', {}, `No parts match “${view.query.trim()}”`),
          h('div', { class: 'actions' }, button('Add it as a part', () => itemForm(null, { name: asName(view.query) }), { kind: 'primary', key: 'add-match' }), button('Show all parts', () => { view.query = ''; refresh(); document.querySelector('[data-key=search]').focus(); }, { key: 'clear-search' })))))
  ];
}
