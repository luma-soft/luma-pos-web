/**
 * Shared IndexedDB access for the queues that hold sales, payments and
 * checklists not yet accepted by the server.
 *
 * Every call opens and closes its own connection: iOS drops connections of a
 * backgrounded app, and one left open in another tab would block an upgrade.
 */
export type QueueDatabase = {
  name: string;
  version: number;
  upgrade: (request: IDBOpenDBRequest, event: IDBVersionChangeEvent) => void;
};

const RECORDED_EVENT = "luma:offline-recorded";

/** The server recorded something queued on this device: debts and lists on screen are behind now. */
export function notifyQueueRecorded() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RECORDED_EVENT));
}

/** Calls `listener` after this tab had queued sales or payments recorded, whichever screen sent them. */
export function onQueueRecorded(listener: () => void): () => void {
  window.addEventListener(RECORDED_EVENT, listener);
  return () => window.removeEventListener(RECORDED_EVENT, listener);
}

function openDatabase({ name, version, upgrade }: QueueDatabase): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open(name, version);
    let gaveUp = false;
    request.onupgradeneeded = (event) => upgrade(request, event);
    request.onsuccess = () => {
      const db = request.result;
      if (gaveUp) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => resolve(null);
    // Another tab still holds the old version: report "not saved" instead of
    // leaving the cashier waiting for a checkout that never answers.
    request.onblocked = () => { gaveUp = true; resolve(null); };
  });
}

/** Runs `operation` in one transaction; null when storage is unavailable or the commit failed. */
async function transact<T>(
  database: QueueDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore, done: (value: T | null) => void) => void,
): Promise<T | null> {
  const db = await openDatabase(database);
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    let result: T | null = null;
    // "strict": a queued sale is on disk before the cashier sees it as saved.
    const transaction = db.transaction(storeName, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
    transaction.oncomplete = () => { db.close(); resolve(result); };
    transaction.onabort = () => { db.close(); resolve(null); };
    operation(transaction.objectStore(storeName), (value) => { result = value; });
  }).catch(() => {
    db.close();
    return null;
  });
}

/** One request; resolves to its result once the transaction has committed. */
export function runQueueRequest<T>(
  database: QueueDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest,
): Promise<T | null> {
  return transact<T>(database, storeName, mode, (store, done) => {
    const request = operation(store);
    request.onsuccess = () => done(request.result == null ? null : request.result as T);
  });
}

/**
 * Changes one stored record in a single transaction, so a record another tab
 * removed meanwhile is never written back. Null when it no longer exists.
 */
export function updateQueueRecord<T>(
  database: QueueDatabase,
  storeName: string,
  key: string,
  change: (record: T) => T,
): Promise<T | null> {
  return transact<T>(database, storeName, "readwrite", (store, done) => {
    const request = store.get(key);
    request.onsuccess = () => {
      if (request.result == null) return;
      const updated = change(request.result as T);
      store.put(updated);
      done(updated);
    };
  });
}

/** Runs `task` unless another tab is already doing the same work. */
export async function withQueueLock<T>(name: string, busy: T, task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return task();
  return locks.request(name, { ifAvailable: true }, (lock) => lock ? task() : busy);
}
