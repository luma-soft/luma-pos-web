import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";
import { getCashbook } from "@/lib/data/cashbook";
import { getUnclaimedTransfers } from "@/lib/actions/cashbook";
import { Pagination } from "@/components/pagination";
import { DesktopPagination } from "@/components/mobile-load-more";
import { loadCashbookPage } from "./load-more-actions";
import { requireStoreContext } from "@/lib/auth/store-context";
import { parsePageSize } from "@/lib/pagination";
import { CashbookAccountPicker } from "./cashbook-account-picker";
import { CashbookActions } from "./cashbook-actions";
import { CashbookFilters } from "./cashbook-filters";
import { cashbookPeriodDates, cashbookQuery, type CashbookSearchParams } from "./cashbook-query";
import { CashbookTable } from "./cashbook-table";
import { UnclaimedTransfers } from "./unclaimed-transfers";
import { Banknote, Landmark, ArrowDownLeft, ArrowUpRight } from "lucide-react";

/** NativeCashbook compact money: 3.8Bđ, 6.1Mđ, 350Kđ, 0đ. */
function compact(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)}Bđ`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}Mđ`;
  if (abs >= 1e3) return `${sign}${Math.round(abs / 1e3)}Kđ`;
  return `${sign}${Math.round(abs)}đ`;
}
export async function CashbookTab({ searchParams }: { searchParams: CashbookSearchParams }) {
  const t = await getTranslations();
  const params = searchParams;
  const page = Number(params.page) || 1;
  const pageSize = parsePageSize(params.size);
  const query = cashbookQuery(params);
  const context = await requireStoreContext();
  const [data, unclaimedTransfers] = await Promise.all([
    getCashbook(context.storeId, { ...query.filters, page, pageSize }),
    getUnclaimedTransfers(),
  ]);

  const href = (overrides: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      tab: "cashbook",
      ...Object.fromEntries(["fund", "account", "type", "q", "category", "status", "timePreset", "from", "to", "size"].map((key) => [key, params[key]])),
      ...overrides,
    };
    for (const [k, v] of Object.entries(merged)) if (v) sp.set(k, v);
    return `${Routes.Finance}?${sp.toString()}`;
  };

  // The bank fund split by receiving account, plus old entries that never said which.
  const accounts = [
    ...data.bankAccounts.map((account) => ({ value: account.id, label: `${account.bankCode} · ${account.accountNumber}`, hint: account.accountName, detail: formatCurrency(account.balance) })),
    ...(data.bankUnassigned ? [{ value: "unassigned", label: t("cashbook.accountUnknown"), hint: t("cashbook.accountUnknownHint"), detail: formatCurrency(data.bankUnassigned.balance) }] : []),
  ];
  const funds = [
    { key: undefined, label: t("cashbook.fundAll"), balance: data.cash.balance + data.bank.balance },
    { key: "cash", label: t("cashbook.fundCash"), balance: data.cash.balance },
    { key: "bank", label: t("cashbook.fundBank"), balance: data.bank.balance },
  ];
  const activeFund = params.fund === "cash" || params.fund === "bank" ? params.fund : undefined;
  const period = [
    { key: "opening", value: data.period.opening, tone: "" },
    { key: "in", value: data.period.in, tone: "text-ok" },
    { key: "out", value: 0 - data.period.out, tone: "text-er" },
    { key: "closing", value: data.period.closing, tone: "text-primary-600" },
  ] as const;
  const periodHint = activeFund === "cash" || params.account ? t("cashbook.period.hint") : `${t("cashbook.period.hint")} ${t("cashbook.period.transferHint")}`;
  const narrowed = Boolean(params.q || params.type || query.category || query.status !== "confirmed");
  const filterValues = { q: params.q ?? "", type: params.type === "in" || params.type === "out" ? params.type : "", category: query.category, status: query.status, timePreset: query.timePreset, from: query.from, to: query.to };
  const entryAccounts = data.bankAccounts.filter((account) => account.enabled);

  const fundCycle = params.fund === "cash" ? "bank" : params.fund === "bank" ? undefined : "cash";
  const chip = (active: boolean) => cn(
    "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[17px]",
    active ? "bg-ios-accent text-white" : "text-ios-label",
  );
  return (
    <>
      <UnclaimedTransfers transfers={unclaimedTransfers} />
      {/* Phones: CashbookView — fund balance tiles, filter chips, create button, transactions. */}
      <div className="space-y-4 pb-2 lg:hidden">
        <h3 className="text-[17px] text-ios-label-secondary">{t("mobile.finance.balances")}</h3>
        <div className="grid grid-cols-2 gap-2.5">
          {([["cash", Banknote, data.cash], ["bank", Landmark, data.bank]] as const).map(([fund, Icon, fundData]) => (
            <Link key={fund} href={href({ fund: params.fund === fund ? undefined : fund, account: undefined, page: undefined })}
              className={cn("block rounded-[18px] border bg-surface p-3.5", params.fund === fund ? "border-ios-accent" : "border-border")}>
              <span className="flex items-center gap-2 text-[15px] text-ios-accent"><Icon className="size-5" aria-hidden="true" />{t(fund === "cash" ? "mobile.finance.cash" : "mobile.finance.bank")}</span>
              <span className="mt-2 block truncate text-[20px] font-bold tabular-nums">{formatCurrency(fundData.balance)}</span>
              <span className="mt-1.5 block truncate text-[12px] tabular-nums text-ios-label-secondary">+{compact(fundData.in)} · −{compact(fundData.out)}</span>
            </Link>
          ))}
        </div>
        {activeFund === "bank" && <CashbookAccountPicker accounts={accounts} accountId={params.account ?? ""} variant="mobile" />}
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none]">
          <Link href={href({ type: undefined, page: undefined })} className={chip(!params.type)}>{t("mobile.finance.all")}</Link>
          <Link href={href({ type: "in", page: undefined })} className={chip(params.type === "in")}><ArrowDownLeft className="size-4" aria-hidden="true" />{t("mobile.finance.in")}</Link>
          <Link href={href({ type: "out", page: undefined })} className={chip(params.type === "out")}><ArrowUpRight className="size-4" aria-hidden="true" />{t("mobile.finance.out")}</Link>
          <Link href={href({ fund: fundCycle, account: undefined, page: undefined })} className={chip(Boolean(params.fund))}>
            {params.fund === "bank" ? <Landmark className="size-4" aria-hidden="true" /> : <Banknote className="size-4" aria-hidden="true" />}
            {t(params.fund === "bank" ? "mobile.finance.bank" : "mobile.finance.cash")}
          </Link>
        </div>
        <CashbookActions bankAccounts={entryAccounts} cashBalance={data.cash.balance} fund={activeFund} accountId={params.account} />
        <h3 className="pt-1 text-[17px] text-ios-label-secondary">
          {(query.timePreset === "custom" ? cashbookPeriodDates(query) : null) ?? t(`customerProfit.periods.${query.timePreset}`)}
        </h3>
        <dl className="overflow-hidden rounded-[18px] bg-surface">
          {period.map((item) => (
            <div key={item.key} className="flex min-h-11 items-center justify-between gap-3 border-b border-border px-4 py-2 last:border-b-0">
              <dt className="text-[15px] text-ios-label-secondary">{t(`cashbook.period.${item.key}`)}</dt>
              <dd className={cn("text-[15px] font-semibold tabular-nums", item.tone)}>{formatCurrency(item.value)}</dd>
            </div>
          ))}
        </dl>
        <h3 className="pt-1 text-[17px] text-ios-label-secondary">{t("mobile.finance.transactions")}</h3>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 max-lg:hidden">
        <nav aria-label={t("cashbook.fundsLabel")} className="flex flex-wrap gap-2">
          {funds.map((fund) => (
            <Link key={fund.key ?? "all"} href={href({ fund: fund.key, account: undefined, page: undefined })} aria-current={activeFund === fund.key ? "page" : undefined}
              className={cn("flex h-11 items-center gap-2 rounded-lg border bg-surface px-4 text-sm hover:border-primary-600", activeFund === fund.key ? "border-primary-600 ring-1 ring-primary-600" : "border-border")}>
              <span className={activeFund === fund.key ? "font-semibold text-primary-600" : "text-slate-500"}>{fund.label}</span>
              <span className="font-semibold tabular-nums">{formatCurrency(fund.balance)}</span>
            </Link>
          ))}
          {activeFund === "bank" && <CashbookAccountPicker accounts={accounts} accountId={params.account ?? ""} />}
        </nav>
        <div className="ml-auto">
          <CashbookActions bankAccounts={entryAccounts} cashBalance={data.cash.balance} fund={activeFund} accountId={params.account} />
        </div>
      </div>

      <dl title={periodHint} className="mb-3 grid grid-cols-4 rounded-card border border-border bg-surface max-lg:hidden">
        {period.map((item) => (
          <div key={item.key} className="border-r border-border-soft px-4 py-3 text-right last:border-r-0">
            <dt className="text-xs font-medium text-slate-500">{t(`cashbook.period.${item.key}`)}</dt>
            <dd className={cn("mt-1 text-xl font-bold tabular-nums", item.tone)}>{formatCurrency(item.value)}</dd>
          </div>
        ))}
      </dl>

      <CashbookFilters values={filterValues} />
      {narrowed && data.total > 0 && (
        <p className="mb-3 text-sm text-slate-500 max-lg:text-[15px]">
          {t("cashbook.listed", { count: data.total, in: formatCurrency(data.listed.in), out: formatCurrency(data.listed.out) })}
        </p>
      )}

      {data.rows.length === 0 ? (
        <div className="bg-surface border border-border rounded-card"><p className="p-10 text-center text-slate-400 text-sm">{t(narrowed || query.timePreset !== "all" ? "cashbook.emptyFiltered" : "cashbook.empty")}</p></div>
      ) : (
        <CashbookTable rows={data.rows} loadMore={{ page, pageCount: data.pageCount, loadPage: loadCashbookPage.bind(null, params) }} />
      )}

      <DesktopPagination>
        <Pagination page={page} pageCount={data.pageCount} total={data.total} pageSize={pageSize} unitLabel={t("cashbook.unitLabel")} />
      </DesktopPagination>
    </>
  );
}
