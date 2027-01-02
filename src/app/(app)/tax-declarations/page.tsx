import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { MobileBackButton } from "@/components/mobile-back-button";
import { MobileTopBar } from "@/components/mobile-ui";
import { Text } from "@/components/ui/text";
import { requireStoreRole } from "@/lib/auth/store-context";
import { getAccountingAuxiliaryBooks } from "@/lib/data/accounting";
import { getRawStorePrefs } from "@/lib/data/settings";
import { getTaxDeclarationOverview } from "@/lib/data/tax-declarations";
import { businessDateKey } from "@/lib/dates/business-date";
import { Routes } from "@/lib/routes";
import { BankAccountRegister } from "./bank-account-register";
import { DeclarationOverview } from "./declaration-overview";
import { DeclarationYearPicker } from "./declaration-year-picker";

export const dynamic = "force-dynamic";

const FIRST_YEAR = 2026;

export default async function TaxDeclarationsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const context = await requireStoreRole(["owner", "manager"]);
  const [t, params, prefs] = await Promise.all([getTranslations("taxDeclarations"), searchParams, getRawStorePrefs(context.storeId)]);
  const currentYear = Number(businessDateKey().slice(0, 4));
  const requested = Number(params.year);
  const year = Number.isInteger(requested) && requested >= FIRST_YEAR && requested <= currentYear ? requested : currentYear;
  const now = new Date();
  const [overview, { bankAccounts }] = await Promise.all([
    getTaxDeclarationOverview(context.storeId, prefs.tax, year),
    getAccountingAuxiliaryBooks(context.storeId, now, now),
  ]);
  const unconfigured = prefs.tax.calculationMethod === "unconfigured" || prefs.tax.filingFrequency === "unconfigured";
  const picker = <DeclarationYearPicker year={year} firstYear={FIRST_YEAR} currentYear={currentYear} />;
  return (
    <div className="min-h-full bg-canvas">
      <MobileTopBar leading={<MobileBackButton fallbackHref={Routes.More} />} title={t("title")} subtitle={t("yearOf", { year: String(year) })} />
      <header className="hidden min-h-[64px] items-center justify-between border-b border-border bg-surface px-6 lg:flex">
        <Text as="h1" weight="bold" className="text-2xl" text={t("title")} />
        {picker}
      </header>
      <main className="space-y-5 p-3 sm:p-5 lg:p-6">
        <div className="lg:hidden">{picker}</div>
        {unconfigured ? (
          <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm">
            <AlertTriangle className="h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
            <div>
              <div className="font-bold">{t("unconfiguredTitle")}</div>
              <p className="mt-1 text-slate-500">{t("unconfiguredHint")}</p>
              <Link className="mt-2 inline-flex items-center font-bold max-lg:mt-0 max-lg:min-h-11 text-primary-700 hover:underline" href={`${Routes.Settings}?tab=tax`}>{t("openSettings")}</Link>
            </div>
          </div>
        ) : <DeclarationOverview data={overview} perOccurrence={prefs.tax.filingFrequency === "per_occurrence"} />}
        <BankAccountRegister accounts={bankAccounts} />
      </main>
    </div>
  );
}
