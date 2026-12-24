/**
 * TDS Spaces rules. Pure functions over { version, settings, activeFolderId, folders: [{ id, name, color?, links }] }.
 * `links` holds every tile in a space. A tile without a `kind` is a link, as in earlier versions, so saved
 * spaces and old backups keep working. Everything added since is optional: size, tint, mark, opens and sample on
 * a tile, color on a space, and `deleted` beside `folders`.
 */
import { WORLD_KEYS, TINTS } from './palette.js';
import { MARK_NAMES } from './marks.js';
import { safeUrl, domainOf, guessName, parseLines } from './addresses.js';

export { safeUrl, domainOf, isEmail, nameFromUrl, parseLines, isAddressList, readPaste } from './addresses.js';

const id = () => crypto.randomUUID();
const text = (value, limit) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');

export const NOTE_LIMIT = 20000;
/* Tiles */

const SIZES = { link: ['small', 'wide', 'tall', 'large'], note: ['small', 'wide', 'tall', 'large'], list: ['wide', 'tall', 'large'], clock: ['small', 'wide', 'large'] };
const DEFAULT_SIZE = { link: 'small', note: 'wide', list: 'tall', clock: 'small' };
export const kindOf = tile => tile.kind ?? 'link';
export const sizesFor = tile => SIZES[kindOf(tile)];
/** Links pinned in earlier versions have no size, and open wide so they still stand out. */
export const sizeOf = tile => tile.size ?? (tile.pinned ? 'wide' : DEFAULT_SIZE[kindOf(tile)]);
export const cityOf = zone => (zone.split('/').at(-1) ?? '').replaceAll('_', ' ');
const validZone = zone => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return Boolean(zone); } catch { return false; } };

export function titleOf(tile) {
  if (tile.kind === 'note') return tile.text.split('\n').find(line => line.trim())?.trim().slice(0, 60) || 'Empty note';
  if (tile.kind === 'list') return tile.title || 'Checklist';
  if (tile.kind === 'clock') return tile.title || cityOf(tile.zone);
  return tile.title;
}

/** Every item gets its own id, so ticking one never ticks another with the same words. */
function cleanItems(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).map(item => {
    const own = text(item?.id, 80);
    const itemId = own && !seen.has(own) ? own : id();
    seen.add(itemId);
    return { id: itemId, text: text(item?.text, 200), done: Boolean(item?.done) };
  }).filter(item => item.text);
}

const CONTENT = {
  link(tile) {
    const url = safeUrl(tile.url);
    return url && { title: text(tile.title, 120) || domainOf(url), url, notes: text(tile.notes, 320), pinned: Boolean(tile.pinned), lastOpened: Number(tile.lastOpened) || 0, ...(tile.opens > 0 && { opens: Number(tile.opens) }), ...(MARK_NAMES.includes(tile.mark) && { mark: tile.mark }) };
  },
  note: tile => ({ kind: 'note', text: typeof tile.text === 'string' ? tile.text.slice(0, NOTE_LIMIT) : '' }),
  list: tile => ({ kind: 'list', title: text(tile.title, 60), items: cleanItems(tile.items) }),
  clock: tile => validZone(tile.zone) && { kind: 'clock', title: text(tile.title, 60), zone: tile.zone }
};
function normalizeTile(tile) {
  const content = tile && CONTENT[kindOf(tile)]?.(tile);
  if (!content) return null;
  return { id: text(tile.id, 80) || id(), ...content, createdAt: Number(tile.createdAt) || Date.now(), ...(sizesFor(tile).includes(tile.size) && { size: tile.size }), ...(TINTS.includes(tile.tint) && { tint: tile.tint }), ...(tile.sample === true && { sample: true }) };
}

/* Loading */

/** Earlier versions read position from `order`, so keep it in step with the list. */
const withOrder = list => list.map((entry, order) => ({ ...entry, order, ...(entry.links && { links: withOrder(entry.links) }) }));

/** Earlier versions sorted on screen. Positions are now set by hand, so put tiles where they were last seen. */
const SORTS = { manual: () => 0, alpha: (a, b) => titleOf(a).localeCompare(titleOf(b)), recent: (a, b) => (b.lastOpened ?? 0) - (a.lastOpened ?? 0) };
const asLastSeen = (links, sort = SORTS.manual) => [...links].sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned) || sort(a, b));

export function normalize(saved) {
  if (!Array.isArray(saved?.folders)) return null;
  const seen = new Set();
  const own = entry => { if (seen.has(entry.id)) entry.id = id(); seen.add(entry.id); return entry; };
  const byOrder = (a, b) => (a?.order ?? 0) - (b?.order ?? 0);
  const { sortMode, ...settings } = saved.settings ?? {};
  const readFolder = folder => {
    const links = [...(Array.isArray(folder.links) ? folder.links : [])].sort(byOrder).map(normalizeTile).filter(Boolean).map(own);
    return own({
      id: text(folder.id, 80) || id(), name: text(folder.name, 60) || 'Untitled', emoji: text(folder.emoji, 16), createdAt: Number(folder.createdAt) || Date.now(),
      ...(WORLD_KEYS.includes(folder.color) && { color: folder.color }),
      links: settings.arranged ? links : asLastSeen(links, SORTS[sortMode])
    });
  };
  const folders = [...saved.folders].filter(Boolean).sort(byOrder).map(readFolder);
  const deleted = readDeleted(saved.deleted, readFolder);
  return { version: 1, settings: { ...settings, arranged: true }, activeFolderId: folders.find(folder => folder.id === saved.activeFolderId)?.id ?? folders[0]?.id ?? null, folders: withOrder(folders), ...(deleted.length && { deleted }) };
}

/* Recently deleted: newest first, each entry holding either a tile or a whole space. */

const DELETED_LIMIT = 200;
function readDeleted(deleted, readFolder) {
  return (Array.isArray(deleted) ? deleted : []).map(entry => {
    const kept = entry?.folder ? { folder: readFolder(entry.folder) } : { tile: normalizeTile(entry?.tile) };
    return (kept.folder || kept.tile) && { at: Number(entry.at) || Date.now(), ...kept, ...(Array.isArray(entry.among) && { among: entry.among.filter(value => typeof value === 'string') }), ...(entry.folder ? {} : { folderId: text(entry.folderId, 80), folderName: text(entry.folderName, 60) }) };
  }).filter(Boolean).slice(0, DELETED_LIMIT);
}
const keepDeleted = (data, ...entries) => ({ ...data, deleted: [...entries.map(entry => ({ at: Date.now(), ...entry })), ...(data.deleted ?? [])].slice(0, DELETED_LIMIT) });
/** Where something belongs in a list now: beside its nearest old neighbor that is still there. `among` is the old order. */
function oldPlace(ids, among, entryId) {
  const at = among?.indexOf(entryId) ?? -1;
  if (at < 0) return ids.length;
  const before = among.slice(0, at).reverse().find(value => ids.includes(value));
  if (before) return ids.indexOf(before) + 1;
  const after = among.slice(at + 1).find(value => ids.includes(value));
  return after ? ids.indexOf(after) : ids.length;
}
/** The present order with earlier deletions still in it, so several can come back in any order. */
function orderWithDeleted(list, earlier) {
  const ids = list.map(entry => entry.id);
  for (const entry of earlier) ids.splice(oldPlace(ids, entry.among, deletedId(entry)), 0, deletedId(entry));
  return ids;
}
const deletedFrom = (data, folderId) => (data.deleted ?? []).filter(entry => entry.tile && entry.folderId === folderId);
export const deletedId = entry => (entry.folder ?? entry.tile).id;
export function forgetDeleted(data) { const { deleted, ...rest } = data; return deleted ? rest : data; }

/** Put a deleted tile or space back where it was. A tile whose space is gone goes to the open one. */
export function restoreDeleted(data, entryId) {
  const entry = data.deleted?.find(item => deletedId(item) === entryId);
  if (!entry) return data;
  const left = data.deleted.filter(item => item !== entry);
  const rest = left.length ? { ...data, deleted: left } : forgetDeleted(data);
  if (entry.folder) return { ...rest, activeFolderId: entry.folder.id, folders: withOrder(keepColors(rest).toSpliced(oldPlace(rest.folders.map(folder => folder.id), entry.among, entryId), 0, entry.folder)) };
  const ready = ensureSpace(rest);
  const home = ready.folders.find(folder => folder.id === entry.folderId) ?? activeFolder(ready);
  return addTile(ready, home.id, { ...entry.tile, sample: false }, oldPlace(home.links.map(tile => tile.id), entry.among, entryId));
}

/* Spaces */

export const activeFolder = data => data.folders.find(folder => folder.id === data.activeFolderId) ?? data.folders[0] ?? null;
export const selectFolder = (data, folderId) => (data.activeFolderId === folderId ? data : { ...data, activeFolderId: folderId });
export const saveSetting = (data, name, value) => ({ ...data, settings: { ...data.settings, [name]: value } });
export const colorOf = (data, folder) => folder.color ?? WORLD_KEYS[Math.max(0, data.folders.findIndex(entry => entry.id === folder.id)) % WORLD_KEYS.length];
const unusedColor = data => { const used = data.folders.map(folder => colorOf(data, folder)); return WORLD_KEYS.find(key => !used.includes(key)) ?? WORLD_KEYS[data.folders.length % WORLD_KEYS.length]; };
/** Colors that came from position are written down before positions change. */
const keepColors = data => data.folders.map(folder => ({ ...folder, color: colorOf(data, folder) }));

const updateFolder = (data, folderId, change) => ({ ...data, folders: withOrder(data.folders.map(folder => (folder.id === folderId ? { ...folder, ...change(folder) } : folder))) });

export function saveFolder(data, { name, color }, folderId) {
  const clean = text(name, 60);
  if (!clean) throw new Error('Type a name for the space, like Taxes or Home.');
  const picked = WORLD_KEYS.includes(color) ? color : null;
  if (folderId) return updateFolder(data, folderId, () => ({ name: clean, ...(picked && { color: picked }) }));
  const folder = { id: id(), name: clean, emoji: '', createdAt: Date.now(), color: picked ?? unusedColor(data), links: [] };
  return { ...data, activeFolderId: folder.id, folders: withOrder([...data.folders, folder]) };
}
export const nextColor = unusedColor;
/** Anything saved before a space exists needs somewhere to go. */
export const ensureSpace = data => (data.folders.length ? data : saveFolder(data, { name: 'My space' }));
export function removeFolder(data, folderId) {
  const index = data.folders.findIndex(folder => folder.id === folderId);
  const folders = withOrder(keepColors(data).filter(folder => folder.id !== folderId));
  if (index < 0) return data;
  const kept = keepDeleted(data, { folder: { ...data.folders[index], color: colorOf(data, data.folders[index]) }, among: orderWithDeleted(data.folders, (data.deleted ?? []).filter(entry => entry.folder)) });
  return { ...kept, folders, activeFolderId: folders.some(folder => folder.id === data.activeFolderId) ? data.activeFolderId : folders[Math.min(index, folders.length - 1)]?.id ?? null };
}
export function placeFolder(data, folderId, to) {
  const folders = keepColors(data);
  const from = folders.findIndex(folder => folder.id === folderId);
  if (to === from || !folders[to]) return data;
  folders.splice(to, 0, ...folders.splice(from, 1));
  return { ...data, folders: withOrder(folders) };
}

/* Changing tiles */

export function findTile(data, tileId) {
  for (const folder of data.folders) {
    const index = folder.links.findIndex(tile => tile.id === tileId);
    if (index >= 0) return { tile: folder.links[index], folder, index };
  }
  return null;
}
/** A tile without a saved color takes one from its place, so neighbors differ. */
export const tintOf = (tile, index) => tile.tint ?? TINTS[index % TINTS.length];
function leastUsedTint(links) {
  const recent = links.slice(-2).map((tile, index) => tintOf(tile, links.length - Math.min(2, links.length) + index));
  const uses = tint => links.filter((tile, index) => tintOf(tile, index) === tint).length + (recent.includes(tint) ? 100 : 0);
  return [...TINTS].sort((a, b) => uses(a) - uses(b))[0];
}
const keepTints = links => links.map((tile, index) => ({ ...tile, tint: tintOf(tile, index) }));
const refuseRepeat = (folder, url, tileId) => { if (folder.links.some(tile => tile.url === url && tile.id !== tileId)) throw new Error(`${domainOf(url)} is already saved in ${folder.name}.`); };

/** Put an existing tile at a position in any space. Moving a sample tile makes it the person's own. */
export function placeTile(data, tileId, folderId, index = Infinity) {
  const from = findTile(data, tileId);
  const target = data.folders.find(folder => folder.id === folderId);
  if (!from || !target) return data;
  if (from.tile.url) refuseRepeat(target, from.tile.url, tileId);
  const { sample, ...own } = from.tile;
  const tile = { ...own, tint: tintOf(own, from.index) };
  return { ...data, folders: withOrder(data.folders.map(folder => {
    if (folder.id !== target.id && folder.id !== from.folder.id) return folder;
    const links = keepTints(folder.links).filter(entry => entry.id !== tileId);
    if (folder.id === target.id) links.splice(index, 0, tile);
    return { ...folder, links };
  })) };
}
export function stepTile(data, tileId, step) {
  const from = findTile(data, tileId);
  const to = from ? from.index + step : -1;
  return to < 0 || to >= from.folder.links.length ? data : placeTile(data, tileId, from.folder.id, to);
}
export function addTile(data, folderId, tile, index = Infinity) {
  const folder = data.folders.find(entry => entry.id === folderId);
  if (!folder) throw new Error('Choose a space.');
  const added = normalizeTile({ tint: leastUsedTint(folder.links), ...tile, id: tile.id ?? id() });
  if (!added) throw new Error('That tile can’t be added.');
  if (added.url) refuseRepeat(folder, added.url);
  return updateFolder(data, folderId, entry => { const links = keepTints(entry.links); links.splice(index, 0, added); return { links }; });
}
/** Changing a sample tile makes it the person's own. */
export function patchTile(data, tileId, patch) {
  const found = findTile(data, tileId);
  if (!found) return data;
  return updateFolder(data, found.folder.id, folder => ({ links: folder.links.map(tile => (tile.id === tileId ? normalizeTile({ ...tile, sample: false, ...patch }) : tile)) }));
}
export function removeTile(data, tileId) {
  const found = findTile(data, tileId);
  if (!found) return data;
  return removeTiles(data, found.folder, tile => tile.id === tileId);
}
function removeTiles(data, folder, isGoing) {
  const links = keepTints(folder.links);
  const among = orderWithDeleted(links, deletedFrom(data, folder.id));
  const entries = links.filter(isGoing).map(tile => ({ tile, folderId: folder.id, folderName: folder.name, among }));
  return entries.length ? updateFolder(keepDeleted(data, ...entries), folder.id, () => ({ links: links.filter(tile => !isGoing(tile)) })) : data;
}
/** Clear the sample tiles out of every space. Anything the person added, moved or changed stays. */
export const removeSamples = data => data.folders.reduce((next, folder) => removeTiles(next, folder, tile => tile.sample), data);
/** Bigger or smaller, through the sizes this tile allows. */
export function stepSize(data, tileId, step) {
  const { tile } = findTile(data, tileId);
  const sizes = sizesFor(tile);
  return patchTile(data, tileId, { size: sizes[Math.min(sizes.length - 1, Math.max(0, sizes.indexOf(sizeOf(tile)) + step))] });
}
export const toggleItem = (data, tileId, itemId) => patchTile(data, tileId, { items: findTile(data, tileId).tile.items.map(item => (item.id === itemId ? { ...item, done: !item.done } : item)) });
/** Adding an item twice, as a retry or from a recovered draft, adds it once. */
export function addItem(data, tileId, item) {
  const list = findTile(data, tileId)?.tile;
  return !list || list.items.some(entry => entry.id === item.id) ? data : patchTile(data, tileId, { items: [...list.items, item] });
}

/** Add or edit a link, moving it when its space changed. The same address is only kept once per space. */
export function saveLink(data, input, linkId) {
  const url = safeUrl(input.url);
  if (!url) throw new Error('Enter a full web address, like example.com.');
  const folder = data.folders.find(entry => entry.id === input.folderId);
  if (!folder) throw new Error('Choose a space.');
  const named = text(input.title, 120);
  const others = folder.links.filter(tile => tile.id !== linkId);
  const fields = { title: named || guessName(others, url, { readable: input.readable }), url, ...(input.notes !== undefined && { notes: input.notes }), ...(input.mark !== undefined && { mark: input.mark }) };
  if (!linkId) return addTile(data, folder.id, { ...fields, id: input.id });
  refuseRepeat(folder, url, linkId);
  const next = patchTile(data, linkId, fields);
  return findTile(data, linkId).folder.id === folder.id ? next : placeTile(next, linkId, folder.id);
}
export const markOpened = (data, linkIds) => ({ ...data, folders: data.folders.map(folder => ({ ...folder, links: folder.links.map(tile => (linkIds.includes(tile.id) ? { ...tile, lastOpened: Date.now(), opens: (tile.opens ?? 0) + 1 } : tile)) })) });

export function addLines(data, folderId, source, { readable = false } = {}) {
  let added = 0;
  const skipped = [];
  for (const entry of parseLines(source)) {
    try { data = saveLink(data, { title: entry.title, url: entry.url, folderId, readable }); added += 1; } catch { skipped.push(entry.line); }
  }
  return { data, added, skipped };
}
/* Unfinished writing */

/**
 * Bring back writing that had not reached storage when the page closed. A note's draft lists the texts it was
 * written over: if the saved note is none of those, someone has changed it since, so the draft becomes its own note.
 */
export function applyDraft(data, tileId, draft) {
  const found = findTile(data, tileId);
  if (!found) return data;
  if (draft.item) return found.tile.kind === 'list' ? addItem(data, tileId, draft.item) : data;
  if (found.tile.kind !== 'note' || typeof draft.text !== 'string' || found.tile.text === draft.text) return data;
  if (draft.over?.includes(found.tile.text)) return patchTile(data, tileId, { text: draft.text });
  return addTile(data, found.folder.id, { kind: 'note', text: draft.text }, found.index + 1);
}

/* Undo */

const contentsOf = (data, folder) => JSON.stringify([folder.name, colorOf(data, folder), folder.links.map(({ order, ...tile }, index) => ({ ...tile, tint: tintOf(tile, index) }))]);

/**
 * An earlier state, as undo should show it: the look of the app and how often links were opened stay as they are
 * now, and so does the open space, unless what came back is only somewhere else.
 */
export function bringBack(earlier, now) {
  const habits = new Map(now.folders.flatMap(folder => folder.links).map(tile => [tile.id, tile]));
  const data = { ...earlier, settings: now.settings, folders: earlier.folders.map(folder => ({ ...folder, links: folder.links.map(tile => {
    const latest = habits.get(tile.id);
    return latest?.lastOpened ? { ...tile, lastOpened: latest.lastOpened, ...(latest.opens && { opens: latest.opens }) } : tile;
  }) })) };
  const before = new Map(now.folders.map(folder => [folder.id, contentsOf(now, folder)]));
  const changed = data.folders.filter(folder => before.get(folder.id) !== contentsOf(data, folder)).map(folder => folder.id);
  const open = now.activeFolderId;
  const stay = data.folders.some(folder => folder.id === open) && (!changed.length || changed.includes(open));
  return { ...data, activeFolderId: stay ? open : changed[0] ?? earlier.activeFolderId };
}
