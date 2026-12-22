import { readSource } from "../test-support/read-source.mjs";
import { expect, mock, test } from "bun:test";

mock.module("next/navigation", () => ({
  useRouter: () => ({ replace() {} }),
  usePathname: () => "/sales",
  useSearchParams: () => new URLSearchParams(),
}));

const { orderOpenedBy } = await import("./order-detail-opening.tsx");
const current = "http://127.0.0.1:3000/sales?tab=orders&customerId=c1";

test("only a link that opens another order over the current page counts as opening one", () => {
  expect(orderOpenedBy("/sales?tab=orders&detailOrderId=o1", current)).toBe("o1");
  expect(orderOpenedBy("/sales?detailOrderId=o2", `${current}&detailOrderId=o1`)).toBe("o2");
  expect(orderOpenedBy("/sales?detailOrderId=o1", `${current}&detailOrderId=o1`)).toBeNull();
  expect(orderOpenedBy("/sales?tab=orders", current)).toBeNull();
  expect(orderOpenedBy("/partners?detailOrderId=o1", current)).toBeNull();
  expect(orderOpenedBy("https://example.com/sales?detailOrderId=o1", current)).toBeNull();
});

test("an order that cannot be loaded keeps the app on screen", () => {
  const page = readSource("../app/(app)/@orderModal/[...catchAll]/page.tsx", import.meta.url);
  expect(page).not.toMatch(/\n\s*notFound\(\)/);
  expect(page).toContain("<OrderDetailUnavailable failed={failed} />");
});
