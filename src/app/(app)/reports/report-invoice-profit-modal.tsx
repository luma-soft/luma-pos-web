"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { RowPreviewModal } from "@/components/data-table";
import { MobilePushedScreen } from "@/components/mobile-pushed-screen";
import { OrderDetailLink } from "@/components/order-detail-link";
import { ProductRecordLink } from "@/components/product-record-link";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import type { ReportInvoiceLines, ReportInvoiceRow } from "@/lib/data/reports";
import { loadReportInvoiceLines, type ReportReturnPeriod } from "./report-invoice-actions";

type LoadState = { status: "loading" } | { status: "failed" } | { status: "ready"; data: ReportInvoiceLines };

/** Profit of one order, product by product: a pushed screen on phones, like the iOS app. Mount it with the order's id as key. */
export function ReportInvoiceProfitModal({ row, returnPeriod, onClose }: {
  row: ReportInvoiceRow;
  returnPeriod?: ReportReturnPeriod;
  onClose: () => void;
}) {
  const t = useTranslations("reports.d.invoiceProfit");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const phone = usePhoneLayout();

  useEffect(() => {
    let active = true;
    loadReportInvoiceLines(row.id, returnPeriod)
      .catch(() => null)
      .then((data) => {
        if (active) setState(data ? { status: "ready", data } : { status: "failed" });
      });
    return () => { active = false; };
  }, [row.id, returnPeriod, attempt]);

  const pending = state.status === "loading" ? (
    <div className="space-y-3 p-5" role="status" aria-label={t("loading")}>
      {Array.from({ length: Math.min(8, Math.max(3, row.productCount + 1)) }, (_, index) => <div key={index} className="h-10 animate-pulse rounded-lg bg-surface-2" />)}
    </div>
  ) : state.status === "failed" ? (
    <div className="flex flex-col items-center gap-3 p-12 text-center text-sm text-slate-500" role="alert">
      {t("failed")}
      <button
        type="button"
        onClick={() => { setState({ status: "loading" }); setAttempt((value) => value + 1); }}
        className="h-11 rounded-lg border border-border px-4 font-semibold text-slate-700 hover:bg-surface-2 dark:text-slate-200 lg:h-10"
      >
        {t("retry")}
      </button>
    </div>
  ) : null;

  if (phone) {
    return (
      <MobilePushedScreen title={t("mobileTitle")} onBack={onClose}>
        {state.status === "ready" ? <ReportInvoiceProfitMobile row={row} data={state.data} /> : pending}
      </MobilePushedScreen>
    );
  }

  return (
    <RowPreviewModal
      open
      onClose={onClose}
      title={t("title", { code: row.code })}
      subtitle={`${formatDate(row.createdAt)} · ${row.customerName}`}
      closeLabel={t("close")}
      panelClassName="sm:max-w-[1600px]"
      size="xl"
      bodyClassName="p-0 sm:p-0"
      footer={<p className="text-xs text-slate-500">{t("note")}</p>}
    >
      {pending}
      {state.status === "ready" && <ReportInvoiceProfitTable data={state.data} />}
    </RowPreviewModal>
  );
}

const headClass = "sticky top-0 z-10 bg-canvas px-3 py-3 font-semibold first:pl-5 last:pr-5";
const cellClass = "px-3 py-3 align-middle first:pl-5 last:pr-5";
const numberClass = "whitespace-nowrap text-right tabular-nums";
const profitClass = (value: number) => value >= 0 ? "text-ok" : "text-er";

export function ReportInvoiceProfitTable({ data }: { data: ReportInvoiceLines }) {
  const t = useTranslations("reports.d.invoiceProfit");
  return (
    <table className="w-full min-w-[1080px] table-fixed text-sm">
      <colgroup>
        <col style={{ width: "11%" }} />
        <col style={{ width: "32%" }} />
        <col style={{ width: "8%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "13%" }} />
      </colgroup>
      <thead>
        <tr className="text-left text-xs text-slate-500 dark:text-slate-300">
          <th className={headClass}>{t("sku")}</th>
          <th className={headClass}>{t("product")}</th>
          <th className={cn(headClass, "text-right")}>{t("quantity")}</th>
          <th className={cn(headClass, "text-right")}>{t("unitPrice")}</th>
          <th className={cn(headClass, "text-right")}>{t("unitCost")}</th>
          <th className={cn(headClass, "text-right")}>{t("unitProfit")}</th>
          <th className={cn(headClass, "text-right")}>{t("profit")}</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-t border-border-soft bg-primary-50/60 font-bold dark:bg-primary-950/30">
          <td className={cellClass} colSpan={2}>{t("productCount", { count: data.productCount })}</td>
          <td className={cn(cellClass, numberClass)}>{formatNumber(data.quantity)}</td>
          <td className={cellClass} colSpan={3} />
          <td className={cn(cellClass, numberClass, profitClass(data.profit))}>{formatCurrency(data.profit)}</td>
        </tr>
        {data.lines.map((line) => (
          <tr key={line.id} className="border-t border-border-soft">
            <td className={cn(cellClass, "break-words")}>
              <ProductRecordLink
                productId={line.productId}
                deleted={isDeletedProductName(line.productName)}
                unitName={line.unitName}
                className="font-semibold"
                linkClassName="text-primary-600 hover:underline"
              >
                {line.sku ?? "—"}
              </ProductRecordLink>
            </td>
            <td className={cn(cellClass, "break-words")}>
              {line.productName} <span className="text-slate-500">({line.unitName})</span>
              {line.returned && <span className="ml-2 inline-flex rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">{t("returned")}</span>}
            </td>
            <td className={cn(cellClass, numberClass)}>{formatNumber(line.quantity)}</td>
            <td className={cn(cellClass, numberClass)}>{formatCurrency(line.unitPrice)}</td>
            <td className={cn(cellClass, numberClass)}>{formatCurrency(line.unitCost)}</td>
            <td className={cn(cellClass, numberClass)}>{formatCurrency(line.unitProfit)}</td>
            <td className={cn(cellClass, numberClass, "font-semibold", profitClass(line.profit))}>{formatCurrency(line.profit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** NativeReportOrderProfitContentView: summary card, then one row per product line. */
export function ReportInvoiceProfitMobile({ row, data }: { row: ReportInvoiceRow; data: ReportInvoiceLines }) {
  const t = useTranslations("reports.d.invoiceProfit");
  return (
    <div className="space-y-ios-section px-ios-inset pt-2 text-ios-label">
      <section className="rounded-[14px] bg-surface p-3.5">
        <OrderDetailLink orderId={row.id} ariaLabel={t("openOrder", { code: row.code })} className="flex min-h-11 items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold leading-[22px] text-ios-accent">{row.code}</span>
            <span className="mt-[3px] line-clamp-2 text-[12px] leading-4 text-ios-label-secondary">{formatDate(row.createdAt)} · {row.customerName}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" strokeWidth={2.5} aria-hidden="true" />
        </OrderDetailLink>
        <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <div className="space-y-[3px] text-[15px] leading-5 text-ios-label-secondary">
            <div>{t("productCount", { count: data.productCount })}</div>
            <div>{t("totalQuantity", { count: formatNumber(data.quantity) })}</div>
          </div>
          <div className="min-w-0 text-right">
            <div className="text-[12px] leading-4 text-ios-label-secondary">{t("profit")}</div>
            <div className={cn("mt-[3px] text-[20px] font-bold leading-[25px] tabular-nums", profitClass(data.profit))}>{formatCurrency(data.profit)}</div>
          </div>
        </div>
      </section>
      <ul className="overflow-hidden rounded-[14px] bg-surface px-3.5 [&>*:not(:first-child)]:border-t [&>*]:border-border">
        {data.lines.map((line) => (
          <li key={line.id}>
            <ProductRecordLink
              productId={line.productId}
              deleted={isDeletedProductName(line.productName)}
              unitName={line.unitName}
              className="block py-3"
            >
              <span className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-medium leading-5">{line.productName}</span>
                  <span className="mt-[3px] flex items-center gap-1.5 text-[12px] leading-4 text-ios-label-secondary">
                    <span className="truncate">{[line.sku, `${formatNumber(line.quantity)} ${line.unitName}`].filter(Boolean).join(" · ")}</span>
                    {line.returned && <span className="shrink-0 rounded-full bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold leading-[13px] text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">{t("returned")}</span>}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[15px] font-semibold leading-5 tabular-nums", profitClass(line.profit))}>{formatCurrency(line.profit)}</span>
              </span>
              <span className="mt-2 grid grid-cols-3 gap-2">
                {([["unitPrice", line.unitPrice], ["unitCost", line.unitCost], ["unitProfit", line.unitProfit]] as const).map(([key, value]) => (
                  <span key={key} className="min-w-0">
                    <span className="block truncate text-[11px] leading-[13px] text-ios-label-secondary">{t(key)}</span>
                    <span className="mt-0.5 block truncate text-[13px] leading-[18px] tabular-nums">{formatCurrency(value)}</span>
                  </span>
                ))}
              </span>
            </ProductRecordLink>
          </li>
        ))}
      </ul>
      <p className="text-[12px] leading-4 text-ios-label-secondary">{t("note")}</p>
    </div>
  );
}
