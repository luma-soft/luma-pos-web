import { notFound } from "next/navigation";
import type { DeclarationDocument } from "@/lib/accounting/declaration-form";
import { requireStoreRole } from "@/lib/auth/store-context";
import { getRawStorePrefs } from "@/lib/data/settings";
import { getTaxDeclarationDetail } from "@/lib/data/tax-declarations";

/** The return of a period: the figures frozen when it was prepared, else what the books say now. */
export async function loadDeclaration(periodKey: string) {
  const context = await requireStoreRole(["owner", "manager"]);
  const { tax } = await getRawStorePrefs(context.storeId);
  const detail = await getTaxDeclarationDetail(context.storeId, tax, decodeURIComponent(periodKey));
  if (!detail) notFound();
  // While the period runs, an early saved copy would hide the newer sales.
  const snapshot = detail.state === "running" ? null : detail.saved?.snapshot ?? null;
  const document: DeclarationDocument = {
    periodType: detail.period.periodType,
    periodKey: detail.period.periodKey,
    calculationMethod: snapshot?.calculationMethod ?? tax.calculationMethod,
    form: snapshot?.form ?? detail.form,
    taxpayer: snapshot?.taxpayer ?? detail.taxpayer,
    amendment: snapshot?.amendment ?? 0,
  };
  return { detail, document, frozen: snapshot !== null, household: tax.taxpayerType !== "enterprise" };
}
