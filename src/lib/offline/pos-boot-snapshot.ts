/**
 * Offline cold-launch data for the POS screen.
 *
 * The service worker never caches personalized HTML. Instead the online POS
 * saves the props it was rendered with here (IndexedDB, keyed by the
 * store/user/role scope), and the public `/pos-offline` shell renders the POS
 * from this snapshot when the server cannot be reached. The pointer to the
 * last used scope lives in localStorage so the shell knows which one to open.
 *
 * Respects the per-device offline switch; logout and turning the switch off
 * wipe the snapshots.
 */
import { isOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";

const DB_NAME = "pos-offline-boot";
const DB_VERSION = 1;
const STORE = "snapshots";
const LAST_SCOPE_KEY = "luma.pos.offline-boot.last-scope.v1";
export const POS_BOOT_SNAPSHOT_VERSION = 1;
export const POS_OFFLINE_SHELL_PATH = "/pos-offline";

export type PosBootSnapshot<P = unknown> = {
  version: number;
  scopeId: string;
  userId: string;
  role: string;
  initialDefaultSort: string;
  savedAt: string;
  props: P;
};

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function transact<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest | void): Promise<T | null> {
  return openDatabase().then((database) => new Promise<T | null>((resolve) => {
    if (!database) return resolve(null);
    let result: T | null = null;
    const transaction = database.transaction(STORE, mode);
    const request = fn(transaction.objectStore(STORE));
    if (request) request.onsuccess = () => { result = (request.result as T) ?? null; };
    transaction.oncomplete = () => { database.close(); resolve(result); };
    transaction.onabort = transaction.onerror = () => { database.close(); resolve(null); };
  }));
}

function readLastScope(): string | null {
  try {
    return window.localStorage.getItem(LAST_SCOPE_KEY);
  } catch {
    return null;
  }
}

export async function savePosBootSnapshot<P>(snapshot: Omit<PosBootSnapshot<P>, "version" | "savedAt">): Promise<boolean> {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return false;
  const record: PosBootSnapshot<P> = { ...snapshot, version: POS_BOOT_SNAPSHOT_VERSION, savedAt: new Date().toISOString() };
  try {
    await transact("readwrite", (store) => store.put(record, snapshot.scopeId));
  } catch {
    // Structured clone or quota failure: the online POS keeps working.
    return false;
  }
  try {
    window.localStorage.setItem(LAST_SCOPE_KEY, snapshot.scopeId);
  } catch {
    return false;
  }
  return true;
}

export async function readLastPosBootSnapshot<P>(): Promise<PosBootSnapshot<P> | null> {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return null;
  const scopeId = readLastScope();
  if (!scopeId) return null;
  const snapshot = await transact<PosBootSnapshot<P>>("readonly", (store) => store.get(scopeId));
  if (!snapshot || snapshot.version !== POS_BOOT_SNAPSHOT_VERSION || snapshot.scopeId !== scopeId) return null;
  return snapshot;
}

export async function clearPosBootSnapshotsForUser(userId: string): Promise<void> {
  await transact("readwrite", (store) => {
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if ((cursor.value as PosBootSnapshot | undefined)?.userId === userId) cursor.delete();
      cursor.continue();
    };
  });
  try {
    const last = readLastScope();
    if (last && last.split(":")[1] === userId) window.localStorage.removeItem(LAST_SCOPE_KEY);
  } catch {
    // Storage blocked: the snapshot itself is already gone.
  }
}

export async function clearAllPosBootSnapshots(): Promise<void> {
  await transact("readwrite", (store) => store.clear());
  try {
    window.localStorage.removeItem(LAST_SCOPE_KEY);
  } catch {
    // Storage blocked.
  }
}

let warmedThisPage = false;

/** Ask the service worker to (re)cache the public offline shell and its assets. */
export function warmPosOfflineShell(): void {
  if (warmedThisPage || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  warmedThisPage = true;
  navigator.serviceWorker.ready
    .then((registration) => registration.active?.postMessage({ type: "warm-pos-shell" }))
    .catch(() => { warmedThisPage = false; });
}
