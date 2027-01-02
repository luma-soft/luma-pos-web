// Types only from relay.ts: its zod schemas stay out of the POS bundle.
import type { SyncRelayReceipt, SyncRelaySubmitInput } from "@/lib/sync/relay";
import { SYNC_RELAY_STATUS_LIMIT } from "@/lib/sync/relay-constants";
import { markRoutesChanged } from "@/lib/sync/route-freshness";

export async function stableSyncEventId(localId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`lumapos-pos-order:${localId}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x80;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type RelayEnvelope<T> = { ok: true; data: T } | { ok: false; error: string };

export class SyncRelayRequestError extends Error {
  constructor(readonly statusCode: number, code: string) {
    super(code);
  }
}

/**
 * The backend refused the command itself, so sending it again cannot help.
 * Not for a page answered by something in between (gateway, login): that says
 * nothing about the command.
 */
export function isRelayRejection(error: unknown): error is SyncRelayRequestError {
  return error instanceof SyncRelayRequestError
    && error.statusCode >= 400
    && error.statusCode < 500
    && ![401, 408, 425, 429].includes(error.statusCode)
    && error.message !== "SYNC_RELAY_INVALID_RESPONSE";
}

/** A dead connection must end in the offline queue, not in an endless wait. */
const RELAY_TIMEOUT_MS = 15_000;
/** With a customer at the counter; the sale is already on the device and is sent again later. */
export const CHECKOUT_TIMEOUT_MS = 8_000;

export type SyncRelaySubmission = {
  duplicate: boolean;
  position: string;
  eventId: string;
  status: SyncRelayReceipt["status"];
};

async function parseEnvelope<T>(response: Response): Promise<T> {
  let envelope: RelayEnvelope<T>;
  try {
    envelope = await response.json() as RelayEnvelope<T>;
  } catch {
    throw new SyncRelayRequestError(response.status, "SYNC_RELAY_INVALID_RESPONSE");
  }
  if (!response.ok || !envelope.ok) {
    throw new SyncRelayRequestError(
      response.status,
      !envelope.ok ? envelope.error : "SYNC_RELAY_UNAVAILABLE",
    );
  }
  return envelope.data;
}

export async function submitSyncRelayEvent(input: SyncRelaySubmitInput, timeoutMs = RELAY_TIMEOUT_MS): Promise<SyncRelaySubmission> {
  const response = await fetch("/api/sync/relay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(input),
  });
  const submission = await parseEnvelope<SyncRelaySubmission>(response);
  markRoutesChanged();
  return submission;
}

export async function fetchSyncRelayReceipts(
  storeId: string,
  eventIds: readonly string[],
  timeoutMs = RELAY_TIMEOUT_MS,
): Promise<SyncRelayReceipt[]> {
  const uniqueIds = [...new Set(eventIds)].filter(Boolean);
  const receipts: SyncRelayReceipt[] = [];
  for (let offset = 0; offset < uniqueIds.length; offset += SYNC_RELAY_STATUS_LIMIT) {
    const params = new URLSearchParams({
      storeId,
      eventIds: uniqueIds.slice(offset, offset + SYNC_RELAY_STATUS_LIMIT).join(","),
    });
    const response = await fetch(`/api/sync/relay?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await parseEnvelope<{ receipts: SyncRelayReceipt[] }>(response);
    receipts.push(...data.receipts);
  }
  if (receipts.length > 0) markRoutesChanged();
  return receipts;
}
