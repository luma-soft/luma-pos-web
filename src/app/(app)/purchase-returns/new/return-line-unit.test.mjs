import { describe, expect, test } from "bun:test";
import { quantityWithinBase, returnLineUnits, withReturnLineUnit } from "./return-line-unit";

const tile = { baseUnit: "m2", units: [{ unitName: "Hộp", multiplier: "1.2000" }] };
const line = { unitName: "m2", unitMultiplier: 1, quantity: 8.4, unitCost: 200_000, returnUnitCost: 200_000 };
const box = { unitName: "Hộp", unitMultiplier: 1.2 };

describe("purchase return line units", () => {
  test("m2 to boxes and back keeps the goods and the money", () => {
    const boxes = withReturnLineUnit(line, box, 8.4);
    expect(boxes).toEqual({ unitName: "Hộp", unitMultiplier: 1.2, quantity: 7, unitCost: 240_000, returnUnitCost: 240_000 });
    expect(withReturnLineUnit(boxes, { unitName: "m2", unitMultiplier: 1 }, 8.4)).toEqual(line);
  });

  test("rounding never exceeds what is left on the receipt", () => {
    const converted = withReturnLineUnit({ ...line, quantity: 20 }, { unitName: "Bộ", unitMultiplier: 3 }, 20);
    expect(converted.quantity).toBe(6.6666);
    expect(quantityWithinBase(8.4, 1.2)).toBe(7);
    expect(quantityWithinBase(24.32, 1.28)).toBe(19);
  });

  test("a quantity already over the limit is not silently reduced", () => {
    expect(withReturnLineUnit({ ...line, quantity: 12 }, box, 8.4).quantity).toBe(10);
  });

  test("offers the product's units and keeps a removed unit on its line", () => {
    expect(returnLineUnits(tile, line)).toEqual([{ unitName: "m2", unitMultiplier: 1 }, box]);
    expect(returnLineUnits(tile, { unitName: "Thùng", unitMultiplier: 6 }).at(-1)).toEqual({ unitName: "Thùng", unitMultiplier: 6 });
    expect(returnLineUnits(undefined, box)).toEqual([box]);
  });
});
