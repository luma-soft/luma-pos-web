/**
 * Hàng đợi đơn bán offline của POS (IndexedDB, không phụ thuộc thư viện).
 * Product Catalog đã chuyển sang module offline dùng chung toàn app.
 * Mọi hàm an toàn ở client; trả về giá trị mặc định nếu IndexedDB không khả dụng.
 */
import { runQueueRequest, updateQueueRecord, type QueueDatabase } from "./queue-database";

const OUTBOX_STORE = "outbox";
const LEGACY_OUTBOX_STORE = "legacy-outbox-quarantine";

const DATABASE: QueueDatabase = {
  name: "sales-pos-offline",
  version: 4,
  upgrade: (req, event) => {
    const db = req.result;
    // IDBRequest.transaction is nullable in general, but is present while
    // handling the upgradeneeded event for this open request.
    const transaction = req.transaction!;
    const previousVersion = event.oldVersion;
    // Catalog v1 không tách user và chỉ chứa một phần danh mục; xóa khi
    // chuyển sang Product Catalog dùng chung đã được scope theo user/role.
    if (previousVersion < 2 && db.objectStoreNames.contains("catalog")) {
      db.deleteObjectStore("catalog");
    }

    if (!db.objectStoreNames.contains(LEGACY_OUTBOX_STORE)) {
      db.createObjectStore(LEGACY_OUTBOX_STORE, { keyPath: "quarantineId" });
    }

    const hasOutbox = db.objectStoreNames.contains(OUTBOX_STORE);
    if (previousVersion > 0 && previousVersion < 3 && hasOutbox) {
      // The v2 outbox was keyed only by localId and had no tenant scope. Keep
      // its rows out of the active queue so they can never be replayed under
      // a different account, but preserve them for owner-assisted recovery.
      const legacyOutbox = transaction.objectStore(OUTBOX_STORE);
      const quarantine = transaction.objectStore(LEGACY_OUTBOX_STORE);
      const cursorRequest = legacyOutbox.openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          quarantine.put({
            quarantineId: `${previousVersion}:${String(cursor.primaryKey)}`,
            sourceVersion: previousVersion,
            sourceKey: String(cursor.primaryKey),
            quarantinedAt: Date.now(),
            record: cursor.value,
          });
          cursor.continue();
          return;
        }

        db.deleteObjectStore(OUTBOX_STORE);
        db.createObjectStore(OUTBOX_STORE, { keyPath: "storageId" });
      };
    } else if (!hasOutbox) {
      db.createObjectStore(OUTBOX_STORE, { keyPath: "storageId" });
    }
  },
};

const CHANGE_EVENT = "luma:offline-orders";

function notifyChange() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Calls `listener` whenever this tab queues, sends or drops a sale. */
export function onQueuedOrdersChange(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

// ---- outbox ----
export interface OutboxOrder {
  storageId: string;
  scopeId: string;
  localId: string;
  eventId?: string;
  relayPosition?: string;
  payload: unknown;   // input của createOrder
  /** Total on screen when sold; the payload has only what the server needs. */
  total?: number;
  savedAt: number;
  failed?: boolean;
  failReason?: string;
}

export type QuarantinedOutboxOrder = {
  quarantineId: string;
  sourceVersion: number;
  sourceKey: string;
  quarantinedAt: number;
  record: unknown;
};

export async function getQuarantinedOutboxCount(): Promise<number> {
  return (await runQueueRequest<number>(DATABASE, LEGACY_OUTBOX_STORE, "readonly", (store) => store.count())) ?? 0;
}

export async function getQuarantinedOutbox(): Promise<QuarantinedOutboxOrder[]> {
  return (await runQueueRequest<QuarantinedOutboxOrder[]>(DATABASE, LEGACY_OUTBOX_STORE, "readonly", (store) => store.getAll())) ?? [];
}

export async function enqueueOrder(
  scopeId: string,
  rec: Omit<OutboxOrder, "storageId" | "scopeId">,
): Promise<boolean> {
  const key = await runQueueRequest<IDBValidKey>(DATABASE, OUTBOX_STORE, "readwrite", (s) => s.put({
    ...rec,
    scopeId,
    storageId: `${scopeId}:${rec.localId}`,
  }));
  notifyChange();
  return key != null;
}
export async function getOutbox(scopeId: string): Promise<OutboxOrder[]> {
  const all = await runQueueRequest<OutboxOrder[]>(DATABASE, OUTBOX_STORE, "readonly", (s) => s.getAll());
  return (all ?? []).filter((item) => item.scopeId === scopeId).sort((a, b) => a.savedAt - b.savedAt);
}
export async function removeOutbox(scopeId: string, localId: string): Promise<void> {
  await runQueueRequest(DATABASE, OUTBOX_STORE, "readwrite", (s) => s.delete(`${scopeId}:${localId}`));
  notifyChange();
}

async function updateOutbox(scopeId: string, localId: string, change: (item: OutboxOrder) => OutboxOrder) {
  const updated = await updateQueueRecord<OutboxOrder>(DATABASE, OUTBOX_STORE, `${scopeId}:${localId}`, change);
  notifyChange();
  return updated;
}

export async function markFailed(scopeId: string, localId: string, reason: string): Promise<void> {
  await updateOutbox(scopeId, localId, (item) => ({ ...item, failed: true, failReason: reason }));
}

export function storeRelaySubmission(
  scopeId: string,
  localId: string,
  eventId: string,
  position: string,
): Promise<OutboxOrder | null> {
  return updateOutbox(scopeId, localId, (item) => ({ ...item, eventId, relayPosition: position }));
}

export function storeRelayEventId(
  scopeId: string,
  localId: string,
  eventId: string,
): Promise<OutboxOrder | null> {
  return updateOutbox(scopeId, localId, (item) => ({ ...item, eventId: item.eventId || eventId }));
}

export function getOrCreateSyncDeviceId(): string {
  const key = "luma.sync.device-id.v1";
  if (typeof localStorage === "undefined") return crypto.randomUUID();
  try {
    const existing = localStorage.getItem(key)?.trim();
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}
