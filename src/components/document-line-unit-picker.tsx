"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/select";
import type { LineUnit } from "@/lib/products/document-line-unit";
import { formatNumber } from "@/lib/utils";

/** Unit of a document line; plain text when the product has a single unit. */
export function DocumentLineUnitPicker({
  units,
  value,
  productName,
  onChange,
  size,
}: {
  units: LineUnit[];
  value: string;
  productName: string;
  onChange: (unitName: string) => void;
  /** `sm` for table rows; the default suits touch cards. */
  size?: "sm";
}) {
  const t = useTranslations();
  if (units.length < 2) return value;
  return (
    <Select
      aria-label={`${t("orders.cols.unit")} · ${productName}`}
      size={size}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={size ? undefined : "h-11"}
      rootClassName="w-full"
      menuMinWidth={140}
      options={units.map((unit) => ({
        value: unit.unitName,
        label: unit.unitMultiplier === 1 ? unit.unitName : `${unit.unitName} (×${formatNumber(unit.unitMultiplier)})`,
      }))}
    />
  );
}
