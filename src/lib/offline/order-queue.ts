/**
 * Sends the sales queued on this device (pos-store.ts) through the sync relay.
 * Used by every signed-in screen and by the POS, so a sale made offline is
 * recorded as soon as the server answers, not only once POS is opened again.
 */
import {
  fetchSyncRelayReceipts,
  isRelayRejection,
  stableSyncEventId,
  submitSyncRelayEvent,
} from "@/lib/sync/relay-client";
import type { SyncRelaySubmitInput } from "@/lib/sync/relay";
import {
  getOrCreateSyncDeviceId,
  getOutbox,
  markFailed,
  removeOutbox,
  storeRelayEventId,
  storeRelaySubmission,
  type OutboxOrder,
} from "./pos-store";
import { queuedSaleAwaitsTransfer, type QueuedSalePayload } from "./queued-sale";
import { notifyQueueRecorded, withQueueLock } from "./queue-database";

type OrderPayload = Extract<SyncRelaySubmitInput, { payload: { items: unknown } }>["payload"];

/** Sales sent later than this keep the time they were made. */
const LATE_AFTER_MS = 2 * 60_000;
const RECEIPT_ATTEMPTS = 4;
const RECEIPT_WAIT_MS = 1_000;

/** Sales a checkout on this page is sending right now; it handles the answer itself. */
const claimed = new Set<string>();

export function claimQueuedOrder(localId: string): () => void {
  claimed.add(localId);
  return () => { claimed.delete(localId); };
}

let running: Promise<number> | null = null;

/** Sends what is queued; returns how many sales the server recorded. */
export function flushQueuedOrders(scopeId: string, storeId: string): Promise<number> {
  running ??= withQueueLock("luma-offline-orders", 0, () => sendQueuedOrders(scopeId, storeId))
    .catch(() => 0) // Sales stay queued; the next attempt retries them.
    .finally(() => { running = null; });
  return running;
}

async function openOrders(scopeId: string) {
  return (await getOutbox(scopeId)).filter((item) => !item.failed && !claimed.has(item.localId));
}

/**
 * What to offer the server, best first. The stored payload never changes: the
 * server compares a sale with an earlier attempt whose answer was lost, so
 * every form such an attempt may have had is offered again. A late sale gets
 * its real time, a transfer the mark that nobody has seen the money yet.
 */
function offers(item: OutboxOrder): OrderPayload[] {
  const stored = item.payload as OrderPayload;
  const marked: OrderPayload = queuedSaleAwaitsTransfer(stored as QueuedSalePayload)
    ? { ...stored, payment: { ...stored.payment, awaitingTransfer: true } }
    : stored;
  const late = !stored.saleTime && Date.now() - item.savedAt >= LATE_AFTER_MS;
  return [
    ...(late ? [{ ...marked, saleTime: new Date(item.savedAt).toISOString() }] : []),
    ...(marked === stored ? [] : [marked]),
    stored,
  ];
}

/** Refused forms (already received differently, or this device's clock runs ahead) give way to the next. */
async function submit(item: OutboxOrder, eventId: string, storeId: string) {
  let refusal: unknown;
  for (const payload of offers(item)) {
    try {
      return await submitSyncRelayEvent({ eventId, storeId, deviceId: getOrCreateSyncDeviceId(), payload });
    } catch (error) {
      if (!isRelayRejection(error)) throw error;
      refusal = error;
    }
  }
  throw refusal;
}

async function sendQueuedOrders(scopeId: string, storeId: string): Promise<number> {
  for (const item of await openOrders(scopeId)) {
    if (item.eventId && item.relayPosition) continue;
    try {
      const eventId = item.eventId ?? await stableSyncEventId(item.localId);
      if (!item.eventId) await storeRelayEventId(scopeId, item.localId, eventId);
      const submission = await submit(item, eventId, storeId);
      if (submission.eventId !== eventId) throw new Error("SYNC_EVENT_ID_MISMATCH");
      await storeRelaySubmission(scopeId, item.localId, eventId, submission.position);
    } catch (error) {
      if (!isRelayRejection(error)) break;
      await markFailed(scopeId, item.localId, error.message);
    }
  }

  let accepted = 0;
  for (let attempt = 0; attempt < RECEIPT_ATTEMPTS; attempt += 1) {
    const submitted = (await openOrders(scopeId)).filter((item) => item.eventId && item.relayPosition);
    if (submitted.length === 0) break;
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, RECEIPT_WAIT_MS));
    const receipts = await fetchSyncRelayReceipts(storeId, submitted.map((item) => item.eventId!)).catch(() => null);
    if (!receipts) break;
    const byEvent = new Map(receipts.map((receipt) => [receipt.eventId, receipt]));
    for (const item of submitted) {
      const receipt = byEvent.get(item.eventId!);
      if (receipt?.status === "accepted") {
        await removeOutbox(scopeId, item.localId);
        accepted += 1;
      } else if (receipt?.status === "rejected" || receipt?.status === "conflict") {
        await markFailed(scopeId, item.localId, receipt.errorCode || "SYNC_COMMAND_REJECTED");
      }
    }
  }
  if (accepted > 0) notifyQueueRecorded();
  return accepted;
}
