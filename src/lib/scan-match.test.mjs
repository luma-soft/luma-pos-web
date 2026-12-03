import { describe, expect, test } from "bun:test";
import { pickScannedItem, scanLookupValues, unitResultScanFields } from "./scan-match.ts";

const cable = { id: "p1", name: "Dây cáp mạng CAT6", sku: "SP053538", barcode: "8934567000011", isVariantParent: false };
const boxUnit = { unitName: "Thùng", sku: "SP053538-T", barcode: "8934567000099" };
const results = [
  { product: cable, unitName: "m", alternateUnit: null },
  { product: cable, unitName: "Thùng", alternateUnit: boxUnit },
  { product: { id: "g1", name: "Nhóm", sku: "8934567000011", barcode: null, isVariantParent: true }, unitName: null, alternateUnit: null },
];

describe("camera scan matching (iOS POSScanMatcher parity)", () => {
  test("a product barcode picks its base unit", () => {
    expect(pickScannedItem("8934567000011", results, unitResultScanFields)).toBe(results[0]);
  });

  test("a unit barcode picks that unit", () => {
    expect(pickScannedItem("8934567000099", results, unitResultScanFields)).toBe(results[1]);
  });

  test("SKU matches after barcode, and variant group rows are never picked", () => {
    expect(pickScannedItem(" SP053538 ", results, unitResultScanFields)).toBe(results[0]);
    expect(pickScannedItem("sp-053538", results, unitResultScanFields)).toBe(results[0]);
  });

  test("codes inside QR payloads are found", () => {
    expect(scanLookupValues('{"sku":"SP053538-T"}')).toContain("SP053538-T");
    expect(scanLookupValues("https://shop.example/p?barcode=8934567000099")).toContain("8934567000099");
    expect(scanLookupValues("sku:SP053538")).toContain("SP053538");
    expect(pickScannedItem("https://shop.example/p?barcode=8934567000099", results, unitResultScanFields)).toBe(results[1]);
  });

  test("an unknown code matches nothing", () => {
    expect(pickScannedItem("0000", results, unitResultScanFields)).toBeNull();
    expect(pickScannedItem("   ", results, unitResultScanFields)).toBeNull();
  });
});
