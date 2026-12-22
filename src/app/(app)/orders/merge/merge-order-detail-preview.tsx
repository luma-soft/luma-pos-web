import { getTranslations } from "next-intl/server";
import { Printer } from "lucide-react";
import type { OrderDetail } from "@/lib/data/orders";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { readOrderLinePricing } from "@/lib/orders/line-pricing-snapshot";
import { mergeEquivalentOrderItems } from "@/lib/orders/merge-order-items";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { PrintTemplateMenu } from "@/components/print/print-template-menu";
import type { getPrintTemplatesForDoc } from "@/lib/print/template";
import Link from "next/link";
import type { OrderReturnAdjustments } from "@/lib/orders/merge-draft-returns";
import { draftMergeMoney, keptOrderLine } from "@/lib/orders/merge-draft-returns-shared";
import { MergeConfirm } from "./merge-confirm";

type PrintTemplates = Awaited<ReturnType<typeof getPrintTemplatesForDoc>>;

export async function MergeOrderDetailPreview({
  selectedOrders,
  eligibleOrders,
  ids,
  printHref,
  printTemplates,
  canMerge,
  sameCustomer,
  hasReturns,
  canDraftWithReturns,
  draftReturns,
  toggleReturnsHref,
  hasEInvoice,
  priceIncludesTax,
  protectedItemIds,
}: {
  selectedOrders: OrderDetail[];
  eligibleOrders: OrderDetail[];
  ids: string[];
  printHref: string;
  printTemplates: PrintTemplates;
  canMerge: boolean;
  sameCustomer: boolean;
  hasReturns: boolean;
  canDraftWithReturns: boolean;
  draftReturns: OrderReturnAdjustments | null;
  toggleReturnsHref: string;
  hasEInvoice: boolean;
  priceIncludesTax: boolean;
  protectedItemIds: ReadonlySet<string>;
}) {
  const t = await getTranslations();
  const sourceOrders = eligibleOrders;
  const firstOrder = sourceOrders[0] ?? selectedOrders[0];
  const allSourceLines = sourceOrders.flatMap((order) => [...order.items]
    .sort((left, right) => Number(left.lineOrder) - Number(right.lineOrder) || left.id.localeCompare(right.id)));
  // Draft with returns: lines as the customer kept them.
  const sourceLines = draftReturns
    ? allSourceLines.flatMap((item) => keptOrderLine(item, draftReturns.lines[item.id]) ?? [])
    : allSourceLines;
  const returnedLinesTotal = draftReturns
    ? allSourceLines.reduce((sum, item) => sum + (draftReturns.lines[item.id]?.total ?? 0), 0)
    : 0;
  const draftMoney = draftReturns ? draftMergeMoney(sourceOrders, draftReturns, returnedLinesTotal) : null;
  const total = draftMoney?.total ?? sourceOrders.reduce((sum, order) => sum + Number(order.total), 0);
  const paid = draftMoney?.paid ?? sourceOrders.reduce((sum, order) => sum + Number(order.amountPaid), 0);
  const subtotal = sourceOrders.reduce((sum, order) => sum + Number(order.subtotal), 0) - returnedLinesTotal;
  const discount = sourceOrders.reduce((sum, order) => sum + Number(order.discount), 0) - (draftMoney?.returnedDiscount ?? 0);
  const tax = sourceOrders.reduce((sum, order) => sum + Number(order.tax), 0) - (draftMoney?.returnedTax ?? 0);
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const taxableBase = Math.max(0, discountedSubtotal - (priceIncludesTax ? tax : 0));
  const effectiveTaxRate = taxableBase > 0
    ? Math.round((tax / taxableBase) * 10_000) / 100
    : null;
  const taxLabel = effectiveTaxRate === null
    ? t("pos.tax")
    : `${t("pos.tax")} (${formatNumber(effectiveTaxRate)}%)`;
  const shippingFee = sourceOrders.reduce((sum, order) => sum + Number(order.shippingFee), 0);
  const remaining = draftMoney?.remaining ?? Math.max(0, total - paid);
  const unlinkedReturns = draftMoney?.otherReturned ?? 0;
  const canPrint = canMerge || Boolean(draftReturns);
  // Same order as the merge action: selected invoice order, then line order.
  // A draft never writes, so lines a return points at may be combined too.
  const items = mergeEquivalentOrderItems(sourceLines, draftReturns ? new Set<string>() : protectedItemIds)
    .map(({ item, sourceItemIds }) => ({ ...item, combinedCount: sourceItemIds.length }));
  const payments = sourceOrders.flatMap((order) => order.payments.map((payment) => ({
    ...payment,
    sourceCode: order.code,
  }))).sort((left, right) => (right.createdAt?.getTime() ?? 0) - (left.createdAt?.getTime() ?? 0));

  if (!firstOrder) return null;

  return (
    <div className="space-y-4 p-4 sm:p-6 max-lg:bg-canvas">
      <div className="rounded-xl border border-primary-200 bg-primary-50/70 p-4 dark:border-primary-900 dark:bg-primary-950/20 max-lg:rounded-[16px] max-lg:border-0 max-lg:bg-ios-accent/[0.08]">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between max-lg:flex-row max-lg:items-start max-lg:gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 max-lg:text-[17px] max-lg:font-semibold">{t("merge.previewTitle")}</h3>
            <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300 max-lg:text-[13px] max-lg:leading-[18px] max-lg:text-ios-label-secondary">{t("merge.previewNotice")}</p>
          </div>
          <span className="mt-2 inline-flex w-fit shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-200 sm:mt-0 max-lg:mt-0 max-lg:bg-ios-accent/10 max-lg:px-2.5 max-lg:py-1.5 max-lg:text-ios-accent max-lg:ring-0 dark:bg-surface dark:text-primary-300 dark:ring-primary-900">
            {t("merge.previewCode")}
          </span>
        </div>
      </div>

      {canPrint && (
        <div className="fixed right-2 top-[calc(env(safe-area-inset-top)+0.375rem)] z-20 lg:hidden">
          <PrintTemplateMenu baseHref={printHref} templates={printTemplates} label={t("merge.printSample")} iconOnly className="grid size-11 place-items-center text-ios-accent" />
        </div>
      )}

      {(selectedOrders.length === 0) ? (
        <div className="rounded-card border border-dashed border-border bg-surface p-10 text-center text-slate-400">
          <p>{t("merge.noneSelected")}</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4 max-lg:contents max-lg:space-y-0">
              <section className="max-lg:order-1 overflow-hidden rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0">
                <div className="flex items-center justify-between gap-3 border-b border-border-soft px-4 py-3 max-lg:border-b-0 max-lg:pb-1 max-lg:pt-4">
                  <h4 className="font-semibold">{t("merge.sources")}</h4>
                  <span className="text-sm text-slate-500">{selectedOrders.length}</span>
                </div>
                <div className="divide-y divide-border-soft">
                  {selectedOrders.map((order) => {
                    const invalid = order.status !== "completed" || !order.customerId;
                    return (
                      <div key={order.id} className={cn(
                        "flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 max-lg:flex-row max-lg:items-start max-lg:gap-3",
                        invalid && "bg-red-50 dark:bg-red-950/30",
                      )}>
                        <div className="min-w-0 flex-1">
                          <p className="break-all font-semibold">{order.code}</p>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-500">
                            <span>{formatDate(order.createdAt)}</span>
                            <span>{order.customerName ?? t("orders.walkIn")}</span>
                          </div>
                          {invalid && (
                            <p className="mt-1 text-xs font-medium text-er">
                              {!order.customerId ? t("merge.errNoCustomer") : t("merge.errStatus")}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-left font-semibold tabular-nums sm:text-right">
                          {formatCurrency(Number(order.total))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="max-lg:order-2 overflow-hidden rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0">
                <div className="flex items-center justify-between gap-3 border-b border-border-soft px-4 py-3 max-lg:border-b-0 max-lg:pb-1 max-lg:pt-4">
                  <h4 className="font-semibold">{t("merge.products")}</h4>
                  <span className="text-sm text-slate-500">
                    {sourceLines.length > items.length
                      ? t("merge.productsSummary", { lines: sourceLines.length, products: items.length })
                      : items.length}
                  </span>
                </div>
                {items.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">{t("merge.noProducts")}</p>
                ) : (
                  <>
                    <div className="divide-y divide-border-soft lg:hidden">
                      {items.map((item) => {
                        const pricing = readOrderLinePricing(item);
                        return (
                          <div key={item.id} className="p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 font-medium">
                                {productDisplayName({
                                  name: item.productName,
                                  variantName: item.productVariantName,
                                  specs: item.productSpecs,
                                })}
                                {item.priceBookName && <div className="mt-1 text-xs font-normal text-slate-500">{item.priceBookName}</div>}
                                {item.combinedCount > 1 && <CombinedBadge label={t("merge.combinedLines", { count: item.combinedCount })} />}
                              </div>
                              <div className="shrink-0 font-semibold tabular-nums">{formatCurrency(Number(item.total))}</div>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span>{formatNumber(Number(item.quantity))} {item.unitName}</span>
                              <span>× {formatCurrency(pricing.unitPrice)}</span>
                              {pricing.discount > 0 && <span>{t("orders.cols.discount")}: {formatCurrency(pricing.lineDiscount)}</span>}
                              <span>{t("orders.cols.unitPriceAfterDiscount")}: {formatCurrency(pricing.netUnitPrice)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden overflow-x-auto lg:block">
                      <table className="w-full min-w-[760px] text-sm">
                        <thead>
                          <tr className="bg-canvas text-left text-xs font-semibold text-slate-500">
                            <th className="px-3 py-3">{t("orders.cols.product")}</th>
                            <th className="px-3 py-3">{t("orders.cols.unit")}</th>
                            <th className="px-3 py-3 text-right">{t("orders.cols.qty")}</th>
                            <th className="px-3 py-3 text-right">{t("orders.cols.unitPrice")}</th>
                            <th className="px-3 py-3 text-right">{t("orders.cols.discount")}</th>
                            <th className="px-3 py-3 text-right">{t("orders.cols.unitPriceAfterDiscount")}</th>
                            <th className="px-3 py-3 text-right">{t("orders.cols.lineTotal")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-soft">
                          {items.map((item) => {
                            const pricing = readOrderLinePricing(item);
                            return (
                              <tr key={item.id}>
                                <td className="px-3 py-3 font-medium">
                                  {productDisplayName({
                                    name: item.productName,
                                    variantName: item.productVariantName,
                                    specs: item.productSpecs,
                                  })}
                                  {item.priceBookName && <div className="mt-1 text-xs font-normal text-slate-500">{item.priceBookName}</div>}
                                  {item.combinedCount > 1 && <CombinedBadge label={t("merge.combinedLines", { count: item.combinedCount })} />}
                                </td>
                                <td className="px-3 py-3 text-slate-500">{item.unitName}</td>
                                <td className="px-3 py-3 text-right tabular-nums">{formatNumber(Number(item.quantity))}</td>
                                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(pricing.unitPrice)}</td>
                                <td className="px-3 py-3 text-right tabular-nums text-slate-500">
                                  {pricing.discount > 0 ? formatCurrency(pricing.lineDiscount) : "—"}
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(pricing.netUnitPrice)}</td>
                                <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(Number(item.total))}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>

              <section className="max-lg:order-5 overflow-hidden rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0">
                <div className="border-b border-border-soft px-4 py-3 font-semibold max-lg:border-b-0 max-lg:pb-1 max-lg:pt-4">{t("orders.detail.payments")}</div>
                {payments.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">{t("orders.detail.noPayments")}</p>
                ) : (
                  <div className="divide-y divide-border-soft">
                    {payments.map((payment) => (
                      <div key={payment.id} className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{t(("pos.payMethods." + payment.method) as never)}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatDate(payment.createdAt)} · {payment.sourceCode}
                          </p>
                          {(payment.reference || payment.note) && (
                            <p className="mt-1 break-words text-xs text-slate-500">
                              {[payment.reference, payment.note].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 font-semibold tabular-nums text-ok">+ {formatCurrency(Number(payment.amount))}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="max-lg:order-6 rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0 p-4">
                <h4 className="mb-2 font-semibold">{t("orders.detail.info")}</h4>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t("merge.sourceNote", { codes: selectedOrders.map((order) => order.code).join(", ") })}
                </p>
              </section>
            </div>

            <aside className="space-y-4 max-lg:contents max-lg:space-y-0">
              <section className="max-lg:order-3 space-y-2 rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0 p-4 text-sm">
                <h4 className="font-semibold">{t("orders.detail.customer")}</h4>
                <PreviewInfoRow label={t("orders.cols.customer")} value={firstOrder.customerName ?? t("orders.walkIn")} />
                <PreviewInfoRow label={t("customers.cols.phone")} value={firstOrder.customerPhone ?? "—"} />
                <PreviewInfoRow
                  label={t("customers.cols.debt")}
                  value={formatCurrency(Number(firstOrder.customerDebt ?? 0))}
                  valueClassName={Number(firstOrder.customerDebt ?? 0) > 0 ? "text-er" : "text-slate-500"}
                />
              </section>

              <section className="max-lg:order-4 space-y-2 rounded-card border border-border bg-surface max-lg:rounded-[16px] max-lg:border-0 p-4 text-sm">
                <h4 className="font-semibold">{t("merge.paymentSummary")}</h4>
                <PreviewInfoRow label={t("pos.subtotal")} value={formatCurrency(subtotal)} />
                <PreviewInfoRow label={t("pos.discount")} value={formatCurrency(discount)} />
                <PreviewInfoRow label={taxLabel} value={formatCurrency(tax)} />
                <PreviewInfoRow label={t("pos.shipping")} value={formatCurrency(shippingFee)} />
                {unlinkedReturns > 0 && <PreviewInfoRow label={t("merge.returnedGoods")} value={`-${formatCurrency(unlinkedReturns)}`} />}
                <PreviewInfoRow label={t("pos.total")} value={formatCurrency(total)} strong valueClassName="text-primary-600" />
                <PreviewInfoRow label={t("orders.detail.paid")} value={formatCurrency(paid)} strong valueClassName={paid > 0 ? "text-ok" : undefined} />
                <PreviewInfoRow label={t("orders.detail.remaining")} value={formatCurrency(remaining)} strong valueClassName={remaining > 0 ? "text-er" : "text-ok"} />
              </section>
            </aside>
          </div>

          {draftReturns && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <p>{t("merge.draftWithReturnsOn")}</p>
              <Link href={toggleReturnsHref} replace scroll={false} className="shrink-0 font-semibold underline underline-offset-2">{t("merge.draftWithoutReturns")}</Link>
            </div>
          )}
          {(!sameCustomer && selectedOrders.length > 1 || (hasReturns && !draftReturns) || hasEInvoice || eligibleOrders.length !== selectedOrders.length) && (
            <div className="space-y-1 rounded-lg border border-er/20 bg-er-soft p-3 text-sm text-er">
              {!sameCustomer && selectedOrders.length > 1 && <p>{t("merge.errors.sameCustomer")}</p>}
              {hasReturns && !draftReturns && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{t("merge.errors.hasReturns")}</span>
                  {canDraftWithReturns && (
                    <Link href={toggleReturnsHref} replace scroll={false} className="font-semibold text-primary-700 underline underline-offset-2 dark:text-primary-300">{t("merge.draftWithReturns")}</Link>
                  )}
                </p>
              )}
              {hasEInvoice && <p>{t("merge.errors.hasEInvoice")}</p>}
              {eligibleOrders.length !== selectedOrders.length && <p>{t("merge.errStatus")}</p>}
            </div>
          )}

          <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col gap-3 border-t border-border-soft bg-surface/95 max-lg:bg-canvas/90 max-lg:shadow-none max-lg:py-2.5 px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:-mx-6 sm:-mb-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
            <p className="hidden min-w-0 flex-1 text-xs leading-5 text-slate-500 sm:block">{t("merge.hint")}</p>
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
              {/* Phones print from the header (iOS toolbar printer). */}
              <div className="contents max-lg:hidden">
              {canPrint ? (
                <PrintTemplateMenu
                  baseHref={printHref}
                  templates={printTemplates}
                  label={t("merge.printSample")}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-surface-2 sm:w-auto dark:text-slate-200"
                />
              ) : (
                <button type="button" disabled className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-slate-400 disabled:cursor-not-allowed sm:w-auto">
                  <Printer className="h-4 w-4" />
                  {t("merge.printSample")}
                </button>
              )}
              </div>
              <MergeConfirm ids={ids} disabled={!canMerge} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function CombinedBadge({ label }: { label: string }) {
  return (
    <div className="mt-1">
      <span className="inline-flex rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-950/40 dark:text-primary-300">
        {label}
      </span>
    </div>
  );
}

function PreviewInfoRow({
  label,
  value,
  strong = false,
  valueClassName,
}: {
  label: string;
  value: string;
  strong?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className={cn("text-right tabular-nums", strong && "font-semibold", valueClassName)}>{value}</span>
    </div>
  );
}
