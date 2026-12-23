import assert from "node:assert/strict";
import test from "node:test";
import { displayedUnitStock, projectProductUnit } from "./product-unit-projection.ts";

const stockIn = (unitName, totalStock) => displayedUnitStock(projectProductUnit({
  baseUnit: "m2",
  costPrice: 0,
  retailPrice: 0,
  totalStock,
  reservedStock: 0,
  minLevel: 0,
  unitDefinitions: [{ unitName: "Hộp", multiplier: "1.44", priceOverride: null }],
  selectedUnitName: unitName,
}));

test("stock in a larger unit is shown with one decimal", () => {
  assert.equal(stockIn("Hộp", 94.8), 65.8);
  assert.equal(stockIn("Hộp", 144), 100);
});

test("stock in the base unit keeps its decimals", () => {
  assert.equal(stockIn("m2", 94.8125), 94.8125);
});

test("a small rest is not shown as no stock", () => {
  assert.ok(stockIn("Hộp", 0.05) > 0);
  assert.equal(stockIn("Hộp", 0), 0);
});
