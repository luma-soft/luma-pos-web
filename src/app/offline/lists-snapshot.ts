import "server-only";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getOrder, getOrders, type OrderListRow } from "@/lib/data/orders";
import { getCustomers } from "@/lib/data/partners";
import type { CustomerReceivableOverview } from "@/components/partners/customer-receivable-actions";

/**
 * Recent sales and the customer list for the offline shell. Loaded by the
 * signed-in app (snapshot/route.ts) at most every few minutes; the result is kept only in this
 * device's scoped IndexedDB (src/lib/offline/pos-boot-snapshot.ts).
 */
const ORDER_DAYS = 30;
const ORDER_PAGES = 3;
const CUSTOMER_PAGES = 20;
const PAGE_SIZE = 100;
// Line items need one detail call per order: fetch only new or changed
// orders, a bounded number per refresh, and reuse the device's copy otherwise.
const LINE_FETCH_LIMIT = 150;
const LINE_FETCH_CONCURRENCY = 6;

export type OfflineOrderRow = Pick<OrderListRow,
  "id" | "code" | "documentType" | "status" | "paymentStatus" | "projectName" | "total" | "amountPaid" | "amountDue"
  | "createdAt" | "customerId" | "customerName" | "itemCount" | "productNames" | "paymentMethod">;

export type OfflineOrderLine = {
  productName: string;
  unitName: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  total: string;
};

export type OfflineCustomerRow = {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  address: string | null;
  type: string;
  currentDebt: string;
  totalSpent: string;
  orderCount: number;
  lastTransactionAt: string | null;
};

/** A debtor's open invoices and the bank accounts, saved for offline debt collection. */
export type OfflineReceivableOverview = CustomerReceivableOverview & {
  /** The customer's debt when saved; refetched once it changes. */
  debt: string;
};

export type OfflineListsPayload = {
  orderDays: number;
  orders: OfflineOrderRow[];
  customers: OfflineCustomerRow[];
  /** Lines fetched in this refresh, by order id; merge with the device's copy. */
  orderLines: Record<string, OfflineOrderLine[]>;
  /** By customer id, for customers with debt (sales roles; saved by the client). */
  receivables?: Record<string, OfflineReceivableOverview>;
};

function isoDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function iso(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

async function loadOrderLines(storeId: string, ids: string[]) {
  const lines: Record<string, OfflineOrderLine[]> = {};
  for (let start = 0; start < ids.length; start += LINE_FETCH_CONCURRENCY) {
    await Promise.all(ids.slice(start, start + LINE_FETCH_CONCURRENCY).map(async (id) => {
      try {
        const detail = await getOrder(storeId, id);
        if (!detail) return;
        lines[id] = detail.items.map((item) => ({
          productName: item.productName,
          unitName: item.unitName,
          quantity: String(item.quantity),
          unitPrice: String(item.unitPrice),
          discount: String(item.discount ?? "0"),
          total: String(item.total),
        }));
      } catch {
        // Skip this order; the next refresh retries it.
      }
    }));
  }
  return lines;
}

/**
 * @param knownLineTotals order id -> total of orders whose lines the device
 *   already has; those are skipped unless the total changed.
 */
export async function loadOfflineListsSnapshot(knownLineTotals: Record<string, string> = {}): Promise<OfflineListsPayload | null> {
  const context = await requireStoreContext();
  // Technicians only see their service jobs, not sales or customers.
  if (context.role === "technician") return null;
  const since = new Date();
  since.setDate(since.getDate() - ORDER_DAYS);

  const orders: OfflineOrderRow[] = [];
  for (let page = 1; page <= ORDER_PAGES; page += 1) {
    const result = await getOrders(context.storeId, { from: isoDay(since), page, pageSize: PAGE_SIZE });
    for (const row of result.rows) {
      orders.push({
        id: row.id,
        code: row.code,
        documentType: row.documentType,
        status: row.status,
        paymentStatus: row.paymentStatus,
        projectName: row.projectName,
        total: row.total,
        amountPaid: row.amountPaid,
        amountDue: row.amountDue,
        createdAt: row.createdAt,
        customerId: row.customerId,
        customerName: row.customerName,
        itemCount: row.itemCount,
        productNames: row.productNames,
        paymentMethod: row.paymentMethod,
      });
    }
    if (page >= result.pageCount) break;
  }

  const customers: OfflineCustomerRow[] = [];
  for (let page = 1; page <= CUSTOMER_PAGES; page += 1) {
    const result = await getCustomers(context.storeId, { page, pageSize: PAGE_SIZE });
    for (const row of result.rows) {
      customers.push({
        id: row.id,
        code: row.code ?? null,
        name: row.name,
        phone: row.phone ?? null,
        address: row.address ?? null,
        type: row.type,
        currentDebt: String(row.currentDebt ?? "0"),
        totalSpent: String(row.totalSpent ?? "0"),
        orderCount: Number(row.orderCount ?? 0),
        lastTransactionAt: iso(row.lastTransactionAt),
      });
    }
    if (page >= result.pageCount) break;
  }

  const needLines = orders
    .filter((order) => knownLineTotals[order.id] !== order.total)
    .slice(0, LINE_FETCH_LIMIT)
    .map((order) => order.id);
  const orderLines = await loadOrderLines(context.storeId, needLines);

  return { orderDays: ORDER_DAYS, orders, customers, orderLines };
}
