"use server";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getDashboard, type DashboardData } from "@/lib/data/dashboard";
import { getOrders, type OrderListRow } from "@/lib/data/orders";
import { getSuppliers } from "@/lib/data/partners";
import { getReports, type ReportsData } from "@/lib/data/reports";
import { getReturns, type ReturnListRow } from "@/lib/data/returns";
import { resolveReportRange } from "@/lib/reports/period";
import { OFFLINE_DASHBOARD_RANGES, OFFLINE_REPORT_PERIODS, type OfflineDashboardRange, type OfflineReportPeriod } from "./insights-shared";
import { bookingsListFilters } from "@/app/(app)/sales/tabs/bookings";
import { quotesListFilters } from "@/app/(app)/sales/tabs/quotes";
import { returnsListFilters } from "@/app/(app)/sales/tabs/returns";

/**
 * Overview, Reports, the other sales documents and suppliers for the offline
 * shell. Each part follows the same role rules as its online screen; the
 * result stays only in this device's scoped IndexedDB.
 */
const DOCUMENT_PAGES = 2;
const SUPPLIER_PAGES = 5;
const PAGE_SIZE = 100;

export type OfflineSupplierRow = {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  address: string | null;
  currentDebt: string;
  totalPurchase: string;
};

export type OfflineInsightsPayload = {
  storeName: string;
  dashboard: Partial<Record<OfflineDashboardRange, DashboardData>> | null;
  reports: Partial<Record<OfflineReportPeriod, ReportsData>> | null;
  returns: ReturnListRow[] | null;
  quotes: OrderListRow[] | null;
  bookings: OrderListRow[] | null;
  suppliers: OfflineSupplierRow[] | null;
};

async function pages<T>(load: (page: number) => Promise<{ rows: T[]; pageCount: number }>, maxPages: number) {
  const rows: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await load(page);
    rows.push(...result.rows);
    if (page >= result.pageCount) break;
  }
  return rows;
}

/** Runs every part even when one fails, so a slow report never blocks the lists. */
async function settle<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    return null;
  }
}

export async function loadOfflineInsightsSnapshot(): Promise<OfflineInsightsPayload | null> {
  const context = await requireStoreContext();
  const role = context.role;
  // Technicians only see their service jobs.
  if (role === "technician") return null;
  const manager = role === "owner" || role === "manager";
  const sales = manager || role === "cashier";
  const stock = manager || role === "warehouse";

  const dashboard = await settle(async () => {
    const entries: Partial<Record<OfflineDashboardRange, DashboardData>> = {};
    for (const range of OFFLINE_DASHBOARD_RANGES) entries[range] = await getDashboard(context.storeId, range);
    return entries;
  });

  const reports = manager ? await settle(async () => {
    const entries: Partial<Record<OfflineReportPeriod, ReportsData>> = {};
    for (const period of OFFLINE_REPORT_PERIODS) {
      const range = resolveReportRange(period);
      entries[period] = await getReports(context.storeId, range.rangeDays, { from: range.from, to: range.toExclusive });
    }
    return entries;
  }) : null;

  const [returns, quotes, bookings] = sales ? await Promise.all([
    settle(() => pages((page) => getReturns(context.storeId, { ...returnsListFilters({}), page, pageSize: PAGE_SIZE }), DOCUMENT_PAGES)),
    settle(() => pages((page) => getOrders(context.storeId, { ...quotesListFilters({}), page, pageSize: PAGE_SIZE }), DOCUMENT_PAGES)),
    settle(() => pages((page) => getOrders(context.storeId, { ...bookingsListFilters({}), page, pageSize: PAGE_SIZE }), DOCUMENT_PAGES)),
  ]) : [null, null, null];

  const suppliers = stock ? await settle(() => pages(async (page) => {
    const result = await getSuppliers(context.storeId, { page, pageSize: PAGE_SIZE });
    return {
      pageCount: result.pageCount,
      rows: result.rows.map((row): OfflineSupplierRow => ({
        id: row.id,
        code: row.code ?? null,
        name: row.name,
        phone: row.phone ?? null,
        address: row.address ?? null,
        currentDebt: String(row.currentDebt ?? "0"),
        totalPurchase: String(row.totalPurchase ?? "0"),
      })),
    };
  }, SUPPLIER_PAGES)) : null;

  return { storeName: context.storeName, dashboard, reports, returns, quotes, bookings, suppliers };
}
