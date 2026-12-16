/** Stock counts. Each entry remembers what the system expected at that moment, so parts used mid-count still add up. */
import { cents, timestamp } from './values.js';
import { recordMovement } from './items.js';
import { itemsInWalkingOrder } from './layout.js';

export const startCount = (bay = '') => ({ bay, entries: {}, startedAt: timestamp() });
export const countRoute = (workspace, count) => itemsInWalkingOrder(workspace).filter(item => !count.bay || item.bin.startsWith(`${count.bay}-`));
export const enterCount = (count, item, counted) => ({ ...count, entries: { ...count.entries, [item.id]: { counted, expected: item.quantity } } });

export function skipCount(count, itemId) {
  const { [itemId]: removed, ...entries } = count.entries;
  return { ...count, entries };
}

export function reviewCount(workspace, count) {
  const rows = countRoute(workspace, count).map(item => {
    const entry = count.entries[item.id];
    const difference = entry ? entry.counted - entry.expected : 0;
    return { item, entry, difference, value: cents(difference * item.cost) };
  });
  return {
    differences: rows.filter(row => row.entry && row.difference !== 0),
    matched: rows.filter(row => row.entry && row.difference === 0),
    skipped: rows.filter(row => !row.entry),
    value: cents(rows.reduce((sum, row) => sum + row.value, 0))
  };
}

export function applyCount(workspace, count, at = timestamp()) {
  const { differences, matched } = reviewCount(workspace, count);
  const next = differences.reduce((current, { item, difference }) => {
    const delta = Math.max(difference, -item.quantity);
    return delta ? recordMovement(current, { itemId: item.id, delta, reason: 'counted', note: 'Shelf count', at }) : current;
  }, workspace);
  const counted = new Set([...differences, ...matched].map(({ item }) => item.bin.split('-')[0]));
  return { ...next, bays: next.bays.map(bay => (counted.has(bay.code) ? { ...bay, countedAt: at } : bay)) };
}
