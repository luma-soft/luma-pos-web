import { readSource } from "../../../test-support/read-source.mjs";
import { expect, test } from "bun:test";
// The phone dashboard lives in MobileDashboardView (shared with the offline Overview).
const mobile = readSource("./mobile-dashboard.tsx", import.meta.url);
const page = readSource("./page.tsx", import.meta.url);
const desktop = page.slice(page.indexOf('<div className="hidden space-y-5'));
test("mobile recent sales match the two-row native presentation", () => {
  expect(mobile).toContain("data.recentOrders.slice(0, 2)");
  expect(mobile).toContain("order.customerName || t");
  expect(mobile).toContain("order.code");
  expect(mobile).toContain("formatDate(order.createdAt)");
  expect(mobile).toContain("<OrderStatusBadge");
  expect(mobile).toContain("<PaymentStatusBadge");
  expect(page).toContain("<MobileDashboardView");
  expect(desktop).not.toContain("recentOrders.slice(0, 2)");
});
