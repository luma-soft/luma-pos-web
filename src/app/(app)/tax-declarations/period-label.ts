import type { DeclarationPeriod } from "@backend/lib/accounting/tax-declaration";
import { viDay } from "@/lib/accounting/declaration-form";

/** "Quý 3/2026", "Tháng 9/2026", "Năm 2026" or the day of a per-occurrence return. */
export function periodLabel(t: (key: "quarterOf" | "monthOf" | "yearOf", values: Record<string, string>) => string, period: Pick<DeclarationPeriod, "periodType" | "periodKey" | "year">) {
  const year = String(period.year);
  if (period.periodType === "quarterly") return t("quarterOf", { quarter: period.periodKey.slice(6), year });
  if (period.periodType === "monthly") return t("monthOf", { month: String(Number(period.periodKey.slice(5))), year });
  if (period.periodType === "annual") return t("yearOf", { year });
  return viDay(period.periodKey);
}
