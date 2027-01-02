import { readSource } from "../../test-support/read-source.mjs";
import { existsSync } from "node:fs";
import { expect, test } from "bun:test";

const loading = readSource("./loading.tsx", import.meta.url);
const outline = readSource("./phone-route-loading.tsx", import.meta.url);

test("phones get the outline of the page being opened, desktop keeps its table placeholder", () => {
  expect(loading).toContain("<PhoneRouteLoading />");
  expect(loading).toContain('<div className="max-lg:hidden');
  expect(outline).toContain("usePathname()");
});

test("every outlined route is a page", () => {
  const routes = [...outline.matchAll(/case "(\/[^"]+)":/g)].map((match) => match[1]);
  expect(routes.length).toBeGreaterThan(15);
  for (const route of routes) expect([route, existsSync(new URL(`.${route}/page.tsx`, import.meta.url))]).toEqual([route, true]);
});

test("tab placeholders are the same ones the route placeholder shows", () => {
  for (const [file, name] of [["stock", "MobileStockSkeleton"], ["movements", "MobileMovementsSkeleton"], ["pricing", "MobilePricingSkeleton"], ["pricing-catalog-content", "MobilePricingSkeleton"]]) {
    expect(readSource(`./inventory/tabs/${file}.tsx`, import.meta.url)).toContain(`<${name} `);
    expect(outline).toContain(`<${name} `);
  }
});
