/** Shelf labels on a standard sheet of thirty (2 5/8 by 1 inch), with a Code 128 barcode of the part number. */
import { button, h, plural } from '../../app-kit/ui.js';
import * as stock from '../domain.js';
import { canEncode } from '../rules/barcode.js';
import { refresh, store } from './session.js';
import { drawBarcode } from './drawing.js';
import { backLink, emptyBin } from './pieces.js';
import { itemForm } from './forms.js';
import { moves } from './motion.js';

const PER_SHEET = 30;
const SHEET_WIDTH = 816; // 8.5 inches on screen
let used = 0;

/** The sheet is real size where it fits. On a smaller screen it shrinks to the width, so a whole sheet can be checked before printing. */
function fitSheets() {
  const main = document.querySelector('main');
  if (!main) return;
  const { paddingLeft, paddingRight } = getComputedStyle(main);
  const room = main.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
  document.documentElement.style.setProperty('--label-fit', String(Math.min(1, room / SHEET_WIDTH)));
}
window.addEventListener('resize', fitSheets, { passive: true });

const label = item => h('div', { class: 'bin-label', ...moves(`label-${item.id}`, 'fade') }, h('strong', {}, item.name), canEncode(item.sku) ? drawBarcode(item.sku) : h('span', {}), h('span', {}, stock.partNumber(item)), h('span', {}, item.bin));

export function labelsPage(itemId) {
  queueMicrotask(fitSheets);
  const one = stock.findItem(store.data, itemId);
  const items = one ? [one] : stock.itemsInWalkingOrder(store.data);
  const cells = [...Array(used).fill(null), ...items];
  const sheets = Array.from({ length: Math.ceil(cells.length / PER_SHEET) }, (_, index) => cells.slice(index * PER_SHEET, (index + 1) * PER_SHEET));
  if (!items.length) return [backLink('#/parts', 'All parts'), h('div', { class: 'empty' }, emptyBin(), h('h1', {}, 'No labels to print'), h('p', {}, 'Add a part, and its label is ready here.'), button('Add a part', () => itemForm(), { kind: 'primary', key: 'add' }))];
  return [
    h('div', { class: 'part-top' }, backLink(one ? `#/part/${one.id}` : '#/parts', one ? one.name : 'All parts'), button('Print', () => window.print(), { kind: 'primary', key: 'print', disabled: !items.length })),
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, one ? 'Shelf label' : 'Shelf labels'), h('p', { class: 'page-sub' }, `${plural(items.length, 'label')}. Fits sheets of 30 address labels, 2⅝ × 1 inch. Print at 100% size.`)),
      h('label', { class: 'inline' }, h('span', {}, 'Skip labels already used on this sheet'), h('select', { key: 'used', onchange: event => { used = Number(event.target.value); refresh(); } }, Array.from({ length: PER_SHEET }, (_, index) => h('option', { value: index, selected: index === used }, index))))),
    h('div', { class: 'label-sheets' }, sheets.map((sheet, index) => h('div', { class: 'paper label-paper', ...moves(`sheet-${index}`) }, sheet.map(item => (item ? label(item) : h('div', { class: 'bin-label blank' }))))))
  ];
}
