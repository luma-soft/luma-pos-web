import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { encodeRpc } from "@backend/lib/web-rpc/codec";

const storage = new Map();
globalThis.window ??= globalThis;
globalThis.window.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
};

const { clearAllPosBootSnapshots, readPosBootSnapshot, saveOfflineSession } = await import("./pos-boot-snapshot");
const { noteServerChange, refreshOfflineData } = await import("./snapshot-refresh");

const SESSION = { scopeId: "store:user:owner", userId: "user", role: "owner", initialDefaultSort: "" };
const ANSWERS = { pos: { storeId: "store" }, lists: { orderDays: 30, orders: [], customers: [], orderLines: {} }, insights: { storeName: "Shop" } };
const MINUTE = 60_000;
let now;
let asked;

/** Answers like /offline/snapshot, or fails like an unreachable server. */
function server({ down = false } = {}) {
  asked = [];
  globalThis.fetch = async (_url, init) => {
    const { part } = JSON.parse(init.body);
    asked.push(part);
    if (down) throw new TypeError("Failed to fetch");
    return new Response(encodeRpc(ANSWERS[part]));
  };
}

function later(minutes) {
  now += minutes * MINUTE;
  setSystemTime(new Date(now));
  asked.length = 0;
}

beforeEach(async () => {
  now = Date.UTC(2027, 0, 1);
  setSystemTime(new Date(now));
  await clearAllPosBootSnapshots();
  saveOfflineSession(SESSION);
  server();
});
afterEach(() => { setSystemTime(); });

test("opening the app saves the POS data too, without POS ever being opened", async () => {
  await refreshOfflineData(SESSION, "open");
  expect(asked).toEqual(["pos", "lists", "insights"]);
  expect((await readPosBootSnapshot(SESSION.scopeId)).props).toEqual(ANSWERS.pos);
});

test("coming back to the app updates what the timer would still leave alone", async () => {
  await refreshOfflineData(SESSION, "open");
  later(5);
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual([]);
  await refreshOfflineData(SESSION, "open");
  expect(asked).toEqual(["pos", "lists"]);
  later(1);
  await refreshOfflineData(SESSION, "open");
  expect(asked).toEqual([]);
});

test("after a change on the server the timer no longer waits for sales and debts", async () => {
  await refreshOfflineData(SESSION, "open");
  later(0.1);
  noteServerChange();
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual([]);
  later(0.2);
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual(["lists"]);
  later(2);
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual(["pos"]);
  later(3);
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual([]);
});

test("after a failure the timer waits, but opening the app tries at once", async () => {
  server({ down: true });
  await refreshOfflineData(SESSION, "open");
  server();
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual([]);
  await refreshOfflineData(SESSION, "open");
  expect(asked).toEqual(["pos", "lists", "insights"]);
});

test("signing in again after the data was wiped loads it anew", async () => {
  await refreshOfflineData(SESSION, "open");
  await clearAllPosBootSnapshots();
  saveOfflineSession(SESSION);
  asked.length = 0;
  await refreshOfflineData(SESSION, "timer");
  expect(asked).toEqual(["pos", "lists", "insights"]);
});

test("technicians only load what their screens show", async () => {
  await refreshOfflineData({ ...SESSION, role: "technician" }, "open");
  expect(asked).toEqual(["insights"]);
});
