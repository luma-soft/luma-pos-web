import type { ServiceFieldMutationRelayPayload } from "@/lib/sync/relay";
import { runQueueRequest, updateQueueRecord, type QueueDatabase } from "./queue-database";

const CHECKLIST_STORE = "checklists";
const DATABASE: QueueDatabase = {
  name: "luma-service-offline",
  version: 1,
  upgrade: ({ result: db }) => {
    if (!db.objectStoreNames.contains(CHECKLIST_STORE)) db.createObjectStore(CHECKLIST_STORE, { keyPath: "storageId" });
  },
};

export type ServiceChecklistQueueEntry = {
  storageId: string;
  scopeId: string;
  storeId: string;
  jobId: string;
  eventId: string;
  payload: Extract<ServiceFieldMutationRelayPayload, { type: "checklist.update" }>;
  savedAt: number;
  failed?: boolean;
  errorCode?: string;
};

function run<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest) {
  return runQueueRequest<T>(DATABASE, CHECKLIST_STORE, mode, operation);
}

function storageId(scopeId: string, jobId: string) {
  return `${scopeId}:${jobId}`;
}

export async function getServiceChecklistQueueEntry(
  scopeId: string,
  jobId: string,
): Promise<ServiceChecklistQueueEntry | null> {
  const entry = await run<ServiceChecklistQueueEntry>("readonly", (store) => store.get(storageId(scopeId, jobId)));
  return entry?.scopeId === scopeId && entry.jobId === jobId ? entry : null;
}

export async function saveServiceChecklistQueueEntry(
  entry: Omit<ServiceChecklistQueueEntry, "storageId">,
): Promise<boolean> {
  const saved = await run<IDBValidKey>("readwrite", (store) => store.put({
    ...entry,
    storageId: storageId(entry.scopeId, entry.jobId),
  }));
  return saved != null;
}

export async function markServiceChecklistQueueEntryFailed(
  scopeId: string,
  jobId: string,
  errorCode: string,
): Promise<void> {
  await updateQueueRecord<ServiceChecklistQueueEntry>(
    DATABASE, CHECKLIST_STORE, storageId(scopeId, jobId), (entry) => ({ ...entry, failed: true, errorCode }),
  );
}

export async function removeServiceChecklistQueueEntry(scopeId: string, jobId: string): Promise<void> {
  await run("readwrite", (store) => store.delete(storageId(scopeId, jobId)));
}
