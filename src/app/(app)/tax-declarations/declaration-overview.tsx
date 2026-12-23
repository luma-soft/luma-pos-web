"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Select } from "@/components/ui/select";
import { viDay } from "@/lib/accounting/declaration-form";
import { updateTaxFilingStart } from "@/lib/actions/accounting";
import type { TaxDeclarationOverview } from "@/lib/data/tax-declarations";
import { Routes } from "@/lib/routes";
import { settleAction } from "@/lib/settle-action";
import { formatCurrency } from "@/lib/utils";
import { DeclarationState } from "./declaration-state";
import { periodLabel } from "./period-label";

const FILING_STARTS = ["auto", "every_period", "after_threshold"] as const;

/** A year of returns: what to file next, how the household files, and every period with its figures. */
export function DeclarationOverview({ data, perOccurrence }: { data: TaxDeclarationOverview; perOccurrence: boolean }) {
  const t = useTranslations("taxDeclarations");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [occurrence, setOccurrence] = useState(data.today);
  const open = data.periods.filter((row) => row.form.required && row.ended && row.state !== "filed");
  const openTax = open.reduce((sum, row) => sum + row.form.vatAmount + row.form.pitAmount, 0);
  const next = open[0];
  const total = data.periods.filter((row) => row.form.required).reduce((sum, row) => ({
    vat: sum.vat + row.form.vatAmount, pit: sum.pit + row.form.pitAmount,
  }), { vat: 0, pit: 0 });
  const autoStart = data.previousRevenue > 1_000_000_000 ? "every_period" : "after_threshold";
  const rows = data.periods.toReversed().map((row) => ({
    row,
    // A filed return keeps the figures that were sent.
    figures: row.state === "filed" && row.saved ? row.saved : row.form,
    href: `${Routes.TaxDeclarations}/${row.period.periodKey}`,
  }));
  const number = "px-4 py-3 text-right tabular-nums";
  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <Card label={t("open")} value={open.length === 0 ? t("nothingOpen") : t("openCount", { count: open.length })}
          note={next ? `${periodLabel(t, next.period)}${next.dueDay ? ` · ${t(next.overdue ? "wasDue" : "dueOn", { date: viDay(next.dueDay) })}` : ""}` : t("allFiled")} />
        <Card label={t("openTax")} value={formatCurrency(openTax)} note={t("openTaxNote")} />
        <Card label={t("yearTax", { year: String(data.year) })} value={formatCurrency(total.vat + total.pit)}
          note={t("yearTaxNote", { vat: formatCurrency(total.vat), pit: formatCurrency(total.pit) })} />
      </section>

      {data.household && !perOccurrence && (
        <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-e1 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 id="filing-start-label" className="font-bold">{t("filingStart")}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {t(data.filingStart === "every_period" ? "everyPeriodHint" : "afterThresholdHint")}
              {data.filingStartSetting === "auto" && ` ${t("autoReason", { year: String(data.year - 1), amount: formatCurrency(data.previousRevenue) })}`}
            </p>
            {error && <p role="alert" className="mt-1 text-sm font-medium text-er">{error}</p>}
          </div>
          <Select
            value={data.filingStartSetting}
            disabled={pending}
            aria-labelledby="filing-start-label"
            rootClassName="w-full shrink-0 lg:w-80"
            menuMinWidth={320}
            wrapLabel
            onValueChange={(value) => startTransition(async () => {
              const result = await settleAction(updateTaxFilingStart(value as (typeof FILING_STARTS)[number]));
              setError(result.ok ? "" : t("actionFailed"));
              if (result.ok) router.refresh();
            })}
            options={FILING_STARTS.map((value) => ({
              value,
              label: value === "auto" ? t("start.auto", { choice: t(`start.${autoStart}`) }) : t(`start.${value}`),
            }))}
          />
        </section>
      )}

      {data.revenueNotice && (
        <p className="rounded-card border border-border bg-surface p-4 text-sm">
          {t("revenueNotice", { date: viDay(data.revenueNotice.dueDay), amount: formatCurrency(data.revenueNotice.revenue) })}
        </p>
      )}

      <section className="overflow-hidden rounded-card border border-border bg-surface shadow-e1">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h2 className="flex items-center gap-2 font-bold"><FileCheck2 className="h-5 w-5 text-primary-700" aria-hidden="true" />{t("returns")}</h2>
          {perOccurrence && (
            <div className="flex items-center gap-2">
              <DateInput type="date" value={occurrence} max={data.today} aria-label={t("occurrenceDate")} onChange={(event) => setOccurrence(event.target.value)} className="h-10 w-44" />
              <Button disabled={!occurrence} onClick={() => router.push(`${Routes.TaxDeclarations}/${occurrence}`)}>{t("openReturn")}</Button>
            </div>
          )}
        </div>
        {data.periods.length === 0 ? <p className="border-t border-border p-10 text-center text-sm text-slate-500">{t("empty")}</p> : (
          <>
          <ul className="lg:hidden">
            {rows.map(({ row, figures, href }) => (
              <li key={row.period.periodKey} className="border-t border-border">
                <Link href={href} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-bold text-primary-700">{periodLabel(t, row.period)}</div>
                    <DeclarationState state={row.state} overdue={row.overdue} />
                    <div className="text-xs text-slate-500">{t("revenue")} {formatCurrency(figures.revenue)}</div>
                    {row.form.required && row.dueDay && <div className="text-xs text-slate-500">{t("dueOn", { date: viDay(row.dueDay) })}</div>}
                    {row.state === "filed" && row.outdated && <div className="text-xs font-medium text-warn">{t("changedAfterFiling")}</div>}
                  </div>
                  <div className="shrink-0 font-bold tabular-nums">{formatCurrency(figures.vatAmount + figures.pitAmount)}</div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[920px] text-sm">
              <thead className="bg-surface-2 text-xs font-bold text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left">{t("period")}</th>
                  <th scope="col" className="px-4 py-3 text-left">{t("status")}</th>
                  {[t("revenue"), t("vat"), t("pit"), t("totalTax")].map((label) => <th key={label} scope="col" className="px-4 py-3 text-right">{label}</th>)}
                  <th scope="col" className="px-4 py-3 text-left">{t("dueDay")}</th>
                  <th scope="col" className="w-12"><span className="sr-only">{t("openReturn")}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ row, figures, href }) => (
                    <tr key={row.period.periodKey} className="relative border-t border-border hover:bg-surface-2">
                      <th scope="row" className="px-4 py-3 text-left font-bold">
                        <Link href={href} className="text-primary-700 after:absolute after:inset-0 hover:underline">{periodLabel(t, row.period)}</Link>
                        {row.form.coversFrom !== row.period.from && <div className="text-xs font-medium text-slate-500">{t("coversFrom", { date: viDay(row.form.coversFrom) })}</div>}
                        {row.state === "filed" && row.outdated && <div className="text-xs font-medium text-warn">{t("changedAfterFiling")}</div>}
                      </th>
                      <td className="px-4 py-3"><DeclarationState state={row.state} overdue={row.overdue} /></td>
                      <td className={number}>{formatCurrency(figures.revenue)}</td>
                      <td className={number}>{formatCurrency(figures.vatAmount)}</td>
                      <td className={number}>{formatCurrency(figures.pitAmount)}</td>
                      <td className={`${number} font-bold`}>{formatCurrency(figures.vatAmount + figures.pitAmount)}</td>
                      <td className="px-4 py-3">{row.form.required && row.dueDay ? viDay(row.dueDay) : "—"}</td>
                      <td className="pr-4 text-right"><ChevronRight className="inline h-4 w-4 text-slate-400" aria-hidden="true" /></td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </>
  );
}

function Card({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-4 shadow-e1">
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{note}</div>
    </div>
  );
}
