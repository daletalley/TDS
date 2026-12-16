import { ValidationError, cents, newId, timestamp } from './values.js';
import { itemStatus, partNumber, recordMovement } from './items.js';

export const orderTotal = order => cents(order.lines.reduce((sum, line) => sum + line.quantity * line.cost, 0));

/** What is still to come on one line. Lines saved before partial deliveries have no received count. */
export const lineRemaining = line => line.quantity - (line.received ?? 0);

/** How many units came, out of how many. Orders finished before partial deliveries came in full. */
export const cameIn = order => ({
  came: order.lines.reduce((sum, line) => sum + (line.received ?? (order.status === 'received' ? line.quantity : 0)), 0),
  of: order.lines.reduce((sum, line) => sum + line.quantity, 0)
});

/** Orders that came, even in part, and those cancelled, newest first. */
export const arrivals = workspace => workspace.orders
  .filter(order => order.status === 'received' || order.status === 'cancelled' || (order.status === 'ordered' && cameIn(order).came > 0))
  .map(order => ({ order, at: order.receivedAt ?? order.cancelledAt ?? order.orderedAt }))
  .sort((a, b) => b.at.localeCompare(a.at)).map(({ order }) => order);

const remainingIn = (workspace, itemId, status) => workspace.orders
  .filter(order => order.status === status)
  .flatMap(order => order.lines)
  .reduce((sum, line) => sum + (line.itemId === itemId ? lineRemaining(line) : 0), 0);

export const onTheWay = (workspace, itemId) => remainingIn(workspace, itemId, 'ordered');
export const inDraft = (workspace, itemId) => remainingIn(workspace, itemId, 'draft');
export const onOrder = (workspace, itemId) => onTheWay(workspace, itemId) + inDraft(workspace, itemId);

/** Order up to twice the minimum, counting what is already on the way. */
export const reorderQuantity = (workspace, item) =>
  itemStatus(item) === 'ok' ? 0 : Math.max(0, Math.max(item.minimum * 2, 1) - item.quantity - onOrder(workspace, item.id));

/** True when open orders already bring the part back to where it should be. */
export const isCovered = (workspace, item) => onOrder(workspace, item.id) > 0 && reorderQuantity(workspace, item) === 0;

export const needsOrder = workspace => workspace.items.filter(item => reorderQuantity(workspace, item) > 0);

/** Everything to order now: what was put on the list by hand, and whatever is low and not already coming. */
export const toOrder = workspace => workspace.items
  .map(item => ({ item, quantity: inDraft(workspace, item.id) || reorderQuantity(workspace, item) }))
  .filter(entry => entry.quantity > 0);

function addLine(lines, added) {
  return lines.some(line => line.itemId === added.itemId)
    ? lines.map(line => (line.itemId === added.itemId ? { ...line, quantity: line.quantity + added.quantity } : line))
    : [...lines, added];
}

/**
 * One draft per supplier. Items join that supplier's draft if one is already open.
 * Parts that open orders already cover are left alone, unless `more` asks for extra.
 */
export function draftOrders(workspace, items = needsOrder(workspace), { more = false } = {}) {
  let { nextOrder, orders } = workspace;
  for (const item of more ? items : items.filter(entry => !isCovered(workspace, entry))) {
    const line = lineFor(item, reorderQuantity(workspace, item) || Math.max(item.minimum, 1));
    const draft = orders.find(order => order.status === 'draft' && order.supplier === item.supplier);
    orders = draft
      ? orders.map(order => (order === draft ? { ...order, lines: addLine(order.lines, line) } : order))
      : [{ id: newId(), number: `PO-${nextOrder++}`, supplier: item.supplier, lines: [line], status: 'draft', createdAt: timestamp() }, ...orders];
  }
  return { ...workspace, nextOrder, orders };
}

const lineFor = (item, quantity) => ({ itemId: item.id, name: item.name, sku: partNumber(item), unit: item.unit, quantity, cost: item.cost });

/** Record what was ordered as one order per supplier. `quantities` maps item ids to amounts; zero takes a part off the list. */
export function orderParts(workspace, quantities) {
  const chosen = workspace.items.filter(item => quantities[item.id] > 0);
  if (!chosen.length) throw new ValidationError({ quantity: 'Choose at least one part to order.' });
  if (chosen.some(item => !Number.isInteger(quantities[item.id]))) throw new ValidationError({ quantity: 'Enter whole numbers.' });
  const at = timestamp();
  const kept = workspace.orders
    .map(order => (order.status === 'draft' ? { ...order, lines: order.lines.filter(line => !Object.hasOwn(quantities, line.itemId)) } : order))
    .filter(order => order.status !== 'draft' || order.lines.length);
  const placed = [...new Set(chosen.map(item => item.supplier))].map((supplier, index) => ({
    id: newId(), number: `PO-${workspace.nextOrder + index}`, supplier, status: 'ordered', createdAt: at, orderedAt: at,
    lines: chosen.filter(item => item.supplier === supplier).map(item => lineFor(item, quantities[item.id]))
  }));
  return { ...workspace, nextOrder: workspace.nextOrder + placed.length, orders: [...placed, ...kept] };
}

const updateOrder = (workspace, orderId, change) => ({ ...workspace, orders: workspace.orders.map(order => (order.id === orderId ? { ...order, ...change } : order)) });
const findOrder = (workspace, orderId, status) => {
  const order = workspace.orders.find(entry => entry.id === orderId);
  if (order?.status !== status) throw new ValidationError({ order: 'This order has already moved on.' });
  return order;
};

export function placeOrder(workspace, orderId) {
  findOrder(workspace, orderId, 'draft');
  return updateOrder(workspace, orderId, { status: 'ordered', orderedAt: timestamp() });
}

/** Receive a delivery. `arrived` maps item ids to quantities; without it, everything outstanding came. */
export function receiveOrder(workspace, orderId, arrived) {
  const order = findOrder(workspace, orderId, 'ordered');
  const deliveries = order.lines.map(line => ({ line, quantity: arrived ? arrived[line.itemId] ?? 0 : lineRemaining(line) }));
  for (const { line, quantity } of deliveries) {
    if (!Number.isInteger(quantity) || quantity < 0) throw new ValidationError({ [line.itemId]: `${line.name}: enter a whole number, zero or more.` });
    if (quantity > lineRemaining(line)) throw new ValidationError({ [line.itemId]: `${line.name}: only ${lineRemaining(line)} still to come.` });
  }
  if (deliveries.every(({ quantity }) => quantity === 0)) throw new ValidationError({ [order.lines[0].itemId]: 'Enter what arrived for at least one part.' });
  const stocked = deliveries
    .filter(({ line, quantity }) => quantity > 0 && workspace.items.some(item => item.id === line.itemId))
    .reduce((next, { line, quantity }) => recordMovement(next, { itemId: line.itemId, delta: quantity, reason: 'received', note: order.number }), workspace);
  const lines = deliveries.map(({ line, quantity }) => ({ ...line, received: (line.received ?? 0) + quantity }));
  const complete = lines.every(line => lineRemaining(line) === 0);
  return updateOrder(stocked, orderId, { lines, receivedAt: timestamp(), ...(complete && { status: 'received' }) });
}

/** Stop waiting for whatever has not arrived. An order that came in part is finished, not cancelled. */
export function cancelOrder(workspace, orderId) {
  const order = findOrder(workspace, orderId, 'ordered');
  return updateOrder(workspace, orderId, { status: cameIn(order).came > 0 ? 'received' : 'cancelled', cancelledAt: timestamp() });
}
