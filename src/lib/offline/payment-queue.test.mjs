import "fake-indexeddb/auto";
import { beforeEach, expect, test } from "bun:test";

globalThis.window ??= globalThis;
globalThis.window.addEventListener ??= () => {};
globalThis.window.removeEventListener ??= () => {};
globalThis.window.dispatchEvent ??= () => true;
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });

const { enqueuePayment, flushQueuedPayments, getQueuedPayments, removeQueuedPayment } = await import("./payment-queue");

const SCOPE = "store-1:user-1";

async function queue(amount) {
  await enqueuePayment(SCOPE, {
    orderId: "00000000-0000-4000-8000-000000000001",
    orderCode: "HD001",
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
  expect(await flushQueuedPayments(SCOPE, async (payload) => { sent.push(payload.clientRequestId); throw new Error("network"); })).toBe(0);
  expect(await getQueuedPayments(SCOPE)).toHaveLength(1);
  expect(await flushQueuedPayments(SCOPE, async (payload) => { sent.push(payload.clientRequestId); return { ok: true }; })).toBe(1);
  expect(sent[0]).toBe(sent[1]);
  expect(await getQueuedPayments(SCOPE)).toHaveLength(0);
});

test("a business rejection marks only that payment failed; server errors keep the queue", async () => {
  await queue(10_000);
  await queue(20_000);
  await flushQueuedPayments(SCOPE, async () => ({ ok: false, error: "errors.serverError" }));
  expect((await getQueuedPayments(SCOPE)).every((entry) => !entry.failed)).toBe(true);

  await flushQueuedPayments(SCOPE, async (payload) => payload.amount === 10_000
    ? { ok: false, error: "orders.errors.amountExceedsRemaining" }
    : { ok: true });
  const rest = await getQueuedPayments(SCOPE);
  expect(rest).toHaveLength(1);
  expect(rest[0].failed).toBe(true);
  expect(rest[0].errorKey).toBe("orders.errors.amountExceedsRemaining");
});

test("nothing is sent while the device is offline", async () => {
  await queue(10_000);
  navigator.onLine = false;
  let calls = 0;
  expect(await flushQueuedPayments(SCOPE, async () => { calls += 1; return { ok: true }; })).toBe(0);
  navigator.onLine = true;
  expect(calls).toBe(0);
});
