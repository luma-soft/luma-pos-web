"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ListSearchInput } from "@/components/list-search-filter";
import { MobileGroupedSection } from "@/components/mobile-pushed-screen";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { ORDER_TIME_PRESETS, isOrderDateRangeValid, isOrderTimePreset, resolveOrderTimePreset } from "@/lib/orders/filter-date-range";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { MobileDateRangeRow } from "../../sales/tabs/filter-drawer-sections";
import { LumaWebPicker } from "../../sales/tabs/filter-drawer-shared";
import { MobileDateRangeScreen } from "../../sales/tabs/filter-mobile-screens";
import { CASHBOOK_CATEGORIES, CASHBOOK_STATUSES, DEFAULT_CASHBOOK_PERIOD } from "./cashbook-query";

export type CashbookFilterValues = { q: string; type: string; category: string; status: string; timePreset: string; from: string; to: string };

const SEARCH_DELAY_MS = 300;

/** Search, period, direction, category and status of the cashbook; every change applies at once. */
export function CashbookFilters({ values }: { values: CashbookFilterValues }) {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(values.q);
  const [range, setRange] = useState({ from: values.from, to: values.to });
  const [applied, setApplied] = useState(values);
  // The search this box sent last: its own result coming back must not undo newer typing.
  const [sentSearch, setSentSearch] = useState(values.q);
  const [customOpen, setCustomOpen] = useState(values.timePreset === "custom");
  const [dateScreenOpen, setDateScreenOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Follow the URL when it changes elsewhere, e.g. the browser's back button.
  if (applied !== values) {
    setApplied(values);
    if (values.q !== sentSearch) {
      setSentSearch(values.q);
      setQ(values.q);
    }
    if (applied.timePreset !== values.timePreset) setCustomOpen(values.timePreset === "custom");
    if (applied.from !== values.from || applied.to !== values.to) setRange({ from: values.from, to: values.to });
  }

  function apply(changes: Record<string, string>) {
    if (timer.current) clearTimeout(timer.current);
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries({ q, ...changes })) {
      if (value.trim()) next.set(key, value.trim());
      else next.delete(key);
    }
    setSentSearch(next.get("q") ?? "");
    next.set("tab", "cashbook");
    next.delete("page");
    next.delete("expanded");
    router.replace(`${Routes.Finance}?${next.toString()}`, { scroll: false });
  }

  function search(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value }), SEARCH_DELAY_MS);
  }

  function applyPeriod(preset: string, from = "", to = "") {
    apply({ timePreset: preset === DEFAULT_CASHBOOK_PERIOD ? "" : preset, from: preset === "custom" ? from : "", to: preset === "custom" ? to : "" });
  }

  function pickPeriod(preset: string) {
    setCustomOpen(preset === "custom");
    // A custom period starts from the dates on screen and applies once they are valid.
    if (preset !== "custom") applyPeriod(preset);
    else if (isOrderDateRangeValid(range.from, range.to)) applyPeriod(preset, range.from, range.to);
  }

  function changeRange(next: { from: string; to: string }) {
    setRange(next);
    if (isOrderDateRangeValid(next.from, next.to)) applyPeriod("custom", next.from, next.to);
  }

  const periods = ORDER_TIME_PRESETS.map(({ value }) => ({ value, label: t(`customerProfit.periods.${value}`) }));
  const periodLabel = periods.find((period) => period.value === values.timePreset)?.label;
  const types = (["", "in", "out"] as const).map((value) => ({ value, label: t(`cashbook.typeTabs.${value || "all"}`) }));
  const categories = [
    { value: "", label: t("cashbook.allCategories") },
    ...CASHBOOK_CATEGORIES.map((value) => ({ value, label: t(`cashbook.categories.${value}`) })),
  ];
  const statuses = CASHBOOK_STATUSES.map((value) => ({ value, label: t(`cashbook.status.${value}`) }));
  const setStatus = (value: string) => apply({ status: value === "confirmed" ? "" : value });
  const rangeInvalid = customOpen && !isOrderDateRangeValid(range.from, range.to);

  return (
    <>
      <div className="mb-3 lg:flex lg:flex-wrap lg:items-center lg:gap-2">
        <ListSearchInput
          value={q}
          onChange={(event) => search(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") apply({ q }); }}
          placeholder={t("cashbook.searchPlaceholder")}
          wrapperClassName="lg:w-80"
        />
        <div className="hidden flex-wrap items-center gap-2 lg:flex">
          <Select aria-label={t("cashbook.timeLabel")} value={customOpen ? "custom" : values.timePreset} onValueChange={pickPeriod} options={periods} rootClassName="w-44" />
          {customOpen && (
            <>
              <DateInput type="date" aria-label={t("customerProfit.from")} value={range.from} max={range.to || undefined}
                onChange={(event) => changeRange({ ...range, from: event.target.value })}
                className="h-11 w-40 rounded-lg border border-border bg-surface px-3 text-sm" />
              <DateInput type="date" aria-label={t("customerProfit.to")} value={range.to} min={range.from || undefined}
                onChange={(event) => changeRange({ ...range, to: event.target.value })}
                className="h-11 w-40 rounded-lg border border-border bg-surface px-3 text-sm" />
            </>
          )}
          <div role="group" aria-label={t("cashbook.typeLabel")} className="flex h-11 items-center rounded-lg border border-border bg-surface p-1">
            {types.map((type) => (
              <button key={type.value || "all"} type="button" aria-pressed={values.type === type.value} onClick={() => apply({ type: type.value })}
                className={cn("h-full rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary-500", values.type === type.value ? "bg-primary-600 text-white" : "text-slate-600 hover:bg-surface-2 dark:text-slate-300")}>
                {type.label}
              </button>
            ))}
          </div>
          <Select aria-label={t("cashbook.categoryLabel")} value={values.category} onValueChange={(category) => apply({ category })} options={categories} rootClassName="w-48" />
          <Select aria-label={t("cashbook.status.label")} value={values.status} onValueChange={setStatus} options={statuses} rootClassName="w-44" />
        </div>
        {rangeInvalid && <p role="alert" className="text-xs font-medium text-er max-lg:hidden">{t("mobile.invoices.filters.invalidRange")}</p>}
      </div>

      {/* Phones: the same filters as iOS form rows. */}
      <MobileGroupedSection className="mb-4 lg:hidden">
        <MobileDateRangeRow label={t("cashbook.timeLabel")} valueLabel={periodLabel} from={values.from} to={values.to}
          showRange={values.timePreset !== "all"} onOpen={() => setDateScreenOpen(true)} />
        <LumaWebPicker name="cashbookCategory" ariaLabel={t("cashbook.categoryLabel")} rowLabel={t("cashbook.categoryLabel")}
          value={values.category} options={categories} onChange={(category) => apply({ category })} />
        <LumaWebPicker name="cashbookStatus" ariaLabel={t("cashbook.status.label")} rowLabel={t("cashbook.status.label")}
          value={values.status} options={statuses} onChange={setStatus} />
      </MobileGroupedSection>
      {dateScreenOpen && (
        <MobileDateRangeScreen
          title={t("cashbook.timeLabel")}
          presets={periods}
          preset={values.timePreset}
          from={values.from}
          to={values.to}
          resolvePreset={(preset) => (isOrderTimePreset(preset) ? resolveOrderTimePreset(preset) : null)}
          onApply={({ preset, from, to }) => applyPeriod(preset, from, to)}
          onClose={() => setDateScreenOpen(false)}
        />
      )}
    </>
  );
}
