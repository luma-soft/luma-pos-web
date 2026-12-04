import { expect, test } from "bun:test";
import { orderDebtEffect } from "./debt-effect";

test("overpaid order lowers debt", () => {
  expect(orderDebtEffect({ total: "1380000", amountPaid: "1610000" })).toBe(-230000);
});

test("debt-deduct returns count, other refunds and cancelled returns do not", () => {
  expect(orderDebtEffect({
    total: 7282000,
    amountPaid: 0,
    returns: [
      { status: "completed", refundMethod: "debt_deduct", totalRefund: "153000" },
      { status: "completed", refundMethod: "cash", totalRefund: "50000" },
      { status: "cancelled", refundMethod: "debt_deduct", totalRefund: "99000" },
    ],
  })).toBe(7129000);
});
