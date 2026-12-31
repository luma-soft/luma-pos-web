"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  BarChart3,
  BellDot,
  BookOpen,
  Building2,
  Camera,
  Clock3,
  Cpu,
  ChevronLeft,
  FileText,
  Images,
  Lightbulb,
  Phone,
  Settings,
  Sparkles,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { ListSearchInput } from "@/components/list-search-filter";
import { MobileListRow, MobileListSection, MobileSegmentedLinks, MobileTopBar } from "@/components/mobile-ui";
import { MobileDashboardView } from "@/app/(app)/dashboard/mobile-dashboard";
import { SupplierMobileRow } from "@/app/(app)/partners/tabs/supplier-mobile";
import { CustomersReport, InventoryReport, OrdersReport, OverviewReport, ProductsReport } from "@/app/(app)/reports/report-dashboard";
import { REPORT_TABS, isReportTab, type ReportTab } from "@/app/(app)/reports/report-tabs";
import { ReturnDetailMobileContent } from "@/app/(app)/sales/tabs/return-detail-mobile-content";
import { GroupTabs } from "@/components/group-tabs";
import { MobileDocumentRow } from "@/app/(app)/sales/tabs/mobile-document-row";
import { mobileDocumentDayGroups, mobileDocumentTimestamp } from "@/app/(app)/sales/tabs/mobile-document-day";
import type { OfflineInsightsSnapshot } from "@/lib/offline/pos-boot-snapshot";
import type { OrderListRow } from "@/lib/data/orders";
import type { ReturnListRow } from "@/lib/data/returns";
import { normalizeSearch } from "@/lib/normalize";
import { Routes } from "@/lib/routes";
import { formatCurrency, formatDate } from "@/lib/utils";
import { OFFLINE_DASHBOARD_RANGES, OFFLINE_REPORT_PERIODS, OFFLINE_REPORT_TABLE_ROWS, type OfflineDashboardRange, type OfflineReportPeriod } from "./insights-shared";
import type { OfflineMoreFeatures, OfflineSupplierRow } from "./insights-snapshot";
import { SHIFT_MANAGEMENT_UI_ENABLED } from "@/lib/features";

type Open = (screen: "order" | "customer" | "supplier" | "returnDoc", id: string) => void;

export function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

function matches(query: string, ...fields: Array<string | null | undefined>) {
  const needle = normalizeSearch(query.trim());
  if (!needle) return true;
  return fields.some((field) => field && normalizeSearch(field).includes(needle));
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-ios-inset py-10 text-center text-sm text-ios-label-secondary">{children}</p>;
}

function BackButton({ label, onBack }: { label: string; onBack: () => void }) {
  const t = useTranslations();
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label={t("common.back")}
      data-button-radius="pill"
      className="-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-full pr-2 text-[17px] text-ios-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ios-accent"
    >
      <ChevronLeft className="size-7" strokeWidth={2.2} aria-hidden="true" />
      {label}
    </button>
  );
}

// ---- Overview ----------------------------------------------------------

export function readDashboardRange(value: string | null): OfflineDashboardRange {
  return OFFLINE_DASHBOARD_RANGES.includes(value as OfflineDashboardRange) ? value as OfflineDashboardRange : "today";
}

/** The phone dashboard, rendered from the last saved numbers for each range. */
export function OfflineOverviewScreen({ insights, range }: { insights: OfflineInsightsSnapshot; range: OfflineDashboardRange }) {
  const t = useTranslations();
  const data = insights.dashboard?.[range];
  if (!data) return <Empty>{t("offline.insightsMissing")}</Empty>;
  return (
    <MobileDashboardView
      data={data}
      range={range}
      storeName={insights.storeName}
      subtitle={t("offline.savedAt", { time: formatSavedAt(insights.savedAt) })}
      className="lg:mx-auto lg:max-w-3xl lg:pt-4"
    />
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
export function OfflineReportsScreen({ insights, period, tab, onBack }: { insights: OfflineInsightsSnapshot; period: OfflineReportPeriod; tab: ReportTab; onBack: () => void }) {
  const t = useTranslations();
  const data = insights.reports?.[period];
  const tables = insights.reportTables?.[period];
  const missing = <Empty>{t("offline.insightsMissing")}</Empty>;
  const content = tab === "overview" ? (data ? <OverviewReport data={data} /> : missing)
    : tab === "invoices" ? (data && tables?.invoices ? <OrdersReport data={data} rows={tables.invoices} /> : missing)
      : tab === "products" ? (data && tables?.products ? <ProductsReport data={data} rows={tables.products} /> : missing)
        : tab === "customers" ? (data && tables?.customers ? <CustomersReport data={data} rows={tables.customers} /> : missing)
          : tables?.inventory ? <InventoryReport data={tables.inventory} /> : missing;
  const partial = tab !== "overview" && tables && (tab === "inventory" ? tables.inventory && tables.inventory.pageCount > 1
    : (tables[tab]?.length ?? 0) >= OFFLINE_REPORT_TABLE_ROWS);
  return (
    <div className="min-h-full bg-canvas pb-6">
      <MobileTopBar
        title={t("reports.title")}
        subtitle={t("offline.savedAt", { time: formatSavedAt(insights.savedAt) })}
        leading={<BackButton label={t("nav.more")} onBack={onBack} />}
        className="pt-0"
      />
      <div className="sticky top-11 z-10 mb-3 border-b border-border bg-canvas px-ios-inset">
        <GroupTabs base={Routes.Reports} items={REPORT_TABS} preserveParams={["period"]} edgeToEdge={false} linkClassName="h-11" />
      </div>
      <div className="space-y-4 px-ios-inset">
        <MobileSegmentedLinks
          label={t("reports.title")}
          items={OFFLINE_REPORT_PERIODS.map((item) => ({
            href: `${Routes.Reports}?period=${item}&tab=${tab}`,
            label: t(`reports.period.options.${item}` as never),
            active: item === period,
          }))}
        />
        {content}
        {partial && <p className="px-1 text-center text-[13px] text-ios-label-secondary">{t("offline.reportFirstPage", { count: OFFLINE_REPORT_TABLE_ROWS })}</p>}
      </div>
    </div>
  );
}

// ---- More --------------------------------------------------------------

/**
 * The More tab, same sections and order as the online page (MoreView.swift).
 * Rows with an offline screen open it; the rest stay visible, marked as
 * needing a connection. Feature rows follow the store features saved online.
 */
export function OfflineMoreScreen({ role, features, serviceJobsSaved = false }: { role: string; features?: OfflineMoreFeatures; serviceJobsSaved?: boolean }) {
  const t = useTranslations();
  const manager = role === "owner" || role === "manager";
  const stock = manager || role === "warehouse";
  const sales = manager || role === "cashier";
  const online = t("offline.needsConnection");
  const row = (href: string, icon: LucideIcon, title: string, available: boolean) => (
    <MobileListRow key={href} href={href} icon={icon} title={title} subtitle={available ? undefined : online} />
  );
  return (
    <div className="min-h-full bg-canvas pb-6">
      <MobileTopBar title={t("nav.more")} className="pt-3" />
      <div className="space-y-ios-section px-ios-inset">
        {(sales || stock) && (
          <MobileListSection title={t("nav.groups.partners")}>
            {sales && row(Routes.Customers, Users, t("nav.customers"), true)}
            {stock && row(Routes.Suppliers, Truck, t("nav.suppliers"), true)}
          </MobileListSection>
        )}
        <MobileListSection>
          {row(Routes.Notifications, BellDot, t("nav.notifications"), false)}
          {manager && row(Routes.Reports, BarChart3, t("nav.reports"), true)}
          {manager && row(`${Routes.Finance}?tab=summary`, Wallet, t("nav.groups.finance"), false)}
          {manager && row(Routes.Accounting, BookOpen, t("nav.accounting"), false)}
          {manager && row(Routes.TaxDeclarations, FileText, t("nav.taxDeclarations"), false)}
        </MobileListSection>
        {(sales || serviceJobsSaved) && (
          <MobileListSection>
            {(serviceJobsSaved || (sales && features?.fieldServices)) && row(Routes.ServiceJobs, Wrench, t("mobile.more.serviceJobs"), serviceJobsSaved)}
            {sales && row(Routes.Projects, Building2, t("nav.projects"), false)}
          </MobileListSection>
        )}
        <MobileListSection title={t("nav.tools")}>
          {row(Routes.Tools, Wrench, t("nav.tools"), false)}
          {sales && features?.cameraQuote && row(Routes.CameraQuote, Camera, t("mobile.more.cameraQuote"), false)}
          {sales && features?.hunonicPriceList && row(Routes.HunonicPriceList, Cpu, t("mobile.more.hunonicPriceList"), false)}
          {sales && features?.rangDongPriceList && row(Routes.RangDongSmartPriceList, Lightbulb, t("mobile.more.rangDongPriceList"), false)}
        </MobileListSection>
        {features?.ai && (
          <MobileListSection title="AI">
            {row("/ai", Sparkles, t("nav.ai"), false)}
          </MobileListSection>
        )}
        <MobileListSection title={t("nav.groups.system")}>
          {row(Routes.Library, Images, t("nav.library"), false)}
        </MobileListSection>
        {sales && SHIFT_MANAGEMENT_UI_ENABLED && (
          <MobileListSection title={t("nav.shifts")}>
            {row(`${Routes.Finance}?tab=shifts`, Clock3, t("nav.shifts"), false)}
          </MobileListSection>
        )}
        {manager && (
          <MobileListSection title={t("mobile.more.account")}>
            {row(Routes.Settings, Settings, t("nav.settings"), false)}
          </MobileListSection>
        )}
        <p className="px-1 text-[13px] leading-5 text-ios-label-secondary">{t("offline.moreHint")}</p>
      </div>
    </div>
  );
}

// ---- Suppliers ---------------------------------------------------------

export function OfflineSuppliersScreen({ insights, onOpen }: { insights: OfflineInsightsSnapshot; onOpen: Open }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const suppliers = useMemo(
    () => (insights.suppliers ?? []).filter((row) => matches(query, row.name, row.phone, row.code)),
    [insights.suppliers, query],
  );
  return (
    <div className="min-h-full bg-surface">
      <MobileTopBar title={t("nav.suppliers")} subtitle={t("offline.savedAt", { time: formatSavedAt(insights.savedAt) })} className="pt-3" />
      <div className="px-4 pb-3">
        <ListSearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("mobile.customers.searchPrompt")} autoComplete="off" />
      </div>
      {!insights.suppliers ? <Empty>{t("offline.insightsMissing")}</Empty>
        : suppliers.length === 0 ? <Empty>{t("suppliers.empty")}</Empty> : (
          <div>
            {suppliers.map((supplier) => (
              // Inset separator like the online suppliers list (starts after the icon).
              <div key={supplier.id} className="bg-[linear-gradient(var(--color-border),var(--color-border))] bg-[length:calc(100%-70px)_1px] bg-right-bottom bg-no-repeat">
                <SupplierMobileRow supplier={supplier} onOpen={() => onOpen("supplier", supplier.id)} />
              </div>
            ))}
          </div>
        )}
    </div>
  );
}

function DetailRow({ label, value, tone }: { label: React.ReactNode; value: React.ReactNode; tone?: "warn" | "accent" }) {
  return (
    <div className="group flex min-h-[52px] items-center pl-ios-inset">
      <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
        <span className="min-w-0 shrink-0 text-[17px] leading-[22px] text-ios-label">{label}</span>
        <span className={
          tone === "warn" ? "min-w-0 flex-1 text-right text-[17px] font-semibold leading-[22px] text-ios-orange tabular-nums"
            : tone === "accent" ? "min-w-0 flex-1 text-right text-[17px] font-semibold leading-[22px] text-ios-accent tabular-nums"
              : "min-w-0 flex-1 text-right text-[17px] leading-[22px] text-ios-label-secondary tabular-nums"
        }>{value}</span>
      </div>
    </div>
  );
}

export function OfflineSupplierDetail({ insights, supplierId, onBack }: { insights: OfflineInsightsSnapshot; supplierId: string; onBack: () => void }) {
  const t = useTranslations();
  const supplier: OfflineSupplierRow | undefined = insights.suppliers?.find((row) => row.id === supplierId);
  const back = <BackButton label={t("nav.suppliers")} onBack={onBack} />;
  if (!supplier) {
    return (
      <>
        <MobileTopBar title={t("offline.detail.overview")} leading={back} className="pt-0" />
        <Empty>{t("offline.supplierNotFound")}</Empty>
      </>
    );
  }
  const debt = Number(supplier.currentDebt);
  return (
    <div className="pb-6">
      <MobileTopBar title={supplier.name} subtitle={supplier.code ?? undefined} leading={back} className="pt-0" />
      <div className="space-y-4 px-ios-inset">
        <MobileListSection title={t("mobile.customers.contact")}>
          {supplier.phone && (
            <a href={`tel:${supplier.phone.replace(/\s+/g, "")}`} className="block">
              <DetailRow label={<span className="inline-flex items-center gap-2"><Phone className="size-4 text-ios-accent" aria-hidden="true" />{t("mobile.customers.phone")}</span>} value={supplier.phone} tone="accent" />
            </a>
          )}
          {supplier.address && <DetailRow label={t("mobile.customers.address")} value={supplier.address} />}
          {!supplier.phone && !supplier.address && <p className="px-ios-inset py-3 text-[15px] text-ios-label-secondary">{t("mobile.customers.noContact")}</p>}
        </MobileListSection>
        <MobileListSection>
          <DetailRow label={t("offline.detail.payable")} value={formatCurrency(debt)} tone={debt > 0 ? "warn" : undefined} />
          <DetailRow label={t("offline.detail.totalPurchase")} value={formatCurrency(Number(supplier.totalPurchase))} />
        </MobileListSection>
      </div>
    </div>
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

export function OfflineReturnsList({ rows, query, onOpen }: { rows: ReturnListRow[]; query: string; onOpen: Open }) {
  const t = useTranslations();
  const locale = useLocale();
  const visible = useMemo(() => rows.filter((row) => matches(query, row.code, row.orderCode, row.customerName)), [rows, query]);
  const groups = useDayGroups(visible, (row) => Number(row.totalRefund));
  if (visible.length === 0) return <Empty>{t("returns.empty")}</Empty>;
  return (
    <div>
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
export function OfflineDocumentOrdersList({ kind, rows, query, onOpen }: { kind: "quotes" | "bookings"; rows: OrderListRow[]; query: string; onOpen: Open }) {
  const t = useTranslations();
  const locale = useLocale();
  const visible = useMemo(() => rows.filter((row) => matches(query, row.code, row.customerName, row.projectName, row.productNames)), [rows, query]);
  const groups = useDayGroups(visible, (row) => Number(row.total));
  if (visible.length === 0) return <Empty>{t(kind === "quotes" ? "quotes.empty" : "bookings.empty")}</Empty>;
  return (
    <div>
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
  const back = <BackButton label={t("nav.returns")} onBack={onBack} />;
  if (!detail) {
    return (
      <>
        <MobileTopBar title={row?.code ?? t("nav.returns")} leading={back} className="pt-0" />
        <Empty>{t("offline.returnNotSaved")}</Empty>
        {row?.orderId && (
          <div className="px-ios-inset">
            <MobileListSection>
              <MobileListRow href={`/orders/${row.orderId}`} icon={FileText} title={t("returns.sourceOrder")} subtitle={row.orderCode ?? undefined} />
            </MobileListSection>
          </div>
        )}
      </>
    );
  }
  return (
    <div className="min-h-full bg-canvas pb-6">
      <MobileTopBar title={detail.code} subtitle={t("offline.returnReadOnly")} leading={back} className="pt-0" />
      <ReturnDetailMobileContent ret={detail} />
    </div>
  );
}
