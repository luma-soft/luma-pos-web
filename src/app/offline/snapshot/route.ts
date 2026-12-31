import { loadPosBootProps } from "@/app/(pos)/pos/pos-boot-props";
import { requireStoreContext, UnauthorizedError } from "@/lib/auth/store-context";
import { encodeRpc } from "@backend/lib/web-rpc/codec";
import { loadOfflineInsightsSnapshot } from "../insights-snapshot";
import { loadOfflineListsSnapshot } from "../lists-snapshot";

export const dynamic = "force-dynamic";

/** Saved id → value pairs the device sends so unchanged details are skipped. */
function knownRecords(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/**
 * Data for the device's offline snapshots. A route, not a server action: Next
 * runs a page's server actions one after the other, so a long background load
 * would hold back the cashier's own search, checkout or save.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { part?: unknown; known?: unknown } | null;
  const known = knownRecords(body?.known);
  const headers = { "Cache-Control": "private, no-store", "Content-Type": "application/json" };
  try {
    if (body?.part === "pos") return new Response(encodeRpc(await loadPosBootProps(await requireStoreContext())), { headers });
    if (body?.part === "lists") return new Response(encodeRpc(await loadOfflineListsSnapshot(known)), { headers });
    if (body?.part === "insights") return new Response(encodeRpc(await loadOfflineInsightsSnapshot(known)), { headers });
    return new Response(null, { status: 400, headers });
  } catch (error) {
    return new Response(null, { status: error instanceof UnauthorizedError ? 401 : 503, headers });
  }
}
