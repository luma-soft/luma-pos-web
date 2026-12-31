import { Routes } from "@/lib/routes";

/** The part of a queued createOrder payload the queue screens show. */
export type QueuedSalePayload = {
  mode?: "sale" | "quote" | "booking";
  customerId?: string | null;
  projectId?: string | null;
  projectName?: string;
  saleTime?: string | Date | null;
  shippingFee?: number;
  taxEnabled?: boolean;
  taxRate?: number;
  items?: Array<{ productId: string; productName?: string; unitName?: string; quantity: number; unitPrice?: number }>;
  expectedPricing?: { lines?: Array<{ unitPrice: number }> };
  payment?: { amount?: number };
};

/** Lines POS accepts in one link (pos/page.tsx). */
const MAX_LINK_ITEMS = 50;

/** Estimated total of a queued sale (queueable sales have no discounts). */
export function queuedSaleTotal(payload: QueuedSalePayload) {
  const subtotal = (payload.items ?? []).reduce((sum, item, index) => {
    const price = payload.expectedPricing?.lines?.[index]?.unitPrice ?? item.unitPrice ?? 0;
    return sum + Math.round(item.quantity * price);
  }, 0);
  const tax = payload.taxEnabled === false ? 0 : Math.round(subtotal * (payload.taxRate ?? 0) / 100);
  return subtotal + tax + (payload.shippingFee ?? 0);
}

/** When the sale was made. */
export function queuedSaleTime(payload: QueuedSalePayload, savedAt: number) {
  const chosen = payload.saleTime ? new Date(payload.saleTime) : null;
  return chosen && Number.isFinite(chosen.getTime()) ? chosen : new Date(savedAt);
}

/**
 * Opens POS with the same goods and customer at today's prices. Null when the
 * sale has more lines than the link carries: a shortened cart would look
 * complete.
 */
export function reopenQueuedSaleHref(payload: QueuedSalePayload): string | null {
  const items = payload.items ?? [];
  if (items.length === 0 || items.length > MAX_LINK_ITEMS || items.some((item) => !item.unitName)) return null;
  const params = new URLSearchParams({ draft: payload.mode === "quote" || payload.mode === "booking" ? payload.mode : "invoice" });
  params.set("projectName", payload.projectName ?? "");
  if (payload.projectId) params.set("projectId", payload.projectId);
  if (payload.customerId) params.set("customerId", payload.customerId);
  for (const { productId, unitName, quantity } of items) params.append("item", JSON.stringify({ productId, unitName, quantity }));
  return `${Routes.POS}?${params.toString()}`;
}
