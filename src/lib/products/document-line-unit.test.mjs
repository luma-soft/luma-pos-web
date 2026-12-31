import { describe, expect, test } from "bun:test";
import { baseQuantityLeftForLine, countedBaseQuantity, documentLineUnits, quantityInUnit, quantityWithinBase, replaceOrFoldLine, withLineUnit } from "./document-line-unit";

const tile = { baseUnit: "m2", units: [{ unitName: "Hộp", multiplier: "1.2000" }] };
const line = { unitName: "m2", unitMultiplier: 1, quantity: 8.4, unitCost: 200_000, returnUnitCost: 200_000 };
const box = { unitName: "Hộp", unitMultiplier: 1.2 };

describe("document line units", () => {
  test("m2 to boxes and back keeps the goods and the money", () => {
    const boxes = withLineUnit(line, box, 8.4);
    expect(boxes).toEqual({ unitName: "Hộp", unitMultiplier: 1.2, quantity: 7, unitCost: 240_000, returnUnitCost: 240_000 });
    expect(withLineUnit(boxes, { unitName: "m2", unitMultiplier: 1 }, 8.4)).toEqual(line);
  });

  test("rounding never exceeds what is left on the receipt", () => {
    const converted = withLineUnit({ ...line, quantity: 20 }, { unitName: "Bộ", unitMultiplier: 3 }, 20);
    expect(converted.quantity).toBe(6.6666);
    expect(quantityWithinBase(8.4, 1.2)).toBe(7);
    expect(quantityWithinBase(24.32, 1.28)).toBe(19);
  });

  test("a quantity already over the limit is not silently reduced", () => {
    expect(withLineUnit({ ...line, quantity: 12 }, box, 8.4).quantity).toBe(10);
  });

  test("offers the product's units and keeps a removed unit on its line", () => {
    expect(documentLineUnits(tile, line)).toEqual([{ unitName: "m2", unitMultiplier: 1 }, box]);
    expect(documentLineUnits(tile, { unitName: "Thùng", unitMultiplier: 6 }).at(-1)).toEqual({ unitName: "Thùng", unitMultiplier: 6 });
    expect(documentLineUnits(undefined, box)).toEqual([box]);
  });

  test("a stock count in boxes is stored in the base unit", () => {
    expect(quantityInUnit(8.4, 1.2)).toBe(7);
    expect(countedBaseQuantity(6, 1.2, 8.4)).toBe(7.2);
  });

  test("a count equal to the system stock has no rounding difference", () => {
    expect(quantityInUnit(10, 3)).toBe(3.3333);
    expect(countedBaseQuantity(3.3333, 3, 10)).toBe(10);
  });

  test("a line moved to another line's unit is added to it, others keep their place", () => {
    const [pole, metre, other] = [{ id: 1, unit: "Cây", quantity: 2 }, { id: 2, unit: "Mét", quantity: 4 }, { id: 3, unit: "Cái", quantity: 1 }];
    const next = { ...metre, unit: "Cây", quantity: 1 };
    const lines = [pole, metre, other];
    expect(replaceOrFoldLine(lines, metre, next, (item) => item.unit === "Cây")).toEqual([{ ...pole, quantity: 3 }, other]);
    expect(replaceOrFoldLine(lines, metre, next, () => false)).toEqual([pole, next, other]);
  });

  test("lines returning from one receipt line share what is left of it", () => {
    const boxes = { purchaseOrderItemId: "a", quantity: 5, unitMultiplier: 1.2 };
    const metres = { purchaseOrderItemId: "a", quantity: 1, unitMultiplier: 1 };
    const lines = [boxes, metres, { purchaseOrderItemId: "b", quantity: 9, unitMultiplier: 1 }];
    expect(baseQuantityLeftForLine(8.4, lines, metres)).toBeCloseTo(2.4);
    expect(baseQuantityLeftForLine(8.4, lines, boxes)).toBeCloseTo(7.4);
    expect(baseQuantityLeftForLine(3, lines, metres)).toBe(0);
  });
});
