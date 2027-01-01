import { Routes } from "@/lib/routes";

/** The part of a queued createOrder payload the queue screens show. */
export type QueuedSalePayload = {
  mode?: "sale" | "quote" | "booking";
  source?: unknown;
  posDraftId?: string;
  paymentPending?: boolean;
  paymentSessionId?: string;
  customerId?: string | null;
  projectId?: string | null;
  projectName?: string;
  saleTime?: unknown;
  discount?: number;
  shippingFee?: number;
  taxEnabled?: boolean;
  taxRate?: number;
  items?: Array<{ productId: string; productName?: string; unitName?: string; quantity: number; unitPrice?: number; invoiceUnitPrice?: number; manualUnitPrice?: number; lineDiscount?: number }>;
  expectedPricing?: { lines?: Array<{ unitPrice: number }> };
  payment?: { method?: string; amount?: number; excess?: "change" | "credit"; awaitingTransfer?: boolean };
};

/** A queued sale as stored: older entries have no total. */
type StoredSale = { payload: unknown; total?: number };

/** Lines POS accepts in one link (pos/page.tsx). */
const MAX_LINK_ITEMS = 50;

/** What the signed-in cashier may change on a sale without the server's say. */
export type SalePriceRights = {
  /** Owners and managers: any price or discount. */
  canOverridePrices?: boolean;
  /** Everyone else: discounts up to this share of the goods (store setting). */
  maxDiscountPercent?: number;
};

function netGoodsTotal(payload: QueuedSalePayload) {
  return (payload.items ?? []).reduce((sum, item, index) => {
    const price = payload.expectedPricing?.lines?.[index]?.unitPrice ?? item.unitPrice ?? 0;
    return sum + Math.round(item.quantity * price);
  }, 0);
}

/**
 * Whether the server would take this sale later without anyone at the counter
 * (relay.ts, sensitive-approval.ts). A price the cashier may not give is
 * refused now, not after the customer has left.
 */
export function isQueueableSale(payload: QueuedSalePayload, rights: SalePriceRights): boolean {
  if (payload.source || payload.posDraftId || payload.paymentPending || payload.paymentSessionId) return false;
  if (!["cash", "bank_transfer", "credit"].includes(payload.payment?.method ?? "")) return false;
  if (rights.canOverridePrices) return true;
  const items = payload.items ?? [];
  if (items.some((item) => item.manualUnitPrice != null)) return false;
  const orderDiscount = Math.max(0, payload.discount ?? 0);
  if (orderDiscount === 0 && items.every((item) => (item.lineDiscount ?? 0) <= 0)) return true;
  const listTotal = items.reduce((sum, item) => sum + item.quantity * (item.invoiceUnitPrice ?? 0), 0);
  const discount = listTotal - netGoodsTotal(payload) + orderDiscount;
  return rights.maxDiscountPercent != null && listTotal > 0 && discount / listTotal * 100 <= rights.maxDiscountPercent;
}

/** Total the cashier saw; estimated for sales queued by older versions. */
export function queuedSaleTotal(sale: StoredSale) {
  if (sale.total != null) return sale.total;
  const payload = (sale.payload ?? {}) as QueuedSalePayload;
  const goods = Math.max(0, netGoodsTotal(payload) - (payload.discount ?? 0));
  const tax = payload.taxEnabled === false ? 0 : Math.round(goods * (payload.taxRate ?? 0) / 100);
  return goods + tax + (payload.shippingFee ?? 0);
}

/** What a queued sale adds to the customer's debt; negative when an overpayment is kept as credit. */
export function queuedSaleDebt(sale: StoredSale) {
  const { mode, payment } = (sale.payload ?? {}) as QueuedSalePayload;
  if (mode === "quote" || mode === "booking") return 0;
  const owed = queuedSaleTotal(sale) - (payment?.method === "credit" ? 0 : payment?.amount ?? 0);
  return owed < 0 && payment?.excess !== "credit" ? 0 : owed;
}

/** Paid by transfer with no answer from the server: nobody has seen the money yet. */
export function queuedSaleAwaitsTransfer(payload: QueuedSalePayload) {
  return payload.payment?.method === "bank_transfer" && (payload.payment.amount ?? 0) > 0;
}

/** When the sale was made. */
export function queuedSaleTime(payload: QueuedSalePayload, savedAt: number) {
  const chosen = payload.saleTime ? new Date(payload.saleTime as string | Date) : null;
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
