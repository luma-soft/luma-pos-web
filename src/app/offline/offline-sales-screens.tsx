"use client";

import { useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Ban, Banknote, CloudOff, FileX2, Pencil, SlidersHorizontal, User } from "lucide-react";
import { useProductCatalog } from "@/components/product-catalog-provider";
import type { OutboxOrder } from "@/lib/offline/pos-store";
import { pendingDebtOf, pendingDebtTotal, withPendingDebts } from "@/lib/offline/pending-debt";
import { useOfflineQueue } from "@/lib/offline/use-offline-queue";
import { queuedSaleAwaitsTransfer, queuedSaleTime, queuedSaleTotal, type QueuedSalePayload } from "@/lib/offline/queued-sale";
import { useQueueErrorText } from "@/lib/offline/use-queue-error-text";
import {
  enqueuePayment,
  enqueueReceivable,
  queuedAmountForOrder,
  queuedPaymentTime,
  removeQueuedPayment,
  type QueuedPayment,
} from "@/lib/offline/payment-queue";
import { CustomerCollectDialog, type CustomerReceivableOverview } from "@/components/partners/customer-receivable-actions";
import { PaymentForm } from "@/app/(app)/orders/[id]/order-actions";
import {
  OrderMobileInfoRow,
  OrderMobileItemRow,
  OrderMobileItemsCard,
  OrderMobilePaymentCard,
  OrderMobileSummaryCard,
  OrderMobileTotalsCard,
} from "@/app/(app)/orders/[id]/order-mobile-cards";
import { ListPrimaryActionProvider, ListSearchFilterBar, ListSearchInput } from "@/components/list-search-filter";
import { MobileListSection } from "@/components/mobile-ui";
import { MobileGroupedSection } from "@/components/mobile-pushed-screen";
import { MobileActionSheet, MobileDetailMenuButton } from "@/components/mobile-detail-nav";
import { OrderDetailActionGroup } from "@/components/order-detail-action-group";
import { Button } from "@/components/ui/button";
import { OrderMobileRow, orderItemSummary, orderMobileStatusKey } from "@/app/(app)/sales/tabs/orders-table";
import { SALES_PAGE_CLASS, SalesHeader } from "@/app/(app)/sales/sales-header";
import { mobileDocumentDayGroups, mobileDocumentTimestamp } from "@/app/(app)/sales/tabs/mobile-document-day";
import {
  CallRow,
  CustomerIdentityCard,
  CustomerMobileRow,
  LabeledRow,
  RowChevron,
  WalkInMobileRow,
  nativeCurrency,
} from "@/app/(app)/partners/tabs/customer-mobile";
import { MobileListTotalsCard } from "@/components/partners/mobile-list-totals-card";
import type { OfflineInsightsSnapshot, OfflineListsSnapshot } from "@/lib/offline/pos-boot-snapshot";
import type { OfflineOrderTab } from "@/lib/offline/offline-routes";
import { Routes } from "@/lib/routes";
import { OfflineDocumentOrdersList, OfflineReturnsList } from "./offline-insights-screens";
import { MoneyRow, PartnerListScreen, type OwingFilter } from "./offline-partner-parts";
import { OfflineDetailScreen, OfflineEmpty, OfflineFilterMenu, matchesQuery, type OpenRecord } from "./offline-parts";
import type { OrderListRow } from "@/lib/data/orders";
import type { OfflineCustomerRow, OfflineOrderRow, OfflineReceivableOverview } from "./lists-snapshot";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { formatCurrency } from "@/lib/utils";

/** Day-grouped native order rows, the same rows the online Orders tab renders. */
function OrderRows({ orders, onOpen }: { orders: OfflineOrderRow[]; onOpen: OpenRecord }) {
  const t = useTranslations();
  const locale = useLocale();
  const rows = orders as unknown as OrderListRow[];
  const dayGroups = mobileDocumentDayGroups(rows, (order) => order.createdAt, (order) => Number(order.total), {
    locale,
    today: (date) => t("mobile.invoices.groupToday", { date }),
    yesterday: (date) => t("mobile.invoices.groupYesterday", { date }),
    summary: (count, total) => t("mobile.invoices.groupSummary", { count, total }),
  });
  return (
    <div className="border-t border-border bg-surface">
      {rows.map((order) => (
        <OrderMobileRow
          key={order.id}
          order={order}
          dayGroup={dayGroups.get(order.id)}
          timestamp={mobileDocumentTimestamp(order.createdAt, locale)}
          selecting={false}
          selected={false}
          onToggle={() => {}}
          onOpen={() => onOpen("order", order.id)}
          onLongPress={() => {}}
          labels={{
            walkIn: t("orders.walkIn"),
            status: t(`mobile.invoices.status.${orderMobileStatusKey(order.status, order.paymentStatus, order.awaitingTransfer)}`),
            itemSummary: orderItemSummary(order, t),
            select: t("mobile.invoices.select"),
          }}
        />
      ))}
    </div>
  );
}

/** Sales made on this device while offline, not yet accepted by the server. */
function PendingOutboxSection({ queue, customers, inset = true }: { queue: OutboxOrder[]; customers: OfflineCustomerRow[]; inset?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const catalog = useProductCatalog();
  const errorText = useQueueErrorText();
  const names = useMemo(() => new Map((catalog.snapshot?.products ?? catalog.products).map((product) => [product.id, productDisplayName(product)])), [catalog.snapshot?.products, catalog.products]);
  const customerNames = useMemo(() => new Map(customers.map((customer) => [customer.id, customer.name])), [customers]);
  if (queue.length === 0) return null;
  return (
    <div className={inset ? "px-ios-inset pb-4" : undefined}>
      <MobileListSection title={t("offline.pendingTitle", { count: queue.length })}>
        {[...queue].reverse().map((item) => {
          const payload = (item.payload ?? {}) as QueuedSalePayload;
          const products = (payload.items ?? []).map((line) => names.get(line.productId) ?? line.productName).filter(Boolean).join(", ");
          const customer = payload.customerId ? customerNames.get(payload.customerId) ?? t("offline.detail.customer") : t("orders.walkIn");
          const time = queuedSaleTime(payload, item.savedAt).toISOString();
          return (
            <div key={item.storageId} className="group flex min-h-[60px] items-center pl-ios-inset">
              <div className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-[22px] text-ios-label">{customer}</span>
                  <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-ios-label-secondary">
                    {mobileDocumentTimestamp(time, locale)}{products ? ` · ${products}` : ""}
                  </span>
                  {queuedSaleAwaitsTransfer(payload) && <span className="mt-0.5 block text-[13px] leading-[18px] text-ios-orange">{t("pos.payMethods.bank_transfer")} · {t("pos.transfer.awaiting")}</span>}
                  {item.failed && <span className="mt-0.5 block text-[13px] leading-[18px] text-ios-red">{errorText(item.failReason)}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[17px] leading-[22px] text-ios-label tabular-nums">{formatCurrency(queuedSaleTotal(item))}</span>
                  <span className={item.failed ? "mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-ios-red" : "mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-amber-600 dark:text-amber-400"}>
                    <CloudOff className="size-3" aria-hidden="true" />
                    {item.failed ? t("offline.pendingFailed") : t("offline.pendingSync")}
                  </span>
                </span>
              </div>
            </div>
          );
        })}
      </MobileListSection>
    </div>
  );
}

/** Invoice payments collected on this device while offline, not yet recorded by the server. */
function PendingPaymentsSection({ queue, onOpen }: { queue: QueuedPayment[]; onOpen: OpenRecord }) {
  const t = useTranslations();
  const locale = useLocale();
  if (queue.length === 0) return null;
  return (
    <div className="px-ios-inset pb-4">
      <MobileListSection title={t("offline.pendingPaymentsTitle", { count: queue.length })}>
        {[...queue].reverse().map((item) => <PendingPaymentRow key={item.storageId} item={item} locale={locale} onOpen={onOpen} />)}
      </MobileListSection>
    </div>
  );
}

/**
 * One queued payment. `showOrder` names the invoice (or customer, for a debt
 * receipt); inside a detail screen the row shows only how and when it was paid.
 */
function PendingPaymentRow({ item, locale, onOpen, showOrder = true, amount }: { item: QueuedPayment; locale: string; onOpen?: OpenRecord; showOrder?: boolean; amount?: number }) {
  const t = useTranslations();
  const errorText = useQueueErrorText();
  const payMethod = t.has(`pos.payMethods.${item.payload.method}`) ? t(`pos.payMethods.${item.payload.method}`) : item.payload.method;
  const method = item.kind === "customer" ? `${t("offline.debtReceipt")} · ${payMethod}` : payMethod;
  const title = item.kind === "customer"
    ? item.customerName ?? t("offline.detail.customer")
    : `${item.orderCode}${item.customerName ? ` · ${item.customerName}` : ""}`;
  const open = () => item.kind === "customer" ? onOpen?.("customer", item.customerId) : onOpen?.("order", item.orderId);
  return (
    <div className="group flex min-h-[60px] items-center pl-ios-inset">
      <div className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
        <button type="button" disabled={!onOpen} onClick={open} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[17px] leading-[22px] text-ios-label">
            {showOrder ? title : method}
          </span>
          <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-ios-label-secondary">
            {mobileDocumentTimestamp(queuedPaymentTime(item).toISOString(), locale)}{showOrder ? ` · ${method}` : ""}
          </span>
          {item.failed && (
            <span className="mt-0.5 block text-[13px] leading-[18px] text-ios-red">
              {errorText(item.errorKey)}
            </span>
          )}
        </button>
        <span className="shrink-0 text-right">
          <span className="block text-[17px] leading-[22px] text-ios-label tabular-nums">{formatCurrency(amount ?? item.payload.amount)}</span>
          <span className={item.failed ? "mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-ios-red" : "mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-amber-600 dark:text-amber-400"}>
            <CloudOff className="size-3" aria-hidden="true" />
            {item.failed ? t("offline.pendingFailed") : t("offline.pendingSync")}
          </span>
          {item.failed && (
            <button type="button" onClick={() => void removeQueuedPayment(item.storageId)} className="mt-1 block w-full text-right text-[13px] font-semibold text-ios-accent">
              {t("offline.dismissFailed")}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** Money still to collect on a sale, as saved. Older copies have no amountDue. */
function savedAmountDue(order: OfflineOrderRow) {
  return order.amountDue ?? Number(order.total) - Number(order.amountPaid);
}

type OrderFilter = "all" | "due" | "paid";

function matchesOrderFilter(order: OfflineOrderRow, filter: OrderFilter) {
  if (filter === "all") return true;
  if (order.status !== "completed" && order.status !== "returned") return false;
  return (Number(savedAmountDue(order)) > 0) === (filter === "due");
}

/** The Orders tab: sales from the lists snapshot, other documents from insights. */
export function OfflineOrdersScreen({ lists, insights, tab, onOpen, onNeedsConnection }: {
  lists: OfflineListsSnapshot;
  insights: OfflineInsightsSnapshot | null;
  tab: OfflineOrderTab | null;
  onOpen: OpenRecord;
  onNeedsConnection: () => void;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrderFilter>("all");
  const queue = useOfflineQueue(lists.scopeId);
  const orders = useMemo(
    () => lists.orders.filter((order) => matchesOrderFilter(order, filter) && matchesQuery(query, order.code, order.customerName, order.projectName, order.productNames)),
    [lists.orders, filter, query],
  );
  const sales = !tab || tab === "sale";
  const missing = <OfflineEmpty icon={FileX2}>{t("offline.insightsMissing")}</OfflineEmpty>;
  const unfiltered = !query.trim() && filter === "all";
  return (
    <div className={SALES_PAGE_CLASS}>
      <SalesHeader />
      {/* Selling works offline; the other documents are created online. */}
      <ListPrimaryActionProvider action={sales ? { href: Routes.POS, label: t("orders.createViaPos") } : null}>
        <ListSearchFilterBar
          className="mb-6"
          search={<ListSearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("orders.searchPlaceholder")} autoComplete="off" />}
          filter={sales && (
            <OfflineFilterMenu<OrderFilter>
              label={t("suppliers.filter.button")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: t("mobile.suppliers.all") },
                { value: "due", label: t("mobile.invoices.status.due") },
                { value: "paid", label: t("mobile.invoices.status.paid") },
              ]}
            />
          )}
          mobileAction={sales ? undefined : { label: t(tab === "returns" ? "returns.create" : tab === "quotes" ? "quotes.createQuote" : "bookings.createViaPos"), onClick: onNeedsConnection }}
        />
      </ListPrimaryActionProvider>
      <div className="-mx-4 sm:-mx-6">
        {tab === "returns" ? (insights?.returns ? <OfflineReturnsList rows={insights.returns} query={query} onOpen={onOpen} /> : missing)
          : tab === "quotes" ? (insights?.quotes ? <OfflineDocumentOrdersList kind="quotes" rows={insights.quotes} query={query} onOpen={onOpen} /> : missing)
            : tab === "bookings" ? (insights?.bookings ? <OfflineDocumentOrdersList kind="bookings" rows={insights.bookings} query={query} onOpen={onOpen} /> : missing)
              : (
                <>
                  {unfiltered && <PendingOutboxSection queue={queue.sales} customers={lists.customers} />}
                  {unfiltered && <PendingPaymentsSection queue={queue.payments} onOpen={onOpen} />}
                  {orders.length > 0
                    ? <OrderRows orders={orders} onOpen={onOpen} />
                    : <OfflineEmpty icon={FileX2}>{t("offline.noOrders")}</OfflineEmpty>}
                  <p className="px-ios-inset pt-4 text-center text-[13px] text-ios-label-secondary">{t("offline.ordersWindow", { days: lists.orderDays })}</p>
                </>
              )}
      </div>
    </div>
  );
}

/**
 * The online detail's "…" menu, with the same actions in the same order
 * (order-detail-panel.tsx). Payment uses the online form and is queued on the
 * device; every other action needs the server, so its row is dimmed and
 * choosing it explains that a connection is needed.
 */
function OfflineOrderMenu({ order, renderPayment, onNeedsConnection }: {
  order: OfflineOrderRow;
  /** The online payment form, or null when nothing can be collected. */
  renderPayment: ((onQueued: () => void) => React.ReactNode) | null;
  onNeedsConnection: () => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isQuote = order.status === "quote";
  const isBooking = order.status === "confirmed";
  const cancelled = order.status === "cancelled" || order.status === "merged";
  const editable = order.status === "completed" || isQuote || isBooking;
  const actions: Array<{ label: string; destructive?: boolean }> = [
    ...(isQuote ? [{ label: t("quotes.convert") }] : []),
    ...(isBooking && !cancelled ? [{ label: t("bookings.convert") }] : []),
    ...(!cancelled ? [{ label: t("print.shareBtn") }] : []),
    { label: t("print.printBtn") },
    ...(editable ? [{ label: isQuote ? t("quotes.edit") : isBooking ? t("bookings.edit") : t("orderEdit.action") }] : []),
    ...(!cancelled ? [{ label: t("pos.modes.copyShort") }] : []),
    ...(order.status === "completed" ? [{ label: t("returns.action") }] : []),
    // Destructive actions last, like the online menu.
    ...(!cancelled ? [{ label: isQuote ? t("common.delete") : t("orders.detail.cancel"), destructive: true }] : []),
  ];
  return (
    <>
      <MobileDetailMenuButton ref={buttonRef} expanded={open} onClick={() => setOpen(true)} />
      <MobileActionSheet open={open} onClose={() => setOpen(false)} anchorRef={buttonRef}>
        <OrderDetailActionGroup label={t("common.actions")}>
          {renderPayment?.(() => setOpen(false))}
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              data-menu-action
              aria-disabled="true"
              onClick={onNeedsConnection}
              className={action.destructive ? "text-ios-red opacity-45" : "opacity-45"}
            >
              {action.label}
            </button>
          ))}
        </OrderDetailActionGroup>
      </MobileActionSheet>
    </>
  );
}

export function OfflineOrderDetail({ lists, insights, orderId, onBack, onOpen, onNeedsConnection, onNotice }: {
  lists: OfflineListsSnapshot;
  insights: OfflineInsightsSnapshot | null;
  orderId: string;
  onBack: () => void;
  onOpen: OpenRecord;
  onNeedsConnection: () => void;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { payments: allQueued } = useOfflineQueue(lists.scopeId);
  // Invoice payments and debt receipts that pay part of this invoice.
  const queued = allQueued.filter((item) => queuedAmountForOrder([{ ...item, failed: false }], orderId) > 0);
  // Sales come from the lists snapshot; quotes and bookings from insights.
  const order: OfflineOrderRow | undefined = lists.orders.find((row) => row.id === orderId)
    ?? insights?.quotes?.find((row) => row.id === orderId)
    ?? insights?.bookings?.find((row) => row.id === orderId);
  if (!order) {
    return (
      <OfflineDetailScreen title={t("nav.mobileOrders")} onBack={onBack}>
        <OfflineEmpty icon={FileX2}>{t("offline.orderNotFound")}</OfflineEmpty>
      </OfflineDetailScreen>
    );
  }
  const total = Number(order.total);
  const paid = Number(order.amountPaid);
  // Payments queued on this device count against the saved balance, so the
  // same debt cannot be collected twice before they sync.
  const queuedPaid = queuedAmountForOrder(allQueued, orderId);
  const savedDue = Number(savedAmountDue(order));
  const due = Math.max(0, savedDue - queuedPaid);
  const isQuote = order.documentType === "quote" || order.status === "quote";
  const cancelled = order.status === "cancelled" || order.status === "merged";
  const deductedCredit = Math.max(0, total - paid - savedDue);
  const method = order.paymentMethod && t.has(`pos.payMethods.${order.paymentMethod}`) ? order.paymentMethod : null;
  const lines = lists.orderLines?.[order.id];
  const queuePayment = async (input: Parameters<NonNullable<Parameters<typeof PaymentForm>[0]["submitPayment"]>>[0]) => {
    const saved = await enqueuePayment(lists.scopeId, { orderId: order.id, orderCode: order.code, customerId: order.customerId ?? null, customerName: order.customerName ?? null, payload: input });
    if (!saved) return { ok: false as const, error: "offline.paymentNotSaved" };
    onNotice(t("offline.paymentQueued"));
    return { ok: true as const };
  };
  // The server takes payments only on completed (or returned) invoices.
  const payable = due > 0 && (order.status === "completed" || order.status === "returned");
  const renderPayment = payable ? (onQueued?: () => void) => (
    <PaymentForm
      key={`${order.id}:${due}`}
      orderId={order.id}
      remaining={due}
      submitPayment={async (input) => {
        const result = await queuePayment(input);
        if (result.ok) onQueued?.();
        return result;
      }}
    />
  ) : null;
  return (
    <OfflineDetailScreen
      title={order.code}
      onBack={onBack}
      menu={<OfflineOrderMenu order={order} renderPayment={renderPayment} onNeedsConnection={onNeedsConnection} />}
      desktopActions={renderPayment?.()}
    >
      <div className="space-y-ios-section px-ios-inset pt-3">
        <OrderMobileSummaryCard
          code={order.code}
          customer={order.customerId
            ? <button type="button" onClick={() => onOpen("customer", order.customerId!)} className="text-left text-ios-accent">{order.customerName ?? t("orders.walkIn")}</button>
            : t("orders.walkIn")}
          time={mobileDocumentTimestamp(order.createdAt, locale)}
          status={order.status}
          paymentStatus={!isQuote && !cancelled ? order.paymentStatus : undefined}
          awaitingTransfer={order.awaitingTransfer}
          total={total}
        >
          {order.projectName && <p className="mt-2 text-[13px] text-ios-label-secondary">{t("orders.cols.project")}: {order.projectName}</p>}
        </OrderMobileSummaryCard>

        {queued.length > 0 && (
          <MobileListSection title={t("offline.pendingPaymentsTitle", { count: queued.length })}>
            {queued.map((item) => <PendingPaymentRow key={item.storageId} item={item} locale={locale} showOrder={false} amount={queuedAmountForOrder([{ ...item, failed: false }], orderId)} />)}
          </MobileListSection>
        )}

        <OrderMobileItemsCard count={lines?.length ?? order.itemCount}>
          {lines ? lines.map((line, index) => (
            <OrderMobileItemRow key={index} item={line} name={line.productName} image={line.imageUrl ?? null} />
          )) : (
            <div className="space-y-1 py-3 text-[15px]">
              <p>{orderItemSummary(order as unknown as OrderListRow, t)}</p>
              <p className="text-[13px] text-ios-label-secondary">{t("offline.orderLinesOnline")}</p>
            </div>
          )}
        </OrderMobileItemsCard>

        {!isQuote && <OrderMobilePaymentCard paid={paid} method={method} />}

        <OrderMobileTotalsCard amounts={lists.orderAmounts?.[order.id]} total={total}>
          {!isQuote && order.status !== "merged" && (
            <>
              <OrderMobileInfoRow label={t("orders.detail.paid")} value={formatCurrency(paid)} valueClassName="font-semibold text-ios-green" />
              {queuedPaid > 0 && <OrderMobileInfoRow label={t("offline.detail.paidPendingSync")} value={formatCurrency(queuedPaid)} valueClassName="font-semibold text-ios-orange" />}
              {!cancelled && deductedCredit > 0 && <OrderMobileInfoRow label={t("orders.detail.deductedCredit")} value={formatCurrency(deductedCredit)} valueClassName="font-semibold text-ios-green" />}
              <OrderMobileInfoRow label={t("mobile.orderDetail.remaining")} value={formatCurrency(due)} valueClassName={due > 0 ? undefined : "text-ios-green"} />
            </>
          )}
        </OrderMobileTotalsCard>
      </div>
    </OfflineDetailScreen>
  );
}

function asMobileCustomer(customer: OfflineCustomerRow) {
  return { ...customer, type: customer.type as Parameters<typeof CustomerMobileRow>[0]["customer"]["type"] };
}

/** Id of the walk-in row in customer links inside the shell. */
const WALK_IN_ID = "walk-in";

export function OfflineCustomersScreen({ lists, owingOnly = false, onOpen, onNeedsConnection }: { lists: OfflineListsSnapshot; owingOnly?: boolean; onOpen: OpenRecord; onNeedsConnection: () => void }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [owing, setOwing] = useState<OwingFilter>(owingOnly ? "owing" : "all");
  const { debts } = useOfflineQueue(lists.scopeId);
  const customers = useMemo(
    () => withPendingDebts(lists.customers, debts).filter((customer) => (owing === "all" || Number(customer.currentDebt) > 0)
      && matchesQuery(query, customer.name, customer.phone, customer.code)),
    [lists.customers, debts, owing, query],
  );
  const totals = lists.customerTotals;
  const totalDebt = (totals?.debt ?? 0) + pendingDebtTotal(debts);
  const walkIn = owing === "all" && !query.trim() ? totals?.walkIn : null;
  return (
    <PartnerListScreen
      tab="customers"
      query={query}
      onQuery={setQuery}
      searchPlaceholder={t("customers.searchPlaceholder")}
      owing={owing}
      onOwing={setOwing}
      createLabel={t("mobile.customers.add")}
      onNeedsConnection={onNeedsConnection}
      totals={totals && (
        <MobileListTotalsCard
          metrics={[
            { id: "debt", title: t("mobile.customers.totalDebt"), value: nativeCurrency(totalDebt), tone: totalDebt > 0 ? "text-ios-red" : "text-ios-label-secondary" },
            { id: "gross", title: t("mobile.customers.totalGrossSales"), value: nativeCurrency(totals.grossSales), tone: "text-ios-accent" },
            { id: "net", title: t("mobile.customers.totalNetSales"), value: nativeCurrency(totals.netSales) },
          ]}
        />
      )}
      empty={customers.length === 0 && !walkIn && <OfflineEmpty icon={User}>{t("mobile.customers.noMatches")}</OfflineEmpty>}
    >
      {walkIn && <WalkInMobileRow orderCount={walkIn.orderCount} netSales={walkIn.netSales} onOpen={() => onOpen("customer", WALK_IN_ID)} />}
      {customers.map((customer) => (
        <CustomerMobileRow key={customer.id} customer={asMobileCustomer(customer)} onOpen={() => onOpen("customer", customer.id)} />
      ))}
    </PartnerListScreen>
  );
}

/**
 * The online customer "…" menu (customer-mobile.tsx), same rows and order.
 * Collecting debt opens the online form and queues the receipt on the device;
 * it needs the customer's open invoices saved while online. The other rows
 * need the server, so they are dimmed and explain that.
 */
function OfflineCustomerMenu({ canCollect, onCollect, onNeedsConnection }: { canCollect: boolean; onCollect: () => void; onNeedsConnection: () => void }) {
  const t = useTranslations("mobile.customers");
  const tRoot = useTranslations();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rows = [
    { icon: Pencil, label: t("edit") },
    { icon: Banknote, label: t("collectDebt"), onSelect: canCollect ? onCollect : undefined },
    { icon: SlidersHorizontal, label: t("adjustDebt") },
    { icon: Ban, label: t("stop"), destructive: true },
  ];
  return (
    <>
      <MobileDetailMenuButton ref={buttonRef} expanded={open} onClick={() => setOpen(true)} />
      <MobileActionSheet open={open} onClose={() => setOpen(false)} anchorRef={buttonRef}>
        <OrderDetailActionGroup label={tRoot("common.actions")}>
          {rows.map(({ icon: Icon, label, onSelect, destructive }) => (
            <button
              key={label}
              type="button"
              data-menu-action
              aria-disabled={onSelect ? undefined : "true"}
              onClick={onSelect ?? onNeedsConnection}
              className={[destructive ? "text-ios-red" : "", onSelect ? "" : "opacity-45"].join(" ")}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </OrderDetailActionGroup>
      </MobileActionSheet>
    </>
  );
}

/** The saved invoices less what this device has queued but not yet synced; `debt` is the one on the profile. */
function pendingAdjustedOverview(overview: OfflineReceivableOverview, queued: QueuedPayment[], debt: number): CustomerReceivableOverview {
  return {
    currentDebt: debt,
    bankAccounts: overview.bankAccounts,
    invoices: overview.invoices
      .map((invoice) => ({ ...invoice, remaining: invoice.remaining - queuedAmountForOrder(queued, invoice.id) }))
      .filter((invoice) => invoice.remaining > 0.009),
  };
}

/** CustomerSalesHistoryView from the orders kept on the device, sales waiting to be sent first. */
function CustomerOrdersScreen({ title, orders, pending, customers, days, onBack, onOpen }: { title: string; orders: OfflineOrderRow[]; pending: OutboxOrder[]; customers: OfflineCustomerRow[]; days: number; onBack: () => void; onOpen: OpenRecord }) {
  const t = useTranslations();
  return (
    <OfflineDetailScreen title={title} onBack={onBack}>
      <PendingOutboxSection queue={pending} customers={customers} />
      {orders.length > 0 && <OrderRows orders={orders} onOpen={onOpen} />}
      {orders.length === 0 && pending.length === 0 && <OfflineEmpty icon={FileX2}>{t("offline.noOrders")}</OfflineEmpty>}
      <p className="px-ios-inset pt-4 text-center text-[13px] text-ios-label-secondary">{t("offline.ordersWindow", { days })}</p>
    </OfflineDetailScreen>
  );
}

export function OfflineCustomerDetail({ lists, customerId, showOrders, onOpenOrders, onBack, onOpen, onNeedsConnection, onNotice }: {
  lists: OfflineListsSnapshot;
  customerId: string;
  /** The transaction list pushed from the profile. */
  showOrders: boolean;
  onOpenOrders: () => void;
  onBack: () => void;
  onOpen: OpenRecord;
  onNeedsConnection: () => void;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { sales, payments: queuedAll, debts } = useOfflineQueue(lists.scopeId);
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState("");
  const customer = lists.customers.find((row) => row.id === customerId);
  const orders = useMemo(
    () => lists.orders.filter((order) => customerId === WALK_IN_ID ? !order.customerId : order.customerId === customerId),
    [lists.orders, customerId],
  );
  const pendingSales = sales.filter((item) => (((item.payload ?? {}) as QueuedSalePayload).customerId || WALK_IN_ID) === customerId);
  if (customerId === WALK_IN_ID) {
    return <CustomerOrdersScreen title={t("mobile.customers.walkInDetail")} orders={orders} pending={pendingSales} customers={lists.customers} days={lists.orderDays} onBack={onBack} onOpen={onOpen} />;
  }
  if (!customer) {
    return (
      <OfflineDetailScreen title={t("mobile.customers.title")} onBack={onBack}>
        <OfflineEmpty icon={User}>{t("offline.customerNotFound")}</OfflineEmpty>
      </OfflineDetailScreen>
    );
  }
  if (showOrders) {
    return <CustomerOrdersScreen title={t("mobile.customers.transactionHistory")} orders={orders} pending={pendingSales} customers={lists.customers} days={lists.orderDays} onBack={onBack} onOpen={onOpen} />;
  }
  const { collected, sold } = pendingDebtOf(debts, customer.id);
  const queued = queuedAll.filter((item) => item.customerId === customer.id);
  const debt = Number(customer.currentDebt) + sold - collected;
  const saved = lists.receivables?.[customer.id];
  // A receipt may exceed the debt (prepayment), so collecting needs only the saved invoices.
  const overview = saved && saved.debt === customer.currentDebt ? pendingAdjustedOverview(saved, queuedAll, debt) : null;
  const queueReceipt = async (input: Parameters<NonNullable<Parameters<typeof CustomerCollectDialog>[0]["submitCollect"]>>[0]) => {
    const ok = await enqueueReceivable(lists.scopeId, { customerId: customer.id, customerName: customer.name, payload: input });
    if (!ok) return { ok: false as const, error: "offline.paymentNotSaved" };
    onNotice(t("offline.paymentQueued"));
    return { ok: true as const };
  };
  const collect = () => { setCollectError(""); setCollecting(true); };
  return (
    <OfflineDetailScreen
      title={customer.name}
      onBack={onBack}
      menu={<OfflineCustomerMenu canCollect={Boolean(overview)} onCollect={collect} onNeedsConnection={onNeedsConnection} />}
      desktopActions={overview && <Button type="button" size="sm" onClick={collect}><Banknote className="size-4" aria-hidden="true" />{t("mobile.customers.collectDebt")}</Button>}
    >
      {collecting && overview && (
        <CustomerCollectDialog
          customerId={customer.id}
          overview={overview}
          error={collectError}
          onError={setCollectError}
          onClose={() => setCollecting(false)}
          submitCollect={queueReceipt}
        />
      )}
      <div className="space-y-ios-section px-ios-inset pt-2">
        <CustomerIdentityCard name={customer.name} type={asMobileCustomer(customer).type} />

        <MobileGroupedSection>
          <button type="button" onClick={onOpenOrders} className="flex min-h-11 w-full items-center gap-1 py-[11px] pl-4 pr-2 text-left text-[17px] active:bg-black/[0.04]">
            <span className="min-w-0 flex-1">{t("mobile.customers.transactionHistory")}</span>
            <span className="text-[12px] text-ios-label-secondary">{t("mobile.customers.transactionCount", { count: customer.orderCount })}</span>
            <RowChevron />
          </button>
          <MoneyRow label={t("mobile.customers.currentDebt")} value={debt} valueClassName={debt > 0 ? "text-ios-red" : "text-ios-label"} />
          {collected > 0 && <MoneyRow label={t("offline.detail.paidPendingSync")} value={collected} valueClassName="text-ios-orange" />}
          {sold > 0 && <MoneyRow label={t("offline.detail.soldPendingSync")} value={sold} valueClassName="text-ios-orange" />}
          <MoneyRow label={t("offline.detail.totalSpent")} value={Number(customer.totalSpent)} valueClassName="text-ios-accent" />
        </MobileGroupedSection>

        <PendingOutboxSection queue={pendingSales} customers={lists.customers} inset={false} />

        {queued.length > 0 && (
          <MobileListSection title={t("offline.pendingPaymentsTitle", { count: queued.length })}>
            {queued.map((item) => <PendingPaymentRow key={item.storageId} item={item} locale={locale} onOpen={item.kind === "order" ? onOpen : undefined} />)}
          </MobileListSection>
        )}

        <MobileGroupedSection title={t("mobile.customers.contact")}>
          {customer.phone && <LabeledRow label={t("mobile.customers.phone")} value={customer.phone} />}
          {customer.phone && <CallRow phone={customer.phone} />}
          {customer.address && <LabeledRow label={t("mobile.customers.address")} value={customer.address} />}
          {!customer.phone && !customer.address && <p className="px-4 py-[11px] text-[17px] text-ios-label-secondary">{t("mobile.customers.noContact")}</p>}
        </MobileGroupedSection>
      </div>
    </OfflineDetailScreen>
  );
}
