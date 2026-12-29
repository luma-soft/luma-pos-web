import { purchaseLineDiscountPercent } from "./purchase-line-discount";

interface PurchaseReturnPricingLine {
  purchaseOrderItemId?: string | null;
  unitCost: string | number;
  quantity: string | number;
  unitMultiplier?: string | number | null;
  sourceQuantity?: string | number | null;
  sourceUnitMultiplier?: string | number | null;
  sourceDiscount?: string | number | null;
  sourceDiscountMode?: string | null;
  sourceDiscountInput?: string | number | null;
}

/** Discount a returned line carries over from the receipt line it came from. */
export function purchaseReturnLinePricing(item: PurchaseReturnPricingLine) {
  const unitCost = Number(item.unitCost);
  const sourceQuantity = Number(item.sourceQuantity ?? 0);
  const sourceMultiplier = Number(item.sourceUnitMultiplier) || 1;
  const returnMultiplier = Number(item.unitMultiplier) || 1;
  const rawDiscountPerUnit = !item.purchaseOrderItemId || sourceQuantity <= 0
    ? 0
    : item.sourceDiscountMode === "pct" && item.sourceDiscountInput != null
      ? unitCost * Number(item.sourceDiscountInput) / 100
      : Number(item.sourceDiscount ?? 0) / sourceQuantity * returnMultiplier / sourceMultiplier;
  const discountPerUnit = Math.max(0, Math.min(unitCost, rawDiscountPerUnit));
  return {
    discount: discountPerUnit * Number(item.quantity),
    unitCostAfterDiscount: unitCost - discountPerUnit,
    discountPercent: purchaseLineDiscountPercent({
      quantity: 1,
      unitCost,
      discount: discountPerUnit,
      discountMode: item.sourceDiscountMode,
      discountInput: item.sourceDiscountInput,
    }),
  };
}
