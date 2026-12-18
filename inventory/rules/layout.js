/** The stockroom: bays of shelves, shelves of bins. A bin code reads bay, shelf, position. Shelf 1 is at the floor. */
import { ValidationError, clean } from './values.js';

const SHELVES = 4;
const SLOTS = 2;
const MAX_SHELVES = 8;
const MAX_SLOTS = 4;

export const binCode = (bay, shelf, slot) => `${bay.code}-${shelf}-${slot}`;

export function parseBin(text) {
  const match = /^([A-Z]{1,2})-(\d{1,2})-(\d{1,2})$/.exec(clean(text, 12).toUpperCase());
  if (!match) return null;
  const [bay, shelf, slot] = [match[1], Number(match[2]), Number(match[3])];
  return shelf >= 1 && shelf <= MAX_SHELVES && slot >= 1 && slot <= MAX_SLOTS ? { bay, shelf, slot, code: `${bay}-${shelf}-${slot}` } : null;
}

/** Bins in walking order: top shelf first, left to right. */
export const binsIn = bay => Array.from({ length: bay.shelves }, (_, row) => bay.shelves - row)
  .flatMap(shelf => Array.from({ length: bay.slots }, (_, index) => ({ code: binCode(bay, shelf, index + 1), bay: bay.code, shelf, slot: index + 1 })));

export const allBins = workspace => workspace.bays.flatMap(binsIn);
export const bayOf = (workspace, item) => workspace.bays.find(bay => bay.code === item.bin.split('-')[0]);
export const itemsByBin = workspace => new Map(workspace.items.filter(item => item.bin).map(item => [item.bin, item]));
export const unshelved = workspace => workspace.items.filter(item => !item.bin);

/** `taken` is itemsByBin(workspace), for a caller placing many items that keeps its own up to date. */
export function vacantBins(workspace, bays = workspace.bays, taken = itemsByBin(workspace)) {
  return bays.flatMap(binsIn).filter(bin => !taken.has(bin.code));
}

export const itemsInWalkingOrder = workspace => {
  const held = itemsByBin(workspace);
  return [...allBins(workspace).map(bin => held.get(bin.code)).filter(Boolean), ...unshelved(workspace)];
};

function nextBayCode(workspace) {
  const used = new Set(workspace.bays.map(bay => bay.code));
  for (let index = 0; ; index += 1) {
    const code = (index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '') + String.fromCharCode(65 + (index % 26));
    if (!used.has(code)) return code;
  }
}

export function addBay(workspace, name) {
  const code = nextBayCode(workspace);
  return { ...workspace, bays: [...workspace.bays, { code, name: clean(name, 40) || `Bay ${code}`, shelves: SHELVES, slots: SLOTS }] };
}

export function renameBay(workspace, code, name) {
  if (!clean(name, 40)) throw new ValidationError({ name: 'Enter a name.' });
  return { ...workspace, bays: workspace.bays.map(bay => (bay.code === code ? { ...bay, name: clean(name, 40) } : bay)) };
}

export function removeBay(workspace, code) {
  if (workspace.items.some(item => item.bin.startsWith(`${code}-`))) throw new ValidationError({ name: 'Move the parts off this shelf first.' });
  return { ...workspace, bays: workspace.bays.filter(bay => bay.code !== code) };
}

/** Make sure a printed bin code exists, adding or extending its bay. Returns null when the code makes no sense. */
function buildBin(workspace, text, name) {
  const bin = parseBin(text);
  if (!bin) return null;
  const bay = workspace.bays.find(entry => entry.code === bin.bay) ?? { code: bin.bay, name: name || `Bay ${bin.bay}`, shelves: SHELVES, slots: SLOTS };
  const grown = { ...bay, shelves: Math.max(bay.shelves, bin.shelf), slots: Math.max(bay.slots, bin.slot) };
  const bays = [...workspace.bays.filter(entry => entry.code !== bin.bay), grown].sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code));
  return { workspace: { ...workspace, bays }, code: bin.code };
}

/** The first free spot on a shelf, adding a row when it is full. Null when it cannot grow any more. */
function spotOn(workspace, bay, taken) {
  const [free] = vacantBins(workspace, [bay], taken);
  if (free) return { workspace, code: free.code };
  return bay.shelves < MAX_SHELVES ? buildBin(workspace, binCode(bay, bay.shelves + 1, 1)) : null;
}

/**
 * Where an item goes: the bin it asks for, or room on its shelf, by code or by name. Asking for neither is fine too.
 * `taken`, when given, is itemsByBin(workspace), so a long import doesn't rebuild it for every row.
 */
export function claimBin(workspace, { bin = '', bay: code = '', location = '' }, itemId, taken) {
  if (clean(bin)) {
    const built = buildBin(workspace, bin, clean(location, 40));
    if (!built) throw new ValidationError({ bin: 'Use a spot like A-2-1.' });
    const holder = taken ? taken.get(built.code) : workspace.items.find(item => item.bin === built.code && item.id !== itemId);
    if (holder && holder.id !== itemId) throw new ValidationError({ bin: `${built.code} already holds ${holder.name}.` });
    return built;
  }
  const name = clean(location, 40);
  if (!code && !name) return { workspace, code: '' };
  for (const bay of workspace.bays.filter(entry => (code ? entry.code === code : entry.name === name))) {
    const spot = spotOn(workspace, bay, taken);
    if (spot) return spot;
  }
  if (code) throw new ValidationError({ bay: 'That shelf is full.' });
  const grown = addBay(workspace, name);
  return spotOn(grown, grown.bays.at(-1));
}

/** Move an item, or take it off the shelves with an empty code. If the bin is taken, the two items trade places. */
export function moveItem(workspace, itemId, code) {
  const item = workspace.items.find(entry => entry.id === itemId);
  if (!item || (code && !allBins(workspace).some(bin => bin.code === code))) throw new ValidationError({ bin: 'That spot no longer exists.' });
  return {
    ...workspace,
    items: workspace.items.map(entry => {
      if (entry.id === itemId) return { ...entry, bin: code };
      return code && entry.bin === code ? { ...entry, bin: item.bin } : entry;
    })
  };
}
