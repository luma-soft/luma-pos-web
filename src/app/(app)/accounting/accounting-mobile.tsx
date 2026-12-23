"use client";

import { useUrlTab } from "@/lib/use-url-tab";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { BookText, ChevronLeft, ChevronRight } from "lucide-react";
import { Select } from "@/components/ui/select";
import { usePhoneLayout } from "@/components/use-phone-layout";
import type { TaxDeclarationOverview } from "@/lib/data/tax-declarations";
import { viDay } from "@/lib/accounting/declaration-form";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";
import { HistoryBackLink } from "@/components/history-back-link";
import { periodLabel } from "../tax-declarations/period-label";

type Entry = { id?: string | null; code?: string | null; description?: string | null; type?: string | null; amount: number | string };
type Accounting = {
  year: number;
  statistics?: Statistics;
  book: { title: string; code: string } | null;
  revenue: { totalRevenue: number | string; rows: Entry[] };
  books: { cash: Entry[]; inventory: unknown[]; otherTaxes: unknown[] };
  bankAccounts: unknown[];
  taxDeclarations?: TaxDeclarationOverview;
};
type Statistics = {
  currentYear: number;
  firstYear: number;
  growth: number | null;
  totals: { net: number; sales: number; returns: number; einvoiced: number };
  months: Array<{ month: number; net: number; saleCount: number; returnCount: number; upcoming: boolean }>;
  quarters: Array<{ quarter: number; net: number; upcoming: boolean }>;
  days?: Array<{ day: string; net: number; saleCount: number; returnCount: number }>;
  taxEstimate: { threshold: number; overThreshold: boolean; remaining: number; crossedMonth: number | null; vat: number | null; pit: number | null } | null;
};
type Tab = "revenue" | "books" | "tax";
const ACCOUNTING_TABS: readonly Tab[] = ["revenue", "books", "tax"];

/** NativeAccountingView on phones: year, Doanh thu | Sổ chi tiết | Kê khai, plain sections. */
export function AccountingMobile() {
  const t = useTranslations("mobile.accounting");
  const tc = useTranslations();
  const phone = usePhoneLayout();
  const [tab, setTab] = useUrlTab<Tab>("tab", ACCOUNTING_TABS, "revenue");
  const [loaded, setData] = useState<Accounting | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [year, setYear] = useState<number | null>(null);
  // Another year's figures must not show under the year just picked.
  const data = loaded && (year === null || loaded.year === year) ? loaded : null;
  const years = loaded?.statistics ? { first: loaded.statistics.firstYear, current: loaded.statistics.currentYear } : null;

  useEffect(() => {
    if (!phone) return;
    const controller = new AbortController();
    fetch(`/api/mobile/accounting${year ? `?year=${year}` : ""}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok || !json.ok) throw new Error("load failed");
        setData(json.data as Accounting);
        setError(false);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [phone, attempt, year]);

  const section = (title: string | null, children: ReactNode) => (
    <section>
      {title && <h3 className="px-4 pb-1 pt-5 text-[17px] text-ios-label-secondary">{title}</h3>}
      <div>{children}</div>
    </section>
  );
  const entryRow = (entry: Entry, negative: boolean, index: number) => (
    <div key={entry.id ?? index} className="flex items-start gap-3 border-b border-border px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] font-semibold">{entry.code || "—"}</div>
        {entry.description && <div className="mt-0.5 line-clamp-2 text-[15px] text-ios-label-secondary">{entry.description}</div>}
      </div>
      <div className={cn("shrink-0 text-[17px] font-bold tabular-nums", negative && "text-ios-red")}>{formatCurrency(Number(entry.amount))}</div>
    </div>
  );
  const countRow = (label: string, count: number) => (
    <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-b border-border px-4 py-3 text-[17px]">
      <span>{label}</span><span className="tabular-nums text-ios-label-secondary">{count}</span>
    </div>
  );
  const empty = (text: string) => <p className="px-4 py-4 text-[15px] text-ios-label-secondary">{text}</p>;

  return (
    <div className="min-h-full bg-surface pb-8 lg:hidden">
      <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <HistoryBackLink fallbackHref={Routes.More} aria-label={tc("common.back")} data-button-radius="pill" className="grid size-11 place-items-center rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)]">
          <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
        </HistoryBackLink>
        <h1 className="truncate text-center text-[17px] font-semibold">{t("title")}</h1>
        <span aria-hidden="true" />
      </div>
      {loaded && (years ? (
        <div className="px-4 pt-4">
          <Select
            value={String(year ?? loaded.year)}
            onValueChange={(value) => { setError(false); setYear(Number(value)); }}
            aria-label={t("yearPicker")}
            rootClassName="w-40"
            options={Array.from({ length: years.current - years.first + 1 }, (_, i) => years.current - i).map((value) => ({ value: String(value), label: t("year", { year: String(value) }) }))}
          />
        </div>
      ) : <p className="px-4 pt-4 text-[17px] text-ios-label-secondary">{t("year", { year: String(loaded.year) })}</p>)}
      <div className="mx-4 mt-4 grid grid-cols-3 rounded-full bg-ios-accent/10 p-1">
        {(["revenue", "books", "tax"] as const).map((key) => (
          <button key={key} type="button" onClick={() => setTab(key)} data-button-radius="pill"
            className={cn("min-h-10 rounded-full text-[16px]", tab === key ? "bg-ios-accent font-semibold text-white" : "text-ios-label")}>
            {t(key === "revenue" ? "tabRevenue" : key === "books" ? "tabBooks" : "tabTax")}
          </button>
        ))}
      </div>
      {error && (
        <div className="mx-4 mt-4 flex items-center gap-3 rounded-[14px] bg-ios-orange/10 px-4 py-3 text-[13px]">
          <span className="min-w-0 flex-1 font-semibold">{t("loadError")}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-semibold text-ios-accent">{t("retry")}</button>
        </div>
      )}
      {!data ? (!error && <div className="mx-4 mt-6 space-y-3" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-black/[0.06]" />)}</div>)
        : tab === "revenue" ? (
          <>
            {section(t("revenueTitle"), (
              <div className="space-y-3 px-4 py-3">
                <div className="flex items-start gap-3 border-b border-border pb-3">
                  <BookText className="mt-0.5 size-6 shrink-0 text-ios-accent" aria-hidden="true" />
                  <div>
                    <div className="text-[17px] font-semibold">{data.book?.title ?? t("unconfiguredTitle")}</div>
                    <div className="text-[13px] text-ios-label-secondary">{data.book?.code ?? t("unconfiguredSubtitle")}</div>
                  </div>
                </div>
                <div>
                  <div className="text-[13px] text-ios-label-secondary">{t("revenueTotal")}</div>
                  <div className="text-[22px] font-bold tabular-nums">{formatCurrency(Number(data.revenue.totalRevenue))}</div>
                  {data.statistics?.growth != null && (
                    <div className="mt-0.5 text-[13px] text-ios-label-secondary">{t(data.statistics.growth >= 0 ? "growthUp" : "growthDown", { percent: Math.abs(data.statistics.growth).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) })}</div>
                  )}
                </div>
              </div>
            ))}
            {data.statistics && <MobileStatistics statistics={data.statistics} />}
            {section(t("entries"), data.revenue.rows.length === 0 ? empty(t("revenueEmpty")) : data.revenue.rows.slice(0, 100).map((entry, i) => entryRow(entry, Number(entry.amount) < 0, i)))}
          </>
        ) : tab === "books" ? (
          <>
            {section(null, [countRow(t("cashCount"), data.books.cash.length), countRow(t("inventoryCount"), data.books.inventory.length), countRow(t("taxesCount"), data.books.otherTaxes.length)])}
            {section(t("recentCash"), data.books.cash.length === 0 ? empty(t("cashEmpty")) : data.books.cash.slice(0, 30).map((entry, i) => entryRow(entry, entry.type === "out", i)))}
          </>
        ) : (
          <>
            {section(t("declarations"), !data.taxDeclarations?.periods.length ? empty(t("taxEmpty")) : <MobileDeclarations periods={data.taxDeclarations.periods} />)}
            {section(null, [countRow(t("bankAccountsCount"), data.bankAccounts.length)])}
          </>
        )}
    </div>
  );
}

/** Returns of the year, newest first; each opens its form. */
function MobileDeclarations({ periods }: { periods: TaxDeclarationOverview["periods"] }) {
  const t = useTranslations("taxDeclarations");
  return periods.toReversed().map((row) => {
    const figures = row.state === "filed" && row.saved ? row.saved : row.form;
    return (
      <Link key={row.period.periodKey} href={`${Routes.TaxDeclarations}/${row.period.periodKey}`} className="flex items-center gap-3 border-b border-border px-4 py-3 active:bg-black/[0.04]">
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-semibold">{periodLabel(t, row.period)}</div>
          <div className={cn("text-[13px] text-ios-label-secondary", row.overdue && "text-ios-red")}>{t(`state.${row.state}`)}{row.form.required && row.state !== "filed" && row.dueDay && ` · ${t(row.overdue ? "wasDue" : "dueOn", { date: viDay(row.dueDay) })}`}</div>
        </div>
        <div className="shrink-0 text-[17px] font-bold tabular-nums">{formatCurrency(figures.vatAmount + figures.pitAmount)}</div>
        <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" aria-hidden="true" />
      </Link>
    );
  });
}

/** Year statistics below the total, in the order NativeAccountingView shows them. */
function MobileStatistics({ statistics }: { statistics: Statistics }) {
  const t = useTranslations("mobile.accounting");
  const { totals, taxEstimate: tax } = statistics;
  const valueRow = (label: string, value: string, critical = false) => (
    <div key={label} className="flex min-h-11 items-center justify-between gap-3 border-b border-border px-4 py-3 text-[17px]">
      <span>{label}</span><span className={cn("shrink-0 tabular-nums text-ios-label-secondary", critical && "text-ios-red")}>{value}</span>
    </div>
  );
  const heading = (title: string) => <h3 className="px-4 pb-1 pt-5 text-[17px] text-ios-label-secondary">{title}</h3>;
  const share = tax ? Math.min(100, Math.max(0, totals.net / tax.threshold * 100)) : 0;
  return (
    <>
      <div className="border-t border-border">
        {valueRow(t("sales"), formatCurrency(totals.sales))}
        {valueRow(t("returns"), formatCurrency(-totals.returns), totals.returns > 0)}
        {valueRow(t("einvoiced"), formatCurrency(totals.einvoiced))}
      </div>
      {tax && (
        <section>
          {heading(t("thresholdTitle"))}
          <div className="border-b border-border px-4 py-3">
            <div role="progressbar" aria-label={t("thresholdTitle")} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-black/[0.08]">
              <div className={cn("h-full rounded-full", tax.overThreshold ? "bg-ios-orange" : "bg-ios-accent")} style={{ width: `${share}%` }} />
            </div>
            <p className="mt-2 text-[15px] text-ios-label-secondary">
              {tax.overThreshold ? t("crossed", { month: tax.crossedMonth ?? 0 }) : t("remaining", { amount: formatCurrency(tax.remaining) })}
            </p>
          </div>
          {valueRow(t("vat"), tax.vat == null ? t("unknown") : formatCurrency(tax.vat))}
          {valueRow(t("pit"), tax.pit == null ? t("unknown") : formatCurrency(tax.pit))}
        </section>
      )}
      <section>
        {heading(t("byMonth"))}
        {statistics.quarters.filter((quarter) => !quarter.upcoming).toReversed().map((quarter) => (
          <div key={quarter.quarter}>
            <div className="flex items-center justify-between gap-3 bg-black/[0.04] px-4 py-2 text-[15px] font-semibold">
              <span>{t("quarter", { quarter: quarter.quarter })}</span><span className="tabular-nums">{formatCurrency(quarter.net)}</span>
            </div>
            {statistics.months.slice(quarter.quarter * 3 - 3, quarter.quarter * 3).filter((month) => !month.upcoming).toReversed().map((month) => (
              <MobileMonth key={month.month} month={month} days={(statistics.days ?? []).filter((day) => Number(day.day.slice(5, 7)) === month.month)} />
            ))}
          </div>
        ))}
      </section>
    </>
  );
}

/** A month opens to the total of each of its days. */
function MobileMonth({ month, days }: { month: Statistics["months"][number]; days: NonNullable<Statistics["days"]> }) {
  const t = useTranslations("mobile.accounting");
  const [open, setOpen] = useState(false);
  const row = (title: string, item: { net: number; saleCount: number; returnCount: number }, bold: boolean) => (
    <>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[17px]", bold && "font-semibold")}>{title}</span>
        <span className="block text-[13px] text-ios-label-secondary">{t("documents", { sales: item.saleCount, returns: item.returnCount })}</span>
      </span>
      <span className={cn("shrink-0 text-[17px] tabular-nums", bold && "font-bold", item.net < 0 && "text-ios-red")}>{formatCurrency(item.net)}</span>
    </>
  );
  return (
    <>
      <button type="button" disabled={days.length === 0} aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left">
        {row(t("month", { month: month.month }), month, true)}
        {days.length > 0 && <ChevronRight className={cn("size-4 shrink-0 text-ios-label-tertiary transition-transform", open && "rotate-90")} aria-hidden="true" />}
      </button>
      {open && (
        <div role="group" aria-label={t("monthDays", { month: month.month })} className="bg-black/[0.02]">
          {days.map((day) => <div key={day.day} className="flex items-center gap-3 border-b border-border py-2.5 pl-8 pr-11">{row(viDay(day.day), day, false)}</div>)}
        </div>
      )}
    </>
  );
}
