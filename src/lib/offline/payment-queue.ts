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
import { notifyQueueRecorded, runQueueRequest, updateQueueRecord, withQueueLock, type QueueDatabase } from "./queue-database";

const STORE = "payments";
const DATABASE: QueueDatabase = {
  name: "luma-payment-offline",
  version: 1,
  upgrade: ({ result: db }) => {
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "storageId" });
  },
};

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

function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest) {
  return runQueueRequest<T>(DATABASE, STORE, mode, operation);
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
  await updateQueueRecord<QueuedPayment>(DATABASE, STORE, entry.storageId, (saved) => ({ ...saved, failed: true, errorKey }));
  notifyChange();
}

/** Errors that may pass on their own; the entry stays queued. */
const SIGNED_OUT = "errors.unauthorized";
const SERVER_ERROR = "errors.serverError";
let flushing = false;

/**
 * Sends queued payments in the order they were taken. Stops when the server
 * cannot be reached or the session ended and keeps the rest for the next
 * attempt; an entry the server failed on stays queued without holding back the
 * others. A business rejection (the invoice was paid or cancelled meanwhile)
 * marks only that entry failed so the cashier can see it. Returns how many
 * were recorded.
 *
 * `navigator.onLine` is not consulted: WebKit can keep reporting offline while
 * the server answers, and a send that fails only leaves the entry queued.
 */
export async function flushQueuedPayments(scopeId: string, senders: QueuedPaymentSenders): Promise<number> {
  if (flushing || typeof navigator === "undefined") return 0;
  flushing = true;
  try {
    return await withQueueLock("luma-offline-payments", 0, () => sendQueuedPayments(scopeId, senders));
  } finally {
    flushing = false;
  }
}

async function sendQueuedPayments(scopeId: string, senders: QueuedPaymentSenders): Promise<number> {
  let recorded = 0;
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
    } else if (result.error === SIGNED_OUT) {
      break;
    } else if (result.error !== SERVER_ERROR) {
      await markFailed(entry, result.error);
    }
  }
  if (recorded > 0) notifyQueueRecorded();
  return recorded;
}
