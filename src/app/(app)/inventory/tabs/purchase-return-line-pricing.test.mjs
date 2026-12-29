import { expect, test } from "bun:test";
import { purchaseReturnLinePricing } from "./purchase-return-line-pricing.ts";

const line = {
  purchaseOrderItemId: "receipt-line", unitCost: "237600", quantity: "2", unitMultiplier: "1",
  sourceQuantity: "5", sourceUnitMultiplier: "1", sourceDiscount: "475200", sourceDiscountMode: "vnd", sourceDiscountInput: null,
};

test("works out the rate when the receipt discount was typed as an amount", () => {
  expect(purchaseReturnLinePricing(line)).toEqual({ discount: 190080, unitCostAfterDiscount: 142560, discountPercent: 40 });
});

test("keeps the typed rate", () => {
  expect(purchaseReturnLinePricing({ ...line, sourceDiscountMode: "pct", sourceDiscountInput: "12.5" }).discountPercent).toBe(12.5);
});

test("returning in another unit keeps the rate of the receipt", () => {
  // Bought 1 box of 10 for 100.000 less 20.000, returning single pieces of 10.000.
  const pricing = purchaseReturnLinePricing({
    ...line, unitCost: "10000", quantity: "3", sourceQuantity: "1", sourceUnitMultiplier: "10", sourceDiscount: "20000",
  });
  expect(pricing).toEqual({ discount: 6000, unitCostAfterDiscount: 8000, discountPercent: 20 });
});

test("has no rate without a discount or a source receipt", () => {
  expect(purchaseReturnLinePricing({ ...line, sourceDiscount: "0" }).discountPercent).toBeNull();
  expect(purchaseReturnLinePricing({ ...line, purchaseOrderItemId: null }).discountPercent).toBeNull();
});
