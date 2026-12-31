import "fake-indexeddb/auto";
import { beforeEach, expect, test } from "bun:test";

globalThis.window ??= globalThis;
globalThis.window.addEventListener ??= () => {};
globalThis.window.removeEventListener ??= () => {};
globalThis.window.dispatchEvent ??= () => true;
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

const { enqueuePayment, enqueueReceivable, flushQueuedPayments, getQueuedPayments, queuedAmountForOrder, removeQueuedPayment } = await import("./payment-queue");

const orders = (order) => ({ order, customer: async () => { throw new Error("unexpected customer send"); } });

const SCOPE = "store-1:user-1";

async function queue(amount) {
  await enqueuePayment(SCOPE, {
    orderId: "00000000-0000-4000-8000-000000000001",
    orderCode: "HD001",
    customerId: null,
    customerName: null,
    payload: { orderId: "00000000-0000-4000-8000-000000000001", amount, method: "cash" },
  });
}

beforeEach(async () => {
  for (const entry of await getQueuedPayments(SCOPE)) await removeQueuedPayment(entry.storageId);
});

test("each queued payment gets its own idempotency key and the time it was taken", async () => {
  await queue(10_000);
  await queue(20_000);
  const [first, second] = await getQueuedPayments(SCOPE);
  expect(first.payload.clientRequestId).toMatch(/^web-offline-payment:/);
  expect(first.payload.clientRequestId).not.toBe(second.payload.clientRequestId);
  expect(first.payload.occurredAt).toBeInstanceOf(Date);
});

test("recorded payments leave the queue; a resend reuses the same key", async () => {
  await queue(10_000);
  const sent = [];
  // First attempt: the response is lost after the server recorded it.
  expect(await flushQueuedPayments(SCOPE, orders(async (payload) => { sent.push(payload.clientRequestId); throw new Error("network"); }))).toBe(0);
  expect(await getQueuedPayments(SCOPE)).toHaveLength(1);
  expect(await flushQueuedPayments(SCOPE, orders(async (payload) => { sent.push(payload.clientRequestId); return { ok: true }; }))).toBe(1);
  expect(sent[0]).toBe(sent[1]);
  expect(await getQueuedPayments(SCOPE)).toHaveLength(0);
});

test("a business rejection marks only that payment failed; server errors keep the queue", async () => {
  await queue(10_000);
  await queue(20_000);
  await flushQueuedPayments(SCOPE, orders(async () => ({ ok: false, error: "errors.serverError" })));
  expect((await getQueuedPayments(SCOPE)).every((entry) => !entry.failed)).toBe(true);

  await flushQueuedPayments(SCOPE, orders(async (payload) => payload.amount === 10_000
    ? { ok: false, error: "orders.errors.amountExceedsRemaining" }
    : { ok: true }));
  const rest = await getQueuedPayments(SCOPE);
  expect(rest).toHaveLength(1);
  expect(rest[0].failed).toBe(true);
  expect(rest[0].errorKey).toBe("orders.errors.amountExceedsRemaining");
});

test("a wrong offline report does not hold payments back; a failed send keeps them queued", async () => {
  await queue(10_000);
  navigator.onLine = false;
  expect(await flushQueuedPayments(SCOPE, orders(async () => { throw new Error("network"); }))).toBe(0);
  expect(await getQueuedPayments(SCOPE)).toHaveLength(1);
  expect(await flushQueuedPayments(SCOPE, orders(async () => ({ ok: true })))).toBe(1);
  navigator.onLine = true;
});

test("a payment the server keeps failing on does not hold back later ones", async () => {
  await queue(10_000);
  await queue(20_000);
  expect(await flushQueuedPayments(SCOPE, orders(async (payload) => payload.amount === 10_000
    ? { ok: false, error: "errors.serverError" }
    : { ok: true }))).toBe(1);
  const [left] = await getQueuedPayments(SCOPE);
  expect(left.payload.amount).toBe(10_000);
  expect(left.failed).toBeUndefined();
});

test("customer receipts go through the customer sender with the form's own key", async () => {
  const ORDER = "00000000-0000-4000-8000-000000000001";
  await enqueueReceivable(SCOPE, {
    customerId: "00000000-0000-4000-8000-0000000000c1",
    customerName: "Cô Ngân",
    payload: {
      customerId: "00000000-0000-4000-8000-0000000000c1",
      amount: 50_000,
      method: "cash",
      occurredAt: "2026-12-03T08:00:00.000Z",
      allocations: [{ orderId: ORDER, amount: 30_000 }],
      clientRequestId: "web-receivable:fixed",
    },
  });
  await queue(10_000);
  expect(queuedAmountForOrder(await getQueuedPayments(SCOPE), ORDER)).toBe(40_000);
  const sent = [];
  await flushQueuedPayments(SCOPE, {
    order: async (payload) => { sent.push(["order", payload.clientRequestId]); return { ok: true }; },
    customer: async (payload) => { sent.push(["customer", payload.clientRequestId]); return { ok: true }; },
  });
  expect(sent[0]).toEqual(["customer", "web-receivable:fixed"]);
  expect(sent[1][0]).toBe("order");
  expect(await getQueuedPayments(SCOPE)).toHaveLength(0);
});
