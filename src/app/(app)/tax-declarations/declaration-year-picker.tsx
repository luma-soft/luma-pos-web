"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/select";
import { Routes } from "@/lib/routes";

export function DeclarationYearPicker({ year, firstYear, currentYear }: { year: number; firstYear: number; currentYear: number }) {
  const t = useTranslations("taxDeclarations");
  const router = useRouter();
  const years = Array.from({ length: Math.max(1, currentYear - firstYear + 1) }, (_, index) => currentYear - index);
  return (
    <Select
      value={String(year)}
      onValueChange={(value) => router.push(`${Routes.TaxDeclarations}?year=${value}`)}
      aria-label={t("yearPicker")}
      rootClassName="w-36"
      options={years.map((value) => ({ value: String(value), label: t("yearOf", { year: String(value) }) }))}
    />
  );
}
