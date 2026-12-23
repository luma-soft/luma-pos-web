import { describe, expect, test } from "bun:test";
import { declarationFormRows, declarationSheets, formPeriodText, lastDay } from "./declaration-form.ts";

const line = (activityId, revenue, vatRate, pitRate) => ({ activityId, activityName: activityId, vatRate, pitRate, revenue, vatExemptRevenue: vatRate === 0 ? revenue : 0, vatAmount: revenue * vatRate / 100, deductedRevenue: 0, pitBeforeCut: revenue * pitRate / 100, pitCut: 0, pitAmount: revenue * pitRate / 100 });

describe("form 01/CNKD layout", () => {
  test("puts activities on their row by preset, then by rate, else under other activities", () => {
    const rows = declarationFormRows([line("direct-goods", 100, 1, 0.5), line("direct-kct-goods", 50, 0, 0.5), line("own", 40, 5, 2), line("odd", 10, 7, 7)]);
    const byCode = Object.fromEntries(rows.map((row) => [row.code, row.amounts?.revenue ?? null]));
    expect(byCode).toEqual({ a: 150, b: 40, c: null, d: null, đ: null, e: 10 });
    expect(rows[0].amounts.vatExemptRevenue).toBe(50);
  });

  test("words the period the way the form does", () => {
    expect(formPeriodText("quarterly", "2026-Q3")).toBe("[01b] Quý 3 năm 2026");
    expect(formPeriodText("monthly", "2026-09")).toBe("[01a] Tháng 9 năm 2026");
    expect(lastDay("2026-10-01")).toBe("2026-09-30");
  });

  test("adds the reduction appendix only when tax is cut", () => {
    const document = (pitCut) => ({
      periodType: "quarterly", periodKey: "2026-Q3", calculationMethod: "revenue_percentage", amendment: 0,
      taxpayer: { name: "Hộ A", taxCode: "1", address: "", phone: "", email: "" },
      form: { coversFrom: "2026-07-01", toExclusive: "2026-10-01", lines: [line("direct-goods", 100, 1, 0.5)], revenue: 100, vatAmount: 1, deductedRevenue: 0, deductionLeft: 0, pitBeforeCut: 1, pitCutPercent: 30, pitCut, pitAmount: 1 },
    });
    expect(declarationSheets(document(0)).map((sheet) => sheet.name)).toEqual(["01-CNKD"]);
    const sheets = declarationSheets(document(1));
    expect(sheets).toHaveLength(2);
    for (const sheet of sheets) for (const row of sheet.rows) {
      const width = row.reduce((sum, cell) => sum + (cell?.span ?? 1), 0);
      if (row.length) expect(width).toBe(sheet.columns.length);
    }
  });
});
