import "server-only";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getDashboard, type DashboardData } from "@/lib/data/dashboard";
import { getOrders, type OrderListRow } from "@/lib/data/orders";
import { getSuppliers } from "@/lib/data/partners";
import {
  getReportCustomers,
  getReportInventory,
  getReportInvoices,
  getReportProducts,
  getReports,
  type ReportCustomerRow,
  type ReportInventory,
  type ReportInvoiceRow,
  type ReportProductRow,
  type ReportsData,
} from "@/lib/data/reports";
import { getReturn, getReturns, type ReturnListRow } from "@/lib/data/returns";
import { getStoreSettings } from "@/lib/data/settings";
import { getFieldServiceJobs } from "@/lib/data/service-field";
import type { ServiceJobRow } from "@/app/(app)/services/jobs/service-jobs-view";
import { resolveReportRange } from "@/lib/reports/period";
import { OFFLINE_DASHBOARD_RANGES, OFFLINE_REPORT_PERIODS, OFFLINE_REPORT_TABLE_ROWS, type OfflineDashboardRange, type OfflineReportPeriod } from "./insights-shared";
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
/** Return details fetched per refresh; the rest follow on the next refreshes. */
const RETURN_DETAIL_LIMIT = 40;
const RETURN_DETAIL_CONCURRENCY = 4;

export type OfflineReturnDetail = NonNullable<Awaited<ReturnType<typeof getReturn>>>;

export type OfflineReportTables = {
  invoices: ReportInvoiceRow[] | null;
  products: ReportProductRow[] | null;
  customers: ReportCustomerRow[] | null;
  inventory: ReportInventory | null;
};

/** Store features the More tab uses to decide which rows to show. */
export type OfflineMoreFeatures = {
  fieldServices: boolean;
  cameraQuote: boolean;
  hunonicPriceList: boolean;
  rangDongPriceList: boolean;
  ai: boolean;
};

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
  reportTables?: Partial<Record<OfflineReportPeriod, OfflineReportTables>> | null;
  /** Return details by id; kept across refreshes while the return is unchanged. */
  returnDetails?: Record<string, OfflineReturnDetail>;
  features?: OfflineMoreFeatures;
  /** Field work orders for today and the next 7 days (Lệnh việc). */
  serviceJobs?: { today: ServiceJobRow[]; week: ServiceJobRow[] } | null;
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

/** Details for returns that are new or whose status changed since the device saved them. */
async function loadReturnDetails(storeId: string, rows: ReturnListRow[], known: Record<string, string>) {
  const ids = rows.filter((row) => known[row.id] !== row.status).map((row) => row.id).slice(0, RETURN_DETAIL_LIMIT);
  const details: Record<string, OfflineReturnDetail> = {};
  for (let start = 0; start < ids.length; start += RETURN_DETAIL_CONCURRENCY) {
    await Promise.all(ids.slice(start, start + RETURN_DETAIL_CONCURRENCY).map(async (id) => {
      const detail = await getReturn(storeId, id).catch(() => null);
      if (detail) details[id] = detail;
    }));
  }
  return details;
}

/**
 * `knownReturns` maps saved return ids to their saved status, so only new or
 * changed returns are fetched again; the caller merges the rest.
 */
export async function loadOfflineInsightsSnapshot(knownReturns: Record<string, string> = {}): Promise<OfflineInsightsPayload | null> {
  const context = await requireStoreContext();
  const role = context.role;
  const technician = role === "technician";
  const fieldServices = Boolean(context.features.field_services);
  const loadServiceJobs = () => settle(async () => {
    const actor = { userId: context.userId, role: context.role, storeId: context.storeId };
    const [today, week] = await Promise.all([
      getFieldServiceJobs({ actor, scope: "today" }),
      getFieldServiceJobs({ actor, scope: "week" }),
    ]);
    return { today, week };
  });
  // Technicians only see their own service jobs.
  if (technician) {
    return {
      storeName: context.storeName,
      dashboard: null,
      reports: null,
      returns: null,
      quotes: null,
      bookings: null,
      suppliers: null,
      serviceJobs: fieldServices ? await loadServiceJobs() : null,
    };
  }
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

  const reportTables = manager ? await settle(async () => {
    const entries: Partial<Record<OfflineReportPeriod, OfflineReportTables>> = {};
    for (const period of OFFLINE_REPORT_PERIODS) {
      const range = resolveReportRange(period);
      const filters = { from: range.from, to: range.toExclusive };
      const [invoices, products, customers, inventory] = await Promise.all([
        settle(() => getReportInvoices(context.storeId, range.rangeDays, filters, 1, OFFLINE_REPORT_TABLE_ROWS)),
        settle(() => getReportProducts(context.storeId, range.rangeDays, filters, 1, OFFLINE_REPORT_TABLE_ROWS)),
        settle(() => getReportCustomers(context.storeId, range.rangeDays, filters, 1, OFFLINE_REPORT_TABLE_ROWS)),
        settle(() => getReportInventory(context.storeId, range.rangeDays, filters, 1, OFFLINE_REPORT_TABLE_ROWS)),
      ]);
      entries[period] = {
        invoices: invoices?.rows ?? null,
        products: products?.rows ?? null,
        customers: customers?.rows ?? null,
        inventory,
      };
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

  const returnDetails = returns ? (await settle(() => loadReturnDetails(context.storeId, returns, knownReturns))) ?? {} : {};

  const aiReady = context.features.ai_assistant
    ? Boolean((await settle(() => getStoreSettings(context.storeId)))?.prefs.ai.openaiApiKeySet)
    : false;
  const features: OfflineMoreFeatures = {
    fieldServices,
    cameraQuote: Boolean(context.features.camera_quote_builder),
    hunonicPriceList: Boolean(context.features.hunonic_price_list),
    rangDongPriceList: Boolean(context.features.rang_dong_price_list),
    ai: aiReady,
  };

  const serviceJobs = sales && fieldServices ? await loadServiceJobs() : null;

  return { storeName: context.storeName, dashboard, reports, reportTables, returns, returnDetails, quotes, bookings, suppliers, features, serviceJobs };
}
