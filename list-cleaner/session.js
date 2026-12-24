/** The open list and everything decided about it, with undo. Held in memory only: nothing is stored or sent. */
import { allFixes, cleanTable, columnRules, findLookalikes, readList } from './engine.js';

const HISTORY_LIMIT = 200;

export function createSession() {
  const listeners = new Set();
  let list = null;
  let past = [];
  let future = [];
  let result = null;
  let pairs = null;
  let unsaved = false;

  function show(next) {
    list = next;
    result = cleanTable(list.source, list.fixes, list.edits, list);
    pairs = null;
    listeners.forEach(listener => listener());
  }
  function step(from, to) {
    if (!from.length) return false;
    to.push(list);
    unsaved = list.own;
    show(from.pop());
    return true;
  }
  function load({ input, name, own }, choices, before) {
    const source = readList(input, choices);
    const fresh = {
      input, name, own, source, fixes: allFixes(), rules: columnRules(source),
      edits: new Map(), accepted: new Set(), merged: new Map(), kept: new Set(), apart: new Set(), skipped: new Set(), opened: new Set(),
      combined: new Map()
    };
    fresh.first = cleanTable(source, fresh.fixes, fresh.edits, fresh);
    past = before;
    future = [];
    unsaved = own && Object.values(fresh.first.counts).some(Boolean);
    show(fresh);
  }

  return {
    get list() { return list; },
    get result() { return result; },
    /** Rows that look alike, worked out the first time someone needs them after a change. */
    get pairs() { return pairs ??= findLookalikes(result.rows, result.types, list.apart); },
    get unsaved() { return unsaved; },
    /** Whether there is a change to take back. */
    get canUndo() { return past.length > 0; },
    subscribe(listener) { listeners.add(listener); },

    /** Throws with a plain explanation if the list can't be read, and leaves the current one alone. */
    open(input, name, { own = true } = {}) { load({ input, name, own }, {}, []); },
    /** Read the same list again, with someone's own answer about which row holds the column names. This can be undone. */
    readAgain(choices) { load(list, { header: list.source.header, titles: list.source.titles, ...choices }, [...past, list]); },
    change(patch) {
      past = [...past, list].slice(-HISTORY_LIMIT);
      future = [];
      unsaved = list.own;
      show({ ...list, ...patch });
    },
    undo: () => step(past, future),
    redo: () => step(future, past),
    /** Only counts if nothing has changed since that version was saved. */
    markSaved(saved) { if (saved === list) unsaved = false; },
    close() { list = result = pairs = null; past = []; future = []; unsaved = false; }
  };
}

/**
 * Set several cells at once. A value that matches what cleaning already gives is no longer an edit.
 * Exact repeats that were removed get the same values, or correcting a row would bring its old copy back.
 */
export function withEdits(list, result, cells) {
  const edits = new Map(list.edits);
  const accepted = new Set(list.accepted);
  const combined = new Map(list.combined);
  const repeats = result.removed.filter(row => row.reason === 'repeat');
  const copied = repeats.length ? cells.flatMap(cell => repeats.filter(row => row.into === cell.row).map(row => ({ ...cell, row: row.index }))) : [];
  for (const { row, column, value } of [...cells, ...copied]) {
    const key = `${row}:${column}`;
    if (value !== result.all[row].cells[column]) combined.delete(key);
    if (value === result.all[row].automatic[column]) edits.delete(key); else edits.set(key, value);
    if (value !== result.all[row].cells[column]) accepted.delete(key);
  }
  return { edits, accepted, combined };
}

/** Combine row `from` into row `into`. Exact repeats of either one go with them, so old copies don't come back. */
export function withMerge(list, result, from, into, cells) {
  const merged = new Map(list.merged).set(from, into);
  for (const row of result.removed) if (row.into === from || row.into === into) merged.set(row.index, into);
  const patch = withEdits(list, result, cells);
  for (const { row, column, value } of cells) if (value !== result.all[row].cells[column]) patch.combined.set(`${row}:${column}`, from);
  return { ...patch, merged };
}
