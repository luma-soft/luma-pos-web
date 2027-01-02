
import { productDisplayName } from "@/lib/products/variant-presentation";
import Link from "next/link";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { getLocale, getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { getDashboard, categoryEmoji, type DashboardRange } from "@/lib/data/dashboard";
import { resolveDashboardRange } from "@/lib/dashboard/range";
import { OrderStatusBadge, PaymentStatusBadge } from "../orders/status-badges";
import { buttonVariants } from "@/components/ui/button-variants";
import { Text } from "@/components/ui/text";
import { OrderDetailLink } from "@/components/order-detail-link";
import { requireStoreContext } from "@/lib/auth/store-context";
import { DashboardDebtCard, dashboardDebtRows } from "./dashboard-parts";
import { MobileDashboardView } from "./mobile-dashboard";
import { buildRevenueBuckets, RevenueChart, type RevenueBucket } from "./revenue-chart";

export const dynamic = "force-dynamic";

const RANGES: DashboardRange[] = ["today", "7d", "30d", "month"]; // Desktop preserved

interface PageProps {
  searchParams: Promise<{ range?: string }>;
}

export default async function DashboardPage({ searchParams }: PageProps) {
  const context = await requireStoreContext();
  const t = await getTranslations();
  const params = await searchParams;
  const range = resolveDashboardRange(params.range);
  const data = await getDashboard(context.storeId, range);
  const locale = await getLocale();
  const revenueBuckets = buildRevenueBuckets(data.analyticsSeries, range, locale);
  const peak = revenueBuckets.reduce<RevenueBucket | null>((best, b) => (b.revenue > (best?.revenue ?? 0) ? b : best), null);
  const chartSummary = range === "today"
    ? (peak ? t("dashboard.peakHour", { hour: peak.label, value: formatCurrency(peak.revenue) }) : "")
    : t("dashboard.avgPerDay", { value: formatCurrency(data.revenue / Math.max(1, revenueBuckets.length)) });
  const { debtorRows, supplierRows } = dashboardDebtRows(data, t);

  return (
    <>
      <MobileDashboardView data={data} range={range} storeName={context.storeName} className="lg:hidden" />

      <div className="hidden space-y-5 p-4 sm:p-6 lg:block">
      {/* header — title + range selector + nút bán hàng */}
      <div className="flex items-center gap-3 flex-wrap">
        <Text as="h1" size="2xl" weight="bold" className="min-w-0 flex-1 sm:flex-none" text={t("dashboard.title")} />
        <div className="w-full sm:w-auto sm:ml-auto flex items-center gap-3 flex-wrap">
          <div className="inline-flex w-full sm:w-auto bg-surface-2 rounded-lg p-0.5 gap-0.5 overflow-x-auto">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={`${Routes.Dashboard}?range=${r}`}
                className={cn(
                  "flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-semibold text-center whitespace-nowrap",
                  range === r
                    ? "bg-surface text-slate-900 dark:text-slate-100 shadow-sm"
                    : "text-slate-500"
                )}
              >
                {t(`dashboard.range.${r}`)}
              </Link>
            ))}
          </div>
          <Link href={Routes.POS} className={cn(buttonVariants({ block: true }), "sm:w-auto gap-2")}>
            + {t("nav.pos")}
            <Text as="span" className="text-[10px] font-mono bg-white/20 rounded px-1.5 py-0.5 text-current" text="F2" />
          </Link>
        </div>
      </div>

      {/* 4 stat cards — theo design. Amounts scale with the card so they never break across lines. */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <div className="@container bg-surface rounded-card border border-border p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">{t(`dashboard.revenueLabel.${range}`)}</div>
          <div className="mt-1.5 whitespace-nowrap text-[clamp(14px,10.5cqi,22px)] font-extrabold leading-tight tabular-nums">{formatCurrency(data.revenue)}</div>
          <div className="text-xs text-ok mt-1">{t("dashboard.ordersCount", { count: data.orderCount })}</div>
        </div>
        <div className="@container bg-surface rounded-card border border-border p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">{t("dashboard.grossProfit")}</div>
          <div className="mt-1.5 whitespace-nowrap text-[clamp(14px,10.5cqi,22px)] font-extrabold leading-tight tabular-nums">{formatCurrency(data.grossProfit)}</div>
          <div className="text-xs text-ok mt-1">{t("dashboard.marginPct", { pct: data.marginPct.toFixed(1) })}</div>
        </div>
        <div className="@container bg-surface rounded-card border border-border p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">{t("dashboard.ordersLabel")}</div>
          <div className="mt-1.5 text-[clamp(14px,10.5cqi,22px)] font-extrabold leading-tight tabular-nums">{data.orderCount}</div>
          <div className="text-xs text-slate-400 mt-1">{data.orderCount > 0 ? t("dashboard.avgPerOrder", { avg: formatCurrency(Math.round(data.avgOrder)) }) : "—"}</div>
        </div>
        <div className="@container bg-surface rounded-card border border-border p-4 sm:p-5">
          <div className="text-xs font-semibold text-slate-500">{t("dashboard.receivable")}</div>
          <div className="mt-1.5 whitespace-nowrap text-[clamp(14px,10.5cqi,22px)] font-extrabold leading-tight tabular-nums text-warn">{formatCurrency(data.debt.total)}</div>
          <div className={cn("text-xs mt-1", data.debt.debtors > 0 ? "text-er" : "text-slate-400")}>
            {t("dashboard.debtors", { count: data.debt.debtors })}
          </div>
        </div>
      </div>

      {/* chart + low stock — theo design 1.6fr/1fr */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.6fr_1fr] gap-4">
        <div className="flex flex-col bg-surface rounded-card border border-border">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
            <Text as="h2" weight="bold" text={t(range === "today" ? "dashboard.revenueByHour" : "dashboard.revenueByDay")} />
            <Text as="span" variant="muted" size="xs" text={chartSummary} />
          </div>
          <div className="flex-1 p-5">
            <RevenueChart
              buckets={revenueBuckets}
              locale={locale}
              labels={{ revenue: t("dashboard.chartRevenue"), grossProfit: t("dashboard.grossProfit"), noData: t("dashboard.noData") }}
            />
          </div>
        </div>

        {/* cảnh báo tồn kho — theo design: thumb emoji + badge */}
        <div className="bg-surface rounded-card border border-border">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <Text as="h2" weight="bold" text={t("dashboard.lowStockTitle")} />
            <Link href={`${Routes.Inventory}?tab=stock`} className="text-xs font-medium text-primary-600 hover:underline">{t("dashboard.viewAll")}</Link>
          </div>
          <div className="p-4">
            {data.lowStock.length === 0 ? (
              <Text as="p" variant="muted" className="py-10 text-center" text={t("dashboard.stockOk")} />
            ) : (
              <div className="divide-y divide-border-soft">
                {data.lowStock.map((p) => {
                  const stock = Number(p.totalStock);
                  const min = Number(p.minLevel);
                  const critical = stock <= min / 2;
                  return (
                    <div key={p.id} className="py-2.5 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-surface-2 grid place-items-center text-lg shrink-0">
                        {categoryEmoji(p.categoryName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[13px] truncate">{productDisplayName(p)}</div>
                        <div className="text-xs text-slate-400">
                          {t("dashboard.stockOfMin", { stock: formatNumber(stock), unit: p.baseUnit, min: formatNumber(min) })}
                        </div>
                      </div>
                      <span className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0",
                        critical
                          ? "bg-er-soft text-er"
                          : "bg-warn-soft text-warn"
                      )}>
                        ● {critical ? t("dashboard.badgeCritical") : t("dashboard.badgeLow")}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <Link
              href={Routes.PurchaseNew}
              className={cn(buttonVariants({ variant: "secondary", block: true }), "mt-3")}
            >
              {t("dashboard.createPurchase")}
            </Link>
          </div>
        </div>
      </div>

      {/* recent orders + debtors — theo design */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.6fr_1fr] gap-4">
        {/* xl: the card takes the row height set by the debt column and scrolls inside. */}
        <div className="xl:relative xl:min-h-[28rem]">
        <div className="bg-surface rounded-card border border-border overflow-hidden flex flex-col xl:absolute xl:inset-0">
          <div className="shrink-0 px-5 py-3.5 border-b border-border flex items-center justify-between">
            <Text as="h2" weight="bold" text={t("dashboard.recentOrders")} />
            <Link href={Routes.Orders} className="text-xs font-medium text-primary-600 hover:underline">{t("dashboard.allOrders")}</Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <Text as="p" variant="muted" className="py-10 text-center" text={t("orders.empty")} />
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="sticky top-0 z-10 bg-canvas">
                <tr className="bg-canvas text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-2.5 font-bold">{t("orders.cols.code")}</th>
                  <th className="px-4 py-2.5 font-bold">{t("orders.cols.customer")}</th>
                  <th className="px-4 py-2.5 font-bold">{t("orders.cols.project")}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t("orders.cols.total")}</th>
                  <th className="px-4 py-2.5 font-bold">{t("orders.cols.payment")}</th>
                  <th className="px-4 py-2.5 font-bold">{t("orders.cols.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {data.recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-surface-2">
                    <td className="px-4 py-3">
                      <OrderDetailLink orderId={o.id} className="font-semibold text-primary-600 hover:underline">
                        {o.code}
                      </OrderDetailLink>
                    </td>
                    <td className="px-4 py-3">
                      <PartnerDetailLink kind="customer" partnerId={o.customerId} name={o.customerName ?? t("orders.walkIn")} openInCurrentTab />
                      {o.customerType && o.customerType !== "retail" && (
                        <Text as="span" variant="muted" size="xs" text={` (${t(`customers.types.${o.customerType}` as never)})`} />
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs">{o.projectName ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatCurrency(Number(o.total))}</td>
                    <td className="px-4 py-3"><PaymentStatusBadge status={o.paymentStatus} /></td>
                    <td className="px-4 py-3"><OrderStatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
        </div>

        <div className="space-y-4">
          {debtorRows.length > 0 && (
            <DashboardDebtCard
              kind="customer"
              title={t("dashboard.topDebtors")}
              href={`${Routes.Partners}?tab=customers&owing=1`}
              linkLabel={t("dashboard.debtLink")}
              totalLabel={t("dashboard.totalReceivable")}
              rows={debtorRows}
              total={data.debt.total}
            />
          )}
          {supplierRows.length > 0 && (
            <DashboardDebtCard
              kind="supplier"
              title={t("dashboard.topSuppliers")}
              href={`${Routes.Partners}?tab=suppliers&owing=owing`}
              linkLabel={t("dashboard.supplierDebtLink")}
              totalLabel={t("dashboard.totalPayables")}
              rows={supplierRows}
              total={data.payables.total}
            />
          )}
        </div>
      </div>
      <Text as="span" className="hidden" text={formatDate(new Date())} />
      </div>
    </>
  );
}
