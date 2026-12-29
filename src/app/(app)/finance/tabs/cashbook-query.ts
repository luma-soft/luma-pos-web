import { isOrderTimePreset, resolveOrderTimePreset, type OrderTimePreset } from "@/lib/orders/filter-date-range";

export type CashbookSearchParams = Record<string, string | undefined>;

/** Like KiotViet's cash book, the period starts as this month. */
export const DEFAULT_CASHBOOK_PERIOD = "thisMonth" satisfies OrderTimePreset;

/** Categories in the order the filter lists them. */
export const CASHBOOK_CATEGORIES = ["sale", "debt_collect", "supplier_payment", "refund", "expense", "transfer", "adjustment", "other"] as const;
export const CASHBOOK_STATUSES = ["confirmed", "cancelled", "all"] as const;

/** What the cashbook URL asks for; shared by the page, the phone load-more and the Excel file. */
export function cashbookQuery(params: CashbookSearchParams) {
  const timePreset: OrderTimePreset = isOrderTimePreset(params.timePreset) ? params.timePreset : DEFAULT_CASHBOOK_PERIOD;
  const range = resolveOrderTimePreset(timePreset) ?? { from: params.from ?? "", to: params.to ?? "" };
  const status = CASHBOOK_STATUSES.find((value) => value === params.status) ?? "confirmed";
  const category = CASHBOOK_CATEGORIES.find((value) => value === params.category) ?? "";
  return {
    timePreset,
    ...range,
    status,
    category,
    filters: {
      fund: params.fund,
      type: params.type,
      bankAccountId: params.account,
      from: range.from,
      to: range.to,
      q: params.q,
      category,
      status,
    },
  };
}

/** "01/12/2026 – 29/12/2026", or null when the period has no dates. */
export function cashbookPeriodDates({ from, to }: { from: string; to: string }) {
  const day = (value: string) => value.split("-").reverse().join("/");
  return from && to ? `${day(from)} – ${day(to)}` : null;
}
