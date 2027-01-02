"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { FileText, FileX2, Truck } from "lucide-react";
import { MobileListRow, MobileListSection, MobileTopBar } from "@/components/mobile-ui";
import { MobileGroupedSection } from "@/components/mobile-pushed-screen";
import { MobileDashboardView } from "@/app/(app)/dashboard/mobile-dashboard";
import { MoreMenu, MoreSettingsRow } from "@/app/(app)/more/more-menu";
import { LabeledRow, nativeCurrency } from "@/app/(app)/partners/tabs/customer-mobile";
import { MobileListTotalsCard } from "@/components/partners/mobile-list-totals-card";
import { SupplierIdentityCard, SupplierMobileRow } from "@/app/(app)/partners/tabs/supplier-mobile";
import { CustomersReport, InventoryReport, OrdersReport, OverviewReport, ProductsReport } from "@/app/(app)/reports/report-dashboard";
import { REPORTS_MAIN_CLASS, ReportsHeader } from "@/app/(app)/reports/reports-header";
import { isReportTab, type ReportTab } from "@/app/(app)/reports/report-tabs";
import { ReturnDetailMobileContent } from "@/app/(app)/sales/tabs/return-detail-mobile-content";
import { MobileDocumentRow } from "@/app/(app)/sales/tabs/mobile-document-row";
import { mobileDocumentDayGroups, mobileDocumentTimestamp } from "@/app/(app)/sales/tabs/mobile-document-day";
import { offlineScreenParams } from "@/lib/offline/offline-routes";
import type { OfflineInsightsSnapshot, OfflineListsSnapshot } from "@/lib/offline/pos-boot-snapshot";
import { pendingDebtTotal, withPendingDebts, type PendingDebts } from "@/lib/offline/pending-debt";
import { useOfflineQueue } from "@/lib/offline/use-offline-queue";
import type { DashboardData } from "@/lib/data/dashboard";
import type { OrderListRow } from "@/lib/data/orders";
import type { ReturnListRow } from "@/lib/data/returns";
import { Routes } from "@/lib/routes";
import { formatCurrency, formatDate } from "@/lib/utils";
import { OFFLINE_DASHBOARD_RANGES, OFFLINE_REPORT_PERIODS, OFFLINE_REPORT_TABLE_ROWS, type OfflineDashboardRange, type OfflineReportPeriod } from "./insights-shared";
import type { OfflineMoreFeatures, OfflineSupplierRow } from "./insights-snapshot";
import { MoneyRow, PartnerListScreen, type OwingFilter } from "./offline-partner-parts";
import { OfflineDetailScreen, OfflineEmpty, OfflineFilterMenu, OfflineSegmented, matchesQuery, type OpenRecord } from "./offline-parts";

// ---- Overview ----------------------------------------------------------

export function readDashboardRange(value: string | null): OfflineDashboardRange {
  return OFFLINE_DASHBOARD_RANGES.includes(value as OfflineDashboardRange) ? value as OfflineDashboardRange : "today";
}

const TOP_DEBTORS = 5;

/**
 * The dashboard's receivables from the customer list, which is refreshed more
 * often and after every recorded payment, plus what waits on this device: the
 * same debts the Customers screen shows.
 */
function withCurrentReceivables(data: DashboardData, lists: OfflineListsSnapshot, debts: PendingDebts): DashboardData {
  const saved = new Map(data.topDebtors.map((debtor) => [debtor.id, debtor]));
  const debtors = withPendingDebts(lists.customers, debts)
    .filter((customer) => Number(customer.currentDebt) > 0)
    .sort((a, b) => Number(b.currentDebt) - Number(a.currentDebt));
  return {
    ...data,
    debt: { total: (lists.customerTotals?.debt ?? data.debt.total) + pendingDebtTotal(debts), debtors: debtors.length },
    topDebtors: debtors.slice(0, TOP_DEBTORS).map(({ id, name, phone, address, currentDebt }) => ({
      id, name, phone, address, currentDebt, debtLimit: saved.get(id)?.debtLimit ?? null,
    })),
  };
}

/** The phone dashboard, rendered from the last saved numbers for each range. */
export function OfflineOverviewScreen({ insights, lists, range }: { insights: OfflineInsightsSnapshot; lists: OfflineListsSnapshot | null; range: OfflineDashboardRange }) {
  const t = useTranslations();
  const { debts } = useOfflineQueue(insights.scopeId);
  const saved = insights.dashboard?.[range];
  const data = saved && lists ? withCurrentReceivables(saved, lists, debts) : saved;
  if (!data) return <OfflineEmpty>{t("offline.insightsMissing")}</OfflineEmpty>;
  return (
    <>
      <h1 className="mx-auto max-w-3xl px-ios-inset pt-6 text-2xl font-bold max-lg:hidden">{t("nav.dashboard")}</h1>
      <MobileDashboardView data={data} range={range} storeName={insights.storeName} className="lg:mx-auto lg:max-w-3xl lg:pt-4" />
    </>
  );
}

// ---- Reports -----------------------------------------------------------

export function readReportPeriod(value: string | null): OfflineReportPeriod {
  return OFFLINE_REPORT_PERIODS.includes(value as OfflineReportPeriod) ? value as OfflineReportPeriod : "today";
}

export function readReportTab(value: string | null): ReportTab {
  return isReportTab(value) ? value : "overview";
}

/** Reports for the periods kept on the device (owners and managers): every tab, first page of each table. */
export function OfflineReportsScreen({ insights, period, tab, onPeriod }: { insights: OfflineInsightsSnapshot; period: OfflineReportPeriod; tab: ReportTab; onPeriod: (period: OfflineReportPeriod) => void }) {
  const t = useTranslations();
  const data = insights.reports?.[period];
  const tables = insights.reportTables?.[period];
  const missing = <OfflineEmpty>{t("offline.insightsMissing")}</OfflineEmpty>;
  const content = tab === "overview" ? (data ? <OverviewReport data={data} /> : missing)
    : tab === "invoices" ? (data && tables?.invoices ? <OrdersReport data={data} rows={tables.invoices} /> : missing)
      : tab === "products" ? (data && tables?.products ? <ProductsReport data={data} rows={tables.products} /> : missing)
        : tab === "customers" ? (data && tables?.customers ? <CustomersReport data={data} rows={tables.customers} /> : missing)
          : tables?.inventory ? <InventoryReport data={tables.inventory} /> : missing;
  const periodOptions = OFFLINE_REPORT_PERIODS.map((value) => ({ value, label: t(`reports.period.options.${value}` as never) }));
  const partial = tab !== "overview" && tables && (tab === "inventory" ? tables.inventory && tables.inventory.pageCount > 1
    : (tables[tab]?.length ?? 0) >= OFFLINE_REPORT_TABLE_ROWS);
  return (
    <div className="min-h-full bg-canvas">
      <ReportsHeader
        title={t("reports.title")}
        backLabel={t("common.back")}
        periodLabel={t(`reports.period.options.${period}` as never)}
        mobileFilter={<OfflineFilterMenu circle label={t("reports.period.label")} options={periodOptions} value={period} onChange={onPeriod} />}
        desktopActions={<OfflineSegmented label={t("reports.period.label")} options={periodOptions} value={period} onChange={onPeriod} />}
      />
      <main className={REPORTS_MAIN_CLASS}>
        {content}
        {partial && <p className="mt-4 px-1 text-center text-[13px] text-ios-label-secondary">{t("offline.reportFirstPage", { count: OFFLINE_REPORT_TABLE_ROWS })}</p>}
      </main>
    </div>
  );
}

// ---- More --------------------------------------------------------------

/** The More tab: the online list, with the destinations that need a connection dimmed. */
export function OfflineMoreScreen({ role, features, serviceJobsSaved = false }: { role: string; features?: OfflineMoreFeatures; serviceJobsSaved?: boolean }) {
  const t = useTranslations();
  const manager = role === "owner" || role === "manager";
  const sales = manager || role === "cashier";
  const isAvailable = (href: string) => href === Routes.ServiceJobs
    ? serviceJobsSaved
    : offlineScreenParams(new URL(href, "http://offline.local")) !== null;
  return (
    <div className="min-h-full bg-canvas lg:p-6">
      <MobileTopBar title={t("nav.more")} />
      <div className="mx-auto max-w-2xl px-ios-inset pb-6 lg:rounded-card lg:border lg:border-border lg:bg-surface lg:p-6">
        <MoreMenu
          access={{
            manager,
            stock: manager || role === "warehouse",
            sales,
            serviceJobs: serviceJobsSaved || (sales && Boolean(features?.fieldServices)),
            cameraQuote: Boolean(features?.cameraQuote),
            hunonicPriceList: Boolean(features?.hunonicPriceList),
            rangDongPriceList: Boolean(features?.rangDongPriceList),
            ai: Boolean(features?.ai),
          }}
          isAvailable={isAvailable}
        >
          {manager && (
            <MobileListSection title={t("mobile.more.account")}>
              <MoreSettingsRow dimmed />
            </MobileListSection>
          )}
        </MoreMenu>
      </div>
    </div>
  );
}

// ---- Suppliers ---------------------------------------------------------

export function OfflineSuppliersScreen({ suppliers: saved, onOpen, onNeedsConnection }: { suppliers: OfflineSupplierRow[]; onOpen: OpenRecord; onNeedsConnection: () => void }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [owing, setOwing] = useState<OwingFilter>("all");
  const suppliers = useMemo(
    () => saved.filter((row) => (owing === "all" || Number(row.currentDebt) > 0) && matchesQuery(query, row.name, row.phone, row.code)),
    [saved, owing, query],
  );
  const totalPurchase = saved.reduce((sum, row) => sum + Number(row.totalPurchase), 0);
  const totalDebt = saved.reduce((sum, row) => sum + Number(row.currentDebt), 0);
  return (
    <PartnerListScreen
      tab="suppliers"
      query={query}
      onQuery={setQuery}
      searchPlaceholder={t("mobile.suppliers.searchPrompt")}
      owing={owing}
      onOwing={setOwing}
      createLabel={t("mobile.suppliers.add")}
      onNeedsConnection={onNeedsConnection}
      totals={(
        <MobileListTotalsCard
          large
          metrics={[
            { id: "purchase", title: t("mobile.suppliers.totalPurchase"), value: nativeCurrency(totalPurchase), tone: "text-ios-accent" },
            { id: "debt", title: t("mobile.suppliers.totalDebt"), value: nativeCurrency(totalDebt), tone: totalDebt > 0 ? "text-ios-red" : "text-ios-label-secondary" },
          ]}
        />
      )}
      empty={suppliers.length === 0 && <OfflineEmpty icon={Truck}>{t("suppliers.empty")}</OfflineEmpty>}
    >
      {suppliers.map((supplier) => <SupplierMobileRow key={supplier.id} supplier={supplier} onOpen={() => onOpen("supplier", supplier.id)} />)}
    </PartnerListScreen>
  );
}

export function OfflineSupplierDetail({ suppliers, supplierId, onBack }: { suppliers: OfflineSupplierRow[]; supplierId: string; onBack: () => void }) {
  const t = useTranslations();
  const ts = useTranslations("mobile.suppliers");
  const supplier = suppliers.find((row) => row.id === supplierId);
  if (!supplier) {
    return (
      <OfflineDetailScreen title={ts("title")} onBack={onBack}>
        <OfflineEmpty icon={Truck}>{t("offline.supplierNotFound")}</OfflineEmpty>
      </OfflineDetailScreen>
    );
  }
  const debt = Number(supplier.currentDebt);
  return (
    <OfflineDetailScreen title={supplier.name} onBack={onBack}>
      <div className="space-y-ios-section px-ios-inset pt-2">
        <SupplierIdentityCard name={supplier.name} subtitle={[supplier.code, supplier.phone].filter(Boolean).join(" · ")} />
        {(supplier.phone || supplier.address) && (
          <MobileGroupedSection title={ts("profile")}>
            {supplier.phone && (
              <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`} className="block [&_span:last-child]:text-ios-accent">
                <LabeledRow label={ts("phone")} value={supplier.phone} />
              </a>
            )}
            {supplier.address && <LabeledRow label={ts("address")} value={supplier.address} />}
          </MobileGroupedSection>
        )}
        <MobileGroupedSection>
          <MoneyRow label={ts("totalPurchase")} value={Number(supplier.totalPurchase)} valueClassName="text-ios-accent" />
          <MoneyRow label={ts("payables")} value={debt} valueClassName={debt > 0 ? "text-ios-orange" : "text-ios-label"} />
        </MobileGroupedSection>
      </div>
    </OfflineDetailScreen>
  );
}

// ---- Returns, quotes, bookings -----------------------------------------

function useDayGroups<T extends { id: string; createdAt: Date | string }>(rows: T[], amount: (row: T) => number) {
  const t = useTranslations();
  const locale = useLocale();
  return mobileDocumentDayGroups(rows, (row) => row.createdAt, amount, {
    locale,
    today: (date) => t("mobile.invoices.groupToday", { date }),
    yesterday: (date) => t("mobile.invoices.groupYesterday", { date }),
    summary: (count, total) => t("mobile.invoices.groupSummary", { count, total }),
  });
}

export function OfflineReturnsList({ rows, query, onOpen }: { rows: ReturnListRow[]; query: string; onOpen: OpenRecord }) {
  const t = useTranslations();
  const locale = useLocale();
  const visible = useMemo(() => rows.filter((row) => matchesQuery(query, row.code, row.orderCode, row.customerName)), [rows, query]);
  const groups = useDayGroups(visible, (row) => Number(row.totalRefund));
  if (visible.length === 0) return <OfflineEmpty icon={FileX2}>{t("returns.empty")}</OfflineEmpty>;
  return (
    <div className="border-t border-border bg-surface">
      {visible.map((row) => (
        <MobileDocumentRow
          key={row.id}
          code={row.code}
          dayGroup={groups.get(row.id)}
          customerName={row.customerName ?? t("orders.walkIn")}
          customer={row.customerName ?? t("orders.walkIn")}
          amount={formatCurrency(Number(row.totalRefund))}
          amountTone="danger"
          createdAt={mobileDocumentTimestamp(row.createdAt, locale)}
          onOpen={() => onOpen("returnDoc", row.id)}
          details={(
            <>
              <span className="block text-xs">
                <span className={row.status === "cancelled" ? "font-semibold text-er" : "font-semibold text-ok"}>
                  {t(`returns.status.${row.status}` as never)}
                </span>
                {" · "}
                {row.reason ? t(`returns.reasons.${row.reason}` as never) : "—"}
                {" · "}
                {t(`returns.refundMethods.${row.refundMethod}`)}
              </span>
              {row.orderCode && <span className="mt-0.5 block truncate">{t("returns.sourceOrder")}: {row.orderCode}</span>}
            </>
          )}
        />
      ))}
    </div>
  );
}

/** Quotes and bookings: the same rows as the online tabs; tapping opens the offline order detail. */
export function OfflineDocumentOrdersList({ kind, rows, query, onOpen }: { kind: "quotes" | "bookings"; rows: OrderListRow[]; query: string; onOpen: OpenRecord }) {
  const t = useTranslations();
  const locale = useLocale();
  const visible = useMemo(() => rows.filter((row) => matchesQuery(query, row.code, row.customerName, row.projectName, row.productNames)), [rows, query]);
  const groups = useDayGroups(visible, (row) => Number(row.total));
  if (visible.length === 0) return <OfflineEmpty icon={FileX2}>{t(kind === "quotes" ? "quotes.empty" : "bookings.empty")}</OfflineEmpty>;
  return (
    <div className="border-t border-border bg-surface">
      {visible.map((row) => (
        <MobileDocumentRow
          key={row.id}
          code={row.code}
          dayGroup={groups.get(row.id)}
          customerName={row.customerName ?? t("orders.walkIn")}
          customer={row.customerName ?? t("orders.walkIn")}
          amount={formatCurrency(Number(row.total))}
          createdAt={mobileDocumentTimestamp(row.createdAt, locale)}
          onOpen={() => onOpen("order", row.id)}
          details={kind === "bookings" ? (
            <>
              <span className="block truncate">{t("bookings.cols.deliveryDate")}: {row.deliveryDate ? formatDate(row.deliveryDate) : "—"}</span>
              {row.projectName && <span className="mt-0.5 block truncate">{t("orders.cols.project")}: {row.projectName}</span>}
            </>
          ) : row.projectName ? (
            <span className="block truncate">{t("orders.cols.project")}: {row.projectName}</span>
          ) : undefined}
        />
      ))}
    </div>
  );
}

/** A saved return (NativeReturnDetailView). Read-only: cancelling needs a connection. */
export function OfflineReturnDetail({ insights, returnId, onBack }: { insights: OfflineInsightsSnapshot; returnId: string; onBack: () => void }) {
  const t = useTranslations();
  const detail = insights.returnDetails?.[returnId];
  const row = insights.returns?.find((item) => item.id === returnId);
  if (!detail) {
    return (
      <OfflineDetailScreen title={row?.code ?? t("nav.returns")} onBack={onBack}>
        <OfflineEmpty>{t("offline.returnNotSaved")}</OfflineEmpty>
        {row?.orderId && (
          <div className="px-ios-inset">
            <MobileListSection>
              <MobileListRow href={`/orders/${row.orderId}`} icon={FileText} title={t("returns.sourceOrder")} subtitle={row.orderCode ?? undefined} />
            </MobileListSection>
          </div>
        )}
      </OfflineDetailScreen>
    );
  }
  return (
    <OfflineDetailScreen title={detail.code} onBack={onBack}>
      <ReturnDetailMobileContent ret={detail} />
    </OfflineDetailScreen>
  );
}
