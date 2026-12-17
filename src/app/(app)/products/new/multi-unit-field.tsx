"use client";

import type { ReactNode } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Input, NumberInput, MoneyInput } from "@/components/ui";
import { cn, formatNumber } from "@/lib/utils";
import type { CreateProductInput } from "@/lib/products/create-product-schema";

// One row per unit, like KiotViet's "Hàng cùng loại" table. Below lg each row
// becomes a card and every cell shows its own label.
const ROW_GRID = "grid grid-cols-2 gap-3 lg:grid-cols-[minmax(120px,1fr)_100px_minmax(130px,1fr)_180px_180px_96px_44px] lg:items-center lg:gap-3";
const LOCKED = "bg-surface-2 text-slate-600 dark:text-slate-300";

function Cell({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <span className="mb-1 block text-xs font-semibold text-slate-500 lg:hidden">{label}</span>
      {children}
    </div>
  );
}

export function MultiUnitField() {
  const t = useTranslations();
  const { control, register, watch, setValue } = useFormContext<CreateProductInput>();
  const baseUnit = watch("baseUnit") || "cái";
  const retailPrice = watch("retailPrice") ?? 0;
  const costPrice = watch("costPrice") ?? 0;
  // Combo cost is derived from its components and stays read-only everywhere.
  const costLocked = watch("productKind") === "combo";
  const { fields, append, remove } = useFieldArray({ control, name: "units", keyName: "fieldKey" });

  const labels = {
    unit: t("products.units.unitName"),
    multiplier: t("products.units.multiplier"),
    barcode: t("products.units.barcode"),
    cost: t("products.pricing.costPrice"),
    price: t("products.expand.unitConversion.price"),
    directSale: t("products.units.directSale"),
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2 lg:space-y-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border-soft">
        <div className={cn(ROW_GRID, "hidden bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 lg:grid dark:bg-slate-800/60")}>
          <span>{labels.unit}</span>
          <span className="text-right">{labels.multiplier}</span>
          <span>{labels.barcode}</span>
          <span className="text-right">{labels.cost}</span>
          <span className="text-right">{labels.price}</span>
          <span>{labels.directSale}</span>
          <span />
        </div>

        {/* Base unit: the only row whose cost can be edited. */}
        <div className={cn(ROW_GRID, "rounded-lg bg-slate-50 p-3 lg:rounded-none lg:bg-transparent lg:px-3 lg:py-2 dark:bg-slate-800/50 lg:dark:bg-transparent")}>
          <Cell label={`${t("products.units.baseUnit")} *`} className="col-span-2 lg:col-span-1">
            <Input {...register("baseUnit")} placeholderTx="products.units.baseUnitPlaceholder" aria-label={t("products.units.baseUnit")} />
          </Cell>
          <Cell label={labels.multiplier}>
            <NumberInput value={1} onChange={() => undefined} readOnly className={LOCKED} aria-label={labels.multiplier} />
          </Cell>
          <Cell label={labels.barcode}>
            <span className="flex h-10 items-center px-1 text-sm text-slate-400">—</span>
          </Cell>
          <Cell label={labels.cost}>
            <MoneyInput
              value={watch("costPrice")}
              onChange={(v) => setValue("costPrice", v ?? 0, { shouldDirty: true })}
              suffix={`đ/${baseUnit}`}
              decimals={2}
              min={0}
              readOnly={costLocked}
              className={cn(costLocked && LOCKED)}
              aria-label={`${labels.cost} mỗi ${baseUnit}`}
            />
          </Cell>
          <Cell label={labels.price}>
            <MoneyInput
              value={watch("retailPrice")}
              onChange={(v) => setValue("retailPrice", v ?? 0, { shouldDirty: true })}
              suffix={`đ/${baseUnit}`}
              decimals={2}
              min={0}
              aria-label={`${labels.price} mỗi ${baseUnit}`}
            />
          </Cell>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-700 lg:min-h-0 dark:text-slate-200">
            <Checkbox {...register("baseUnitDirectSale")} />
            <span className="lg:sr-only">{labels.directSale}</span>
          </label>
          <span className="hidden lg:block" />
        </div>

        {fields.map((field, idx) => {
          const unitName = watch(`units.${idx}.unitName`) || "?";
          const multiplier = watch(`units.${idx}.multiplier`) || 1;
          const override = watch(`units.${idx}.priceOverride`) ?? null;
          const convertedPrice = Math.round(retailPrice * multiplier);
          const convertedCost = Math.round(costPrice * multiplier);
          return (
            <div
              key={field.fieldKey}
              className={cn(ROW_GRID, "rounded-lg bg-slate-50 p-3 lg:rounded-none lg:border-t lg:border-border-soft lg:bg-transparent lg:px-3 lg:py-2 dark:bg-slate-800/50 lg:dark:bg-transparent")}
            >
              <Cell label={labels.unit} className="col-span-2 lg:col-span-1">
                <Input {...register(`units.${idx}.unitName`)} placeholderTx="products.units.unitNamePlaceholder" aria-label={labels.unit} />
              </Cell>
              <Cell label={labels.multiplier}>
                <NumberInput
                  value={watch(`units.${idx}.multiplier`)}
                  onChange={(v) => setValue(`units.${idx}.multiplier`, v ?? 1, { shouldDirty: true })}
                  min={0}
                  decimals={4}
                  aria-label={`${labels.multiplier} ${unitName}`}
                  title={t("products.units.multiplierHint", {
                    unit: unitName,
                    count: new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(multiplier),
                    base: baseUnit,
                  })}
                />
              </Cell>
              <Cell label={labels.barcode}>
                <Input {...register(`units.${idx}.barcode`)} placeholderTx="products.fields.barcodePlaceholder" aria-label={`${labels.barcode} ${unitName}`} />
              </Cell>
              <Cell label={labels.cost}>
                {/* Cost always follows the base unit: base cost × conversion. */}
                <MoneyInput
                  value={convertedCost}
                  onChange={() => undefined}
                  readOnly
                  suffix={`đ/${unitName}`}
                  className={LOCKED}
                  title={t("products.units.costLockedHint")}
                  aria-label={`${labels.cost} mỗi ${unitName}`}
                />
              </Cell>
              <Cell label={labels.price}>
                <MoneyInput
                  value={override ?? convertedPrice}
                  // Typing the converted price back (or clearing) returns to the
                  // automatic price, so it keeps following the base price.
                  onChange={(v) => setValue(`units.${idx}.priceOverride`, v == null || Math.round(v) === convertedPrice ? null : v, { shouldDirty: true })}
                  suffix={`đ/${unitName}`}
                  decimals={2}
                  min={0}
                  aria-label={`${labels.price} mỗi ${unitName}`}
                />
                {override != null && (
                  <button
                    type="button"
                    onClick={() => setValue(`units.${idx}.priceOverride`, null, { shouldDirty: true })}
                    className="mt-1 text-xs font-medium text-primary-600 hover:underline"
                  >
                    {t("products.units.useConvertedPrice", { price: formatNumber(convertedPrice) })}
                  </button>
                )}
              </Cell>
              <label className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-700 lg:min-h-0 dark:text-slate-200">
                <Checkbox {...register(`units.${idx}.directSale`)} />
                <span className="lg:sr-only">{labels.directSale}</span>
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => remove(idx)}
                aria-label={t("common.delete")}
                className="min-h-11 min-w-11 justify-self-end lg:min-h-0 lg:min-w-0"
              >
                <Trash2 className="h-4 w-4 text-slate-400" />
              </Button>
            </div>
          );
        })}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => append({ unitName: "", multiplier: 1, barcode: "", priceOverride: null, directSale: true })}
      >
        <Plus className="h-4 w-4" />
        {t("products.units.addUnit")}
      </Button>
    </div>
  );
}
