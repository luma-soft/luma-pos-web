import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { viDay } from "@/lib/accounting/declaration-form";
import type { DailyRevenueBook, DailyRevenueEntry } from "@/lib/data/daily-revenue-book";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";

/** The sales and the returns of each day, newest day first; a day opens its documents. */
export async function DailyRevenueTable({ book, from, incomeTax }: { book: DailyRevenueBook; from: string; incomeTax: boolean }) {
  const t = await getTranslations("accounting.dailyBook");
  const { tax } = book;
  const describe = (entry: DailyRevenueEntry) => entry.returnCount
    ? t("returnsOfDay", { returns: entry.returnCount })
    : t("salesOfDay", { sales: entry.saleCount });
  if (book.groups.length === 0) {
    return <div className="rounded-card border border-border bg-surface p-12 text-center text-sm text-slate-500 shadow-e1">{t("empty")}</div>;
  }
  const cell = "px-4 py-2.5";
  const sum = (label: string, amount: number, strong = false) => (
    <tr key={label} className={cn("border-t border-border", strong ? "font-bold" : "text-slate-600")}>
      <td colSpan={3} className={cell}>{label}</td>
      <td className={cn(cell, "text-right tabular-nums")}>{formatCurrency(amount)}</td>
    </tr>
  );
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-e1">
      <table className="w-full text-sm">
        <thead className="bg-surface-2 text-left text-xs font-bold text-slate-500">
          <tr>
            <th className={cn(cell, "w-36")}>{t("day")}</th>
            <th className={cn(cell, "w-80")}>{t("documents")}</th>
            <th className={cell}>{t("description")}</th>
            <th className={cn(cell, "w-48 text-right")}>{t("amount")}</th>
          </tr>
        </thead>
        {book.groups.map((group) => (
          <tbody key={`${group.activityId}-${group.vatRate}-${group.pitRate}`}>
            {group.activityName && (
              <tr className="border-t border-border bg-surface-2/60">
                <td colSpan={4} className={cn(cell, "font-bold", !group.activityId && "text-warn")}>{group.activityName}</td>
              </tr>
            )}
            {group.entries.toSorted((a, b) => b.day.localeCompare(a.day)).map((entry) => (
              <tr key={`${entry.day}-${entry.returnCount ? "return" : "sale"}`} className="border-t border-border hover:bg-surface-2/60">
                <td className={cell}>
                  <Link
                    href={`${Routes.Accounting}?tab=revenue&view=documents&period=custom&from=${entry.day}&to=${entry.day}`}
                    aria-label={t("openDay", { date: viDay(entry.day) })}
                    className="font-semibold text-primary-700 hover:underline"
                  >{viDay(entry.day)}</Link>
                </td>
                <td className={cn(cell, "text-slate-500")}>{entry.documentRange}</td>
                <td className={cn(cell, "text-slate-500")}>{describe(entry)}</td>
                <td className={cn(cell, "text-right font-bold tabular-nums", entry.amount < 0 && "text-er")}>{formatCurrency(entry.amount)}</td>
              </tr>
            ))}
            {sum(t("total"), group.total, true)}
            {group.vatAmount !== null && sum(`${t("vat")} (${group.vatRate.toLocaleString("vi-VN")}%)`, group.vatAmount)}
            {incomeTax && group.pitAmount !== null && sum(`${t("pit")} (${group.pitRate.toLocaleString("vi-VN")}%)`, group.pitAmount)}
          </tbody>
        ))}
        {tax && book.groups.length > 1 && (
          <tbody className="border-t-2 border-border">
            {sum(t("grandTotal"), book.total, true)}
            {sum(t("vatTotal"), tax.vatAmount, true)}
            {incomeTax && sum(t("pitTotal"), tax.pitAmount, true)}
          </tbody>
        )}
      </table>
      {book.groups.some((group) => group.activityName) && (!tax || !tax.required || tax.coversFrom !== from) && (
        <p className="border-t border-border px-4 py-3 text-sm text-slate-500">
          {!tax ? t("taxUnknown") : !tax.required ? t("taxNotDue") : t("taxCoversFrom", { date: viDay(tax.coversFrom) })}
        </p>
      )}
    </section>
  );
}
