import { expect, test } from "bun:test";
import { pendingDebtOf, pendingDebtTotal, pendingDebts, withPendingDebts } from "./pending-debt";
import { isQueueableSale, queuedSaleAwaitsTransfer, queuedSaleDebt, queuedSaleTotal } from "./queued-sale";

const item = (quantity, unitPrice, extra = {}) => ({ line: { productId: "p", unitName: "cái", quantity, invoiceUnitPrice: unitPrice, ...extra }, net: extra.net ?? unitPrice });
const sale = (items, payment, extra = {}) => ({
  mode: "sale", customerId: "an", items: items.map(({ line }) => line),
  expectedPricing: { lines: items.map(({ net }) => ({ unitPrice: net })) }, payment, ...extra,
});
const queued = (payload, extra = {}) => ({ storageId: "s", scopeId: "x", localId: "s", savedAt: 1, payload, ...extra });
const receipt = (customerId, amount, extra = {}) => ({ kind: "customer", customerId, payload: { amount, allocations: [] }, ...extra });
const invoicePayment = (customerId, amount) => ({ kind: "order", orderId: "o", customerId, payload: { amount } });

test("money collected lowers a debt and goods sold on credit raise it", () => {
  const debts = pendingDebts(
    [queued(sale([item(2, 50_000)], { method: "credit", amount: 0 })), queued(sale([item(1, 80_000)], { method: "cash", amount: 30_000 }))],
    [receipt("an", 60_000), invoicePayment("an", 5_000), invoicePayment(null, 9_000)],
  );
  expect(pendingDebtOf(debts, "an")).toEqual({ collected: 65_000, sold: 150_000 });
  expect(pendingDebtOf(debts, "binh")).toEqual({ collected: 0, sold: 0 });
  expect(pendingDebtTotal(debts)).toBe(85_000);
  const rows = withPendingDebts([{ id: "an", currentDebt: "180000.00" }, { id: "binh", currentDebt: "0.00" }], debts);
  expect(rows.map((row) => Number(row.currentDebt))).toEqual([265_000, 0]);
});

test("entries the server refused and walk-in sales change no debt", () => {
  const debts = pendingDebts(
    [queued(sale([item(1, 50_000)], { method: "credit", amount: 0 }), { failed: true }), queued(sale([item(1, 50_000)], { method: "cash", amount: 50_000 }, { customerId: null }))],
    [receipt("an", 60_000, { failed: true })],
  );
  expect(pendingDebtTotal(debts)).toBe(0);
  const customers = [{ id: "an", currentDebt: "1" }];
  expect(withPendingDebts(customers, pendingDebts([], []))).toBe(customers);
});

test("change handed back is no credit, an overpayment kept is; quotes owe nothing", () => {
  const goods = [item(1, 80_000)];
  expect(queuedSaleDebt(queued(sale(goods, { method: "cash", amount: 100_000 })))).toBe(0);
  expect(queuedSaleDebt(queued(sale(goods, { method: "cash", amount: 100_000, excess: "credit" })))).toBe(-20_000);
  expect(queuedSaleDebt(queued(sale(goods, { method: "credit", amount: 0 }, { mode: "quote" })))).toBe(0);
});

test("a transfer pays like cash, and only it waits for the money to be seen", () => {
  const goods = [item(1, 100_000)];
  const transfer = sale(goods, { method: "bank_transfer", amount: 60_000 });
  expect(queuedSaleDebt(queued(transfer))).toBe(40_000);
  expect(queuedSaleAwaitsTransfer(transfer)).toBe(true);
  for (const payment of [{ method: "cash", amount: 60_000 }, { method: "credit", amount: 0 }]) {
    expect(queuedSaleAwaitsTransfer(sale(goods, payment))).toBe(false);
  }
});

test("the total is the one the cashier saw, else worked out with discount, tax and shipping", () => {
  const payload = sale([item(2, 100_000, { net: 90_000 })], { method: "cash", amount: 0 }, { discount: 30_000, taxRate: 10, shippingFee: 5_000 });
  expect(queuedSaleTotal(queued(payload))).toBe(170_000);
  expect(queuedSaleTotal(queued(payload, { total: 171_234 }))).toBe(171_234);
});

test("a sale is queued only when the server will take it from this cashier", () => {
  const cash = { method: "cash", amount: 0 };
  const plain = sale([item(1, 100_000)], cash);
  const discounted = sale([item(1, 100_000, { net: 90_000, lineDiscount: 10_000 })], cash);
  const repriced = sale([item(1, 90_000, { manualUnitPrice: 90_000 })], cash);
  const manager = { canOverridePrices: true };
  const cashier = { canOverridePrices: false, maxDiscountPercent: 10 };
  for (const payload of [plain, discounted, repriced]) expect(isQueueableSale(payload, manager)).toBe(true);
  expect(isQueueableSale(plain, {})).toBe(true);
  expect(isQueueableSale({ ...plain, payment: { method: "bank_transfer", amount: 100_000 } }, {})).toBe(true);
  expect(isQueueableSale(discounted, cashier)).toBe(true);
  expect(isQueueableSale({ ...discounted, discount: 1_000 }, cashier)).toBe(false);
  expect(isQueueableSale(discounted, {})).toBe(false);
  expect(isQueueableSale(repriced, cashier)).toBe(false);
  for (const extra of [{ posDraftId: "d" }, { source: {} }, { paymentPending: true }, { payment: { method: "card", amount: 1 } }]) {
    expect(isQueueableSale({ ...plain, ...extra }, manager)).toBe(false);
  }
});
