import { describe, expect, test } from "bun:test";
import * as XLSX from "xlsx";
import { buildWorkbook } from "./workbook.ts";

describe("workbook writer", () => {
  test("another reader gets back the text, amounts, merges and sheet names", () => {
    const bytes = buildWorkbook([
      { name: "Quý 3/2026", columns: [10, 20, 15], rows: [[{ value: "TỜ KHAI <A&B>\u0007", style: "title", span: 3 }], ["x", null, { value: 1_246_033_279, style: "money" }]] },
      { name: "Hai", columns: [10], rows: [[-5]] },
    ]);
    const book = XLSX.read(bytes);
    expect(book.SheetNames).toEqual(["Quý 3-2026", "Hai"]);
    const sheet = book.Sheets["Quý 3-2026"];
    expect(sheet.A1.v).toBe("TỜ KHAI <A&B>");
    expect(sheet.C2.v).toBe(1_246_033_279);
    expect(sheet["!merges"]).toEqual([{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }]);
    expect(book.Sheets.Hai.A1.v).toBe(-5);
  });
});
