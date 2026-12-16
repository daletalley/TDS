/** Reads typed shortcuts such as “use 3 oil filter” or “receive 12 OIL-0530”. */
import { matchesQuery } from './items.js';

const VERBS = new Map(Object.entries({ use: 'used', used: 'used', take: 'used', receive: 'received', received: 'received', add: 'received', count: 'counted', set: 'counted' }));

export function readCommand(text) {
  const match = /^(\w+)\s+(\d+)\s*(?:x\s+)?(.*)$/i.exec(text.trim());
  const reason = match && VERBS.get(match[1].toLowerCase());
  return reason ? { reason, amount: Number(match[2]), query: match[3].trim() } : null;
}

/** The change in stock a command would make, or null if it would do nothing or go below zero. */
export function commandDelta({ reason, amount }, item) {
  const delta = { used: -amount, damaged: -amount, received: amount, counted: amount - item.quantity }[reason];
  return delta && item.quantity + delta >= 0 ? delta : null;
}

/** Best matches first: an exact SKU or bin (what a scanner types), then names that start with the text. */
export function searchParts(workspace, query, limit = 8) {
  const wanted = query.trim().toLowerCase();
  const score = item => (item.sku.toLowerCase() === wanted || item.bin.toLowerCase() === wanted ? 0 : item.name.toLowerCase().startsWith(wanted) ? 1 : 2);
  return workspace.items.filter(item => matchesQuery(workspace, item, query))
    .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name)).slice(0, limit);
}
