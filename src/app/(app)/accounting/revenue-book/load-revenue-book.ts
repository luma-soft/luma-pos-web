import { notFound } from "next/navigation";
import { resolveRevenueBook } from "@/lib/accounting/revenue-book";
import type { RevenueBookDocument } from "@/lib/accounting/daily-revenue-sheet";
import { requireStoreRole } from "@/lib/auth/store-context";
import { getDailyRevenueBook } from "@/lib/data/daily-revenue-book";
import { getRawStorePrefs } from "@/lib/data/settings";
import { addDaysToKey } from "@/lib/reports/period";
import { revenueBookQuery, type AccountingSearchParams } from "../revenue-book-query";

/** The daily book for the period the accounting page shows, ready for paper. */
export async function loadRevenueBook(params: AccountingSearchParams): Promise<RevenueBookDocument> {
  const context = await requireStoreRole(["owner", "manager"]);
  const { tax } = await getRawStorePrefs(context.storeId);
  const definition = resolveRevenueBook(tax.calculationMethod);
  if (!definition) notFound();
  const { dateRange } = revenueBookQuery(params);
  const toExclusive = addDaysToKey(dateRange.toValue, 1);
  const { taxpayer, ...book } = await getDailyRevenueBook(context.storeId, tax, dateRange.fromValue, toExclusive);
  return { code: definition.code, from: dateRange.fromValue, toExclusive, book, taxpayer };
}

export function revenueBookFileName({ code, from, toExclusive }: RevenueBookDocument) {
  return `so-doanh-thu-${code}-${from}-${addDaysToKey(toExclusive, -1)}`;
}
