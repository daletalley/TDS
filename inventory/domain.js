/**
 * TDS Inventory business rules. Every function is pure: it takes a workspace and returns a new one.
 * Stock only changes through recordMovement, so the history always explains the count.
 */
import { parseDelimited, toCsv } from '../app-kit/csv.js';

export const REASONS = { received: 'Received', used: 'Used', counted: 'Stock count', damaged: 'Damaged or lost', opening: 'Opening stock' };
export const STATUS = { out: 'Out of stock', low: 'Low', ok: 'In stock' };

export class ValidationError extends Error {
  constructor(fields) {
    super(Object.values(fields)[0]);
    this.fields = fields;
  }
}

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const clean = (value, limit = 80) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, limit);
const cents = value => Math.round(value * 100) / 100;

export const emptyWorkspace = () => ({ version: 1, items: [], orders: [], movements: [], nextOrder: 1001 });
export const itemStatus = item => (item.quantity === 0 ? 'out' : item.quantity <= item.minimum ? 'low' : 'ok');
export const itemValue = item => cents(item.quantity * item.cost);
export const orderTotal = order => cents(order.lines.reduce((sum, line) => sum + line.quantity * line.cost, 0));

export const onOrder = (workspace, itemId) => workspace.orders
  .filter(order => order.status !== 'received')
  .flatMap(order => order.lines)
  .reduce((sum, line) => sum + (line.itemId === itemId ? line.quantity : 0), 0);

/** Order up to twice the minimum, counting what is already on the way. */
export const reorderQuantity = (workspace, item) =>
  itemStatus(item) === 'ok' ? 0 : Math.max(0, Math.max(item.minimum * 2, 1) - item.quantity - onOrder(workspace, item.id));

export const needsOrder = workspace => workspace.items.filter(item => reorderQuantity(workspace, item) > 0);

export function recordMovement(workspace, { itemId, delta, reason, note = '', at = now() }) {
  const item = workspace.items.find(entry => entry.id === itemId);
  if (!item) throw new ValidationError({ item: 'That item no longer exists.' });
  if (!Number.isInteger(delta) || delta === 0) throw new ValidationError({ quantity: 'Enter a whole number other than zero.' });
  const balance = item.quantity + delta;
  if (balance < 0) throw new ValidationError({ quantity: `Only ${item.quantity} in stock.` });
  return {
    ...workspace,
    items: workspace.items.map(entry => (entry.id === itemId ? { ...entry, quantity: balance, updatedAt: at } : entry)),
    movements: [{ id: id(), itemId, itemName: item.name, delta, balance, reason, note: clean(note, 160), at }, ...workspace.movements]
  };
}

function validateItem(workspace, input, itemId) {
  const item = {
    name: clean(input.name), sku: clean(input.sku, 40).toUpperCase(), category: clean(input.category, 40) || 'General',
    location: clean(input.location, 40) || 'Unassigned', supplier: clean(input.supplier, 60) || 'No supplier', unit: clean(input.unit, 20) || 'each'
  };
  const errors = {};
  const number = (name, whole) => {
    const text = String(input[name] ?? '').replace(/[$,\s]/g, '');
    const value = text === '' ? 0 : Number(text);
    if (!Number.isFinite(value) || value < 0 || (whole && !Number.isInteger(value))) errors[name] = whole ? 'Enter a whole number, zero or more.' : 'Enter an amount, zero or more.';
    return value;
  };
  item.minimum = number('minimum', true);
  item.cost = cents(number('cost', false));
  const quantity = number('quantity', true);
  if (!item.name) errors.name = 'Enter a name.';
  if (!item.sku) errors.sku = 'Enter a SKU.';
  else if (workspace.items.some(entry => entry.sku === item.sku && entry.id !== itemId)) errors.sku = 'Another item already uses this SKU.';
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return { item, quantity };
}

export function saveItem(workspace, input, itemId) {
  const existing = workspace.items.find(entry => entry.id === itemId);
  const { item, quantity } = validateItem(workspace, existing ? { ...input, quantity: existing.quantity } : input, itemId);
  if (existing) {
    return { ...workspace, items: workspace.items.map(entry => (entry.id === itemId ? { ...entry, ...item, updatedAt: now() } : entry)) };
  }
  const created = { id: id(), ...item, quantity: 0, updatedAt: now() };
  const next = { ...workspace, items: [...workspace.items, created] };
  return quantity ? recordMovement(next, { itemId: created.id, delta: quantity, reason: 'opening' }) : next;
}

export const removeItem = (workspace, itemId) => ({
  ...workspace,
  items: workspace.items.filter(item => item.id !== itemId),
  orders: workspace.orders
    .map(order => (order.status === 'draft' ? { ...order, lines: order.lines.filter(line => line.itemId !== itemId) } : order))
    .filter(order => order.lines.length)
});

/** One draft per supplier, covering everything in `items` that still needs stock. */
export function draftOrders(workspace, items = needsOrder(workspace)) {
  const bySupplier = new Map();
  for (const item of items) {
    const quantity = reorderQuantity(workspace, item) || Math.max(item.minimum, 1);
    const line = { itemId: item.id, name: item.name, sku: item.sku, unit: item.unit, quantity, cost: item.cost };
    bySupplier.set(item.supplier, [...(bySupplier.get(item.supplier) ?? []), line]);
  }
  let { nextOrder } = workspace;
  const drafts = [...bySupplier].map(([supplier, lines]) => ({ id: id(), number: `PO-${nextOrder++}`, supplier, lines, status: 'draft', createdAt: now() }));
  return { ...workspace, nextOrder, orders: [...drafts, ...workspace.orders] };
}

const updateOrder = (workspace, orderId, change) => ({ ...workspace, orders: workspace.orders.map(order => (order.id === orderId ? { ...order, ...change } : order)) });
const findOrder = (workspace, orderId, status) => {
  const order = workspace.orders.find(entry => entry.id === orderId);
  if (order?.status !== status) throw new ValidationError({ order: 'This order has already moved on. Reopen it to see its status.' });
  return order;
};

export function setLineQuantity(workspace, orderId, itemId, quantity) {
  const order = findOrder(workspace, orderId, 'draft');
  if (!Number.isInteger(quantity) || quantity < 1) throw new ValidationError({ quantity: 'Order at least 1.' });
  return updateOrder(workspace, orderId, { lines: order.lines.map(line => (line.itemId === itemId ? { ...line, quantity } : line)) });
}

export function placeOrder(workspace, orderId) {
  findOrder(workspace, orderId, 'draft');
  return updateOrder(workspace, orderId, { status: 'ordered', orderedAt: now() });
}

export function receiveOrder(workspace, orderId) {
  const order = findOrder(workspace, orderId, 'ordered');
  const stocked = order.lines
    .filter(line => workspace.items.some(item => item.id === line.itemId))
    .reduce((next, line) => recordMovement(next, { itemId: line.itemId, delta: line.quantity, reason: 'received', note: order.number }), workspace);
  return updateOrder(stocked, orderId, { status: 'received', receivedAt: now() });
}

export const removeOrder = (workspace, orderId) => {
  findOrder(workspace, orderId, 'draft');
  return { ...workspace, orders: workspace.orders.filter(order => order.id !== orderId) };
};

export function summarize(workspace) {
  const { items, orders } = workspace;
  const categories = new Map();
  items.forEach(item => categories.set(item.category, cents((categories.get(item.category) ?? 0) + itemValue(item))));
  const open = orders.filter(order => order.status === 'ordered');
  return {
    value: cents(items.reduce((sum, item) => sum + itemValue(item), 0)),
    low: items.filter(item => itemStatus(item) === 'low').length,
    out: items.filter(item => itemStatus(item) === 'out').length,
    incoming: cents(open.reduce((sum, order) => sum + orderTotal(order), 0)),
    openOrders: open.length,
    categories: [...categories].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  };
}

export function findItems(workspace, { query = '', status = '', location = '', sort = 'name', descending = false } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rank = { out: 0, low: 1, ok: 2 };
  const sortValue = { name: item => item.name.toLowerCase(), location: item => item.location.toLowerCase(), quantity: item => item.quantity, status: item => rank[itemStatus(item)], value: itemValue }[sort];
  return workspace.items.filter(item => {
    const text = [item.name, item.sku, item.category, item.supplier, item.location].join(' ').toLowerCase();
    const state = itemStatus(item);
    return words.every(word => text.includes(word)) && (!location || item.location === location) && (!status || status === state || (status === 'attention' && state !== 'ok'));
  }).sort((a, b) => {
    const [x, y] = [sortValue(a), sortValue(b)];
    return ((x > y) - (x < y)) * (descending ? -1 : 1) || a.name.localeCompare(b.name);
  });
}

const CSV_FIELDS = ['name', 'sku', 'category', 'location', 'supplier', 'quantity', 'minimum', 'unit', 'cost'];
export const exportItems = items => toCsv([CSV_FIELDS, ...items.map(item => CSV_FIELDS.map(field => item[field]))]);

/** Match on SKU. Rows that fail validation are reported, not silently dropped. */
export function importItems(workspace, text) {
  const [header = [], ...rows] = parseDelimited(text);
  const columns = header.map(name => clean(name).toLowerCase());
  if (!columns.includes('name') || !columns.includes('sku')) throw new ValidationError({ file: 'The file needs “name” and “sku” columns.' });
  const result = { workspace, added: 0, updated: 0, skipped: [] };
  rows.forEach((row, index) => {
    const input = Object.fromEntries(columns.map((name, column) => [name, row[column]]).filter(([name]) => CSV_FIELDS.includes(name)));
    const existing = result.workspace.items.find(item => item.sku === clean(input.sku, 40).toUpperCase());
    try {
      const { quantity } = validateItem(result.workspace, { ...existing, ...input }, existing?.id);
      let next = saveItem(result.workspace, { ...existing, ...input }, existing?.id);
      const delta = existing ? quantity - existing.quantity : 0;
      if (delta) next = recordMovement(next, { itemId: existing.id, delta, reason: 'counted', note: 'CSV import' });
      result.workspace = next;
      result[existing ? 'updated' : 'added'] += 1;
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      result.skipped.push(`Row ${index + 2}: ${error.message}`);
    }
  });
  return result;
}

/** The first version of this app allowed missing and repeated SKUs, so give those a new one. */
export function fromLegacyItems(items) {
  return items.filter(item => clean(item?.name)).reduce((workspace, item, index) => {
    const whole = value => Math.max(0, Math.round(Number(value)) || 0);
    const taken = !clean(item.sku) || workspace.items.some(entry => entry.sku === clean(item.sku, 40).toUpperCase());
    return saveItem(workspace, { ...item, sku: taken ? `ITEM-${index + 1}` : item.sku, quantity: whole(item.quantity), minimum: whole(item.minimum), cost: Math.max(0, Number(item.cost) || 0) });
  }, emptyWorkspace());
}
