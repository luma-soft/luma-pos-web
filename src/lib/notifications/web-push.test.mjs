import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { notificationHref } from "../../app/(app)/notifications/notification-actions";
import { readRegistration, registrationIsStale, sameKey } from "./web-push-client";

const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
const ID = "00000000-0000-4000-8000-000000000011";

/** Runs public/sw.js with these open app windows. */
function worker(windows = []) {
  const listeners = {};
  const shown = [];
  const opened = [];
  const self = {
    addEventListener: (type, listener) => { listeners[type] = listener; },
    location: { origin: "https://pos.test" },
    registration: { showNotification: async (title, options) => { shown.push({ title, options }); } },
    clients: { matchAll: async () => windows, openWindow: async (url) => { opened.push(url); } },
  };
  new Function("self", "caches", "fetch", source)(self, {}, async () => new Response());
  const fire = async (type, event) => {
    let done;
    listeners[type]({ ...event, waitUntil: (promise) => { done = promise; } });
    await done;
  };
  return {
    shown,
    opened,
    push: (data) => fire("push", { data }),
    tap: (open) => fire("notificationclick", { notification: { data: { open }, close() {} } }),
  };
}

/** An open app window; `answers` is whether its page reacts to the worker. */
function appWindow(answers) {
  const messages = [];
  const navigated = [];
  const client = {
    messages,
    navigated,
    focus: async () => client,
    navigate: async (url) => { navigated.push(url); },
    postMessage: (message, ports) => {
      messages.push(message);
      if (answers) ports?.[0]?.postMessage("opened");
    },
  };
  return client;
}

describe("service worker notifications", () => {
  test("shows the text from the backend and tells the open app", async () => {
    const app = appWindow(true);
    const sw = worker([app]);
    const open = { target: "invoices", entityType: "order", id: ID };
    await sw.push({ json: () => ({ title: "Tiền về", body: "Mở app", tag: "event:1", open }) });
    expect(sw.shown).toEqual([{ title: "Tiền về", options: { body: "Mở app", icon: "/icon-192.png", tag: "event:1", data: { open } } }]);
    expect(app.messages).toEqual([{ type: "notification-received" }]);
  });

  test("a push without readable text still shows a notification", async () => {
    const sw = worker();
    await sw.push({ json: () => { throw new SyntaxError("not json"); } });
    await sw.push(null);
    expect(sw.shown.map(({ title }) => title)).toEqual(["Hải Đăng POS", "Hải Đăng POS"]);
  });

  test("a tap opens the closed app on what the notification is about", async () => {
    const sw = worker();
    await sw.tap({ target: "invoices", entityType: "order", id: ID });
    await sw.tap(null);
    expect(sw.opened).toEqual([`/notifications/open?target=invoices&entityType=order&id=${ID}`, "/notifications"]);
  });

  test("a tap moves the running app without reloading it, and loads the screen when it does not answer", async () => {
    const live = appWindow(true);
    await worker([live]).tap({ target: "inventory" });
    expect(live.messages).toEqual([{ type: "open-notification", url: "/notifications/open?target=inventory" }]);
    expect(live.navigated).toEqual([]);

    const frozen = appWindow(false);
    await worker([frozen]).tap({ target: "inventory" });
    expect(frozen.navigated).toEqual(["/notifications/open?target=inventory"]);
  });
});

test("supplier debt opens the supplier, not a customer", () => {
  expect(notificationHref({ target: "debt", entityType: "supplier", id: ID })).toContain("tab=suppliers");
});

describe("device registration", () => {
  const now = Date.UTC(2027, 0, 2);
  const current = { userId: "u1", endpoint: "https://web.push.apple.com/a", locale: "vi" };

  test("is renewed daily and for a new user, subscription or language", () => {
    expect(registrationIsStale({ ...current, at: now - 1000 }, current, now)).toBe(false);
    expect(registrationIsStale({ ...current, at: now - 25 * 3_600_000 }, current, now)).toBe(true);
    for (const change of [{ userId: "u2" }, { endpoint: "https://web.push.apple.com/b" }, { locale: "en" }]) {
      expect(registrationIsStale({ ...current, at: now }, { ...current, ...change }, now)).toBe(true);
    }
  });

  test("damaged saved data counts as never switched on", () => {
    expect(readRegistration(JSON.stringify({ ...current, at: now }))).toEqual({ ...current, at: now });
    for (const raw of [null, "{", "1", JSON.stringify({ userId: "u1" })]) expect(readRegistration(raw)).toBeNull();
  });

  test("recognises the server key a subscription was made with", () => {
    const key = new Uint8Array([251, 255, 1, 2]);
    expect(sameKey(key.buffer, "-_8BAg")).toBe(true);
    expect(sameKey(key.buffer, "-_8BAw")).toBe(false);
    expect(sameKey(null, "-_8BAg")).toBe(false);
  });
});
