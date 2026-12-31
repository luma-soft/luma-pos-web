/**
 * Offline cold-launch data for the web app.
 *
 * The service worker never caches personalized HTML. Instead:
 * - every signed-in screen records the current session (store/user/role
 *   scope ids, no business data) in localStorage, so the public `/offline`
 *   shell knows whose on-device data to open;
 * - what the POS opens with is saved in IndexedDB, keyed by that scope, so the
 *   shell can render the POS without a server, even if POS was never opened.
 * - recent orders and the customer list (ids, totals, contact fields) are
 *   refreshed every few minutes by the signed-in app for the offline Orders
 *   and Customers screens.
 * - Overview, Reports, returns/quotes/bookings and suppliers ("insights")
 *   are refreshed every half hour, each part only for roles that can open the
 *   matching online screen.
 * Inventory reads the Product Catalog that is already persisted per scope.
 *
 * Respects the per-device offline switch; logout and turning the switch off
 * wipe both the session pointer and the POS snapshots.
 */
import { isOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import type { OfflineListsPayload } from "@/app/offline/lists-snapshot";
import type { OfflineInsightsPayload } from "@/app/offline/insights-snapshot";

const DB_NAME = "pos-offline-boot";
const DB_VERSION = 2;
const STORE = "snapshots";
const LISTS_STORE = "lists";
export const OFFLINE_LISTS_REFRESH_MS = 10 * 60_000;
/** Reports are many queries; they are refreshed less often than orders. */
export const OFFLINE_INSIGHTS_REFRESH_MS = 30 * 60_000;
const SESSION_KEY = "luma.offline.session.v1";
const LEGACY_LAST_SCOPE_KEY = "luma.pos.offline-boot.last-scope.v1";
export const POS_BOOT_SNAPSHOT_VERSION = 1;
export const OFFLINE_SHELL_PATH = "/offline";

export type OfflineSession = {
  scopeId: string;
  userId: string;
  role: string;
  initialDefaultSort: string;
};

export type OfflineListsSnapshot = OfflineListsPayload & {
  scopeId: string;
  userId: string;
  savedAt: string;
};

export type OfflineInsightsSnapshot = OfflineInsightsPayload & {
  scopeId: string;
  userId: string;
  savedAt: string;
};

export type PosBootSnapshot<P = unknown> = {
  version: number;
  scopeId: string;
  userId: string;
  savedAt: string;
  props: P;
};

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      if (!request.result.objectStoreNames.contains(LISTS_STORE)) request.result.createObjectStore(LISTS_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function transact<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest | void, storeName = STORE): Promise<T | null> {
  return openDatabase().then((database) => new Promise<T | null>((resolve) => {
    if (!database) return resolve(null);
    let result: T | null = null;
    const transaction = database.transaction(storeName, mode);
    const request = fn(transaction.objectStore(storeName));
    if (request) request.onsuccess = () => { result = (request.result as T) ?? null; };
    transaction.oncomplete = () => { database.close(); resolve(result); };
    transaction.onabort = transaction.onerror = () => { database.close(); resolve(null); };
  }));
}

/** Goes up whenever the saved data is wiped, so refresh times noted before no longer count. */
export let offlineDataEpoch = 0;

function removeSessionPointer() {
  offlineDataEpoch += 1;
  try {
    window.localStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(LEGACY_LAST_SCOPE_KEY);
  } catch {
    // Storage blocked.
  }
}

/** Called by signed-in layouts; stores ids only, never business data. */
export function saveOfflineSession(session: OfflineSession): boolean {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return false;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function readOfflineSession(): OfflineSession | null {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? "null") as Partial<OfflineSession> | null;
    if (!parsed || typeof parsed.scopeId !== "string" || typeof parsed.userId !== "string" || typeof parsed.role !== "string") return null;
    return {
      scopeId: parsed.scopeId,
      userId: parsed.userId,
      role: parsed.role,
      initialDefaultSort: typeof parsed.initialDefaultSort === "string" ? parsed.initialDefaultSort : "",
    };
  } catch {
    return null;
  }
}

export async function savePosBootSnapshot<P>(snapshot: Omit<PosBootSnapshot<P>, "version" | "savedAt">): Promise<boolean> {
  if (!isCurrentSession(snapshot.scopeId)) return false;
  const record: PosBootSnapshot<P> = { ...snapshot, version: POS_BOOT_SNAPSHOT_VERSION, savedAt: new Date().toISOString() };
  try {
    await transact("readwrite", (store) => store.put(record, snapshot.scopeId));
    return true;
  } catch {
    // Structured clone or quota failure: the online POS keeps working.
    return false;
  }
}

export async function readPosBootSnapshot<P>(scopeId: string): Promise<PosBootSnapshot<P> | null> {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return null;
  const snapshot = await transact<PosBootSnapshot<P>>("readonly", (store) => store.get(scopeId));
  if (!snapshot || snapshot.version !== POS_BOOT_SNAPSHOT_VERSION || snapshot.scopeId !== scopeId) return null;
  return snapshot;
}

/** False once this user signed out: a refresh still running then must not save their data again. */
function isCurrentSession(scopeId: string) {
  return readOfflineSession()?.scopeId === scopeId;
}

export async function saveOfflineLists(snapshot: Omit<OfflineListsSnapshot, "savedAt">): Promise<boolean> {
  if (!isCurrentSession(snapshot.scopeId)) return false;
  const record: OfflineListsSnapshot = { ...snapshot, savedAt: new Date().toISOString() };
  try {
    await transact("readwrite", (store) => store.put(record, snapshot.scopeId), LISTS_STORE);
    return true;
  } catch {
    return false;
  }
}

export async function readOfflineLists(scopeId: string): Promise<OfflineListsSnapshot | null> {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return null;
  const snapshot = await transact<OfflineListsSnapshot>("readonly", (store) => store.get(scopeId), LISTS_STORE);
  return snapshot && snapshot.scopeId === scopeId && Array.isArray(snapshot.orders) ? snapshot : null;
}

const insightsKey = (scopeId: string) => `insights:${scopeId}`;

export async function saveOfflineInsights(snapshot: Omit<OfflineInsightsSnapshot, "savedAt">): Promise<boolean> {
  if (!isCurrentSession(snapshot.scopeId)) return false;
  const record: OfflineInsightsSnapshot = { ...snapshot, savedAt: new Date().toISOString() };
  try {
    await transact("readwrite", (store) => store.put(record, insightsKey(snapshot.scopeId)), LISTS_STORE);
    return true;
  } catch {
    return false;
  }
}

export async function readOfflineInsights(scopeId: string): Promise<OfflineInsightsSnapshot | null> {
  if (typeof window === "undefined" || !isOfflineSyncEnabled()) return null;
  const snapshot = await transact<OfflineInsightsSnapshot>("readonly", (store) => store.get(insightsKey(scopeId)), LISTS_STORE);
  return snapshot && snapshot.scopeId === scopeId ? snapshot : null;
}

function deleteWhereUser(storeName: string, userId: string) {
  return transact("readwrite", (store) => {
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if ((cursor.value as { userId?: string } | undefined)?.userId === userId) cursor.delete();
      cursor.continue();
    };
  }, storeName);
}

export async function clearPosBootSnapshotsForUser(userId: string): Promise<void> {
  await deleteWhereUser(STORE, userId);
  await deleteWhereUser(LISTS_STORE, userId);
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    const session = raw ? JSON.parse(raw) as Partial<OfflineSession> : null;
    if (!session || session.userId === userId) removeSessionPointer();
  } catch {
    removeSessionPointer();
  }
}

export async function clearAllPosBootSnapshots(): Promise<void> {
  await transact("readwrite", (store) => store.clear());
  await transact("readwrite", (store) => store.clear(), LISTS_STORE);
  removeSessionPointer();
}

let warmedThisPage = false;

function askToWarm() {
  navigator.serviceWorker.ready
    .then((registration) => registration.active?.postMessage({ type: "warm-offline-shell" }))
    .catch(() => { warmedThisPage = false; });
}

/** Ask the service worker to (re)cache the public offline shell and its assets. */
export function warmOfflineShell(): void {
  if (warmedThisPage || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  warmedThisPage = true;
  askToWarm();
  // An updated worker may have dropped what the previous one cached.
  navigator.serviceWorker.addEventListener("controllerchange", askToWarm);
}
