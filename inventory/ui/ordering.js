/** What to order, what has been ordered, and what arrived. */
import { button, h, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { change } from './changes.js';
import { notify, refresh, store, view } from './session.js';
import { countOf, shortDate, unitFor, whole } from './format.js';
import { emptyBin, nameTile, partTile, readWhole, stepper } from './pieces.js';
import { lasts, moves, rolls } from './motion.js';
import { partNumber } from '../rules/items.js';
import { itemForm } from './forms.js';
import { openMenu } from './menu.js';

const SHOWN = 12;
let showAll = false;

const suppliersOf = entries => [...new Set(entries.map(({ item }) => item.supplier))];

/** The list as it stands, with any amounts changed by hand. */
const currentList = () => stock.toOrder(store.data).map(entry => ({ ...entry, text: view.amounts.get(entry.item.id) ?? String(entry.quantity) }));

async function placeOrder(entries) {
  const quantities = Object.fromEntries(entries.map(({ item, text }) => [item.id, readWhole(text)]));
  const count = Object.values(quantities).filter(Boolean).length;
  const onSaved = () => view.forgetAmounts(entries.map(({ item }) => item.id));
  if (await change(workspace => stock.orderParts(workspace, quantities), `${plural(count, 'part')} marked as ordered.`, { onSaved })) location.hash = '#/order/ordered';
}

/** A supplier's order as plain text, ready to paste into a text or an email. */
async function copyOrder(supplier, entries) {
  const lines = entries.map(({ item, text }) => ({ item, amount: readWhole(text) })).filter(({ amount }) => amount > 0).map(({ item, amount }) => `${amount} × ${item.name}${partNumber(item) ? ` (${partNumber(item)})` : ''}`);
  if (!lines.length) { notify('Nothing to order from this supplier yet.'); return; }
  const words = `Order for ${supplier}:\n${lines.join('\n')}`;
  try { await navigator.clipboard.writeText(words); notify(`Copied ${plural(lines.length, 'line')}. Paste it into a text or email to ${supplier}.`); }
  catch { notify('Your browser didn’t allow copying. Use Print instead.'); }
}

const NO_SUPPLIER = 'No supplier';

/** Opens the part's details at the supplier box. With several parts, asks which one first. */
function chooseSupplier(entries) {
  const edit = item => itemForm(item, { focus: 'supplier' });
  if (entries.length === 1) edit(entries[0].item);
  else openMenu('Choose a supplier for', entries.map(({ item }) => [item.name, () => edit(item)]));
}

function toOrderStage() {
  const list = currentList();
  if (!list.length) return h('div', { class: 'empty', ...moves('nothing-to-order') }, emptyBin(), h('h2', {}, 'Nothing to order'), h('p', {}, 'Parts show up here when they run low.'), h('a', { class: 'button', href: '#/parts', key: 'to-parts' }, 'Go to parts'));
  const suppliers = suppliersOf(list);
  const ready = entries => entries.every(({ text }) => readWhole(text) !== null) && entries.some(({ text }) => readWhole(text) > 0);
  const count = list.filter(({ text }) => readWhole(text) !== 0).length;
  const row = ({ item, text }) => h('li', { class: `order-row ${text === '0' ? 'skipped' : ''}`, ...lasts(`line-${item.id}`) },
    partTile(item, 'small'),
    h('div', { class: 'line-words' }, h('span', { class: 'part-name' }, item.name), h('span', { class: 'quiet', ...moves(`${item.id}-${text === '0' ? 'skipped' : item.quantity}`, 'fade') }, text === '0' ? 'Not ordering' : `${countOf(item.quantity, item.unit)} left`)),
    h('div', { class: 'order-amount' }, h('span', { class: 'order-word', 'aria-hidden': 'true' }, 'Order'), stepper({ value: text, label: `Order ${item.name}`, key: `order-${item.id}`, onset: value => { view.setAmount(item.id, value); refresh(); } })));
  return [
    h('p', { class: 'quiet', ...moves('advice', 'fade') }, 'Adjust amounts, copy each supplier’s list, then mark it ordered.'),
    suppliers.map(supplier => {
      const entries = list.filter(({ item }) => item.supplier === supplier);
      // Parts with no supplier have nobody to send a list to, so the card asks for one instead.
      if (supplier === NO_SUPPLIER) {
        return h('section', { class: 'card no-supplier', 'aria-label': supplier, ...lasts(`card-${supplier}`) },
          h('header', {}, h('h2', {}, supplier), h('p', { class: 'quiet' }, 'Pick a supplier first, then you can copy the list.'),
            h('div', { class: 'card-actions' }, button('Choose a supplier', () => chooseSupplier(entries), { key: 'choose-supplier', keep: 'choose-supplier' }))),
          h('ul', { keep: `list-${supplier}` }, entries.map(row)));
      }
      return h('section', { class: 'card', 'aria-label': supplier, ...lasts(`card-${supplier}`) },
        h('header', {}, h('h2', {}, supplier),
          h('div', { class: 'card-actions' }, button('Copy list', () => copyOrder(supplier, entries), { key: `copy-${supplier}`, keep: `copy-${supplier}`, 'aria-label': `Copy the order for ${supplier}` }), suppliers.length > 1 && button('Mark ordered', () => placeOrder(entries), { key: `place-${supplier}`, keep: `place-${supplier}`, 'aria-label': `Mark ordered: ${supplier}`, disabled: !ready(entries) }))),
        h('ul', { keep: `list-${supplier}` }, entries.map(row)));
    }),
    h('div', { class: 'main-action', ...lasts('main-action', 'fade') }, button(count > 1 ? ['Mark all ', h('span', rolls('to-order'), count), ' parts as ordered'] : count ? 'Mark 1 part as ordered' : 'Nothing chosen', () => placeOrder(list), { kind: 'primary', key: 'place-all', keep: 'place-all', disabled: !ready(list) }))
  ].flat();
}

async function arrive(order) {
  const lines = order.lines.filter(line => stock.lineRemaining(line) > 0);
  const arrived = Object.fromEntries(lines.map(line => [line.itemId, readWhole(arrivingText(line)) ?? NaN]));
  const missing = lines.reduce((sum, line) => sum + stock.lineRemaining(line) - arrived[line.itemId], 0);
  try {
    if (await change(workspace => stock.receiveOrder(workspace, order.id, arrived), missing ? `Added to stock. ${missing} still to come from ${order.supplier}.` : `Order from ${order.supplier} added to stock.`, { label: `added the delivery from ${order.supplier}`, onSaved: () => { view.arriving = null; } }) && !missing) location.hash = '#/order/arrived';
    else refresh();
  } catch (error) { notify(error.message); }
}

const arrivingText = line => view.arriving.amounts.get(line.itemId) ?? String(stock.lineRemaining(line));

function orderedCard(order) {
  const open = view.arriving?.id === order.id;
  const { came } = stock.cameIn(order);
  const cancel = () => change(workspace => stock.cancelOrder(workspace, order.id), came ? `Not waiting for the rest from ${order.supplier}. What came stays in stock.` : `Order from ${order.supplier} cancelled.`, { label: `cancelled ${came ? 'the rest' : 'the order'} from ${order.supplier}` });
  const row = line => {
    const remaining = stock.lineRemaining(line);
    if (!remaining) return h('li', { class: 'order-row done', ...lasts(`line-${line.itemId}`) }, nameTile(line.name, 'small'), h('span', { class: 'part-name' }, line.name), h('span', { class: 'quiet', ...moves(`all-${order.id}-${line.itemId}`, 'fade') }, `All ${whole(line.quantity)} arrived`));
    return h('li', { class: 'order-row', ...lasts(`line-${line.itemId}`) }, nameTile(line.name, 'small'), h('div', { class: 'line-words' }, h('span', { class: 'part-name' }, line.name), line.received > 0 && h('span', { class: 'quiet', ...moves(`came-${order.id}-${line.itemId}-${line.received}`, 'fade') }, `${whole(line.received)} of ${whole(line.quantity)} arrived`)),
      open ? h('div', { class: 'order-amount', ...lasts(`arriving-${line.itemId}`, 'fade') }, h('span', { class: 'order-word', 'aria-hidden': 'true' }, 'Arrived'), stepper({ value: arrivingText(line), label: `${line.name} arrived`, key: `arrived-${line.itemId}`, onset: value => { view.arriving.amounts.set(line.itemId, value); refresh(); } }))
        : h('span', { class: 'amount', ...moves(`due-${order.id}-${line.itemId}`, 'pop') }, h('strong', rolls(`due-${order.id}-${line.itemId}`), remaining), ` ${unitFor(remaining, line.unit)}`));
  };
  return h('section', { class: 'card', ...lasts(`order-${order.id}`), 'aria-label': `Order from ${order.supplier}` },
    h('header', {}, h('div', {}, h('h2', {}, order.supplier), h('span', { class: 'quiet' }, `Ordered ${shortDate(order.orderedAt)}`))),
    open && h('p', moves(`ask-${order.id}`, 'drop'), 'How many came? Change any that are short.'),
    h('ul', { keep: `lines-${order.id}` }, order.lines.map(row)),
    h('footer', moves(`foot-${order.id}-${open}`, 'fade'), open
      ? [button('Not now', () => { view.arriving = null; refresh(); }, { key: `arrive-${order.id}` })]
      : [button('Print', () => { location.hash = `#/order/${order.id}`; }, { key: `print-${order.id}`, 'aria-label': `Print the order from ${order.supplier}` }), button(came ? 'Cancel the rest' : 'Cancel order', cancel, { kind: 'danger', key: `cancel-${order.id}`, 'aria-label': `${came ? 'Cancel the rest' : 'Cancel the order'} from ${order.supplier}` }), button('This came in', () => { view.arriving = { id: order.id, amounts: new Map() }; refresh(); }, { kind: 'wide-button', key: `arrive-${order.id}` })]));
}

function orderedStage(orders) {
  const open = orders.find(order => order.id === view.arriving?.id);
  // Like “Mark all as ordered”, the one thing to do stays in reach at the bottom while the list scrolls.
  return orders.length ? [...orders.map(orderedCard), open && h('div', { class: 'main-action', ...lasts('main-action', 'fade') }, button('Add to stock', () => arrive(open), { kind: 'primary', key: 'add-to-stock', keep: 'add-to-stock', 'aria-label': `Add to stock: what came from ${open.supplier}` }))] : h('div', { class: 'empty', ...moves('nothing-ordered') }, emptyBin(), h('h2', {}, 'Nothing on the way'), h('p', {}, 'Orders wait here until they arrive.'));
}

/** “Dec 7, 3 parts”, or how much came when it was not everything. */
function arrivedText(order) {
  const { came, of } = stock.cameIn(order);
  if (!came) return `Cancelled ${shortDate(order.cancelledAt)}`;
  const when = order.receivedAt ? `${shortDate(order.receivedAt)}, ` : '';
  return came < of ? `${when}${came} of ${of} came` : `${when}${plural(order.lines.length, 'part')}`;
}

function arrivedStage(orders) {
  if (!orders.length) return h('div', { class: 'empty' }, emptyBin(), h('h2', {}, 'Nothing has arrived yet'));
  const row = order => h('li', moves(`order-${order.id}`), h('a', { href: `#/order/${order.id}`, key: `order-${order.id}` }, h('strong', { class: 'part-name' }, order.supplier),
    h('span', { class: 'quiet' }, arrivedText(order))));
  return [h('ul', { class: 'arrived-list' }, orders.slice(0, showAll ? undefined : SHOWN).map(row)),
    !showAll && orders.length > SHOWN && button('Show older', () => { showAll = true; refresh(); }, { key: 'older' })];
}

export function orderingPage(stage = 'list') {
  const { orders } = store.data;
  const ordered = orders.filter(order => order.status === 'ordered');
  const waiting = new Set(ordered.flatMap(order => order.lines.filter(line => stock.lineRemaining(line) > 0).map(line => line.itemId))).size;
  const tab = (name, href, label, count) => h('a', { href, key: `stage-${name}`, keep: `stage-${name}`, 'aria-current': stage === name && 'page' }, label, count > 0 && h('span', { class: `tally ${name === 'list' ? 'warn' : ''}`.trim(), ...lasts(`tally-${name}`, 'pop'), ...rolls(`tally-${name}`) }, count));
  return [h('div', { class: 'ordering', keep: `ordering-${stage}` }, h('h1', { class: 'sr-only' }, { list: 'To order', ordered: 'Ordered', arrived: 'Arrived' }[stage]),
    h('nav', { class: 'stages', 'aria-label': 'Order stages', ...lasts('stages', 'stay') }, h('i', { class: `stage-here ${stage}`, ...lasts('stage-here', 'slide') }), tab('list', '#/order', 'To order', stock.toOrder(store.data).length), tab('ordered', '#/order/ordered', 'Ordered', waiting), tab('arrived', '#/order/arrived', 'Arrived')),
    stage === 'ordered' ? orderedStage(ordered) : stage === 'arrived' ? arrivedStage(stock.arrivals(store.data)) : toOrderStage())];
}
