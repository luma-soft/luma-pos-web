"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Ban, Banknote, ChevronLeft, CloudOff, Pencil, Phone, SlidersHorizontal } from "lucide-react";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { getOutbox, type OutboxOrder } from "@/lib/offline/pos-store";
import {
  enqueuePayment,
  enqueueReceivable,
  getQueuedPayments,
  onQueuedPaymentsChange,
  queuedAmountForCustomer,
  queuedAmountForOrder,
  queuedPaymentTime,
  removeQueuedPayment,
  type QueuedPayment,
} from "@/lib/offline/payment-queue";
import { CustomerCollectDialog, type CustomerReceivableOverview } from "@/components/partners/customer-receivable-actions";
import { PaymentForm } from "@/app/(app)/orders/[id]/order-actions";
import { ListSearchInput } from "@/components/list-search-filter";
import { MobileListSection, MobileTopBar } from "@/components/mobile-ui";
import { MobileActionSheet, MobileDetailMenuButton } from "@/components/mobile-detail-nav";
import { OrderDetailActionGroup } from "@/components/order-detail-action-group";
import { OrderMobileRow, orderItemSummary, orderMobileStatusKey } from "@/app/(app)/sales/tabs/orders-table";
import { mobileDocumentDayGroups, mobileDocumentTimestamp } from "@/app/(app)/sales/tabs/mobile-document-day";
import { CustomerMobileRow } from "@/app/(app)/partners/tabs/customer-mobile";
import type { OfflineInsightsSnapshot, OfflineListsSnapshot } from "@/lib/offline/pos-boot-snapshot";
import type { OfflineOrderTab } from "@/lib/offline/offline-routes";
import { GroupTabs } from "@/components/group-tabs";
import { Routes } from "@/lib/routes";
import { OfflineDocumentOrdersList, OfflineReturnsList } from "./offline-insights-screens";
import type { OrderListRow } from "@/lib/data/orders";
import type { OfflineCustomerRow, OfflineOrderRow, OfflineReceivableOverview } from "./snapshot-actions";
import { normalizeSearch } from "@/lib/normalize";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { formatCurrency, formatNumber } from "@/lib/utils";

type Open = (screen: "order" | "customer" | "supplier" | "returnDoc", id: string) => void;

function matches(query: string, ...fields: Array<string | null | undefined>) {
  const needle = normalizeSearch(query.trim());
  if (!needle) return true;
  return fields.some((field) => field && normalizeSearch(field).includes(needle));
}

function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

function DetailRow({ label, value, tone, onClick }: { label: React.ReactNode; value: React.ReactNode; tone?: "danger" | "accent"; onClick?: () => void }) {
  const Row = onClick ? "button" : "div";
  return (
    <Row
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className="group flex min-h-[52px] w-full items-center pl-ios-inset text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
    >
      <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
        <span className="min-w-0 shrink-0 text-[17px] leading-[22px] text-ios-label">{label}</span>
        <span className={
          tone === "danger" ? "min-w-0 flex-1 text-right text-[17px] font-semibold leading-[22px] text-ios-red tabular-nums"
            : tone === "accent" ? "min-w-0 flex-1 text-right text-[17px] font-semibold leading-[22px] text-ios-accent tabular-nums"
              : "min-w-0 flex-1 text-right text-[17px] leading-[22px] text-ios-label-secondary tabular-nums"
        }>{value}</span>
      </div>
    </Row>
  );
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

/** Day-grouped native order rows, the same rows the online Orders tab renders. */
function OrderRows({ orders, onOpen }: { orders: OfflineOrderRow[]; onOpen: Open }) {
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
    <div>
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
            status: t(`mobile.invoices.status.${orderMobileStatusKey(order.status, order.paymentStatus)}`),
            itemSummary: orderItemSummary(order, t),
            select: t("mobile.invoices.select"),
          }}
        />
      ))}
    </div>
  );
}

type OutboxPayload = {
  customerId?: string | null;
  saleTime?: string | Date | null;
  shippingFee?: number;
  taxEnabled?: boolean;
  taxRate?: number;
  items?: Array<{ productId: string; quantity: number; unitPrice?: number }>;
  expectedPricing?: { lines?: Array<{ unitPrice: number }> };
  payment?: { amount?: number };
};

/** Estimated total of a queued sale (queueable sales have no discounts). */
function outboxTotal(payload: OutboxPayload) {
  const subtotal = (payload.items ?? []).reduce((sum, item, index) => {
    const price = payload.expectedPricing?.lines?.[index]?.unitPrice ?? item.unitPrice ?? 0;
    return sum + Math.round(item.quantity * price);
  }, 0);
  const tax = payload.taxEnabled === false ? 0 : Math.round(subtotal * (payload.taxRate ?? 0) / 100);
  return subtotal + tax + (payload.shippingFee ?? 0);
}

/** Sales made on this device while offline, not yet accepted by the server. */
function PendingOutboxSection({ scopeId, customers }: { scopeId: string; customers: OfflineCustomerRow[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const catalog = useProductCatalog();
  const [queue, setQueue] = useState<OutboxOrder[]>([]);
  useEffect(() => {
    let alive = true;
    void getOutbox(scopeId).then((rows) => { if (alive) setQueue(rows); });
    return () => { alive = false; };
  }, [scopeId]);
  const names = useMemo(() => new Map((catalog.snapshot?.products ?? catalog.products).map((product) => [product.id, productDisplayName(product)])), [catalog.snapshot?.products, catalog.products]);
  const customerNames = useMemo(() => new Map(customers.map((customer) => [customer.id, customer.name])), [customers]);
  if (queue.length === 0) return null;
  return (
    <div className="px-ios-inset pb-4">
      <MobileListSection title={t("offline.pendingTitle", { count: queue.length })}>
        {[...queue].reverse().map((item) => {
          const payload = (item.payload ?? {}) as OutboxPayload;
          const products = (payload.items ?? []).map((line) => names.get(line.productId)).filter(Boolean).join(", ");
          const customer = payload.customerId ? customerNames.get(payload.customerId) ?? t("offline.detail.customer") : t("orders.walkIn");
          const saleDate = payload.saleTime ? new Date(payload.saleTime) : null;
          const time = new Date(saleDate && Number.isFinite(saleDate.getTime()) ? saleDate : item.savedAt).toISOString();
          return (
            <div key={item.storageId} className="group flex min-h-[60px] items-center pl-ios-inset">
              <div className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-[22px] text-ios-label">{customer}</span>
                  <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-ios-label-secondary">
                    {mobileDocumentTimestamp(time, locale)}{products ? ` · ${products}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[17px] leading-[22px] text-ios-label tabular-nums">{formatCurrency(outboxTotal(payload))}</span>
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

/** Payments queued on this device for `scopeId`, kept current while it changes. */
function useQueuedPayments(scopeId: string) {
  const [queue, setQueue] = useState<QueuedPayment[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => { void getQueuedPayments(scopeId).then((rows) => { if (alive) setQueue(rows); }); };
    load();
    const stop = onQueuedPaymentsChange(load);
    return () => { alive = false; stop(); };
  }, [scopeId]);
  return queue;
}

/** Invoice payments collected on this device while offline, not yet recorded by the server. */
function PendingPaymentsSection({ scopeId, onOpen }: { scopeId: string; onOpen: Open }) {
  const t = useTranslations();
  const locale = useLocale();
  const queue = useQueuedPayments(scopeId);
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
function PendingPaymentRow({ item, locale, onOpen, showOrder = true, amount }: { item: QueuedPayment; locale: string; onOpen?: Open; showOrder?: boolean; amount?: number }) {
  const t = useTranslations();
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
              {item.errorKey && t.has(item.errorKey) ? t(item.errorKey as never) : t("offline.pendingFailed")}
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

const SALES_TABS = [
  { tab: "orders", labelKey: "mobile.invoices.tabSales" },
  { tab: "returns", labelKey: "nav.returns" },
  { tab: "quotes", labelKey: "nav.quotes" },
  { tab: "bookings", labelKey: "nav.bookings" },
];

/** The Orders tab: sales from the lists snapshot, other documents from insights. */
export function OfflineOrdersScreen({ lists, insights, tab, onOpen }: {
  lists: OfflineListsSnapshot;
  insights: OfflineInsightsSnapshot | null;
  tab: OfflineOrderTab | null;
  onOpen: Open;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const orders = useMemo(
    () => lists.orders.filter((order) => matches(query, order.code, order.customerName, order.projectName, order.productNames)),
    [lists.orders, query],
  );
  const savedAt = tab && tab !== "sale" && insights
    ? t("offline.savedAt", { time: formatSavedAt(insights.savedAt) })
    : t("offline.listsSavedAt", { time: formatSavedAt(lists.savedAt), days: lists.orderDays });
  const missing = <p className="px-ios-inset py-10 text-center text-sm text-ios-label-secondary">{t("offline.insightsMissing")}</p>;
  return (
    <div className="min-h-full bg-surface">
      <MobileTopBar title={t("nav.mobileOrders")} subtitle={savedAt} className="pt-3" />
      <div className="sticky top-11 z-10 border-b border-border bg-surface px-4">
        <GroupTabs base={Routes.Sales} items={SALES_TABS} edgeToEdge={false} nativeMobileStyle />
      </div>
      <div className="px-4 py-3">
        <ListSearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("orders.searchPlaceholder")} autoComplete="off" />
      </div>
      {tab === "returns" ? (insights?.returns ? <OfflineReturnsList rows={insights.returns} query={query} onOpen={onOpen} /> : missing)
        : tab === "quotes" ? (insights?.quotes ? <OfflineDocumentOrdersList kind="quotes" rows={insights.quotes} query={query} onOpen={onOpen} /> : missing)
          : tab === "bookings" ? (insights?.bookings ? <OfflineDocumentOrdersList kind="bookings" rows={insights.bookings} query={query} onOpen={onOpen} /> : missing)
            : (
              <>
                {!query.trim() && <PendingOutboxSection scopeId={lists.scopeId} customers={lists.customers} />}
                {!query.trim() && <PendingPaymentsSection scopeId={lists.scopeId} onOpen={onOpen} />}
                {orders.length > 0
                  ? <OrderRows orders={orders} onOpen={onOpen} />
                  : <p className="px-ios-inset py-10 text-center text-sm text-ios-label-secondary">{t("offline.noOrders")}</p>}
              </>
            )}
    </div>
  );
}

/**
 * The online detail's "…" menu, with the same actions in the same order
 * (order-detail-panel.tsx). Payment uses the online form and is queued on the
 * device; every other action needs the server, so its row is dimmed and
 * choosing it explains that a connection is needed.
 */
function OfflineOrderMenu({ order, due, scopeId, onNeedsConnection, onNotice }: {
  order: OfflineOrderRow;
  due: number;
  scopeId: string;
  onNeedsConnection: () => void;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isQuote = order.status === "quote";
  const isBooking = order.status === "confirmed";
  const cancelled = order.status === "cancelled" || order.status === "merged";
  const editable = order.status === "completed" || isQuote || isBooking;
  // The server takes payments only on completed (or returned) invoices.
  const payable = !isQuote && !cancelled && due > 0 && (order.status === "completed" || order.status === "returned");
  const queuePayment = async (input: Parameters<NonNullable<Parameters<typeof PaymentForm>[0]["submitPayment"]>>[0]) => {
    const saved = await enqueuePayment(scopeId, { orderId: order.id, orderCode: order.code, customerId: order.customerId ?? null, customerName: order.customerName ?? null, payload: input });
    if (!saved) return { ok: false as const, error: "offline.paymentNotSaved" };
    setOpen(false);
    onNotice(t("offline.paymentQueued"));
    return { ok: true as const };
  };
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
          {payable && <PaymentForm key={`${order.id}:${due}`} orderId={order.id} remaining={due} submitPayment={queuePayment} />}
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
  onOpen: Open;
  onNeedsConnection: () => void;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const allQueued = useQueuedPayments(lists.scopeId);
  // Invoice payments and debt receipts that pay part of this invoice.
  const queued = allQueued.filter((item) => queuedAmountForOrder([{ ...item, failed: false }], orderId) > 0);
  // Sales come from the lists snapshot; quotes and bookings from insights.
  const order: OfflineOrderRow | undefined = lists.orders.find((row) => row.id === orderId)
    ?? insights?.quotes?.find((row) => row.id === orderId)
    ?? insights?.bookings?.find((row) => row.id === orderId);
  const back = <BackButton label={t("nav.mobileOrders")} onBack={onBack} />;
  if (!order) {
    return (
      <>
        <MobileTopBar title={t("offline.detail.overview")} leading={back} className="pt-0" />
        <p className="px-ios-inset py-8 text-center text-sm text-ios-label-secondary">{t("offline.orderNotFound")}</p>
      </>
    );
  }
  const total = Number(order.total);
  const paid = Number(order.amountPaid);
  // Payments queued on this device count against the saved balance, so the
  // same debt cannot be collected twice before they sync.
  const queuedPaid = queuedAmountForOrder(allQueued, orderId);
  // Snapshots saved by older versions have no amountDue.
  const due = Math.max(0, (order.amountDue ?? total - paid) - queuedPaid);
  const method = order.paymentMethod ? t.has(`pos.payMethods.${order.paymentMethod}`) ? t(`pos.payMethods.${order.paymentMethod}`) : order.paymentMethod : null;
  const lines = lists.orderLines?.[order.id];
  const items = lines ? null : orderItemSummary(order as unknown as OrderListRow, t);
  return (
    <div className="pb-6">
      <MobileTopBar
        title={order.code}
        subtitle={lines ? t("offline.orderReadOnly") : t("offline.orderLinesOnline")}
        leading={back}
        trailing={<OfflineOrderMenu order={order} due={due} scopeId={lists.scopeId} onNeedsConnection={onNeedsConnection} onNotice={onNotice} />}
        className="pt-0"
      />
      <div className="space-y-4 px-ios-inset">
        <MobileListSection title={t("offline.detail.overview")}>
          {order.customerId ? (
            <DetailRow
              label={t("offline.detail.customer")}
              value={order.customerName ?? t("orders.walkIn")}
              tone="accent"
              onClick={() => onOpen("customer", order.customerId!)}
            />
          ) : (
            <DetailRow label={t("offline.detail.customer")} value={t("orders.walkIn")} />
          )}
          <DetailRow label={t("offline.detail.status")} value={t(`mobile.invoices.status.${orderMobileStatusKey(order.status, order.paymentStatus)}`)} />
          <DetailRow label={t("offline.detail.time")} value={mobileDocumentTimestamp(order.createdAt, locale)} />
          {order.projectName && <DetailRow label={t("offline.detail.project")} value={order.projectName} />}
        </MobileListSection>
        <MobileListSection>
          <DetailRow label={t("offline.detail.total")} value={formatCurrency(total)} />
          {/* Quotes take no payments. */}
          {order.documentType !== "quote" && (
            <>
              <DetailRow label={t("offline.detail.paid")} value={formatCurrency(paid)} />
              {queuedPaid > 0 && <DetailRow label={t("offline.detail.paidPendingSync")} value={formatCurrency(queuedPaid)} />}
              {due > 0 && <DetailRow label={t("offline.detail.due")} value={formatCurrency(due)} tone="danger" />}
              {method && <DetailRow label={t("offline.detail.paymentMethod")} value={method} />}
            </>
          )}
        </MobileListSection>
        {queued.length > 0 && (
          <MobileListSection title={t("offline.pendingPaymentsTitle", { count: queued.length })}>
            {queued.map((item) => <PendingPaymentRow key={item.storageId} item={item} locale={locale} showOrder={false} amount={queuedAmountForOrder([{ ...item, failed: false }], orderId)} />)}
          </MobileListSection>
        )}
        {lines && lines.length > 0 && (
          <MobileListSection title={t("offline.detail.items")}>
            {lines.map((line, index) => (
              <div key={index} className="group flex min-h-[52px] items-center pl-ios-inset">
                <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-[22px] text-ios-label">{line.productName}</span>
                    <span className="mt-0.5 block text-[13px] leading-[18px] text-ios-label-secondary tabular-nums">
                      {formatNumber(line.quantity)} {line.unitName} × {formatCurrency(line.unitPrice)}
                      {Number(line.discount) > 0 && ` · ${t("offline.detail.lineDiscount", { amount: formatCurrency(line.discount) })}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[17px] leading-[22px] text-ios-label tabular-nums">{formatCurrency(line.total)}</span>
                </div>
              </div>
            ))}
          </MobileListSection>
        )}
        {items && (
          <MobileListSection title={t("offline.detail.items")}>
            <p className="px-ios-inset py-3 text-[15px] leading-[22px] text-ios-label">{items}</p>
          </MobileListSection>
        )}
      </div>
    </div>
  );
}

function asMobileCustomer(customer: OfflineCustomerRow) {
  return { ...customer, type: customer.type as Parameters<typeof CustomerMobileRow>[0]["customer"]["type"] };
}

export function OfflineCustomersScreen({ lists, owingOnly = false, onOpen }: { lists: OfflineListsSnapshot; owingOnly?: boolean; onOpen: Open }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const customers = useMemo(
    () => lists.customers.filter((customer) => (!owingOnly || Number(customer.currentDebt) > 0)
      && matches(query, customer.name, customer.phone, customer.code)),
    [lists.customers, owingOnly, query],
  );
  return (
    <div className="min-h-full bg-surface">
      <MobileTopBar
        title={t("mobile.customers.title")}
        subtitle={owingOnly
          ? `${t("offline.owingOnly")} · ${t("offline.customersSavedAt", { time: formatSavedAt(lists.savedAt) })}`
          : t("offline.customersSavedAt", { time: formatSavedAt(lists.savedAt) })}
        className="pt-3"
      />
      <div className="px-4 pb-3">
        <ListSearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("mobile.customers.searchPrompt")} autoComplete="off" />
      </div>
      {customers.length > 0 ? (
        <div className="divide-y divide-border">
          {customers.map((customer) => (
            <CustomerMobileRow key={customer.id} customer={asMobileCustomer(customer)} onOpen={() => onOpen("customer", customer.id)} />
          ))}
        </div>
      ) : (
        <p className="px-ios-inset py-10 text-center text-sm text-ios-label-secondary">{t("mobile.customers.noMatches")}</p>
      )}
    </div>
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

/** The saved overview less what this device has queued but not yet synced. */
function pendingAdjustedOverview(overview: OfflineReceivableOverview, queued: QueuedPayment[], customerId: string): CustomerReceivableOverview {
  return {
    currentDebt: overview.currentDebt - queuedAmountForCustomer(queued, customerId),
    bankAccounts: overview.bankAccounts,
    invoices: overview.invoices
      .map((invoice) => ({ ...invoice, remaining: invoice.remaining - queuedAmountForOrder(queued, invoice.id) }))
      .filter((invoice) => invoice.remaining > 0.009),
  };
}

export function OfflineCustomerDetail({ lists, customerId, onBack, onOpen, onNeedsConnection, onNotice }: {
  lists: OfflineListsSnapshot;
  customerId: string;
  onBack: () => void;
  onOpen: Open;
  onNeedsConnection: () => void;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const queuedAll = useQueuedPayments(lists.scopeId);
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState("");
  const customer = lists.customers.find((row) => row.id === customerId);
  const orders = useMemo(() => lists.orders.filter((order) => order.customerId === customerId), [lists.orders, customerId]);
  const back = <BackButton label={t("mobile.customers.title")} onBack={onBack} />;
  if (!customer) {
    return (
      <>
        <MobileTopBar title={t("offline.detail.overview")} leading={back} className="pt-0" />
        <p className="px-ios-inset py-8 text-center text-sm text-ios-label-secondary">{t("offline.customerNotFound")}</p>
      </>
    );
  }
  const queuedForCustomer = queuedAmountForCustomer(queuedAll, customer.id);
  const queued = queuedAll.filter((item) => item.customerId === customer.id);
  const debt = Number(customer.currentDebt) - queuedForCustomer;
  const saved = lists.receivables?.[customer.id];
  // A receipt may exceed the debt (prepayment), so collecting needs only the saved invoices.
  const overview = saved && saved.debt === customer.currentDebt ? pendingAdjustedOverview(saved, queuedAll, customer.id) : null;
  const queueReceipt = async (input: Parameters<NonNullable<Parameters<typeof CustomerCollectDialog>[0]["submitCollect"]>>[0]) => {
    const ok = await enqueueReceivable(lists.scopeId, { customerId: customer.id, customerName: customer.name, payload: input });
    if (!ok) return { ok: false as const, error: "offline.paymentNotSaved" };
    onNotice(t("offline.paymentQueued"));
    return { ok: true as const };
  };
  return (
    <div className="pb-6">
      <MobileTopBar
        title={customer.name}
        subtitle={[customer.code, t(`mobile.customers.tier.${customer.type}`)].filter(Boolean).join(" · ")}
        leading={back}
        trailing={<OfflineCustomerMenu canCollect={Boolean(overview)} onCollect={() => { setCollectError(""); setCollecting(true); }} onNeedsConnection={onNeedsConnection} />}
        className="pt-0"
      />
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
      <div className="space-y-4">
        <div className="space-y-4 px-ios-inset">
          <MobileListSection title={t("mobile.customers.contact")}>
            {customer.phone ? (
              <a href={`tel:${customer.phone.replace(/\s+/g, "")}`} className="block">
                <DetailRow label={<span className="inline-flex items-center gap-2"><Phone className="size-4 text-ios-accent" aria-hidden="true" />{t("mobile.customers.phone")}</span>} value={customer.phone} tone="accent" />
              </a>
            ) : null}
            {customer.address && <DetailRow label={t("mobile.customers.address")} value={customer.address} />}
            {!customer.phone && !customer.address && <p className="px-ios-inset py-3 text-[15px] text-ios-label-secondary">{t("mobile.customers.noContact")}</p>}
          </MobileListSection>
          <MobileListSection>
            <DetailRow label={t("mobile.customers.currentDebt")} value={formatCurrency(debt)} tone={debt > 0 ? "danger" : undefined} />
            {queuedForCustomer > 0 && <DetailRow label={t("offline.detail.paidPendingSync")} value={formatCurrency(queuedForCustomer)} />}
            <DetailRow label={t("offline.detail.totalSpent")} value={formatCurrency(Number(customer.totalSpent))} />
            <DetailRow label={t("offline.detail.orderCount")} value={customer.orderCount} />
            {customer.lastTransactionAt && <DetailRow label={t("offline.detail.lastTransaction")} value={mobileDocumentTimestamp(customer.lastTransactionAt, locale)} />}
          </MobileListSection>
          {queued.length > 0 && (
            <MobileListSection title={t("offline.pendingPaymentsTitle", { count: queued.length })}>
              {queued.map((item) => <PendingPaymentRow key={item.storageId} item={item} locale={locale} onOpen={item.kind === "order" ? onOpen : undefined} />)}
            </MobileListSection>
          )}
        </div>
        {orders.length > 0 && (
          <section className="bg-surface">
            <h2 className="px-ios-inset pt-3 text-[15px] font-semibold text-ios-label-secondary">{t("offline.customerOrders")}</h2>
            <OrderRows orders={orders} onOpen={onOpen} />
          </section>
        )}
      </div>
    </div>
  );
}
