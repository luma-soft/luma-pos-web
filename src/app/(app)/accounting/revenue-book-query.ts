import { isReportPeriod, resolveReportRange, type ReportPeriod } from "@/lib/reports/period";

export type AccountingSearchParams = Record<string, string | undefined>;

/**
 * Revenue book period and list filters, shared by the accounting page and the
 * phone load-more action so extra pages use the same range and filters. Days
 * are Vietnam business days, the same as Reports.
 */
export function revenueBookQuery(params: AccountingSearchParams) {
  const period: ReportPeriod = isReportPeriod(params.period) ? params.period : "this_month";
  const dateRange = resolveReportRange(period, params.from, params.to);
  return {
    period,
    dateRange,
    filters: {
      from: dateRange.from,
      to: dateRange.toExclusive,
      q: params.q,
      document: (params.document === "sale" || params.document === "return" ? params.document : "all") as "sale" | "return" | "all",
      einvoice: (params.einvoice === "issued" || params.einvoice === "none" ? params.einvoice : "all") as "issued" | "none" | "all",
    },
  };
}
