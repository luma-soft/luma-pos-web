import assert from "node:assert/strict";
import test from "node:test";
import {
  displayedUnitStock, documentLineSku, productUnitCodes, projectProductUnit, projectStockMovement,
} from "./product-unit-projection.ts";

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

test("a unit goes by its own codes, and by the product's code when it has none", () => {
  const pipe = { sku: "SP000051", barcode: "893051" };
  assert.deepEqual(productUnitCodes(pipe, undefined), { sku: "SP000051", barcode: "893051" });
  assert.deepEqual(productUnitCodes(pipe, { sku: "SP001441", barcode: null }), { sku: "SP001441", barcode: null });
  // The product's barcode sells its base unit, so another unit never shows it.
  assert.deepEqual(productUnitCodes(pipe, { sku: null }), { sku: "SP000051", barcode: null });
  assert.deepEqual(productUnitCodes(pipe, { sku: "", barcode: "893040" }), { sku: "SP000051", barcode: "893040" });
});

test("a document line goes by the code of the unit it names", () => {
  const pipe = { sku: "SP000051", baseUnit: "m", units: [
    { unitName: "m", sku: "SP000051-M" }, { unitName: "Cây", sku: "SP001441" }, { unitName: "Bó", sku: null },
  ] };
  assert.equal(documentLineSku(pipe, "Cây"), "SP001441");
  assert.equal(documentLineSku(pipe, "cây"), "SP001441");
  for (const unitName of ["m", "Bó", "Cuộn", ""]) assert.equal(documentLineSku(pipe, unitName), "SP000051");
});

test("a stock movement is counted and priced by the shown unit", () => {
  const sale = { id: "sale", quantity: "-10", stockAfter: "89.3", unitCost: "7904", transactionPrice: "13000.0000" };
  assert.equal(projectStockMovement(sale, 1), sale);
  assert.deepEqual(projectStockMovement(sale, 4), {
    id: "sale", quantity: "-2.5", stockAfter: "22.325", unitCost: "31616", transactionPrice: "52000",
  });
});

test("a price the user may not see stays hidden in every unit", () => {
  const purchase = { quantity: "40", stockAfter: "129.3", unitCost: null, transactionPrice: null };
  const shown = projectStockMovement(purchase, 4);
  assert.equal(shown.unitCost, null);
  assert.equal(shown.transactionPrice, null);
});
