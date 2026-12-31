"use client";

import { useId, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProductRecordLink } from "@/components/product-record-link";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { MoneyInput } from "@/components/ui/money-input";
import { QuantityInput } from "@/components/ui/quantity-input";
import { cn, formatCurrency } from "@/lib/utils";
import { posLineTotal } from "@/lib/pos/line-price-editor";

interface OrderEditLine {
  productId: string;
  productName: string;
  unitName: string;
  quantity: number;
  unitPrice: number;
}

interface OrderEditLineLabels {
  unit: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
  delete: string;
}

export function OrderEditMobileLineLayout({
  productName,
  unitName,
  unitControl,
  labels,
  quantityControl,
  unitPriceControl,
  lineTotal,
  onDelete,
}: {
  productName: ReactNode;
  unitName: string;
  /** Replaces the plain unit text when the unit can be changed. */
  unitControl?: ReactNode;
  labels: OrderEditLineLabels;
  quantityControl: ReactNode;
  unitPriceControl: ReactNode;
  lineTotal: string;
  onDelete: () => void;
}) {
  const headingId = `${useId()}-product-name`;
  const quantityLabelId = `${headingId}-quantity`;

  return (
    <article
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-border-soft p-3"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="break-words text-sm font-medium">
            {productName}
          </h3>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            <span className="shrink-0">{labels.unit}:</span>
            <span className="min-w-20">{unitControl ?? unitName}</span>
          </div>
        </div>
        <button
          type="button"
          aria-label={labels.delete}
          onClick={onDelete}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-[132px_minmax(0,1fr)]">
        <div
          role="group"
          aria-labelledby={`${headingId} ${quantityLabelId}`}
          className="space-y-1 text-xs font-medium text-slate-500"
        >
          <span id={quantityLabelId} className="block">{labels.quantity}</span>
          {quantityControl}
        </div>
        <label className="min-w-0 space-y-1 text-xs font-medium text-slate-500">
          <span className="block">{labels.unitPrice}</span>
          {unitPriceControl}
        </label>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border-soft pt-3 text-sm">
        <span className="text-slate-500">{labels.lineTotal}</span>
        <span className="tabular-nums font-semibold">{lineTotal}</span>
      </div>
    </article>
  );
}

export function OrderEditMobileLine({
  line,
  unitControl,
  labels,
  inputClassName,
  onQuantityChange,
  onUnitPriceChange,
  onDelete,
}: {
  line: OrderEditLine;
  unitControl?: ReactNode;
  labels: OrderEditLineLabels;
  inputClassName: string;
  onQuantityChange: (quantity: number) => void;
  onUnitPriceChange: (unitPrice: number) => void;
  onDelete: () => void;
}) {
  const t = useTranslations();

  return (
    <OrderEditMobileLineLayout
      productName={(
        <ProductRecordLink
          productId={line.productId}
          unitName={line.unitName}
          deleted={isDeletedProductName(line.productName)}
          newTab
          linkClassName="block text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          {line.productName}
        </ProductRecordLink>
      )}
      unitName={line.unitName}
      unitControl={unitControl}
      labels={labels}
      quantityControl={
        <QuantityInput
          min={0}
          value={line.quantity}
          onChange={onQuantityChange}
          size="sm"
          className="w-[132px]"
          decrementLabel={t("common.decreaseProductQuantity", {
            product: line.productName,
          })}
          inputLabel={t("common.productQuantity", {
            product: line.productName,
          })}
          incrementLabel={t("common.increaseProductQuantity", {
            product: line.productName,
          })}
        />
      }
      unitPriceControl={
        <MoneyInput
          value={line.unitPrice}
          onChange={(value) => onUnitPriceChange(value ?? 0)}
          className={cn(
            inputClassName,
            "w-full text-right min-h-11 min-w-11 sm:min-h-11 sm:min-w-11 md:min-h-11 md:min-w-11",
          )}
        />
      }
      lineTotal={formatCurrency(posLineTotal(line.quantity, line.unitPrice))}
      onDelete={onDelete}
    />
  );
}
