import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { BarChart3, Bell, FileText, ListChecks, Package, ScanLine, ShoppingCart, Users } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { MobileDashboardOfflineNotice } from "@/components/mobile-dashboard-offline-notice";
import { MobileProfitMetricTile } from "@/components/mobile-profit-metric-tile";
import { MobileCardHeader, MobileMetricTile, MobileQuickActionGrid, MobileSegmentedLinks, MobileTopBar } from "@/components/mobile-ui";
import { OrderDetailLink } from "@/components/order-detail-link";
import type { DashboardData, DashboardRange } from "@/lib/data/dashboard";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { OrderStatusBadge, PaymentStatusBadge } from "../orders/status-badges";
import { DashboardDebtCard, dashboardDebtRows, formatCompactCurrency } from "./dashboard-parts";

export const MOBILE_DASHBOARD_RANGES: DashboardRange[] = ["today", "week", "month", "year"];

/**
 * Phone dashboard (DashboardView.swift). Rendered by the dashboard page and,
 * from the last saved data, by the offline Overview.
 */
export function MobileDashboardView({ data, range, storeName, subtitle, className }: {
  data: DashboardData;
  range: DashboardRange;
  storeName: string;
  subtitle?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const marginFormatter = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { debtorRows, supplierRows } = dashboardDebtRows(data, t as never);
  const MOBILE_RANGES = MOBILE_DASHBOARD_RANGES;

  return (
      <div className={cn("min-h-full bg-canvas", className)}>
        <MobileTopBar
          title={storeName.trim() || "LumaPOS"}
          subtitle={subtitle}
          trailing={(
            <Link
              href={Routes.Notifications}
              aria-label={t("nav.notifications")}
              data-button-radius="pill"
              className="grid size-11 place-items-center rounded-full bg-surface text-ios-label-secondary transition-opacity active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ios-accent"
            >
              <Bell className="size-[22px]" strokeWidth={2} />
            </Link>
          )}
        />
        {/* Section order mirrors DashboardView.swift. */}
        <div className="space-y-ios-section px-ios-inset pb-6 pt-2">
          <section className="rounded-[22px] bg-surface px-ios-inset py-3 shadow-[0_4px_12px_color-mix(in_oklab,var(--primary-600)_3.5%,transparent)]">
            <h2 className="text-[17px] font-bold leading-[22px]">{t("mobile.dashboard.businessStats")}</h2>
            <div className="mt-2.5">
              <MobileSegmentedLinks
                label={t("mobile.dashboard.rangeLabel")}
                items={MOBILE_RANGES.map((r) => ({
                  href: `${Routes.Dashboard}?range=${r}`,
                  label: t(`dashboard.range.${r}`),
                  active: range === r,
                }))}
              />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <MobileMetricTile
                icon={BarChart3}
                label={t("mobile.dashboard.revenue")}
                value={formatCompactCurrency(data.revenue, locale)}
                detail={t("mobile.dashboard.ordersCount", { count: data.orderCount })}
                href={Routes.Reports}
              />
              <MobileProfitMetricTile
                label={t("mobile.dashboard.grossProfit")}
                value={formatCompactCurrency(data.grossProfit, locale)}
                margin={t("mobile.dashboard.marginPct", { pct: marginFormatter.format(data.marginPct) })}
                hiddenMargin={t("mobile.dashboard.hiddenMargin")}
              />
              <MobileMetricTile
                icon={FileText}
                label={t("mobile.dashboard.orderCount")}
                value={formatNumber(data.orderCount)}
                detail={data.orderCount > 0
                  ? t("mobile.dashboard.avgPerOrder", { amount: formatCompactCurrency(data.avgOrder, locale) })
                  : "—"}
                href={Routes.Sales}
              />
              <MobileMetricTile
                icon={Users}
                tint="red"
                label={t("mobile.dashboard.receivablesFull")}
                value={formatCompactCurrency(data.debt.total, locale)}
                detail={t("mobile.dashboard.debtorsCount", { count: data.debt.debtors })}
                href={`${Routes.Customers}?owing=1`}
              />
            </div>
          </section>

          <MobileQuickActionGrid
            title={t("mobile.dashboard.quickActions")}
            items={[
              { href: Routes.POS, icon: ShoppingCart, label: t("mobile.dashboard.newSale") },
              { href: `${Routes.POS}?scan=1`, icon: ScanLine, label: t("mobile.dashboard.scan") },
              { href: Routes.PurchaseNew, icon: Package, label: t("mobile.dashboard.receive") },
              { href: `${Routes.Inventory}?tab=stock`, icon: ListChecks, label: t("mobile.dashboard.stocktake") },
            ]}
          />

          <section className="rounded-2xl bg-surface p-3.5">
            <MobileCardHeader title={t("mobile.dashboard.lowStockTitle")} href={`${Routes.Inventory}?tab=stock`} linkLabel={t("mobile.dashboard.seeAll")} />
            {data.lowStock.length === 0 ? (
              <p className="flex min-h-14 items-center justify-center text-[15px] text-ios-label-secondary">
                {data.lowStockCount === 0
                  ? t("mobile.dashboard.lowStockEmpty")
                  : t("mobile.dashboard.lowStockNeedCheck", { count: data.lowStockCount })}
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-border">
                {data.lowStock.slice(0, 5).map((product) => {
                  const stock = Number(product.totalStock);
                  const min = Number(product.minLevel);
                  const outOfStock = stock <= 0;
                  const critical = outOfStock || stock <= min / 2;
                  const unit = product.baseUnit?.trim();
                  return (
                    <Link key={product.id} href={Routes.product(product.id)}
                      className="flex min-h-14 items-center gap-2.5 py-[9px] transition-opacity active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ios-accent">
                      <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-[10px]", critical ? "bg-ios-red/12 text-ios-red" : "bg-ios-orange/12 text-ios-orange")} aria-hidden="true">
                        <Package className="size-[18px]" strokeWidth={2.2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <FitText className="block truncate text-[15px] font-semibold">{productDisplayName(product)}</FitText>
                        <span className="mt-0.5 block truncate text-[12px] text-ios-label-secondary">
                          {unit
                            ? t("mobile.dashboard.stockOfMin", { stock: formatNumber(stock), unit, min: formatNumber(min) })
                            : t("mobile.dashboard.stockOfMinNoUnit", { stock: formatNumber(stock), min: formatNumber(min) })}
                        </span>
                      </span>
                      <span className={cn("shrink-0 rounded-full px-[9px] py-[5px] text-[11px] font-semibold", critical ? "bg-ios-red/12 text-ios-red" : "bg-ios-orange/12 text-ios-orange")}>
                        {t(outOfStock ? "mobile.dashboard.badgeOutOfStock" : critical ? "mobile.dashboard.badgeCritical" : "mobile.dashboard.badgeLow")}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
            <Link
              href={Routes.PurchaseNew}
              className="mt-2.5 flex min-h-11 items-center justify-center rounded-xl bg-canvas text-[15px] font-semibold ring-[0.5px] ring-inset ring-ios-stroke transition-opacity active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ios-accent"
            >
              {t("mobile.dashboard.createPurchase")}
            </Link>
          </section>

          <MobileDashboardOfflineNotice />

          <section className="rounded-2xl bg-surface p-3.5">
            <MobileCardHeader title={t("mobile.dashboard.recentSales")} href={Routes.Sales} linkLabel={t("mobile.dashboard.seeAll")} />
            {data.recentOrders.length === 0 ? (
              <p className="flex min-h-[88px] items-center justify-center text-[15px] text-ios-label-secondary">{t("mobile.dashboard.recentEmpty")}</p>
            ) : (
              <div className="mt-1 divide-y divide-border">
                {data.recentOrders.slice(0, 2).map((order) => (
                  <div key={order.id} className="flex min-h-[82px] items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <OrderDetailLink
                        orderId={order.id}
                        className="block truncate text-[15px] font-semibold text-ios-accent"
                      >
                        {order.customerName || t("orders.walkIn")}
                      </OrderDetailLink>
                      <span className="mt-1 block truncate text-[12px] text-ios-label-secondary">
                        {order.code} · {formatDate(order.createdAt)}
                      </span>
                      <span className="mt-1.5 inline-flex flex-wrap gap-1.5">
                        <OrderStatusBadge status={order.status} />
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </span>
                    </div>
                    <FitText className="block max-w-[45%] shrink-0 truncate text-right text-[15px] font-semibold tabular-nums" minScale={0.75}>
                      {formatCurrency(Number(order.total))}
                    </FitText>
                  </div>
                ))}
              </div>
            )}
          </section>

          {debtorRows.length > 0 && (
            <DashboardDebtCard
              mobile
              kind="customer"
              title={t("mobile.dashboard.debtTitle")}
              href={`${Routes.Customers}?owing=1`}
              linkLabel={t("mobile.dashboard.seeAll")}
              totalLabel={t("mobile.dashboard.totalReceivable")}
              rows={debtorRows}
              total={data.debt.total}
            />
          )}
          {supplierRows.length > 0 && (
            <DashboardDebtCard
              mobile
              kind="supplier"
              title={t("mobile.dashboard.payablesTitle")}
              href={`${Routes.Suppliers}?owing=owing`}
              linkLabel={t("mobile.dashboard.seeAll")}
              totalLabel={t("mobile.dashboard.totalPayable")}
              rows={supplierRows}
              total={data.payables.total}
            />
          )}
        </div>
      </div>

  );
}
