import { expect, test } from "bun:test";
import { recentlySoldResults } from "./recently-sold";

const row = (id, lastSoldAt, unitName = "Cái") => ({ product: { id, lastSoldAt }, unitName });

test("lists each sold product once, latest first", () => {
  const rows = [
    row("old", "2026-12-01T00:00:00Z"),
    row("never", null),
    row("new", "2026-12-31T00:00:00Z"),
    row("new", "2026-12-31T00:00:00Z", "Thùng"),
  ];
  expect(recentlySoldResults(rows, 8)).toEqual([rows[2], rows[0]]);
  expect(recentlySoldResults(rows, 1)).toEqual([rows[2]]);
});
