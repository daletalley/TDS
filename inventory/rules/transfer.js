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

// Headings other spreadsheets use for the same things.
const HEADINGS = {
  name: ['part', 'part name', 'item', 'item name', 'product', 'product name', 'description', 'title'],
  sku: ['part number', 'part no', 'part #', 'part num', 'item number', 'item no', 'item #', 'sku #', 'code', 'product code', 'mpn'],
  quantity: ['qty', 'on hand', 'in stock', 'stock', 'count', 'amount', 'how many', 'quantity on hand', 'qty on hand'],
  minimum: ['min', 'minimum quantity', 'min qty', 'reorder point', 'reorder at', 'reorder level', 'order point', 'par', 'par level', 'order more when down to'],
  supplier: ['vendor', 'supplier name', 'vendor name', 'brand'],
  location: ['shelf', 'bay', 'aisle', 'where'],
  bin: ['spot', 'bin code', 'slot'],
  unit: ['units', 'uom', 'unit of measure', 'counted in'],
  cost: ['price', 'unit cost', 'cost each', 'unit price', 'cost of one'],
  category: ['type', 'group', 'kind']
};
const heading = text => clean(text).toLowerCase().replace(/[._]+/g, ' ').replace(/\s*\(.*\)$/, '').trim();
function columnsOf(header) {
  const named = header.map(heading);
  return named.map(name => {
    if (CSV_FIELDS.includes(name)) return name;
    const field = Object.keys(HEADINGS).find(key => HEADINGS[key].includes(name));
    return field && !named.includes(field) ? field : null;
  }).map((name, index, all) => (name && all.indexOf(name) === index ? name : null));
}

/** Commas, or the semicolons and tabs some spreadsheets save with: whichever the first line uses most. */
function delimiterOf(text) {
  const [line = ''] = text.replace(/"[^"]*"/g, '').split(/\r?\n/);
  return [',', ';', '\t'].map(mark => [mark, line.split(mark).length]).sort((a, b) => b[1] - a[1])[0][0];
}

const ROW_FIELDS = { name: 'name', sku: 'part number', quantity: 'quantity', minimum: 'minimum', cost: 'cost', bin: 'spot', bay: 'shelf' };
const SAME = ['name', 'sku', 'category', 'supplier', 'unit', 'minimum', 'cost', 'bin', 'quantity'];
const nameKey = name => clean(name).toLowerCase();

/**
 * The parts by number, by name and by spot, kept up to date as rows are saved, so a whole catalogue loads in
 * moments instead of looking through every part again for each row.
 */
function partIndex(items) {
  const bySku = new Map();
  const byName = new Map();
  const byBin = new Map();
  const place = new Map();
  const forget = item => {
    if (bySku.get(item.sku) === item) bySku.delete(item.sku);
    const same = byName.get(nameKey(item.name)) ?? [];
    byName.set(nameKey(item.name), same.filter(entry => entry !== item));
    if (item.bin && byBin.get(item.bin) === item) byBin.delete(item.bin);
  };
  const learn = item => {
    if (!bySku.has(item.sku)) bySku.set(item.sku, item);
    byName.set(nameKey(item.name), [...(byName.get(nameKey(item.name)) ?? []), item]);
    if (item.bin) byBin.set(item.bin, item);
  };
  items.forEach((item, index) => { place.set(item.id, index); learn(item); });
  let auto = 1001;
  return {
    bySku, byBin, place,
    named: name => byName.get(nameKey(name)) ?? [],
    /** The number suggestSku would give: the lowest free P-number. */
    nextSku: () => { while (bySku.has(`P-${auto}`)) auto += 1; return `P-${auto}`; },
    saved(before, after, index) {
      if (before) forget(before);
      place.set(after.id, index);
      learn(after);
    }
  };
}

/**
 * Match on part number, or on the name when a row has none. Blank cells leave what is there alone.
 * Rows that fail validation are reported, not silently dropped. Rows that change nothing are counted as unchanged.
 *
 * Each row is checked and saved by the same rules as a part typed in, but against only the parts it touches
 * (itself, and any part already using its number), with the index above standing in for the rest. The new list
 * is then put together once, so a file of thousands of parts takes about as long per row as a file of ten.
 */
export function importItems(workspace, text) {
  const [header = [], ...rows] = parseDelimited(text, delimiterOf(text));
  const columns = columnsOf(header);
  if (!columns.includes('name')) throw new ValidationError({ file: 'The file needs a “name” column, with the name of each part.' });
  const result = { base: workspace, workspace, added: 0, updated: 0, unchanged: 0, skipped: [] };
  const index = partIndex(workspace.items);
  const items = [...workspace.items];
  const movements = [];
  let { bays } = workspace;
  const seen = new Set();
  rows.forEach((row, rowIndex) => {
    const line = rowIndex + 2;
    const input = Object.fromEntries(columns.map((name, column) => [name, clean(unguard(row[column] ?? ''), 200)]).filter(([name, value]) => name && value));
    // A row is known by its part's name. Its number is only a guide, since empty lines are not counted.
    const which = input.name ? `“${clean(input.name, 40)}”` : `Row ${line}`;
    const sku = clean(input.sku, 40).toUpperCase();
    const byName = !sku && index.named(input.name);
    if (byName && byName.length > 1) return result.skipped.push(`${which}: more than one part has this name. Add its part number.`);
    const existing = sku ? index.bySku.get(sku) : byName?.[0];
    if (existing && seen.has(existing.id)) return result.skipped.push(`${which}: ${sku ? `part number ${sku} is` : 'this name is'} already higher up the list.`);
    try {
      const merged = { ...existing, ...input, sku: sku || existing?.sku || index.nextSku(), autoSku: !sku && !existing };
      const other = index.bySku.get(clean(merged.sku, 40).toUpperCase());
      // Just the parts this row touches: the rules need nothing else, since the index answers “which spot is free”.
      let base = { ...workspace, bays, items: [existing, other !== existing && other].filter(Boolean), movements: [] };
      const { quantity } = validateItem(base, merged, existing?.id);
      // A part given another shelf, and no other spot, moves to a free spot on that shelf.
      const shelf = clean(input.location, 40);
      if (existing && shelf && (!input.bin || parseBin(input.bin)?.code === existing.bin) && bayOf(base, existing)?.name !== shelf) {
        const home = claimBin(base, { location: shelf }, existing.id, index.byBin);
        base = home.workspace;
        merged.bin = home.code;
      }
      let next = saveItem(base, merged, existing?.id, index.byBin);
      const delta = existing ? quantity - existing.quantity : 0;
      if (delta) next = recordMovement(next, { itemId: existing.id, delta, reason: 'counted', note: 'CSV import' });
      const after = existing ? next.items.find(item => item.id === existing.id) : next.items.at(-1);
      if (existing && SAME.every(field => after[field] === existing[field])) result.unchanged += 1;
      else {
        const at = existing ? index.place.get(existing.id) : items.length;
        items[at] = after;
        movements.push(...[...next.movements].reverse());
        ({ bays } = next);
        result[existing ? 'updated' : 'added'] += 1;
        index.saved(existing, after, at);
      }
      seen.add(after.id);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      const [field, message] = Object.entries(error.fields)[0];
      if (field === 'name') result.skipped.push(`${which} has no name.`);
      else if (/^Enter /.test(message) && ROW_FIELDS[field]) result.skipped.push(`${which}: the ${ROW_FIELDS[field]} should be ${message.slice(6)}`);
      else result.skipped.push(`${which}: ${message}`);
    }
  });
  if (result.added + result.updated) result.workspace = { ...workspace, bays, items, movements: [...movements.reverse(), ...workspace.movements] };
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
