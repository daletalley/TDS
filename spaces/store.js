/**
 * Holds the spaces, saves every change, and can undo and redo. Small changes such as which space is open, or
 * when a link was last used, are saved quietly: they can't be undone and don't move another open tab.
 * `bringBack(earlier, now)` keeps such things as they are now when an earlier state comes back.
 */
const HISTORY_LIMIT = 50;

export function createBoardStore({ storage, key, initial, restore, bringBack }) {
  let data = null;
  let past = [];
  let future = [];
  let lastMerge = null;
  let queue = Promise.resolve();
  const listeners = new Set();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(key) : null;
  const publish = () => listeners.forEach(listener => listener(data));

  const save = async next => {
    let saved = false;
    try { saved = await storage.set(key, next) === true; } catch { /* Reported below. */ }
    if (!saved) throw new Error('Couldn’t save in this browser. Nothing was changed.');
    data = next;
  };
  const enqueue = task => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };
  channel?.addEventListener('message', () => enqueue(async () => {
    const next = restore(await storage.get(key));
    if (!next) return;
    const open = data.activeFolderId;
    data = next.folders.some(folder => folder.id === open) ? { ...next, activeFolderId: open } : next;
    past = []; future = [];
    publish();
  }));
  const step = (from, to) => enqueue(async () => {
    if (!from().length) return false;
    const before = data;
    const { data: earlier, label } = from().at(-1);
    await save(bringBack(earlier, before));
    from().pop();
    to().push({ data: before, label });
    lastMerge = null;
    channel?.postMessage('changed');
    publish();
    return { label };
  });

  return {
    get data() { return data; },
    subscribe: listener => listeners.add(listener),
    /** Resolves to true on a first visit. The starting data is saved then, so its ids stay the same. */
    load: () => enqueue(async () => {
      const saved = restore(await storage.get(key));
      data = saved ?? initial();
      if (!saved) try { await save(data); } catch { /* Shown anyway. The first real change will report it. */ }
      publish();
      return !saved;
    }),
    /** `label` says what undo would undo. Changes sharing a `merge` name, such as one stretch of typing, undo together. */
    commit: (change, { quiet = false, merge = null, label = 'last change' } = {}) => enqueue(async () => {
      const before = data;
      const next = change(before);
      if (next === before) return;
      await save(next);
      if (!quiet) {
        if (!merge || merge !== lastMerge) past = [...past, { data: before, label }].slice(-HISTORY_LIMIT);
        lastMerge = merge;
        future = [];
        channel?.postMessage('changed');
      }
      publish();
    }),
    /** Both resolve to what was undone or redone, as { label }, or false when there is nothing left. */
    undo: () => step(() => past, () => future),
    redo: () => step(() => future, () => past)
  };
}
