import "fake-indexeddb/auto";
import { beforeEach, expect, test } from "bun:test";

globalThis.window ??= globalThis;
globalThis.window.dispatchEvent ??= () => true;
Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });

const { claimQueuedOrder, flushQueuedOrders } = await import("./order-queue");
const { enqueueOrder, getOutbox, markFailed, removeOutbox } = await import("./pos-store");

const STORE = "00000000-0000-4000-8000-000000000001";
const SCOPE = `${STORE}:user-1:cashier`;
const HOUR = 60 * 60_000;

/** A relay that answers like /api/sync/relay; `submit` and `decide` override single answers. */
function relay({ submit = () => null, decide = () => ({ status: "accepted" }) } = {}) {
  const events = new Map();
  const sent = [];
  globalThis.fetch = async (url, init) => {
    if (init.method === "POST") {
      const body = JSON.parse(init.body);
      sent.push(body);
      const answer = submit(body, sent.length);
      if (answer) return answer;
      events.set(body.eventId, body);
      return Response.json({ ok: true, data: { duplicate: false, position: String(sent.length), eventId: body.eventId, status: "pending" } }, { status: 202 });
    }
    const ids = new URL(url, "http://test").searchParams.get("eventIds").split(",");
    return Response.json({ ok: true, data: { receipts: ids.filter((id) => events.has(id)).map((eventId) => ({ eventId, result: null, errorCode: null, ...decide(events.get(eventId)) })) } });
  };
  return sent;
}

const queueSale = (localId, savedAt = Date.now()) => enqueueOrder(SCOPE, { localId, savedAt, payload: { clientId: localId, items: [] } });
const refusal = (status, error) => Response.json({ ok: false, error }, { status });

beforeEach(async () => {
  for (const item of await getOutbox(SCOPE)) await removeOutbox(SCOPE, item.localId);
});

test("queued sales are sent, even when the browser wrongly reports offline, and leave the queue once recorded", async () => {
  await queueSale("a");
  await queueSale("b");
  const sent = relay();
  expect(await flushQueuedOrders(SCOPE, STORE)).toBe(2);
  expect(sent.map((event) => event.payload.clientId)).toEqual(["a", "b"]);
  expect(await getOutbox(SCOPE)).toHaveLength(0);
});

test("a sale sent late keeps the time it was made", async () => {
  const soldAt = Date.now() - 5 * HOUR;
  await queueSale("late", soldAt);
  await queueSale("now");
  const sent = relay();
  await flushQueuedOrders(SCOPE, STORE);
  expect(sent[0].payload.saleTime).toBe(new Date(soldAt).toISOString());
  expect(sent[1].payload.saleTime).toBeUndefined();
});

test("a late sale the server already received is not refused for its added time", async () => {
  await queueSale("late", Date.now() - 5 * HOUR);
  const sent = relay({ submit: (body) => body.payload.saleTime ? refusal(409, "SYNC_EVENT_ID_REUSED") : null });
  expect(await flushQueuedOrders(SCOPE, STORE)).toBe(1);
  expect(sent).toHaveLength(2);
  expect(sent[0].eventId).toBe(sent[1].eventId);
});

test("a refused sale stays on the device with its reason; the others are recorded", async () => {
  await queueSale("priced");
  await queueSale("fine");
  relay({ decide: (body) => body.payload.clientId === "priced" ? { status: "conflict", errorCode: "pos.errors.pricingChanged" } : { status: "accepted" } });
  expect(await flushQueuedOrders(SCOPE, STORE)).toBe(1);
  const [left] = await getOutbox(SCOPE);
  expect([left.localId, left.failed, left.failReason]).toEqual(["priced", true, "pos.errors.pricingChanged"]);
});

test("an unreachable server, an ended session or a gateway page never fails a sale", async () => {
  await queueSale("a");
  for (const answer of [
    () => { throw new TypeError("Failed to fetch"); },
    () => refusal(401, "UNAUTHORIZED"),
    () => refusal(503, "SYNC_RELAY_UNAVAILABLE"),
    () => new Response("<html>not found</html>", { status: 404 }),
  ]) {
    relay({ submit: answer });
    expect(await flushQueuedOrders(SCOPE, STORE)).toBe(0);
    const [left] = await getOutbox(SCOPE);
    expect(left.failed).toBeUndefined();
  }
});

test("a sale its own checkout is still sending is left to that checkout", async () => {
  await queueSale("open");
  const release = claimQueuedOrder("open");
  const sent = relay();
  expect(await flushQueuedOrders(SCOPE, STORE)).toBe(0);
  expect(sent).toHaveLength(0);
  release();
  expect(await flushQueuedOrders(SCOPE, STORE)).toBe(1);
});

test("marking a sale that is already gone does not bring it back", async () => {
  await queueSale("a");
  await removeOutbox(SCOPE, "a");
  await markFailed(SCOPE, "a", "late answer");
  expect(await getOutbox(SCOPE)).toHaveLength(0);
});
