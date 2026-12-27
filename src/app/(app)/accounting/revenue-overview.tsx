import { Fragment } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { getRevenueStatistics } from "@/lib/data/accounting";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";
import { useReportFormat } from "../reports/report-format";
import { RevenueYearChart } from "./revenue-year-chart";

export type RevenueStatistics = Awaited<ReturnType<typeof getRevenueStatistics>>;

const cardClass = "rounded-card border border-border bg-surface p-4 shadow-e1";

/** Year view of the revenue book: totals, months against last year, and the tax threshold. */
export function RevenueOverview({ data }: { data: RevenueStatistics }) {
  const t = useTranslations("accounting.stats");
  const f = useReportFormat();
  const { totals } = data;
  const invoicedShare = totals.sales > 0 ? totals.einvoiced / totals.sales * 100 : 0;
  return (
    <div className="space-y-4">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t("net")} value={formatCurrency(totals.net)} featured
          note={data.growth == null ? t("noPrevious") : t(data.growth >= 0 ? "growthUp" : "growthDown", { percent: f.number(Math.abs(data.growth)), previous: f.money(data.previousNet) })} />
        <Kpi label={t("sales")} value={formatCurrency(totals.sales)} note={t("saleCount", { count: totals.saleCount })} />
        <Kpi label={t("returns")} value={formatCurrency(totals.returns)} note={t("returnCount", { count: totals.returnCount })} />
        <Kpi label={t("einvoiced")} value={formatCurrency(totals.einvoiced)} note={t("einvoicedShare", { percent: f.number(invoicedShare) })} />
      </section>
      <div className={cn("grid gap-4", data.taxEstimate && "xl:grid-cols-[minmax(0,1fr)_360px]")}>
        <section className={cardClass}>
          <h2 className="mb-3 font-bold">{t("chartTitle")}</h2>
          <RevenueYearChart year={data.year} months={data.months} />
        </section>
        {data.taxEstimate && <TaxThresholdCard estimate={data.taxEstimate} revenue={totals.net} />}
      </div>
      <RevenuePeriodTable data={data} />
    </div>
  );
}

function Kpi({ label, value, note, featured }: { label: string; value: string; note: string; featured?: boolean }) {
  return (
    <div className={cardClass}>
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className={cn("mt-1 truncate text-2xl font-bold", featured && "text-primary-700")}>{value}</div>
      <div className="mt-1 text-xs text-slate-500">{note}</div>
    </div>
  );
}

function TaxThresholdCard({ estimate, revenue }: { estimate: NonNullable<RevenueStatistics["taxEstimate"]>; revenue: number }) {
  const t = useTranslations("accounting.stats");
  const f = useReportFormat();
  const share = Math.min(100, Math.max(0, revenue / estimate.threshold * 100));
  const rows: Array<[string, number | null]> = [[t("vat"), estimate.vat], [t("pit"), estimate.pit]];
  return (
    <section className={cardClass}>
      <h2 className="font-bold">{t("thresholdTitle")}</h2>
      <div role="progressbar" aria-label={t("thresholdTitle")} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded-full bg-primary-100 dark:bg-white/10">
        <div className={cn("h-full rounded-full", estimate.overThreshold ? "bg-warn" : "bg-primary-700")} style={{ width: `${share}%` }} />
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        {!estimate.overThreshold ? t("remaining", { amount: formatCurrency(estimate.remaining) })
          : t("crossed", { month: estimate.crossedMonth ?? 0, amount: formatCurrency(revenue - estimate.threshold) })}
      </p>
      {estimate.methodNotice && <p className="mt-2 text-sm font-medium text-warn">{t(`methodNotice.${estimate.methodNotice}`)}</p>}
      <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3"><dt className="text-slate-500">{label}</dt><dd className="font-bold tabular-nums">{value == null ? t("unknown") : formatCurrency(value)}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        {estimate.vat == null ? <>{t("needsSettings")} <Link href={`${Routes.Settings}?tab=tax`} className="font-semibold text-primary-700 hover:underline">{t("openSettings")}</Link></>
          : <>{t("estimateNote")}{estimate.pit != null && estimate.pitCutPercent > 0 && <> {t("pitCut", { percent: estimate.pitCutPercent, before: f.money(estimate.pitBeforeCut ?? 0) })}</>}</>}
      </p>
    </section>
  );
}

function RevenuePeriodTable({ data }: { data: RevenueStatistics }) {
  const t = useTranslations("accounting.stats");
  const { year, totals } = data;
  const numberCell = "px-4 py-2.5 text-right tabular-nums";
  const amounts = (row: { saleCount: number; sales: number; returns: number; net: number; previousNet: number }) => (
    <>
      <td className={numberCell}>{row.saleCount || "—"}</td>
      <td className={numberCell}>{row.sales ? formatCurrency(row.sales) : "—"}</td>
      <td className={cn(numberCell, row.returns > 0 && "text-er")}>{row.returns ? formatCurrency(-row.returns) : "—"}</td>
      <td className={cn(numberCell, "font-bold")}>{formatCurrency(row.net)}</td>
      <td className={cn(numberCell, "text-slate-500")}>{row.previousNet ? formatCurrency(row.previousNet) : "—"}</td>
    </>
  );
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-e1">
      <h2 className="px-4 py-3 font-bold">{t("tableTitle")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-surface-2 text-xs font-bold text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 text-left">{t("period")}</th>
              {[t("invoices"), t("sales"), t("returns"), t("net"), t("samePeriodYear", { year: String(year - 1) }), t("cumulative")].map((label) => <th key={label} scope="col" className="px-4 py-3 text-right">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.quarters.filter((quarter) => !quarter.upcoming).map((quarter) => (
              <Fragment key={quarter.quarter}>
                {data.months.slice((quarter.quarter - 1) * 3, quarter.quarter * 3).filter((month) => !month.upcoming).map((month) => (
                  <tr key={month.month} className="border-t border-border hover:bg-surface-2">
                    <th scope="row" className="px-4 py-2.5 text-left font-medium"><Link href={bookHref(year, month.month, month.month)} className="text-primary-700 hover:underline">{t("month", { month: month.month })}</Link></th>
                    {amounts(month)}
                    <td className={cn(numberCell, "text-slate-500")}>{formatCurrency(month.cumulative)}</td>
                  </tr>
                ))}
                <tr className="border-t border-border bg-surface-2 font-semibold">
                  <th scope="row" className="px-4 py-2.5 text-left"><Link href={bookHref(year, quarter.quarter * 3 - 2, quarter.quarter * 3)} className="text-primary-700 hover:underline">{t("quarter", { quarter: quarter.quarter })}</Link></th>
                  {amounts(quarter)}
                  <td className={numberCell}>{formatCurrency(quarter.cumulative)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border font-bold">
              <th scope="row" className="px-4 py-3 text-left"><Link href={bookHref(year, 1, 12)} className="text-primary-700 hover:underline">{t("wholeYear")}</Link></th>
              {amounts({ ...totals, previousNet: data.months.reduce((sum, month) => sum + month.previousNet, 0) })}
              <td className={numberCell}>{formatCurrency(totals.net)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** The revenue book opened on a span of months. */
function bookHref(year: number, fromMonth: number, toMonth: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, toMonth, 0)).getUTCDate();
  return `${Routes.Accounting}?tab=revenue&period=custom&from=${year}-${pad(fromMonth)}-01&to=${year}-${pad(toMonth)}-${lastDay}`;
}
