/** Looks back through the movement history, and forward from the rate parts have been leaving. */
import { DAY } from './values.js';
import { lineRemaining } from './orders.js';

export const HISTORY_DAYS = 90;
export const FORECAST_DAYS = 30;
const RATE_WINDOW = 56;
const consumed = entry => entry.reason === 'used' || entry.reason === 'damaged';

export function movementsByItem(workspace) {
  const groups = new Map(workspace.items.map(item => [item.id, []]));
  workspace.movements.forEach(entry => groups.get(entry.itemId)?.push(entry));
  return groups;
}

/** Average used per day over the last eight weeks. Null until there are two uses to go on. */
export function dailyUse(movements, now = Date.now()) {
  if (!movements.length) return null;
  const since = now - RATE_WINDOW * DAY;
  const used = movements.filter(entry => consumed(entry) && Date.parse(entry.at) > since);
  if (used.length < 2) return null;
  const oldest = Math.min(...movements.map(entry => Date.parse(entry.at)));
  const days = Math.min(RATE_WINDOW, Math.max(7, (now - oldest) / DAY));
  return used.reduce((sum, entry) => sum - entry.delta, 0) / days;
}

export const daysLeft = (quantity, rate) => (quantity === 0 ? 0 : rate ? Math.floor(quantity / rate) : null);

/** Typical days from placing an order to receiving it, from this supplier's finished orders. */
export function leadTime(workspace, supplier) {
  const waits = workspace.orders
    .filter(order => order.supplier === supplier && order.status === 'received' && order.orderedAt)
    .map(order => (Date.parse(order.receivedAt) - Date.parse(order.orderedAt)) / DAY);
  return waits.length ? Math.max(1, Math.round(waits.reduce((sum, days) => sum + days, 0) / waits.length)) : null;
}

/** Placed orders, as deliveries a number of days from now. A late order is assumed to arrive tomorrow. */
function expectedDeliveries(workspace, now) {
  return workspace.orders.filter(order => order.status === 'ordered').flatMap(order => {
    const lead = leadTime(workspace, order.supplier);
    if (lead === null) return [];
    const day = Math.max(1, Math.ceil((Date.parse(order.orderedAt) - now) / DAY + lead));
    return order.lines.filter(line => lineRemaining(line) > 0).map(line => ({ itemId: line.itemId, quantity: lineRemaining(line), day }));
  });
}

function projected(quantity, rate, deliveries, day) {
  let level = quantity;
  let from = 0;
  for (const delivery of [...deliveries].filter(entry => entry.day <= day).sort((a, b) => a.day - b.day)) {
    level = Math.max(0, level - rate * (delivery.day - from)) + delivery.quantity;
    from = delivery.day;
  }
  return Math.max(0, Math.ceil(level - rate * (day - from) - 1e-9));
}

/** Everything the screens need to show any day from 90 days ago to 30 days ahead. */
export function buildTimeline(workspace, now = Date.now()) {
  const groups = movementsByItem(workspace);
  const deliveries = expectedDeliveries(workspace, now);
  const oldest = workspace.movements.length ? Date.parse(workspace.movements.at(-1).at) : now;
  const first = 0 - Math.min(HISTORY_DAYS, Math.floor((now - oldest) / DAY));
  const parts = new Map(workspace.items.map(item => {
    const movements = groups.get(item.id);
    const rate = dailyUse(movements, now);
    const incoming = deliveries.filter(entry => entry.itemId === item.id);
    const levels = new Map([[0, item.quantity]]);
    let level = item.quantity;
    let next = 0;
    for (let day = -1; day >= first; day -= 1) {
      while (next < movements.length && Date.parse(movements[next].at) > now + day * DAY) level -= movements[next++].delta;
      levels.set(day, Math.max(0, level));
    }
    for (let day = 1; day <= FORECAST_DAYS; day += 1) levels.set(day, projected(item.quantity, rate ?? 0, incoming, day));
    const opening = movements.findLast(entry => entry.reason === 'opening');
    const since = Date.parse(item.createdAt ?? opening?.at) || 0;
    return [item.id, { levels, since, rate, incoming, days: daysLeft(item.quantity, rate) }];
  }));
  /** Every part as it was that day. Quantity is null for one that had not been added yet. */
  const itemsOn = day => workspace.items.map(item => {
    const { levels, since } = parts.get(item.id);
    return { ...item, quantity: day < 0 && now + day * DAY < since ? null : levels.get(day) };
  });
  return { now, first, last: FORECAST_DAYS, parts, itemsOn };
}
