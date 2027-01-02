import { expect, test } from "bun:test";
import {
  markRouteFetched, markRoutesChanged, markRouteWarmed, ROUTER_CACHE_MS, routeFetchedAt, routeFreshnessKey,
  routerCacheEmptied, subscribeRouterCacheEmptied,
} from "./route-freshness";

test("a refresh keeps the age of its own screen only and tells the tab bar", () => {
  let told = 0;
  const stop = subscribeRouterCacheEmptied(() => { told += 1; });
  markRouteFetched("/sales", 1_000);
  markRouteFetched("/dashboard", 2_000);
  routerCacheEmptied("/sales");
  expect(routeFetchedAt("/sales")).toBe(1_000);
  expect(routeFetchedAt("/dashboard")).toBeUndefined();
  expect(told).toBe(1);
  stop();
  routerCacheEmptied("/sales");
  expect(told).toBe(1);
});

test("a screen loaded ahead is new only when the router no longer keeps an older one", () => {
  markRouteFetched("/more", 1_000);
  markRouteWarmed("/more", 1_000 + ROUTER_CACHE_MS - 1);
  expect(routeFetchedAt("/more")).toBe(1_000);
  markRouteWarmed("/more", 1_000 + ROUTER_CACHE_MS);
  expect(routeFetchedAt("/more")).toBe(1_000 + ROUTER_CACHE_MS);
  routerCacheEmptied("/");
  markRouteWarmed("/more", 5_000);
  expect(routeFetchedAt("/more")).toBe(5_000);
});

test("after a sale every kept screen is due for a reload, also when it is loaded ahead again", () => {
  markRouteFetched("/sales");
  markRoutesChanged();
  expect(routeFetchedAt("/sales")).toBe(0);
  markRouteWarmed("/sales");
  expect(routeFetchedAt("/sales")).toBe(0);
});

test("the key names the screen with its filters", () => {
  expect(routeFreshnessKey("/sales", "")).toBe("/sales");
  expect(routeFreshnessKey("/sales", "tab=returns")).toBe("/sales?tab=returns");
});
