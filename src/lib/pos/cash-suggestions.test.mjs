import { expect, test } from "bun:test";
import { cashSuggestions } from "./cash-suggestions";

test("rounds up to the notes customers hand over", () => {
  expect(cashSuggestions(5_005_000)).toEqual([5_050_000, 5_100_000, 5_500_000]);
  expect(cashSuggestions(12_000)).toEqual([20_000, 50_000, 100_000]);
  expect(cashSuggestions(480_000)).toEqual([500_000]);
});

test("suggests nothing for an exact note or an empty order", () => {
  expect(cashSuggestions(500_000)).toEqual([]);
  expect(cashSuggestions(0)).toEqual([]);
});
