"use server";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getOrders, type OrderListRow } from "@/lib/data/orders";
import { getCustomers } from "@/lib/data/partners";

/**
 * Recent sales and the customer list for the offline shell. Called by the
 * signed-in app at most every few minutes; the result is kept only in this
 * device's scoped IndexedDB (src/lib/offline/pos-boot-snapshot.ts).
 */
const ORDER_DAYS = 30;
const ORDER_PAGES = 3;
const CUSTOMER_PAGES = 20;
const PAGE_SIZE = 100;

export type OfflineOrderRow = Pick<OrderListRow,
  "id" | "code" | "documentType" | "status" | "paymentStatus" | "projectName" | "total" | "amountPaid"
  | "createdAt" | "customerId" | "customerName" | "itemCount" | "productNames" | "paymentMethod">;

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

export type OfflineListsPayload = {
  orderDays: number;
  orders: OfflineOrderRow[];
  customers: OfflineCustomerRow[];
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

export async function loadOfflineListsSnapshot(): Promise<OfflineListsPayload | null> {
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

  return { orderDays: ORDER_DAYS, orders, customers };
}
