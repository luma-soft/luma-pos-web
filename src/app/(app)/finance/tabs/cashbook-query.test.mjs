import { expect, test } from "bun:test";
import { resolveOrderTimePreset } from "@/lib/orders/filter-date-range";
import { cashbookQuery } from "./cashbook-query";

test("the cashbook opens on this month without cancelled vouchers", () => {
  const { timePreset, filters } = cashbookQuery({});
  expect(timePreset).toBe("thisMonth");
  expect(filters).toMatchObject({ ...resolveOrderTimePreset("thisMonth"), status: "confirmed", category: "" });
});

test("a chosen period, category and status reach the backend; unknown values do not", () => {
  expect(cashbookQuery({ timePreset: "custom", from: "2026-11-01", to: "2026-11-30", category: "expense", status: "all" }).filters)
    .toMatchObject({ from: "2026-11-01", to: "2026-11-30", category: "expense", status: "all" });
  expect(cashbookQuery({ timePreset: "all" }).filters).toMatchObject({ from: "", to: "" });
  expect(cashbookQuery({ category: "x", status: "y" }).filters).toMatchObject({ category: "", status: "confirmed" });
});
