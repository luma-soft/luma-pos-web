import { expect, test } from "bun:test";
import { purchaseLineDiscountPercent } from "./purchase-line-discount.ts";

const line = { quantity: "5", unitCost: "237600", discount: "475200" };

test("works out the rate when the discount was typed as an amount", () => {
  expect(purchaseLineDiscountPercent(line)).toBe(40);
  expect(purchaseLineDiscountPercent({ ...line, discountMode: "vnd", discountInput: null })).toBe(40);
  expect(purchaseLineDiscountPercent({ quantity: 3, unitCost: 100, discount: 100 })).toBe(33.33);
});

test("keeps the typed rate", () => {
  expect(purchaseLineDiscountPercent({ ...line, discountMode: "pct", discountInput: "39.999" })).toBe(39.999);
});

test("has no rate without a discount or a gross amount", () => {
  expect(purchaseLineDiscountPercent({ ...line, discount: "0" })).toBeNull();
  expect(purchaseLineDiscountPercent({ ...line, unitCost: 0 })).toBeNull();
});
