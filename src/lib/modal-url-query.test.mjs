import { afterEach, expect, test } from "bun:test";
import { getModalUrlAhead, modalRouteKey, setRouterRefreshing, settleModalUrl, subscribeModalUrl, updateModalUrlQuery } from "./modal-url-query";

const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

function createWindow(initialUrl) {
  let href = initialUrl;
  const events = [];
  const listeners = {};
  globalThis.window = {
    location: {
      get href() { return href; },
      get pathname() { return new URL(href).pathname; },
      get search() { return new URL(href).search; },
      get hash() { return new URL(href).hash; },
    },
    addEventListener(type, listener) { listeners[type] = listener; },
    removeEventListener(type) { delete listeners[type]; },
    history: {
      pushState(state, _unused, target) {
        events.push({ method: "push", state, target });
        href = new URL(target, href).href;
      },
      replaceState(state, _unused, target) {
        events.push({ method: "replace", state, target });
        href = new URL(target, href).href;
      },
    },
  };
  const goBack = (target) => { href = new URL(target, href).href; listeners.popstate?.(); };
  const goTo = (target) => { href = new URL(target, href).href; };
  return { events, goBack, goTo, get url() { return new URL(href); } };
}

test("opening local detail changes only overlay fields and retains page and hash", () => {
  const win = createWindow("https://example.test/partners?tab=customers&page=3&q=Anh#list");
  updateModalUrlQuery({ detailCustomerId: "customer-2", detailSupplierId: null }, "push");
  expect(win.events).toEqual([{ method: "push", state: null, target: "/partners?tab=customers&page=3&q=Anh&detailCustomerId=customer-2#list" }]);
  expect(win.url.searchParams.get("q")).toBe("Anh");
  expect(win.url.searchParams.get("page")).toBe("3");
});

test("closing a selected overlay only updates the URL without a navigation request", () => {
  const win = createWindow("https://example.test/inventory?tab=purchases&page=4&detailPurchaseId=123#bottom");
  updateModalUrlQuery({ detailPurchaseId: null });
  expect(win.events).toEqual([{ method: "replace", state: null, target: "/inventory?tab=purchases&page=4#bottom" }]);
  expect(win.url.searchParams.has("detailPurchaseId")).toBe(false);
});

test("no URL update occurs if overlay state already matches", () => {
  const win = createWindow("https://example.test/sales?tab=orders&q=a");
  updateModalUrlQuery({ detailOrderId: null });
  expect(win.events).toEqual([]);
});

const list = modalRouteKey("/partners", "?tab=suppliers");

test("a modal change is readable at once and dropped when the router moves on", () => {
  createWindow("https://example.test/partners?tab=suppliers");
  let told = 0;
  const unsubscribe = subscribeModalUrl(() => { told += 1; });
  updateModalUrlQuery({ detailSupplierId: "s1" }, "push");
  expect(getModalUrlAhead()).toEqual({ from: list, query: "tab=suppliers&detailSupplierId=s1" });
  expect(told).toBe(1);
  settleModalUrl(list); // the router is still held back
  expect(getModalUrlAhead()).not.toBeNull();
  settleModalUrl(modalRouteKey("/partners", "?tab=suppliers&detailSupplierId=s1"));
  expect(getModalUrlAhead()).toBeNull();
  unsubscribe();
});

test("closing or going back before the router caught up closes the modal", () => {
  const win = createWindow("https://example.test/partners?tab=suppliers");
  const unsubscribe = subscribeModalUrl(() => {});
  updateModalUrlQuery({ detailSupplierId: "s1" }, "push");
  updateModalUrlQuery({ detailSupplierId: null });
  expect(getModalUrlAhead()).toBeNull();
  updateModalUrlQuery({ detailSupplierId: "s2" }, "push");
  win.goBack("/partners?tab=suppliers");
  expect(getModalUrlAhead()).toBeNull();
  updateModalUrlQuery({ detailSupplierId: "s3" }, "push");
  win.goBack("/inventory");
  expect(getModalUrlAhead()).toBeNull();
  unsubscribe();
});

test("nothing is kept once no modal reads it", () => {
  createWindow("https://example.test/partners?tab=suppliers");
  updateModalUrlQuery({ detailSupplierId: "s1" }, "push");
  expect(getModalUrlAhead()).toBeNull();
  const unsubscribe = subscribeModalUrl(() => {});
  updateModalUrlQuery({ detailSupplierId: "s2" }, "push");
  unsubscribe();
  expect(getModalUrlAhead()).toBeNull();
});

test("during a background refresh the router hears of the modal only afterwards", () => {
  const win = createWindow("https://example.test/partners?tab=suppliers");
  const unsubscribe = subscribeModalUrl(() => {});
  setRouterRefreshing(true);
  updateModalUrlQuery({ detailSupplierId: "s1" }, "push");
  expect(win.events.at(-1)).toEqual({ method: "push", state: { __NA: true }, target: "/partners?tab=suppliers&detailSupplierId=s1" });
  expect(getModalUrlAhead()?.query).toBe("tab=suppliers&detailSupplierId=s1");
  win.goTo("/partners?tab=suppliers"); // the finished refresh writes the router's URL
  setRouterRefreshing(false);
  expect(win.events.at(-1)).toEqual({ method: "replace", state: null, target: "/partners?tab=suppliers&detailSupplierId=s1" });
  unsubscribe();
});
