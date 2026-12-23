import { describe, expect, test } from "bun:test";
import { bookPeriodText, revenueBookSheet } from "./daily-revenue-sheet.ts";

const taxpayer = { name: "Hộ A", taxCode: "0123", address: "1 Lê Lợi", phone: "", email: "" };
const group = {
  activityId: "direct-goods", activityName: "Bán hàng hóa", vatRate: 1, pitRate: 0.5, total: 2_800_000, vatAmount: 28_000, pitAmount: 9_800,
  entries: [
    { day: "2026-12-01", documentRange: "HD1 – HD3", saleCount: 3, returnCount: 1, amount: 2_900_000 },
    { day: "2026-12-02", documentRange: "TH2", saleCount: 0, returnCount: 1, amount: -100_000 },
  ],
};
const book = { groups: [group], total: 2_800_000, tax: { vatAmount: 28_000, pitAmount: 9_800, required: true, coversFrom: "2026-12-01" } };
const input = { from: "2026-12-01", toExclusive: "2027-01-01", book, taxpayer };
const values = (sheet) => sheet.rows.map((row) => row.map((cell) => cell.value));
const widths = (sheet) => new Set(sheet.rows.filter((row) => row.length).map((row) => row.reduce((sum, cell) => sum + (cell.span ?? 1), 0)));

describe("daily revenue book sheet", () => {
  test("names whole months, quarters and years, else shows the days", () => {
    expect(bookPeriodText("2026-12-01", "2027-01-01")).toBe("Tháng 12 năm 2026");
    expect(bookPeriodText("2026-10-01", "2027-01-01")).toBe("Quý 4 năm 2026");
    expect(bookPeriodText("2026-01-01", "2027-01-01")).toBe("Năm 2026");
    expect(bookPeriodText("2026-11-01", "2027-02-01")).toBe("Từ 01/11/2026 đến 31/01/2027");
    expect(bookPeriodText("2026-12-05", "2026-12-06")).toBe("Ngày 05/12/2026");
  });

  test("S2a has one line per day and the tax of each activity", () => {
    const sheet = revenueBookSheet({ ...input, code: "S2a-HKD" });
    const rows = values(sheet);
    expect(rows).toContainEqual(["HD1 – HD3", "01/12/2026", "Doanh thu bán hàng trong ngày (3 hóa đơn, đã trừ 1 phiếu trả)", 2_900_000]);
    expect(rows).toContainEqual(["TH2", "02/12/2026", "Giảm doanh thu do trả hàng (1 phiếu trả)", -100_000]);
    expect(rows).toContainEqual([null, null, "Tổng cộng (1)", 2_800_000]);
    expect(rows).toContainEqual([null, null, "Tổng số thuế TNCN phải nộp", 9_800]);
    expect(widths(sheet)).toEqual(new Set([4]));
  });

  test("S2b leaves out income tax and S1a has no tax or voucher column", () => {
    expect(JSON.stringify(values(revenueBookSheet({ ...input, code: "S2b-HKD" })))).not.toContain("TNCN");
    const plain = revenueBookSheet({ ...input, code: "S1a-HKD", book: { ...book, tax: null } });
    expect(values(plain)).toContainEqual(["01/12/2026", "Doanh thu bán hàng trong ngày (3 hóa đơn, đã trừ 1 phiếu trả)", 2_900_000]);
    expect(JSON.stringify(values(plain))).not.toContain("Thuế GTGT");
    expect(widths(plain)).toEqual(new Set([3]));
  });
});
