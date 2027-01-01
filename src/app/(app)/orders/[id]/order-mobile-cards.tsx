"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Package } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { readOrderLinePricing } from "@/lib/orders/line-pricing-snapshot";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

/**
 * Cards of the phone order detail (NativeInvoiceDetailView), shared by the
 * online detail and the copy the offline shell keeps on the device.
 */
const CARD = "rounded-[22px] bg-surface p-ios-inset";
const STATUS_LABELS = ["completed", "cancelled", "returned", "draft", "quote", "confirmed", "delivering", "merged"];

export function OrderMobileSummaryCard({ code, customer, time, status, paymentStatus, awaitingTransfer = false, total, children }: {
  code: string;
  customer: ReactNode;
  time: ReactNode;
  status: string;
  /** Omit for documents that take no payment (quotes, cancelled orders). */
  paymentStatus?: string;
  /** Sold offline by transfer; nobody has confirmed the money yet. */
  awaitingTransfer?: boolean;
  total: number;
  children?: ReactNode;
}) {
  const t = useTranslations();
  return (
    <section className={CARD}>
      <FitText className="block truncate text-[22px] font-bold leading-7" minScale={0.7}>{code}</FitText>
      <div className="mt-1.5 text-[17px]">{customer}</div>
      <div className="mt-1.5 flex items-center gap-1 text-[13px] text-ios-label-secondary">{time}</div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {/* iOS status capsules: full labels, 15pt semibold, tinted. The total moves to its own line when they leave it no room. */}
        <span className={cn("inline-flex h-[25px] shrink-0 items-center rounded-full px-2.5 text-[12px] font-semibold", status === "completed" ? "bg-ios-green/12 text-ios-green" : status === "cancelled" ? "bg-ios-red/12 text-ios-red" : status === "returned" ? "bg-ios-orange/12 text-ios-orange" : "bg-ios-accent/12 text-ios-accent")}>
          {t(`mobile.orderDetail.status.${STATUS_LABELS.includes(status) ? status : "draft"}` as never)}
        </span>
        {paymentStatus !== undefined && (
          <span className={cn("inline-flex h-[25px] shrink-0 items-center rounded-full px-2.5 text-[12px] font-semibold", paymentStatus === "paid" && !awaitingTransfer ? "bg-ios-green/12 text-ios-green" : "bg-ios-orange/12 text-ios-orange")}>
            {awaitingTransfer ? t("pos.transfer.awaiting") : t(`mobile.orderDetail.payment.${paymentStatus === "paid" ? "paid" : paymentStatus === "partial" || paymentStatus === "deposit" ? "partial" : "unpaid"}`)}
          </span>
        )}
        <FitText className="block min-w-0 grow basis-[100px] truncate text-right text-[20px] font-bold tabular-nums text-ios-accent" minScale={0.7}>{formatCurrency(total)}</FitText>
      </div>
      {children}
    </section>
  );
}

export function OrderMobileItemsCard({ count, children }: { count: number; children: ReactNode }) {
  const t = useTranslations();
  return (
    <section className={CARD}>
      <h2 className="text-[17px] font-bold">{t("mobile.orderDetail.products", { count })}</h2>
      <div className="mt-2 divide-y divide-border">{children}</div>
    </section>
  );
}

function ItemImage({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="size-16 shrink-0 rounded-[14px] border border-border bg-white object-cover" />
    );
  }
  return (
    <span className="grid size-16 shrink-0 place-items-center rounded-[14px] border border-border bg-black/[0.05] text-ios-label-tertiary dark:bg-white/10" aria-hidden="true">
      <Package className="size-7" strokeWidth={1.6} />
    </span>
  );
}

export type OrderMobileItem = Parameters<typeof readOrderLinePricing>[0] & {
  unitName: string;
  priceBookName?: string | null;
  note?: string | null;
};

export function OrderMobileItemRow({ item, name, image, returnedQty = 0 }: { item: OrderMobileItem; name: ReactNode; image: string | null; returnedQty?: number }) {
  const t = useTranslations();
  const pricing = readOrderLinePricing(item);
  return (
    <div className="flex items-start gap-3 py-3">
      <ItemImage src={image} />
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-5 [&_a]:!min-h-0 [&_a]:!text-ios-label">{name}</div>
        <div className="mt-1 text-[13px] text-ios-label-secondary">{formatNumber(Number(item.quantity))} {item.unitName} · {formatCurrency(pricing.unitPrice)}</div>
        {pricing.discount > 0 && (
          <div className="mt-1 text-[11px] text-ios-label-secondary">{t("mobile.orderDetail.discount", { amount: `${pricing.lineDiscountMode === "pct" ? `${formatNumber(pricing.lineDiscountValue)}% · ` : ""}${formatCurrency(pricing.lineDiscount)}` })}</div>
        )}
        <div className="mt-1 text-[11px] text-ios-label-secondary">{t("mobile.orderDetail.netUnitPrice", { amount: formatCurrency(pricing.netUnitPrice) })}</div>
        {item.priceBookName && <div className="mt-1 text-[13px] text-ios-label-secondary">{item.priceBookName}</div>}
        {item.note && <div className="mt-1 whitespace-pre-wrap break-words text-[13px] text-ios-label-secondary">{t("orders.lineNote", { note: item.note })}</div>}
        {returnedQty > 0 && (
          <div className="mt-1 text-[13px] text-ios-orange">{t("returns.returnedQty", { qty: formatNumber(returnedQty), unit: item.unitName })}</div>
        )}
      </div>
      <FitText className="block max-w-[45%] shrink-0 truncate text-right text-[15px] tabular-nums" minScale={0.75}>{formatCurrency(Number(item.total))}</FitText>
    </div>
  );
}

export function OrderMobilePaymentCard({ paid, method, children }: { paid: number; method: string | null; children?: ReactNode }) {
  const t = useTranslations();
  return (
    <section className={cn("space-y-2.5 text-[15px]", CARD)}>
      <h2 className="text-[17px] font-bold">{t("mobile.orderDetail.paymentInfo")}</h2>
      <OrderMobileInfoRow label={t("orders.detail.paid")} value={formatCurrency(paid)} />
      <OrderMobileInfoRow label={t("mobile.orderDetail.paymentMethod")} value={method ? t(`pos.payMethods.${method}` as never) : t("mobile.orderDetail.notSpecified")} />
      {children}
    </section>
  );
}

export type OrderMobileAmounts = {
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  shippingFee: number | string;
  /** Percent on the taxable amount; null when nothing is taxable. */
  taxRate: number | null;
};

/** `amounts` is missing on copies saved before they were kept; the total still shows. */
export function OrderMobileTotalsCard({ amounts, total, children }: { amounts?: OrderMobileAmounts; total: number; children?: ReactNode }) {
  const t = useTranslations();
  return (
    <section className={cn("space-y-2.5 text-[15px]", CARD)}>
      <h2 className="text-[17px] font-bold">{t("mobile.orderDetail.totals")}</h2>
      {amounts && (
        <>
          <OrderMobileInfoRow label={t("pos.subtotal")} value={formatCurrency(Number(amounts.subtotal))} />
          <OrderMobileInfoRow label={t("pos.discount")} value={formatCurrency(Number(amounts.discount))} />
          <OrderMobileInfoRow label={amounts.taxRate === null ? t("pos.tax") : t("mobile.orderDetail.taxRate", { rate: formatNumber(amounts.taxRate) })} value={formatCurrency(Number(amounts.tax))} />
          <OrderMobileInfoRow label={t("mobile.orderDetail.shipping")} value={formatCurrency(Number(amounts.shippingFee))} />
        </>
      )}
      <div className={cn(amounts && "border-t border-border pt-2.5")}>
        <OrderMobileInfoRow label={t("pos.total")} value={formatCurrency(total)} valueClassName="font-semibold text-ios-accent" />
      </div>
      {children}
    </section>
  );
}

export function OrderMobileInfoRow({ label, value, valueClassName }: { label: string; value: string; valueClassName?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="shrink-0 text-ios-label-secondary">{label}</span>
      <FitText className={cn("block min-w-0 truncate text-right tabular-nums", valueClassName)} minScale={0.75}>{value}</FitText>
    </div>
  );
}
