export interface PurchaseDiscountLine {
  quantity: string | number;
  unitCost: string | number;
  discount: string | number;
  discountMode?: string | null;
  discountInput?: string | number | null;
}

/**
 * Discount rate of a receipt line: the rate as typed, or the rate worked out
 * from the amount when the discount was typed in đồng. Null without a discount.
 */
export function purchaseLineDiscountPercent(item: PurchaseDiscountLine): number | null {
  const discount = Number(item.discount);
  if (!(discount > 0)) return null;
  if (item.discountMode === "pct" && item.discountInput != null) return Number(item.discountInput);
  const gross = Number(item.quantity) * Number(item.unitCost);
  return gross > 0 ? Math.round((discount / gross) * 10_000) / 100 : null;
}
