import { ValidationError, cents, clean, newId, timestamp } from './values.js';
import { bayOf, claimBin } from './layout.js';

export { ValidationError };
export const REASONS = { received: 'Got more', used: 'Used', counted: 'Counted', damaged: 'Lost or broken', opening: 'Starting count' };
const MOST = 9999999;
export const STATUS = { out: 'Out', low: 'Low', ok: 'In stock' };

export const emptyWorkspace = () => ({ version: 2, bays: [], items: [], orders: [], movements: [], nextOrder: 1001, shop: { name: '', address: '', phone: '' } });
export const findItem = (workspace, itemId) => workspace.items.find(item => item.id === itemId);
export const itemStatus = item => (item.quantity === 0 ? 'out' : item.quantity <= item.minimum ? 'low' : 'ok');
/** How full a spot looks, from 0 to 1, or null without a minimum to compare with. Ordering fills it to twice the minimum, so low is always half or less. */
export const fullness = item => (item.minimum ? Math.min(1, item.quantity / (item.minimum * 2)) : null);
/** The part number, unless the app made it up. */
export const partNumber = item => (item.autoSku ? '' : item.sku);

export function recordMovement(workspace, { itemId, delta, reason, note = '', at = timestamp() }) {
  const item = workspace.items.find(entry => entry.id === itemId);
  if (!item) throw new ValidationError({ item: 'That part no longer exists.' });
  if (!Number.isInteger(delta) || delta === 0) throw new ValidationError({ quantity: 'Enter a whole number other than zero.' });
  const balance = item.quantity + delta;
  if (balance < 0) throw new ValidationError({ quantity: item.quantity ? `Only ${item.quantity} left.` : 'There are none left.' });
  if (balance > MOST) throw new ValidationError({ quantity: `That would be more than ${MOST.toLocaleString('en-US')}.` });
  return {
    ...workspace,
    items: workspace.items.map(entry => (entry.id === itemId ? { ...entry, quantity: balance, updatedAt: at } : entry)),
    movements: [{ id: newId(), itemId, itemName: item.name, delta, balance, reason, note: clean(note, 160), at }, ...workspace.movements]
  };
}

export function validateItem(workspace, input, itemId) {
  const item = {
    name: clean(input.name), sku: clean(input.sku, 40).toUpperCase(), category: clean(input.category, 40) || 'General',
    supplier: clean(input.supplier, 60) || 'No supplier', unit: clean(input.unit, 20) || 'each'
  };
  const errors = {};
  const number = (name, whole) => {
    const text = String(input[name] ?? '').replace(/[$,\s]/g, '');
    const value = text === '' ? 0 : Number(text);
    if (!Number.isFinite(value) || value < 0 || (whole && !Number.isInteger(value))) errors[name] = whole ? 'Enter a whole number, zero or more.' : 'Enter an amount, zero or more.';
    else if (value > 9999999) errors[name] = whole ? 'Enter a number up to 9,999,999.' : 'Enter an amount up to 9,999,999.';
    return value;
  };
  item.minimum = number('minimum', true);
  item.cost = cents(number('cost', false));
  const quantity = number('quantity', true);
  if (!item.name) errors.name = 'Enter a name.';
  if (!item.sku) errors.sku = 'Enter a part number.';
  else if (workspace.items.some(entry => entry.sku === item.sku && entry.id !== itemId)) errors.sku = 'Another part already uses this number.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return { item, quantity };
}

/** `taken` is optional: itemsByBin(workspace), kept by a caller saving many parts in a row. */
export function saveItem(workspace, input, itemId, taken) {
  const existing = itemId === undefined ? undefined : workspace.items.find(entry => entry.id === itemId);
  const { item, quantity } = validateItem(workspace, existing ? { ...input, quantity: existing.quantity } : input, itemId);
  const autoSku = item.sku === existing?.sku ? existing.autoSku : input.autoSku;
  const home = claimBin(workspace, existing ? { bin: input.bin || existing.bin } : input, itemId, taken);
  if (existing) {
    return { ...home.workspace, items: workspace.items.map(entry => (entry.id === itemId ? { ...entry, ...item, autoSku: Boolean(autoSku), bin: home.code, updatedAt: timestamp() } : entry)) };
  }
  const at = timestamp();
  const created = { id: newId(), ...item, autoSku: Boolean(autoSku), bin: home.code, quantity: 0, createdAt: at, updatedAt: at };
  const next = { ...home.workspace, items: [...workspace.items, created] };
  return quantity ? recordMovement(next, { itemId: created.id, delta: quantity, reason: 'opening' }) : next;
}

/** Ask for more when a part is down to this many. Zero means never. */
export const setMinimum = (workspace, itemId, minimum) => ({ ...workspace, items: workspace.items.map(item => (item.id === itemId ? { ...item, minimum, updatedAt: timestamp() } : item)) });

/** A part number for someone who does not use them. */
export function suggestSku({ items }) {
  const used = new Set(items.map(item => item.sku));
  let number = 1001;
  while (used.has(`P-${number}`)) number += 1;
  return `P-${number}`;
}

export const removeItem = (workspace, itemId) => ({
  ...workspace,
  items: workspace.items.filter(item => item.id !== itemId),
  orders: workspace.orders
    .map(order => (order.status === 'draft' ? { ...order, lines: order.lines.filter(line => line.itemId !== itemId) } : order))
    .filter(order => order.lines.length)
});

export const saveShop = (workspace, input) => ({ ...workspace, shop: { name: clean(input.name), address: clean(input.address, 160), phone: clean(input.phone, 40) } });

/** Matches the start of words, so “oil” finds oil filters and not ignition coils. */
export function matchesQuery(workspace, item, query) {
  const text = [item.name, item.sku, item.category, item.supplier, item.bin, bayOf(workspace, item)?.name].join(' ').toLowerCase();
  const words = text.split(/[\s,/-]+/);
  return query.toLowerCase().split(/[\s,]+/).filter(Boolean).every(part => words.some(word => word.startsWith(part)) || (/[-/]/.test(part) && text.includes(part)));
}
