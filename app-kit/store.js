/** Holds an app's data, saves every change, and can undo. A change that cannot be saved is not shown. */
const UNDO_LIMIT = 30;

/**
 * @param key      where this app's data lives in browser storage
 * @param initial  builds the starting data on a first visit
 * @param restore  turns whatever was saved into current data, or returns null if it is unusable
 */
export function createStore({ storage, key, initial, restore }) {
  let data = null;
  let history = [];
  let queue = Promise.resolve();
  const listeners = new Set();
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(key) : null;
  const publish = () => listeners.forEach(listener => listener(data));

  const read = async () => {
    data = await restore(await storage.get(key)) ?? data ?? initial();
    publish();
  };
  const save = async next => {
    if (await storage.set(key, next) !== true) throw new Error('Couldn’t save in this browser. Nothing was changed.');
    data = next;
    channel?.postMessage('changed');
  };
  // Changes run one at a time, each against the latest saved data.
  const enqueue = task => {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  };
  // Another tab saved: show its version, and drop undo steps that no longer apply.
  channel?.addEventListener('message', () => enqueue(() => { history = []; return read(); }));

  return {
    get data() { return data; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    load: () => enqueue(read),
    commit: change => enqueue(async () => {
      const before = data;
      await save(change(before));
      history = [...history, before].slice(-UNDO_LIMIT);
      publish();
    }),
    undo: () => enqueue(async () => {
      if (!history.length) return;
      await save(history.at(-1));
      history = history.slice(0, -1);
      publish();
    })
  };
}
