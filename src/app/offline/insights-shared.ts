import type { DashboardRange } from "@/lib/data/dashboard";
import type { ReportPeriod } from "@/lib/reports/period";

/** Ranges and periods the offline Overview and Reports screens keep on the device. */
export const OFFLINE_DASHBOARD_RANGES = ["today", "week", "month", "year"] as const satisfies readonly DashboardRange[];
export const OFFLINE_REPORT_PERIODS = ["today", "7d", "this_month"] as const satisfies readonly ReportPeriod[];

export type OfflineDashboardRange = (typeof OFFLINE_DASHBOARD_RANGES)[number];
export type OfflineReportPeriod = (typeof OFFLINE_REPORT_PERIODS)[number];

/** Rows kept from the first page of each Reports table tab. */
export const OFFLINE_REPORT_TABLE_ROWS = 50;
