import { expect, test } from "bun:test";
import { shouldRefreshDeferredAppPath, shouldRefreshOnResume } from "./deferred-app-route-refresh";

test("waits until a saved product modal has returned to the target list", () => {
  expect(shouldRefreshDeferredAppPath({
    routeChanged: true,
    pendingPath: "/inventory",
    currentPath: "/products/product-id",
    modalOpen: false,
  })).toBe(false);

  expect(shouldRefreshDeferredAppPath({
    routeChanged: true,
    pendingPath: "/inventory",
    currentPath: "/inventory",
    modalOpen: true,
  })).toBe(false);

  expect(shouldRefreshDeferredAppPath({
    routeChanged: true,
    pendingPath: "/inventory",
    currentPath: "/inventory",
    modalOpen: false,
  })).toBe(true);
});

test("does not refresh on the initial route render", () => {
  expect(shouldRefreshDeferredAppPath({
    routeChanged: false,
    pendingPath: "/inventory",
    currentPath: "/inventory",
    modalOpen: false,
  })).toBe(false);
});

test("refreshes a stale list after the app was in the background, never typed-in work", () => {
  const base = { age: 60_000, staleAfter: 30_000, currentPath: "/sales", modalOpen: false, editing: false };
  expect(shouldRefreshOnResume(base)).toBe(true);
  expect(shouldRefreshOnResume({ ...base, currentPath: "/news" })).toBe(true);
  expect(shouldRefreshOnResume({ ...base, age: 5_000 })).toBe(false);
  expect(shouldRefreshOnResume({ ...base, modalOpen: true })).toBe(false);
  expect(shouldRefreshOnResume({ ...base, editing: true })).toBe(false);
  for (const currentPath of ["/pos", "/purchases/new", "/orders/1/edit", "/orders/merge", "/products/new"]) {
    expect(shouldRefreshOnResume({ ...base, currentPath })).toBe(false);
  }
});
