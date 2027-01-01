import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BookText, ChevronLeft, Download, Printer } from "lucide-react";
import { MobileBackButton } from "@/components/mobile-back-button";
import { MobileTopBar } from "@/components/mobile-ui";
import { buttonVariants } from "@/components/ui/button-variants";
import { viDay, lastDay } from "@/lib/accounting/declaration-form";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";
import { DeclarationState } from "../declaration-state";
import { periodLabel } from "../period-label";
import { DeclarationActions } from "./declaration-actions";
import { DeclarationPaper } from "./declaration-paper";
import { DeclarationXmlPanel } from "./declaration-xml-panel";
import { loadDeclaration } from "./load-declaration";
import { wardOption } from "./ward-option";

export const dynamic = "force-dynamic";

const card = "rounded-card border border-border bg-surface p-4 shadow-e1";

export default async function DeclarationPage({ params }: { params: Promise<{ period: string }> }) {
  const [{ detail, document, frozen, household, ward, xmlProblem }, t] = await Promise.all([loadDeclaration((await params).period), getTranslations("taxDeclarations")]);
  const { form } = document;
  const { saved } = detail;
  const title = t("returnTitle", { period: periodLabel(t, detail.period) });
  const base = `${Routes.TaxDeclarations}/${detail.period.periodKey}`;
  const rows: Array<{ code: string; label: string; value: number; note?: string }> = [
    { code: "[11]", label: t("fields.revenue"), value: form.revenue },
    { code: "[14]", label: t("fields.vat"), value: form.vatAmount },
    { code: "[16]", label: t("fields.deducted"), value: form.deductedRevenue, note: t("fields.deductedNote", { left: formatCurrency(form.deductionLeft) }) },
    ...(form.pitCut > 0 ? [
      { code: "PL", label: t("fields.pitBeforeCut"), value: form.pitBeforeCut },
      { code: "PL", label: t("fields.pitCut", { percent: form.pitCutPercent }), value: form.pitCut },
    ] : []),
    { code: "[17]", label: t(form.pitProvisional ? "fields.pitProvisional" : "fields.pit"), value: form.pitAmount },
  ];
  const notices = [
    !household && t("notice.enterprise"),
    detail.state === "running" && t("notice.running", { date: viDay(lastDay(detail.period.toExclusive)) }),
    detail.state === "not_due" && t("notice.notDue", { amount: formatCurrency(form.cumulativeRevenue) }),
    form.crossesThreshold && t("notice.crosses", { date: viDay(form.coversFrom) }),
    form.unclassifiedRevenue >= 1 && t("notice.unclassified", { amount: formatCurrency(form.unclassifiedRevenue) }),
    detail.state !== "running" && detail.outdated && t(detail.state === "filed" ? "notice.changedAfterFiling" : "notice.outdated", { revenue: formatCurrency(detail.form.revenue), tax: formatCurrency(detail.form.vatAmount + detail.form.pitAmount) }),
    detail.state === "filed" && !frozen && t("notice.oldReturn"),
    (!document.taxpayer.name || !document.taxpayer.taxCode) && t("notice.taxpayer"),
  ].filter((text): text is string => Boolean(text));
  return (
    <div className="min-h-full bg-canvas">
      <MobileTopBar leading={<MobileBackButton fallbackHref={`${Routes.TaxDeclarations}?year=${detail.period.year}`} />} title={title} subtitle={t("title")} />
      <header className="hidden min-h-[64px] items-center gap-3 border-b border-border bg-surface px-6 lg:flex">
        <Link href={`${Routes.TaxDeclarations}?year=${detail.period.year}`} aria-label={t("back")} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-surface-2"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></Link>
        <h1 className="text-2xl font-bold">{title}</h1>
        <DeclarationState state={detail.state} overdue={detail.overdue} />
      </header>
      <main className="space-y-4 p-3 sm:p-5 lg:p-6">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
          <section className={card}>
            <h2 className="font-bold">{t("figures")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("covers", { from: viDay(form.coversFrom), to: viDay(lastDay(form.toExclusive)) })}</p>
            <dl className="mt-3 text-sm">
              {rows.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 border-t border-border py-2.5">
                  <dt className="flex min-w-0 items-baseline gap-2"><span className="w-8 shrink-0 text-xs font-bold text-slate-500">{row.code}</span><span>{row.label}{row.note && <span className="block text-xs text-slate-500">{row.note}</span>}</span></dt>
                  <dd className="shrink-0 font-semibold tabular-nums">{formatCurrency(row.value)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t border-border pt-3 text-base font-bold"><dt>{t("fields.total")}</dt><dd className="tabular-nums">{formatCurrency(form.vatAmount + form.pitAmount)}</dd></div>
            </dl>
          </section>
          <section className={cn(card, "space-y-3 text-sm")}>
            <div className="flex items-center justify-between gap-3"><h2 className="text-base font-bold">{t("filing")}</h2><span className="lg:hidden"><DeclarationState state={detail.state} overdue={detail.overdue} /></span></div>
            {form.required && detail.dueDay && <p>{t(detail.overdue ? "wasDue" : "dueOn", { date: viDay(detail.dueDay) })}</p>}
            {saved?.submittedAt && detail.state === "filed" && <p className="text-slate-500">{t("filedOn", { date: saved.submittedAt.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) })}{saved.authorityReference && ` · ${t("referenceValue", { reference: saved.authorityReference })}`}</p>}
            {notices.map((text) => <p key={text} className="rounded-lg bg-warn/10 px-3 py-2 text-warn">{text}</p>)}
            <DeclarationActions periodKey={detail.period.periodKey} declarationId={saved?.id ?? null} status={saved?.status ?? null} state={detail.state} canPrepare={detail.ended && detail.form.required && detail.form.unclassifiedRevenue < 1} outdated={detail.outdated || !frozen} />
            <div className="flex gap-2 border-t border-border pt-3">
              <a href={`${base}/export`} download className={cn(buttonVariants({ variant: "outline" }), "flex-1")}><Download aria-hidden="true" />{t("excel")}</a>
              <Link href={`${base}/print`} className={cn(buttonVariants({ variant: "outline" }), "flex-1")}><Printer aria-hidden="true" />{t("print")}</Link>
            </div>
            {household && form.required && detail.ended && <DeclarationXmlPanel href={`${base}/xml`} ward={ward && wardOption(ward)} problem={xmlProblem} />}
            <Link href={`${Routes.Accounting}?tab=revenue&period=custom&from=${detail.period.from}&to=${lastDay(detail.period.toExclusive)}`} className={cn(buttonVariants({ variant: "outline" }), "w-full max-lg:hidden")}><BookText aria-hidden="true" />{t("openBook")}</Link>
          </section>
        </div>
        <section className={cn(card, "text-sm")}>
          <h2 className="text-base font-bold">{t("steps.title")}</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            <li>{t.rich("steps.signIn", { link: (chunks) => <a href="https://dichvucong.gdt.gov.vn" target="_blank" rel="noreferrer" className="font-semibold text-primary-700 hover:underline">{chunks}</a> })}</li>
            <li>{t("steps.choose")}</li>
            <li>{t("steps.upload")}</li>
            <li>{t("steps.check")}</li>
            <li>{t("steps.send")}</li>
          </ol>
          <h3 className="mt-3 font-semibold">{t("steps.byHand")}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            <li>{t("steps.fill")}</li>
            {form.pitCut > 0 && <li>{t("steps.appendix")}</li>}
          </ul>
        </section>
        <section className="overflow-x-auto rounded-card border border-border bg-white p-4 shadow-e1 sm:p-6"><div className="min-w-[1000px]"><DeclarationPaper document={document} /></div></section>
      </main>
    </div>
  );
}
