/** Getting data in and out: CSV files, and workspaces saved by earlier versions of the app. */
import { parseDelimited, toCsv, unguard } from '../../app-kit/csv.js';
import { ValidationError, clean } from './values.js';
import { emptyWorkspace, recordMovement, saveItem, validateItem } from './items.js';
import { bayOf, claimBin, parseBin } from './layout.js';

const CSV_FIELDS = ['name', 'sku', 'category', 'location', 'bin', 'supplier', 'quantity', 'minimum', 'unit', 'cost'];

export const exportItems = (items, workspace = { bays: [] }) => toCsv([CSV_FIELDS, ...items.map(item => {
  const row = { ...item, location: bayOf(workspace, item)?.name };
  return CSV_FIELDS.map(field => row[field]);
})]);

/** Match on SKU. Rows that fail validation are reported, not silently dropped. */
export function importItems(workspace, text) {
  const [header = [], ...rows] = parseDelimited(text);
  const columns = header.map(name => clean(name).toLowerCase());
  if (!columns.includes('name') || !columns.includes('sku')) throw new ValidationError({ file: 'The file needs “name” and “sku” columns.' });
  const result = { workspace, added: 0, updated: 0, skipped: [] };
  rows.forEach((row, index) => {
    const input = Object.fromEntries(columns.map((name, column) => [name, unguard(row[column])]).filter(([name]) => CSV_FIELDS.includes(name)));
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
    return saveItem(workspace, { ...item, bin: '', sku: taken ? `ITEM-${index + 1}` : item.sku, autoSku: taken, quantity: whole(item.quantity), minimum: whole(item.minimum), cost: Math.max(0, Number(item.cost) || 0) });
  }, emptyWorkspace());
}

const list = value => (Array.isArray(value) ? value.filter(entry => entry && typeof entry === 'object') : []);
const amount = value => Math.max(0, Number(value) || 0);

/** Saved items with every field the app relies on, in case some are missing. */
const completeItem = (item, index) => ({
  ...item, id: item.id ?? `item-${index + 1}`, name: clean(item.name) || 'Unnamed part', sku: clean(item.sku, 40) || `ITEM-${index + 1}`, ...(!clean(item.sku) && { autoSku: true }),
  category: clean(item.category, 40) || 'General', supplier: clean(item.supplier, 60) || 'No supplier', unit: clean(item.unit, 20) || 'each',
  quantity: Math.round(amount(item.quantity)), minimum: Math.round(amount(item.minimum)), cost: amount(item.cost)
});

/** Keep each item in its saved bin where that still works, then find room on its named shelf for the rest. */
function placeItems(workspace, items) {
  const taken = new Set();
  const entries = items.map(({ location, ...item }) => {
    const code = parseBin(item.bin)?.code;
    const bin = code && !taken.has(code) ? code : '';
    taken.add(bin);
    return { item, bin, location };
  });
  return [...entries.filter(entry => entry.bin), ...entries.filter(entry => !entry.bin)].reduce((next, { item, bin, location }) => {
    const home = claimBin(next, { bin, location });
    return { ...home.workspace, items: [...next.items, { ...item, bin: home.code }] };
  }, { ...workspace, items: [] });
}

/**
 * Turns whatever was saved into a complete workspace, or null when nothing was. Version 1 items had a
 * free-text location and no bin: each location becomes a shelf of the same name, filled in SKU order.
 */
export function restoreWorkspace(saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
  const blank = emptyWorkspace();
  const items = list(saved.items).map(completeItem);
  const workspace = {
    ...blank, ...saved, version: blank.version, shop: { ...blank.shop, ...saved.shop }, nextOrder: Number(saved.nextOrder) || blank.nextOrder,
    bays: list(saved.bays).filter(bay => bay.code).map(bay => ({ ...bay, name: clean(bay.name, 40) || `Bay ${bay.code}`, shelves: Number(bay.shelves) || 4, slots: Number(bay.slots) || 2 })),
    orders: list(saved.orders).map(order => ({ ...order, lines: list(order.lines) })),
    movements: list(saved.movements).filter(entry => Number.isFinite(entry.delta) && !Number.isNaN(Date.parse(entry.at)))
  };
  if (saved.version >= 2) return placeItems(workspace, items);
  const located = items.map(item => ({ ...item, bin: '', location: clean(item.location, 40) }));
  return placeItems(workspace, located.sort((a, b) => a.location.localeCompare(b.location, 'en', { numeric: true }) || a.sku.localeCompare(b.sku)));
}
