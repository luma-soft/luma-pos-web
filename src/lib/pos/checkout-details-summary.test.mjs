import { expect, test } from "bun:test";
import { checkoutDetailsSummary, formatCheckoutTime } from "./checkout-details-summary";

const money = (amount) => `${amount}đ`;

test("names the fields while none is set", () => {
  expect(checkoutDetailsSummary([{ label: "Giờ bán", value: "" }, { label: "Giảm giá", amount: 0 }], money)).toBe("Giờ bán · Giảm giá");
});

test("shows only the values that were set", () => {
  expect(checkoutDetailsSummary([
    { label: "Giờ bán", value: formatCheckoutTime("2027-01-01T09:30") },
    { label: "Giảm giá", amount: 0 },
    { label: "Phí giao hàng", amount: 30000 },
  ], money)).toBe("01/01/2027 09:30 · Phí giao hàng 30000đ");
  expect(formatCheckoutTime(null)).toBe("");
});
