/** Reports page tabs; shared by the online page and the offline shell. */
export const REPORT_TABS = [
  { tab: "overview", labelKey: "reports.overview" },
  { tab: "invoices", labelKey: "reports.invoices" },
  { tab: "products", labelKey: "reports.products" },
  { tab: "customers", labelKey: "reports.customers" },
  { tab: "inventory", labelKey: "reports.inventory" },
] as const;

export type ReportTab = (typeof REPORT_TABS)[number]["tab"];

export function isReportTab(value: string | null | undefined): value is ReportTab {
  return REPORT_TABS.some((item) => item.tab === value);
}
