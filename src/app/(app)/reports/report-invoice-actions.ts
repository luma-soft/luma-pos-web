"use server";

import { MANAGER_ROLES } from "@/lib/auth/roles";
import { requireStoreRole } from "@/lib/auth/store-context";
import { getReportInvoiceLines } from "@/lib/data/reports";

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The period the report shows; only returns made in it reduce an order's profit. */
export type ReportReturnPeriod = { from: Date; to: Date };

const validDate = (value: unknown) => value instanceof Date && !Number.isNaN(value.getTime()) ? value : undefined;

/** Profit per product line of one order in the report; null when it cannot be read. */
export async function loadReportInvoiceLines(orderId: string, period?: ReportReturnPeriod) {
  if (typeof orderId !== "string" || !ORDER_ID.test(orderId)) return null;
  try {
    const { storeId } = await requireStoreRole(MANAGER_ROLES);
    return await getReportInvoiceLines(storeId, orderId, { from: validDate(period?.from), to: validDate(period?.to) });
  } catch {
    return null;
  }
}
