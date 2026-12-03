/**
 * Money collected while the server was unreachable (offline shell): invoice
 * payments (addPayment) and customer debt receipts (collectCustomerReceivable).
 *
 * Each entry carries the `clientRequestId` both backend commands already
 * deduplicate on, plus the time the money was taken. Sending an entry again
 * after a lost response therefore never records the money twice: the backend
 * answers with the record it already has.
 */
import type { AddPaymentInput } from "@backend/lib/schemas/order";
import type { CollectReceivableInput } from "@backend/lib/receivables/service-core";

const DATABASE_NAME = "luma-payment-offline";
const DATABASE_VERSION = 1;
const STORE = "payments";

type QueuedBase = {
  storageId: string;
  scopeId: string;
  localId: string;
  customerName: string | null;
  savedAt: number;
  failed?: boolean;
  /** Message key from the backend, e.g. orders.errors.amountExceedsRemaining. */
  errorKey?: string;
};

/** A payment on one invoice (order detail "Payment"). */
export type QueuedOrderPayment = QueuedBase & {
  kind: "order";
  orderId: string;
  orderCode: string;
  customerId: string | null;
  payload: AddPaymentInput & { clientRequestId: string; occurredAt: Date };
};

/** A customer debt receipt, allocated to that customer's invoices (customer "Payment"). */
export type QueuedReceivable = QueuedBase & {
  kind: "customer";
  customerId: string;
  payload: CollectReceivableInput;
};

export type QueuedPayment = QueuedOrderPayment | QueuedReceivable;

type SendResult = { ok: true } | { ok: false; error: string };
export type QueuedPaymentSenders = {
  order: (payload: QueuedOrderPayment["payload"]) => Promise<SendResult>;
  customer: (payload: QueuedReceivable["payload"]) => Promise<SendResult>;
};

/** Amount queued for `customerId`: their debt receipts plus payments on their invoices. */
export function queuedAmountForCustomer(entries: QueuedPayment[], customerId: string): number {
  return entries.filter((entry) => !entry.failed && entry.customerId === customerId)
    .reduce((sum, entry) => sum + entry.payload.amount, 0);
}

/** When the money was taken. */
export function queuedPaymentTime(entry: QueuedPayment): Date {
  return new Date(entry.payload.occurredAt ?? entry.savedAt);
}

/** Amount queued against `orderId`, from invoice payments and receipt allocations. */
export function queuedAmountForOrder(entries: QueuedPayment[], orderId: string): number {
  return entries.filter((entry) => !entry.failed).reduce((sum, entry) => sum + (entry.kind === "customer"
    ? entry.payload.allocations.filter((row) => row.orderId === orderId).reduce((total, row) => total + row.amount, 0)
    : entry.orderId === orderId ? entry.payload.amount : 0), 0);
}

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

let lastSavedAt = 0;
/** Strictly increasing, so entries saved in the same millisecond keep their order. */
function nextSavedAt() {
  lastSavedAt = Math.max(Date.now(), lastSavedAt + 1);
  return lastSavedAt;
}

async function save(record: QueuedPayment) {
  const saved = await run<IDBValidKey>("readwrite", (store) => store.put(record));
  notifyChange();
  return saved != null;
}

/** Queues an invoice payment; it is stamped with its own key and the current time. */
export async function enqueuePayment(
  scopeId: string,
  entry: { orderId: string; orderCode: string; customerId: string | null; customerName: string | null; payload: AddPaymentInput },
): Promise<boolean> {
  const localId = crypto.randomUUID();
  return save({
    ...entry,
    kind: "order",
    payload: { ...entry.payload, clientRequestId: `web-offline-payment:${localId}`, occurredAt: new Date() },
    storageId: `${scopeId}:${localId}`,
    scopeId,
    localId,
    savedAt: nextSavedAt(),
  });
}

/** Queues a customer debt receipt; the form already set its key and time. */
export async function enqueueReceivable(
  scopeId: string,
  entry: { customerId: string; customerName: string | null; payload: CollectReceivableInput },
): Promise<boolean> {
  const localId = crypto.randomUUID();
  return save({
    ...entry,
    kind: "customer",
    storageId: `${scopeId}:${localId}`,
    scopeId,
    localId,
    savedAt: nextSavedAt(),
  });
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
export async function flushQueuedPayments(scopeId: string, senders: QueuedPaymentSenders): Promise<number> {
  if (flushing || typeof navigator === "undefined" || !navigator.onLine) return 0;
  flushing = true;
  let recorded = 0;
  try {
    for (const entry of await getQueuedPayments(scopeId)) {
      if (entry.failed) continue;
      let result: SendResult;
      try {
        result = entry.kind === "customer" ? await senders.customer(entry.payload) : await senders.order(entry.payload);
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
