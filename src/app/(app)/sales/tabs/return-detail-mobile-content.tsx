import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { getReturn } from "@/lib/data/returns";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { OrderDetailLink } from "@/components/order-detail-link";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { readOrderLinePricing } from "@/lib/orders/line-pricing-snapshot";
import { SHOW_WAREHOUSE } from "@/lib/inventory/warehouse-visibility";

export type ReturnDetail = NonNullable<Awaited<ReturnType<typeof getReturn>>>;

export function returnLinePricing(item: ReturnDetail["items"][number]) {
  if (item.orderItemId == null || item.sourceQuantity == null || item.sourceUnitPrice == null || item.sourceTotal == null) {
    const unitPrice = Number(item.unitPrice);
    return { unitPrice, netUnitPrice: unitPrice, lineDiscount: 0, discount: 0, lineDiscountMode: "vnd" as const, lineDiscountValue: 0 };
  }

  return readOrderLinePricing({
    quantity: item.sourceQuantity,
    unitPrice: item.sourceUnitPrice,
    total: item.sourceTotal,
    preDiscountUnitPrice: item.sourcePreDiscountUnitPrice,
    lineDiscountMode: item.sourceLineDiscountMode,
    lineDiscountValue: item.sourceLineDiscountValue,
  });
}

/**
 * `soldTotal` and `refundBreakdown` are missing from returns saved for offline
 * use by an older version.
 *
 * NativeReturnDetailView body: header card, info rows, items, note and total
 * refund. Shared by the pushed phone screen and the offline shell.
 */
export function ReturnDetailMobileContent({ ret }: { ret: ReturnDetail }) {
  const t = useTranslations();
  const m = useTranslations("mobile.returns");
  const cancelled = ret.status === "cancelled";
  const card = "rounded-[16px] bg-surface";
  const info = (label: string, value: ReactNode) => (
    <div className="flex items-baseline gap-3 py-2 text-[15px]">
      <span className="shrink-0 text-ios-label-secondary">{label}</span>
      <span className="min-w-0 flex-1 text-right [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
  const refundRow = (label: string, value: string) => (
    <div className="flex items-center justify-between text-[15px]">
      <span className="text-ios-label-secondary">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
  return (
    <div className="space-y-ios-section px-ios-inset pt-2">
      <div className={cn(card, "space-y-2.5 p-4")}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[22px] font-bold [overflow-wrap:anywhere]">{ret.code}</div>
            <div className="mt-1 text-ios-label-secondary">{ret.customerName ?? t("orders.walkIn")}</div>
          </div>
          <div className="shrink-0 text-[20px] font-bold tabular-nums text-ios-red">{formatCurrency(Number(ret.totalRefund))}</div>
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <span className={cn("font-semibold", cancelled ? "text-ios-red" : "text-ios-green")}>{t(`returns.status.${ret.status}` as never)}</span>
          <span className="text-ios-label-tertiary">·</span>
          <span className="text-ios-label-secondary">{formatDate(ret.createdAt)}</span>
        </div>
      </div>
      <div className={cn(card, "px-4 py-1.5")}>
        {info(m("status"), t(`returns.status.${ret.status}` as never))}
        {info(m("sourceInvoice"), ret.orderId && ret.orderCode ? <OrderDetailLink orderId={ret.orderId} className="text-ios-accent">{ret.orderCode}</OrderDetailLink> : "—")}
        {info(m("reason"), ret.reason ? t(`returns.reasons.${ret.reason}` as never) : "—")}
        {info(m("refundMethod"), t(`returns.refundMethods.${ret.refundMethod}`))}
        {info(m("createdBy"), ret.createdByName ?? "—")}
        {info(m("phone"), ret.customerPhone ?? "—")}
        {SHOW_WAREHOUSE && info(m("warehouse"), ret.warehouseName ?? "—")}
      </div>
      <div className={cn(card, "p-4")}>
        <h3 className="pb-2 text-[17px] font-semibold">{m("items")}</h3>
        {ret.items.length === 0 && <p className="py-2.5 text-ios-label-secondary">{m("noItems")}</p>}
        <div className="divide-y divide-border">
          {ret.items.map((item) => {
            const pricing = returnLinePricing(item);
            const discount = pricing.lineDiscount * Number(item.quantity);
            return (
              <div key={item.id} className="space-y-1.5 py-2.5">
                <div className="text-[15px] font-semibold">{productDisplayName({ name: item.productName, variantName: item.productVariantName, specs: item.productSpecs })}</div>
                <div className="flex items-baseline gap-2.5">
                  <span className={cn("text-[12px]", item.restock ? "text-ios-green" : "text-ios-red")}>{m(item.restock ? "restockYes" : "restockNo")}</span>
                  <span className="min-w-0 flex-1 text-right text-[12px] text-ios-label-secondary">
                    <span className="block">{formatNumber(Number(item.quantity))} {item.unitName} × {formatCurrency(pricing.unitPrice)}</span>
                    {discount > 0 && <span className="block text-[11px]">{m("discount")}: {pricing.lineDiscountMode === "pct" ? `${formatNumber(pricing.lineDiscountValue)}% · ` : ""}{formatCurrency(discount)}</span>}
                    <span className="block text-[11px]">{m("unitAfterDiscount")}: {formatCurrency(pricing.netUnitPrice)}</span>
                  </span>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums">{formatCurrency(item.soldTotal ?? Number(item.total))}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {ret.note && (
        <div className={cn(card, "space-y-1.5 p-4")}>
          <h3 className="text-[17px] font-semibold">{m("note")}</h3>
          <p className="text-ios-label-secondary">{ret.note}</p>
        </div>
      )}
      <div className={cn(card, "space-y-2 p-4")}>
        {ret.refundBreakdown && (
          <>
            {refundRow(t("pos.subtotal"), formatCurrency(ret.refundBreakdown.subtotal))}
            {ret.refundBreakdown.discount > 0 && refundRow(t("pos.discount"), `−${formatCurrency(ret.refundBreakdown.discount)}`)}
            {ret.refundBreakdown.tax > 0 && refundRow(t("pos.tax"), formatCurrency(ret.refundBreakdown.tax))}
          </>
        )}
        <div className="flex items-center justify-between">
          <span className="font-semibold">{m("totalRefund")}</span>
          <span className="text-[22px] font-bold tabular-nums text-ios-red">{formatCurrency(Number(ret.totalRefund))}</span>
        </div>
      </div>
    </div>
  );
}
