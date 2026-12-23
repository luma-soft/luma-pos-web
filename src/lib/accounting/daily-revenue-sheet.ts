import { lastDay, viDay } from "@/lib/accounting/declaration-form";
import type { DailyRevenueBook, DailyRevenueEntry } from "@/lib/data/daily-revenue-book";
import type { TaxpayerInfo } from "@/lib/data/tax-declarations";
import type { Sheet, SheetRow } from "@/lib/xlsx/workbook";

export type RevenueBookDocument = {
  code: string;
  /** Business days, yyyy-MM-dd. */
  from: string;
  toExclusive: string;
  book: DailyRevenueBook;
  taxpayer: TaxpayerInfo;
};

/** "Quý 4 năm 2026" when the days are exactly a month, a quarter or a year, else the two days. */
export function bookPeriodText(from: string, toExclusive: string) {
  const [year, month, day] = from.split("-").map(Number);
  const [endYear, endMonth, endDay] = toExclusive.split("-").map(Number);
  const months = (endYear - year) * 12 + endMonth - month;
  if (day === 1 && endDay === 1) {
    if (months === 1) return `Tháng ${month} năm ${year}`;
    if (months === 3 && month % 3 === 1) return `Quý ${(month + 2) / 3} năm ${year}`;
    if (months === 12 && month === 1) return `Năm ${year}`;
  }
  const last = lastDay(toExclusive);
  return last === from ? `Ngày ${viDay(from)}` : `Từ ${viDay(from)} đến ${viDay(last)}`;
}

function entryText({ saleCount, returnCount }: DailyRevenueEntry) {
  if (!saleCount) return `Giảm doanh thu do trả hàng (${returnCount} phiếu trả)`;
  return `Doanh thu bán hàng trong ngày (${saleCount} hóa đơn${returnCount ? `, đã trừ ${returnCount} phiếu trả` : ""})`;
}

/** The revenue book of Circular 152/2025/TT-BTC, one line per day: S1a without tax, S2a and S2b by activity. */
export function revenueBookSheet({ code, from, toExclusive, book, taxpayer }: RevenueBookDocument): Sheet {
  const plain = code === "S1a-HKD";
  const columns = plain ? [16, 82, 22] : [40, 14, 52, 20];
  const all = columns.length;
  const wide = (value: string, style: "text" | "title" | "note" = "text"): SheetRow => [{ value, style, span: all }];
  const head = (values: string[]): SheetRow => values.map((value) => ({ value, style: "header" }));
  /** A row whose label sits in the description column. */
  const sum = (label: string, amount: number | null): SheetRow => plain
    ? [{ value: null, style: "cellBold" }, { value: label, style: "cellBold" }, { value: amount, style: "moneyBold" }]
    : [{ value: null, style: "cellBold" }, { value: null, style: "cellBold" }, { value: label, style: "cellBold" }, { value: amount, style: "moneyBold" }];
  const entry = (item: DailyRevenueEntry): SheetRow => [
    ...(plain ? [] : [{ value: item.documentRange, style: "cell" as const }]),
    { value: viDay(item.day), style: "cell" },
    { value: entryText(item), style: "cell" },
    { value: item.amount, style: "money" },
  ];
  const incomeTax = code === "S2a-HKD";
  const { tax } = book;
  const signatureSpan = plain ? 1 : 2;
  const signature = (value: string, style: "center" | "centerItalic"): SheetRow => [{ value: null, span: all - signatureSpan }, { value, style, span: signatureSpan }];
  return {
    name: code,
    columns,
    rows: [
      wide(`HỘ, CÁ NHÂN KINH DOANH: ${taxpayer.name}`),
      wide(`Địa chỉ: ${taxpayer.address}`),
      wide(`Mã số thuế: ${taxpayer.taxCode}`),
      wide(`Mẫu số ${code} (Kèm theo Thông tư số 152/2025/TT-BTC)`, "note"),
      [],
      wide("SỔ DOANH THU BÁN HÀNG HÓA, DỊCH VỤ", "title"),
      wide(`Địa điểm kinh doanh: ${taxpayer.address}`),
      wide(`Kỳ kê khai: ${bookPeriodText(from, toExclusive)}`),
      wide("Đơn vị tính: Đồng Việt Nam", "note"),
      ...(plain
        ? [head(["Ngày tháng", "Diễn giải", "Số tiền"]), head(["A", "B", "1"]), ...book.groups.flatMap((group) => group.entries.map(entry)), sum("Tổng cộng", book.total)]
        : [
          [{ value: "Chứng từ", style: "header", span: 2 }, { value: "Diễn giải", style: "header" }, { value: "Số tiền", style: "header" }] satisfies SheetRow,
          head(["Số hiệu", "Ngày, tháng", "", ""]),
          head(["A", "B", "C", "1"]),
          ...book.groups.flatMap((group, index): SheetRow[] => [
            sum(`${index + 1}. Ngành nghề: ${group.activityName}`, null),
            ...group.entries.map(entry),
            sum(`Tổng cộng (${index + 1})`, group.total),
            sum(`Thuế GTGT (${percent(group.vatRate)})`, group.vatAmount),
            ...(incomeTax ? [sum(`Thuế TNCN (${percent(group.pitRate)})`, group.pitAmount)] : []),
          ]),
          sum("Tổng số thuế GTGT phải nộp", tax?.vatAmount ?? null),
          ...(incomeTax ? [sum("Tổng số thuế TNCN phải nộp", tax?.pitAmount ?? null)] : []),
        ]),
      ...(tax && !tax.required ? [wide("Doanh thu từ đầu năm chưa vượt 1 tỷ đồng nên chưa phải nộp thuế.", "note")] : []),
      ...(tax?.required && tax.coversFrom !== from ? [wide(`Thuế tính trên doanh thu từ ${viDay(tax.coversFrom)} vì trong kỳ này doanh thu vượt 1 tỷ đồng.`, "note")] : []),
      ...(incomeTax && tax?.pitAmount ? [wide("Thuế TNCN tính trên phần doanh thu vượt 1 tỷ đồng trong năm, sau khi giảm theo Nghị quyết số 43/2026/QH16 (nếu có).", "note")] : []),
      [],
      signature("Ngày … tháng … năm …", "centerItalic"),
      signature("NGƯỜI ĐẠI DIỆN HỘ KINH DOANH/CÁ NHÂN KINH DOANH", "center"),
      signature("(Ký, ghi rõ họ tên, đóng dấu (nếu có))", "centerItalic"),
    ],
  };
}

function percent(rate: number) {
  return `${rate.toLocaleString("vi-VN")}%`;
}
