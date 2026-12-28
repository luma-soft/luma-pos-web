"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { RowPreviewModal } from "@/components/data-table";
import { ProductRecordLink } from "@/components/product-record-link";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import type { ReportInvoiceLines, ReportInvoiceRow } from "@/lib/data/reports";
import { loadReportInvoiceLines, type ReportReturnPeriod } from "./report-invoice-actions";

type LoadState = { status: "loading" } | { status: "failed" } | { status: "ready"; data: ReportInvoiceLines };

/** Profit of one order, product by product. Mount it with the order's id as key. */
export function ReportInvoiceProfitModal({ row, returnPeriod, onClose }: {
  row: ReportInvoiceRow;
  returnPeriod?: ReportReturnPeriod;
  onClose: () => void;
}) {
  const t = useTranslations("reports.d.invoiceProfit");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadReportInvoiceLines(row.id, returnPeriod)
      .catch(() => null)
      .then((data) => {
        if (active) setState(data ? { status: "ready", data } : { status: "failed" });
      });
    return () => { active = false; };
  }, [row.id, returnPeriod, attempt]);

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
      {state.status === "loading" && (
        <div className="space-y-3 p-5" role="status" aria-label={t("loading")}>
          {Array.from({ length: Math.min(8, Math.max(3, row.productCount + 1)) }, (_, index) => <div key={index} className="h-10 animate-pulse rounded-lg bg-surface-2" />)}
        </div>
      )}
      {state.status === "failed" && (
        <div className="flex flex-col items-center gap-3 p-12 text-center text-sm text-slate-500" role="alert">
          {t("failed")}
          <button
            type="button"
            onClick={() => { setState({ status: "loading" }); setAttempt((value) => value + 1); }}
            className="h-10 rounded-lg border border-border px-4 font-semibold text-slate-700 hover:bg-surface-2 dark:text-slate-200"
          >
            {t("retry")}
          </button>
        </div>
      )}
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
