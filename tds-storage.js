(() => {
  const DB_NAME = 'tds-local-data';
  const DB_VERSION = 1;
  const STORE_NAME = 'records';

  const supportsIndexedDb = () => 'indexedDB' in window;
  // A copy kept in localStorage while the database can't be written. It carries its time, so a reload can tell
  // whether it is newer than the database's record. Plain values (from before the database) count as oldest.
  const COPY = 'tds:copy';
  const NO_DB = Symbol('no database');

  let dbPromise = null;

  function openDb() {
    if (!supportsIndexedDb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    const opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // Safari drops the connection when a page sits in the background. The next call opens a fresh one
        // instead of writing to a dead connection forever.
        const forget = () => { if (dbPromise === opening) dbPromise = null; };
        db.onclose = forget;
        db.onversionchange = () => { forget(); db.close(); };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    });
    dbPromise = opening;
    opening.catch(() => { if (dbPromise === opening) dbPromise = null; });
    return opening;
  }

  function transact(db, mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = action(store);
      let result;

      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  }

  // Runs one request against the database. NO_DB means there is no database to use at all; an error means the
  // database is there but the request failed twice (once more on a freshly opened connection).
  async function inDb(mode, action) {
    let db;
    try {
      db = await openDb();
    } catch {
      return NO_DB;
    }
    if (!db) return NO_DB;
    try {
      return await transact(db, mode, action);
    } catch {
      if (dbPromise) {
        const stale = await dbPromise.catch(() => null);
        dbPromise = null;
        try { stale?.close(); } catch { /* Already gone. */ }
      }
      const fresh = await openDb();
      if (!fresh) throw new Error('IndexedDB unavailable');
      return transact(fresh, mode, action);
    }
  }

  function readLocal(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed[COPY] === 1 && 'value' in parsed) {
        return { value: parsed.value, at: Number(parsed.at) || 0, copy: true };
      }
      return { value: parsed, at: -Infinity, copy: false };
    } catch {
      return undefined;
    }
  }

  function writeLocal(key, value, at) {
    try {
      localStorage.setItem(key, JSON.stringify({ [COPY]: 1, value, at }));
      return true;
    } catch {
      return false;
    }
  }

  function dropLocal(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  async function get(key, fallback) {
    let record;
    let read = false;
    try {
      const found = await inDb('readonly', store => store.get(key));
      if (found !== NO_DB) {
        read = true;
        if (found && Object.prototype.hasOwnProperty.call(found, 'value')) record = found;
      }
    } catch {
      // The database is there but can't be read right now. Use what this page has, and don't write over it.
    }

    const local = readLocal(key);
    const recordAt = record ? Date.parse(record.updatedAt) || 0 : -Infinity;
    if (local && (!record || local.at > recordAt)) {
      // A newer copy (saved while the database couldn't be written) or a value from before the database:
      // move it into the database, but only when the database answered, so nothing newer is overwritten.
      if (read) set(key, local.value);
      return local.value;
    }
    if (record) return record.value;
    return fallback;
  }

  async function set(key, value) {
    const at = Date.now();
    try {
      const done = await inDb('readwrite', store => store.put({
        key,
        value,
        updatedAt: new Date(at).toISOString()
      }));
      if (done !== NO_DB) {
        // The database has the newest value now, so an older copy must not come back on the next load.
        if (readLocal(key)) dropLocal(key);
        return true;
      }
    } catch {
      // The database refused the write. Keep a dated copy; get() prefers it while it is the newer one.
    }
    return writeLocal(key, value, at);
  }

  async function remove(key) {
    let removed = true;
    try {
      await inDb('readwrite', store => store.delete(key));
    } catch {
      removed = false;
    }
    if (readLocal(key) && !dropLocal(key)) removed = false;
    return removed;
  }

  async function persist() {
    if (!navigator.storage?.persist) return false;
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }

  async function persisted() {
    if (!navigator.storage?.persisted) return false;
    try {
      return await navigator.storage.persisted();
    } catch {
      return false;
    }
  }

  async function estimate() {
    if (!navigator.storage?.estimate) return null;
    try {
      return await navigator.storage.estimate();
    } catch {
      return null;
    }
  }

  window.TDSStorage = {
    get,
    set,
    remove,
    persist,
    persisted,
    estimate
  };
})();
