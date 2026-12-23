/** One order as the document that gets printed. */
import { button, h } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { store } from './session.js';
import { longDate, money, unitFor, whole } from './format.js';
import { drawBarcode } from './drawing.js';
import { backLink } from './pieces.js';
import { shopForm } from './forms.js';

const EVENTS = [['Ordered', 'orderedAt'], ['Arrived', 'receivedAt'], ['Cancelled', 'cancelledAt']];

export function paperPage(order) {
  const { shop } = store.data;
  const party = (label, ...lines) => h('div', {}, h('h3', {}, label), lines.filter(Boolean).map(text => h('p', {}, text)));
  return [
    h('div', { class: 'part-top' }, backLink(order.status === 'ordered' ? '#/order/ordered' : '#/order/arrived', 'Back to orders'),
      h('div', { class: 'actions' }, button('Shop details', shopForm, { key: 'shop' }), button('Print', () => window.print(), { kind: 'primary', key: 'print' }))),
    h('article', { class: 'paper order-paper' },
      h('header', {}, h('div', {}, h('h1', {}, 'Purchase order'), h('p', { class: 'order-number' }, order.number)), h('div', { class: 'code-box' }, drawBarcode(order.number))),
      h('div', { class: 'parties' }, party('Supplier', order.supplier), party('Deliver to', shop.name || 'Add your shop details', shop.address, shop.phone),
        h('dl', {}, EVENTS.filter(([, field]) => order[field]).map(([label, field]) => h('div', {}, h('dt', {}, label === 'Cancelled' && order.receivedAt ? 'Rest cancelled' : label), h('dd', {}, longDate(order[field])))))),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Part'), h('th', { scope: 'col', class: 'end' }, 'Quantity'), h('th', { scope: 'col', class: 'end cost' }, 'Unit cost'), h('th', { scope: 'col', class: 'end' }, 'Amount'))),
        h('tbody', {}, order.lines.map(line => h('tr', {}, h('td', {}, h('strong', {}, line.name), line.sku && h('span', { class: 'sku' }, line.sku)), h('td', { class: 'end' }, `${whole(line.quantity)} ${unitFor(line.quantity, line.unit)}`), h('td', { class: 'end cost' }, money(line.cost)), h('td', { class: 'end' }, money(line.quantity * line.cost)))))),
      h('footer', {}, h('p', { class: 'signature' }, 'Authorized by'), h('dl', { class: 'total' }, h('dt', {}, 'Total'), h('dd', {}, money(stock.orderTotal(order))))))
  ];
}
