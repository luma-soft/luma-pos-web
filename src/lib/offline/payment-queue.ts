/**
 * Invoice payments collected while the server was unreachable (offline shell).
 *
 * Each entry carries the `clientRequestId` the backend's addPayment already
 * deduplicates on, plus the time the money was taken (`occurredAt`). Sending an
 * entry again after a lost response therefore never records the money twice:
 * the backend answers with the payment it already has.
 */
import type { AddPaymentInput } from "@backend/lib/schemas/order";

const DATABASE_NAME = "luma-payment-offline";
const DATABASE_VERSION = 1;
const STORE = "payments";

export type QueuedPayment = {
  storageId: string;
  scopeId: string;
  localId: string;
  orderId: string;
  orderCode: string;
  customerName: string | null;
  payload: AddPaymentInput & { clientRequestId: string; occurredAt: Date };
  savedAt: number;
  failed?: boolean;
  /** Message key from the backend, e.g. orders.errors.amountExceedsRemaining. */
  errorKey?: string;
};

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "storageId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    const transaction = db.transaction(STORE, mode);
    const request = operation(transaction.objectStore(STORE));
    let succeeded = false;
    let result: T | null = null;
    request.onsuccess = () => {
      succeeded = true;
      result = request.result == null ? null : request.result as T;
    };
    request.onerror = () => { succeeded = false; };
    transaction.oncomplete = () => resolve(succeeded ? result : null);
    transaction.onerror = transaction.onabort = () => resolve(null);
  }).catch(() => null);
}

const CHANGE_EVENT = "luma:offline-payments";

function notifyChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Calls `listener` whenever this tab queues, syncs or drops a payment. */
export function onQueuedPaymentsChange(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

export async function getQueuedPayments(scopeId: string): Promise<QueuedPayment[]> {
  const all = await run<QueuedPayment[]>("readonly", (store) => store.getAll());
  return (all ?? []).filter((entry) => entry.scopeId === scopeId).sort((a, b) => a.savedAt - b.savedAt);
}

export async function enqueuePayment(
  scopeId: string,
  entry: Omit<QueuedPayment, "storageId" | "scopeId" | "localId" | "savedAt" | "payload"> & {
    payload: AddPaymentInput;
  },
): Promise<boolean> {
  const localId = crypto.randomUUID();
  const record: QueuedPayment = {
    ...entry,
    payload: { ...entry.payload, clientRequestId: `web-offline-payment:${localId}`, occurredAt: new Date() },
    storageId: `${scopeId}:${localId}`,
    scopeId,
    localId,
    savedAt: Date.now(),
  };
  const saved = await run<IDBValidKey>("readwrite", (store) => store.put(record));
  notifyChange();
  return saved != null;
}

export async function removeQueuedPayment(storageId: string): Promise<void> {
  await run("readwrite", (store) => store.delete(storageId));
  notifyChange();
}

async function markFailed(entry: QueuedPayment, errorKey: string) {
  await run("readwrite", (store) => store.put({ ...entry, failed: true, errorKey }));
  notifyChange();
}

/** Errors that may pass on their own (session, server); the entry stays queued. */
const RETRY_LATER = new Set(["errors.unauthorized", "errors.serverError"]);
let flushing = false;

/**
 * Sends queued payments in the order they were taken. Stops at the first
 * network or server error and keeps the rest for the next attempt; a business
 * rejection (the invoice was paid or cancelled meanwhile) marks only that entry
 * failed so the cashier can see it. Returns how many were recorded.
 */
export async function flushQueuedPayments(
  scopeId: string,
  send: (payload: QueuedPayment["payload"]) => Promise<{ ok: true } | { ok: false; error: string }>,
): Promise<number> {
  if (flushing || typeof navigator === "undefined" || !navigator.onLine) return 0;
  flushing = true;
  let recorded = 0;
  try {
    for (const entry of await getQueuedPayments(scopeId)) {
      if (entry.failed) continue;
      let result: Awaited<ReturnType<typeof send>>;
      try {
        result = await send(entry.payload);
      } catch {
        break;
      }
      if (result.ok) {
        await removeQueuedPayment(entry.storageId);
        recorded += 1;
      } else if (RETRY_LATER.has(result.error)) {
        break;
      } else {
        await markFailed(entry, result.error);
      }
    }
  } finally {
    flushing = false;
  }
  return recorded;
}
