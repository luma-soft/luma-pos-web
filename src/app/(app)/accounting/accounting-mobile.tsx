"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookText, ChevronLeft, ChevronRight } from "lucide-react";
import { HistoryBackLink } from "@/components/history-back-link";
import { useMobileLoadMore } from "@/components/mobile-load-more";
import { Select } from "@/components/ui/select";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { viDay } from "@/lib/accounting/declaration-form";
import type { RevenueBookDefinition } from "@/lib/accounting/revenue-book";
import type { getOtherTaxes, RevenueBookRow } from "@/lib/data/accounting";
import type { DailyRevenueBook, DailyRevenueEntry } from "@/lib/data/daily-revenue-book";
import { Routes } from "@/lib/routes";
import { useUrlTab } from "@/lib/use-url-tab";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { ReportPeriodFilter } from "../reports/report-period-filter";
import { useReportFormat } from "../reports/report-format";
import { isOtherTaxType } from "./other-tax-types";
import { revenueBookQuery } from "./revenue-book-query";
import type { RevenueStatistics } from "./revenue-overview";

type CashEntry = { id?: string | null; code?: string | null; description?: string | null; type?: string | null; amount: number | string };
type YearBooks = {
  year: number;
  tax: { calculationMethod: string };
  statistics: RevenueStatistics;
  books: { cash: CashEntry[]; inventory: unknown[] };
};
type RevenueBook = {
  /** Null until a tax method is chosen. */
  book: RevenueBookDefinition | null;
  incomeTax: boolean;
  total: number;
  days: Pick<DailyRevenueBook, "groups" | "tax"> | null;
  documents: { rows: Array<Omit<RevenueBookRow, "date"> & { date: string }>; page: number; pageCount: number } | null;
};
type OtherTaxes = { rows: Awaited<ReturnType<typeof getOtherTaxes>> };

/** Same names as the desktop tabs, so a link opens the same book on both. */
const TABS = ["overview", "revenue", "cash", "other-tax"] as const;
const VIEWS = ["days", "documents"] as const;
const TAB_LABELS = { overview: "tabs.overview", revenue: "tabs.revenue", cash: "tabs.ledgers", "other-tax": "tabs.otherTax" } as const;

/** NativeAccountingView on phones: the books of the desktop page as plain iOS lists. */
export function AccountingMobile() {
  const t = useTranslations("mobile.accounting");
  const tc = useTranslations("common");
  const phone = usePhoneLayout();
  const [tab, setTab] = useUrlTab("tab", TABS, "overview");
  const [keepsLedgers, setKeepsLedgers] = useState(false);
  return (
    <div className="min-h-dvh bg-surface pb-8 lg:hidden">
      <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <HistoryBackLink fallbackHref={Routes.More} aria-label={tc("back")} data-button-radius="pill" className="grid size-11 place-items-center rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)]">
          <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
        </HistoryBackLink>
        <h1 className="truncate text-center text-[17px] font-semibold">{t("title")}</h1>
        <span aria-hidden="true" />
      </div>
      <nav aria-label={t("title")} className="flex gap-[22px] overflow-x-auto border-b border-border px-4 [scrollbar-width:none]">
        {TABS.filter((key) => key !== "cash" || keepsLedgers || tab === "cash").map((key) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}
            className={cn("min-h-11 shrink-0 border-b-2 text-[15px]", tab === key ? "border-ios-accent font-semibold text-ios-accent" : "border-transparent font-medium text-ios-label-secondary")}>
            {t(TAB_LABELS[key])}
          </button>
        ))}
      </nav>
      {phone && (tab === "revenue" ? <MobileRevenueBook /> : tab === "other-tax" ? <MobileOtherTaxes /> : <MobileYear ledgers={tab === "cash"} onMethod={(method) => setKeepsLedgers(method === "taxable_income")} />)}
    </div>
  );
}

/** Figures of one mobile API address; another address never shows the figures of the one before. */
function useFigures<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchFigures<T>(path, controller.signal)
      .then((data) => setState({ path, data }))
      .catch(() => { if (!controller.signal.aborted) setState({ path, failed: true }); });
    return () => controller.abort();
  }, [path, attempt]);
  const current = state?.path === path ? state : null;
  return { data: current?.data ?? null, latest: state?.data ?? null, failed: current?.failed ?? false, retry: () => { setState(null); setAttempt((count) => count + 1); } };
}

async function fetchFigures<T>(path: string, signal?: AbortSignal) {
  const response = await fetch(path, { cache: "no-store", signal });
  const json = await response.json();
  if (!response.ok || !json.ok) throw new Error("load failed");
  return json.data as T;
}

/** Placeholder of a tab's figures; `picker` also holds the year picker's place until the first answer. */
export function AccountingFiguresSkeleton({ picker = true }: { picker?: boolean }) {
  const fill = "rounded bg-black/[0.08] dark:bg-white/[0.08]";
  return (
    <div aria-hidden="true">
      {picker && <div className="px-4 pt-4"><div className="h-11 w-40 rounded-[10px] border border-border" /></div>}
      <div className="space-y-2.5 px-4 pb-5 pt-5">
        <div className={cn("h-3 w-28", fill)} />
        <div className={cn("h-5 w-40", fill)} />
        <div className={cn("h-3 w-56", fill)} />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex h-[50px] items-center justify-between border-t border-border px-4">
          <div className={cn("h-4 w-28", fill)} /><div className={cn("h-4 w-20", fill)} />
        </div>
      ))}
    </div>
  );
}

function Figures<T>({ from, children }: { from: ReturnType<typeof useFigures<T>>; children: (data: T) => ReactNode }) {
  const t = useTranslations("mobile.accounting");
  if (from.failed) {
    return (
      <div className="mx-4 mt-4 flex items-center gap-3 rounded-[14px] bg-ios-orange/10 px-4 py-3 text-[13px]">
        <span className="min-w-0 flex-1 font-semibold">{t("loadError")}</span>
        <button type="button" onClick={from.retry} className="font-semibold text-ios-accent">{t("retry")}</button>
      </div>
    );
  }
  if (!from.data) return <AccountingFiguresSkeleton picker={!from.latest} />;
  return children(from.data);
}

function MobileYear({ ledgers, onMethod }: { ledgers: boolean; onMethod: (method: string) => void }) {
  const t = useTranslations("mobile.accounting");
  const [year, setYear] = useState<number | null>(null);
  const figures = useFigures<YearBooks>(`/api/mobile/accounting${year ? `?year=${year}` : ""}`);
  const { latest } = figures;
  const method = latest?.tax.calculationMethod;
  useEffect(() => { if (method) onMethod(method); }, [method, onMethod]);
  return (
    <>
      {latest && (
        <div className="px-4 pt-4">
          <Select
            value={String(year ?? latest.year)}
            onValueChange={(value) => setYear(Number(value))}
            aria-label={t("yearPicker")}
            rootClassName="w-40"
            options={Array.from({ length: latest.statistics.currentYear - latest.statistics.firstYear + 1 }, (_, i) => latest.statistics.currentYear - i)
              .map((value) => ({ value: String(value), label: t("year", { year: String(value) }) }))}
          />
        </div>
      )}
      <Figures from={figures}>{(data) => ledgers ? <MobileLedgers books={data.books} /> : <MobileStatistics statistics={data.statistics} />}</Figures>
    </>
  );
}

function Section({ title, warn, children }: { title?: string; warn?: boolean; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className={cn("px-4 pb-1 pt-5 text-[17px] text-ios-label-secondary", warn && "text-ios-orange")}>{title}</h2>}
      {children}
    </section>
  );
}

function ValueRow({ label, value, critical = false, strong = false }: { label: string; value: string; critical?: boolean; strong?: boolean }) {
  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-3 border-b border-border px-4 py-3 text-[17px]", strong && "font-bold")}>
      <span>{label}</span><span className={cn("shrink-0 tabular-nums", !strong && "text-ios-label-secondary", critical && "text-ios-red")}>{value}</span>
    </div>
  );
}

const noteClass = "px-4 py-3 text-[13px] text-ios-label-secondary";

/** Year statistics, in the order NativeAccountingView shows them. */
function MobileStatistics({ statistics }: { statistics: RevenueStatistics }) {
  const t = useTranslations("accounting.stats");
  const f = useReportFormat();
  const { totals, taxEstimate: tax, growth, year } = statistics;
  const share = tax ? Math.min(100, Math.max(0, totals.net / tax.threshold * 100)) : 0;
  return (
    <>
      <div className="border-b border-border px-4 py-4">
        <div className="text-[13px] text-ios-label-secondary">{t("net")}</div>
        <div className="text-[22px] font-bold tabular-nums">{formatCurrency(totals.net)}</div>
        <div className="mt-0.5 text-[13px] text-ios-label-secondary">
          {growth == null ? t("noPrevious") : t(growth >= 0 ? "growthUp" : "growthDown", { percent: f.number(Math.abs(growth)), previous: formatCurrency(statistics.previousNet) })}
        </div>
      </div>
      <ValueRow label={`${t("sales")} (${f.number(totals.saleCount)})`} value={formatCurrency(totals.sales)} />
      <ValueRow label={`${t("returns")} (${f.number(totals.returnCount)})`} value={formatCurrency(-totals.returns)} critical={totals.returns > 0} />
      <ValueRow label={t("einvoiced")} value={formatCurrency(totals.einvoiced)} />
      <Section title={t("chartTitle")}><MobileYearChart year={year} months={statistics.months} /></Section>
      {tax && (
        <Section title={t("thresholdTitle")}>
          <div className="border-b border-border px-4 py-3">
            <div role="progressbar" aria-label={t("thresholdTitle")} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-black/[0.08]">
              <div className={cn("h-full rounded-full", tax.overThreshold ? "bg-ios-orange" : "bg-ios-accent")} style={{ width: `${share}%` }} />
            </div>
            <p className="mt-2 text-[15px] text-ios-label-secondary">
              {tax.overThreshold ? t("crossed", { month: tax.crossedMonth ?? 0, amount: formatCurrency(totals.net - tax.threshold) }) : t("remaining", { amount: formatCurrency(tax.remaining) })}
            </p>
            {tax.methodNotice && <p className="mt-2 text-[13px] text-ios-orange">{t(`methodNotice.${tax.methodNotice}`)}</p>}
          </div>
          <ValueRow label={t("vat")} value={tax.vat == null ? t("unknown") : formatCurrency(tax.vat)} />
          <ValueRow label={t("pit")} value={tax.pit == null ? t("unknown") : formatCurrency(tax.pit)} />
          <p className={noteClass}>
            {tax.vat == null ? t("needsSettings") : t("estimateNote")}
            {tax.pit != null && tax.pitCutPercent > 0 && ` ${t("pitCut", { percent: tax.pitCutPercent, before: formatCurrency(tax.pitBeforeCut ?? 0) })}`}
          </p>
        </Section>
      )}
      <Section title={t("tableTitle")}>
        {statistics.quarters.filter((quarter) => !quarter.upcoming).toReversed().map((quarter) => (
          <div key={quarter.quarter}>
            <div className="flex items-center justify-between gap-3 bg-black/[0.04] px-4 py-2 text-[15px] font-semibold">
              <span>{t("quarter", { quarter: quarter.quarter })}</span><span className="tabular-nums">{formatCurrency(quarter.net)}</span>
            </div>
            {statistics.months.slice(quarter.quarter * 3 - 3, quarter.quarter * 3).filter((month) => !month.upcoming).toReversed().map((month) => (
              <Link key={month.month} href={monthHref(year, month.month)} className="flex items-center gap-3 border-b border-border px-4 py-3 active:bg-black/[0.04]">
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold">{t("month", { month: month.month })}</span>
                  <span className="block text-[13px] text-ios-label-secondary">{t("documents", { sales: month.saleCount, returns: month.returnCount })}</span>
                </span>
                <span className={cn("shrink-0 text-[17px] font-bold tabular-nums", month.net < 0 && "text-ios-red")}>{formatCurrency(month.net)}</span>
                <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" aria-hidden="true" />
              </Link>
            ))}
          </div>
        ))}
      </Section>
    </>
  );
}

function monthHref(year: number, month: number) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return bookHref("days", `${prefix}-01`, `${prefix}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`);
}

function bookHref(view: (typeof VIEWS)[number], from: string, to: string) {
  return `${Routes.Accounting}?tab=revenue&view=${view}&period=custom&from=${from}&to=${to}`;
}

/** Net revenue of each month beside the same month of the year before; the list below has the exact figures. */
function MobileYearChart({ year, months }: { year: number; months: RevenueStatistics["months"] }) {
  const t = useTranslations("accounting.stats");
  const top = Math.max(1, ...months.flatMap((month) => [month.net, month.previousNet]));
  const hasPrevious = months.some((month) => month.previousNet !== 0);
  const bar = (value: number, color: string) => <div className={cn("w-2 rounded-t-[3px]", color)} style={{ height: `${Math.max(0, value) / top * 100}%` }} />;
  return (
    <div className="border-b border-border px-4 py-3">
      <div className="flex gap-1" role="img" aria-label={`${t("chartTitle")} ${year}`}>
        {months.map((month) => (
          <div key={month.month} className="min-w-0 flex-1">
            <div className="flex h-36 items-end justify-center gap-0.5 border-b border-border">
              {hasPrevious && bar(month.previousNet, "bg-black/20 dark:bg-white/25")}
              {bar(month.net, "bg-ios-accent")}
            </div>
            <div className="mt-1 text-center text-[11px] text-ios-label-secondary">{month.month}</div>
          </div>
        ))}
      </div>
      {hasPrevious && (
        <div className="mt-2 flex gap-4 text-[13px] text-ios-label-secondary">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-black/20 dark:bg-white/25" />{t("samePeriodYear", { year: String(year - 1) })}</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-ios-accent" />{year}</span>
        </div>
      )}
    </div>
  );
}

function MobileLedgers({ books }: { books: YearBooks["books"] }) {
  const t = useTranslations("mobile.accounting");
  return (
    <>
      <ValueRow label={t("cashCount")} value={String(books.cash.length)} />
      <ValueRow label={t("inventoryCount")} value={String(books.inventory.length)} />
      <Section title={t("recentCash")}>
        {books.cash.length === 0 && <p className={noteClass}>{t("cashEmpty")}</p>}
        {books.cash.slice(0, 30).map((entry, index) => (
          <div key={entry.id ?? index} className="flex items-start gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px] font-semibold">{entry.code || "—"}</div>
              {entry.description && <div className="mt-0.5 line-clamp-2 text-[15px] text-ios-label-secondary">{entry.description}</div>}
            </div>
            <div className={cn("shrink-0 text-[17px] font-bold tabular-nums", entry.type === "out" && "text-ios-red")}>{formatCurrency(Number(entry.amount))}</div>
          </div>
        ))}
      </Section>
    </>
  );
}

/** The days in the address, resolved as the desktop page does. */
function usePeriod() {
  const { period, dateRange } = revenueBookQuery(Object.fromEntries(useSearchParams()));
  const from = dateRange.fromValue;
  const to = dateRange.toValue;
  return {
    query: `range=custom&from=${from}&to=${to}`,
    from,
    // The filter keeps its own copy of the dates, so new dates need a new one.
    filter: <div className="px-4 pt-4"><ReportPeriodFilter key={`${from}|${to}`} period={period} from={from} to={to} basePath={Routes.Accounting} /></div>,
  };
}

/** The revenue book: totals per day, or the documents behind it. */
function MobileRevenueBook() {
  const t = useTranslations("mobile.accounting");
  const td = useTranslations("accounting.dailyBook");
  const { query, from, filter } = usePeriod();
  const [view, setView] = useUrlTab("view", VIEWS, "days");
  const [document, setDocument] = useUrlTab("document", ["all", "sale", "return"] as const, "all");
  const [einvoice, setEinvoice] = useUrlTab("einvoice", ["all", "issued", "none"] as const, "all");
  const path = `/api/mobile/accounting/revenue-book?${query}&view=${view}${view === "documents" ? `&document=${document}&einvoice=${einvoice}` : ""}`;
  const figures = useFigures<RevenueBook>(path);
  return (
    <>
      {filter}
      <div role="group" aria-label={td("view")} className="mx-4 mt-4 grid grid-cols-2 rounded-full bg-ios-accent/10 p-1">
        {VIEWS.map((key) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} data-button-radius="pill"
            className={cn("min-h-10 rounded-full text-[16px]", view === key ? "bg-ios-accent font-semibold text-white" : "text-ios-label")}>
            {td(key === "days" ? "byDay" : "byDocument")}
          </button>
        ))}
      </div>
      {view === "documents" && (
        <div className="grid grid-cols-2 gap-3 px-4 pt-4">
          <Select value={document} onValueChange={(value) => setDocument(value as typeof document)} aria-label={t("documentType")}
            options={(["all", "sale", "return"] as const).map((value) => ({ value, label: t(`documentTypes.${value}`) }))} />
          <Select value={einvoice} onValueChange={(value) => setEinvoice(value as typeof einvoice)} aria-label={t("einvoice")}
            options={(["all", "issued", "none"] as const).map((value) => ({ value, label: t(`einvoices.${value}`) }))} />
        </div>
      )}
      <Figures from={figures}>
        {(data) => !data.book ? (
          <div className="px-4 py-10 text-center">
            <div className="text-[17px] font-semibold">{t("unconfiguredTitle")}</div>
            <Link href={`${Routes.Settings}?tab=tax`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-ios-accent">{t("openTaxSettings")}</Link>
          </div>
        ) : (
          <>
            <div className="space-y-3 border-b border-border px-4 py-4">
              <div className="flex items-start gap-3">
                <BookText className="mt-0.5 size-6 shrink-0 text-ios-accent" aria-hidden="true" />
                <div>
                  <div className="text-[17px] font-semibold">{data.book.title} ({data.book.code})</div>
                  <div className="text-[13px] text-ios-label-secondary">{data.days ? td("hint") : data.book.description}</div>
                </div>
              </div>
              <div>
                <div className="text-[13px] text-ios-label-secondary">{t("periodTotal")}</div>
                <div className="text-[22px] font-bold tabular-nums">{formatCurrency(data.total)}</div>
              </div>
            </div>
            {data.days && <MobileDays days={data.days} total={data.total} from={from} incomeTax={data.incomeTax} />}
            {data.documents && <MobileDocuments key={path} path={path} first={data.documents} showActivity={data.book.code !== "S1a-HKD"} />}
          </>
        )}
      </Figures>
    </>
  );
}

function MobileDays({ days, total, from, incomeTax }: { days: NonNullable<RevenueBook["days"]>; total: number; from: string; incomeTax: boolean }) {
  const t = useTranslations("accounting.dailyBook");
  const f = useReportFormat();
  const { groups, tax } = days;
  const describe = (entry: DailyRevenueEntry) => entry.returnCount
    ? t("returnsOfDay", { returns: entry.returnCount })
    : t("salesOfDay", { sales: entry.saleCount });
  if (groups.length === 0) return <p className="px-4 py-10 text-center text-[15px] text-ios-label-secondary">{t("empty")}</p>;
  return (
    <>
      {groups.map((group) => (
        <Section key={`${group.activityId}-${group.vatRate}-${group.pitRate}`} title={group.activityName} warn={!group.activityId}>
          {group.entries.toSorted((a, b) => b.day.localeCompare(a.day)).map((entry) => (
            <Link key={`${entry.day}-${entry.returnCount ? "return" : "sale"}`} href={bookHref("documents", entry.day, entry.day)} className="flex items-center gap-3 border-b border-border px-4 py-3 active:bg-black/[0.04]">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3 text-[17px]">
                  <span className="font-semibold">{viDay(entry.day)}</span>
                  <span className={cn("shrink-0 font-bold tabular-nums", entry.amount < 0 && "text-ios-red")}>{formatCurrency(entry.amount)}</span>
                </span>
                <span className="mt-0.5 block text-[13px] text-ios-label-secondary">{describe(entry)}</span>
                <span className="block text-[13px] text-ios-label-secondary">{entry.documentRange}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" aria-hidden="true" />
            </Link>
          ))}
          <ValueRow label={t("total")} value={formatCurrency(group.total)} strong />
          {group.vatAmount !== null && <ValueRow label={`${t("vat")} (${f.number(group.vatRate)}%)`} value={formatCurrency(group.vatAmount)} />}
          {incomeTax && group.pitAmount !== null && <ValueRow label={`${t("pit")} (${f.number(group.pitRate)}%)`} value={formatCurrency(group.pitAmount)} />}
        </Section>
      ))}
      {tax && groups.length > 1 && (
        <div className="mt-5 border-t border-border">
          <ValueRow label={t("grandTotal")} value={formatCurrency(total)} strong />
          <ValueRow label={t("vatTotal")} value={formatCurrency(tax.vatAmount)} strong />
          {incomeTax && <ValueRow label={t("pitTotal")} value={formatCurrency(tax.pitAmount)} strong />}
        </div>
      )}
      {groups.some((group) => group.activityName) && (!tax || !tax.required || tax.coversFrom !== from) && (
        <p className={noteClass}>{!tax ? t("taxUnknown") : !tax.required ? t("taxNotDue") : t("taxCoversFrom", { date: viDay(tax.coversFrom) })}</p>
      )}
    </>
  );
}

type DocumentRow = NonNullable<RevenueBook["documents"]>["rows"][number];

function MobileDocuments({ path, first, showActivity }: { path: string; first: NonNullable<RevenueBook["documents"]>; showActivity: boolean }) {
  const t = useTranslations("mobile.accounting");
  const f = useReportFormat();
  const [source] = useState(() => ({
    page: first.page,
    pageCount: first.pageCount,
    loadPage: async (page: number) => (await fetchFigures<RevenueBook>(`${path}&page=${page}`)).documents?.rows ?? [],
  }));
  const { rows, footer } = useMobileLoadMore<DocumentRow>(first.rows, source, (row) => row.id);
  if (rows.length === 0) return <p className="px-4 py-10 text-center text-[15px] text-ios-label-secondary">{t("documentsEmpty")}</p>;
  return (
    <Section title={t("entries")}>
      {rows.map((row) => {
        const isReturn = row.sourceType === "return";
        const content = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3 text-[17px]">
                <span className={cn("min-w-0 truncate font-semibold", isReturn && "text-ios-red")}>{row.code}</span>
                <span className={cn("shrink-0 font-bold tabular-nums", row.amount < 0 && "text-ios-red")}>{formatCurrency(row.amount)}</span>
              </span>
              <span className="mt-0.5 block text-[13px] text-ios-label-secondary">{formatDate(row.date)}</span>
              <span className="block text-[13px] text-ios-label-secondary">{row.description}</span>
              {showActivity && (
                <span className={cn("block text-[13px] text-ios-label-secondary", !row.activityName && "text-ios-orange")}>
                  {row.activityName ? t("activityRates", { name: row.activityName, vat: f.number(row.vatRate ?? 0), pit: f.number(row.pitRate ?? 0) }) : t("unclassified")}
                </span>
              )}
              {row.einvoiceNumber && <span className="block text-[13px] text-ios-label-secondary">{t("einvoiceNumber", { number: row.einvoiceNumber })}</span>}
            </span>
            {!isReturn && <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" aria-hidden="true" />}
          </>
        );
        const className = "flex items-center gap-3 border-b border-border px-4 py-3";
        return isReturn ? <div key={row.id} className={className}>{content}</div>
          : <Link key={row.id} href={`${Routes.Orders}/${row.sourceId}`} className={cn(className, "active:bg-black/[0.04]")}>{content}</Link>;
      })}
      {footer}
    </Section>
  );
}

/** Other tax obligations of the period (book S3a-HKD). */
function MobileOtherTaxes() {
  const t = useTranslations("mobile.accounting");
  const tt = useTranslations("accounting.otherTaxTypes");
  const { query, filter } = usePeriod();
  const figures = useFigures<OtherTaxes>(`/api/mobile/accounting/other-taxes?${query}`);
  return (
    <>
      {filter}
      <Figures from={figures}>
        {({ rows }) => (
          <Section title={t("otherTaxTitle")}>
            {rows.length === 0 && <p className="px-4 py-10 text-center text-[15px] text-ios-label-secondary">{t("otherTaxEmpty")}</p>}
            {rows.map((row) => (
              <div key={row.id} className="space-y-1 border-b border-border px-4 py-3">
                <div className="text-[17px] font-semibold">{isOtherTaxType(row.taxType) ? tt(row.taxType) : row.taxType}</div>
                <div className="text-[13px] text-ios-label-secondary">{[viDay(row.occurredOn), row.description, row.reference].filter(Boolean).join(" · ")}</div>
                <div className="flex justify-between gap-3 text-[15px]"><span className="text-ios-label-secondary">{t("payable")}</span><span className="font-semibold tabular-nums">{formatCurrency(row.payableAmount)}</span></div>
                <div className="flex justify-between gap-3 text-[15px]"><span className="text-ios-label-secondary">{t("paid")}</span><span className="font-semibold tabular-nums">{formatCurrency(row.paidAmount)}</span></div>
              </div>
            ))}
          </Section>
        )}
      </Figures>
    </>
  );
}
