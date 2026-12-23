import { expect, test } from "bun:test";
import { labelUnit } from "./label-unit";

const pipe = { sku: "SP000051", barcode: "893051", retailPrice: "13000" };
const label = (unit) => labelUnit(pipe, { multiplier: "4.0000", priceOverride: null, ...unit });

test("a label carries the code and price of its own unit", () => {
  expect(label({ sku: "SP001441", barcode: null })).toEqual({ sku: "SP001441", barcode: "SP001441", retailPrice: "52000" });
  expect(label({ sku: "SP001441", barcode: "893144" }).barcode).toBe("893144");
  expect(label({ sku: "SP001441", priceOverride: "50000" }).retailPrice).toBe("50000");
});

test("a unit without any code is found by the product's", () => {
  expect(label({ sku: null, barcode: null })).toEqual({ sku: "SP000051", barcode: "893051", retailPrice: "52000" });
});

test("the base unit keeps the product's code and price", () => {
  expect(label({ multiplier: "1", sku: "SP000051", barcode: "893051" }))
    .toEqual({ sku: "SP000051", barcode: "893051", retailPrice: "13000" });
});
