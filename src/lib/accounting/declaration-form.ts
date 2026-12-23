import type { DeclarationLine, TaxDeclarationForm } from "@backend/lib/accounting/tax-declaration";
import type { TaxpayerInfo } from "@backend/lib/data/tax-declarations";
import type { Sheet, SheetRow } from "@/lib/xlsx/workbook";

/** Activity rows of form 01/CNKD, in the order the form prints them. */
const CATEGORIES = [
  { code: "a", no: "1.1", label: "Phân phối, cung cấp hàng hóa", ids: ["direct-goods", "direct-kct-goods"], pitRate: 0.5, vatRate: 1 },
  { code: "b", no: "1.2", label: "Dịch vụ, xây dựng không bao thầu nguyên vật liệu", ids: ["direct-services", "direct-kct-services"], pitRate: 2, vatRate: 5 },
  { code: "c", no: "1.3", label: "Hoạt động cho thuê tài sản trừ bất động sản", ids: [], pitRate: null, vatRate: null },
  { code: "d", no: "1.4", label: "Sản xuất, vận tải, dịch vụ có gắn với hàng hóa, xây dựng có bao thầu nguyên vật liệu", ids: ["direct-production", "direct-kct-production"], pitRate: 1.5, vatRate: 3 },
  { code: "đ", no: "1.5", label: "Cung cấp sản phẩm nội dung thông tin số về giải trí, trò chơi điện tử, phim số, ảnh số, nhạc số, quảng cáo số", ids: [], pitRate: 5, vatRate: 5 },
  { code: "e", no: "1.6", label: "Hoạt động kinh doanh khác", ids: ["direct-other"], pitRate: 1, vatRate: 2 },
] as const;

type Amounts = Pick<DeclarationLine, "revenue" | "vatExemptRevenue" | "vatAmount" | "deductedRevenue" | "pitBeforeCut" | "pitCut" | "pitAmount">;
export type DeclarationFormRow = { code: string; no: string; label: string; amounts: Amounts | null };

const AMOUNT_KEYS = ["revenue", "vatExemptRevenue", "vatAmount", "deductedRevenue", "pitBeforeCut", "pitCut", "pitAmount"] as const;

/** Put each activity of the store on its row of the form: by preset, else by its rates. */
export function declarationFormRows(lines: DeclarationLine[]): DeclarationFormRow[] {
  const totals = new Map<string, Amounts>();
  for (const line of lines) {
    const category = CATEGORIES.find((item) => (item.ids as readonly string[]).includes(line.activityId ?? ""))
      ?? CATEGORIES.find((item) => item.pitRate === line.pitRate && (line.vatRate === 0 || item.vatRate === line.vatRate))
      ?? CATEGORIES[CATEGORIES.length - 1];
    const current = totals.get(category.code);
    totals.set(category.code, Object.fromEntries(AMOUNT_KEYS.map((key) => [key, (current?.[key] ?? 0) + line[key]])) as Amounts);
  }
  return CATEGORIES.map(({ code, no, label }) => ({ code, no, label, amounts: totals.get(code) ?? null }));
}

export type DeclarationDocument = {
  periodType: string;
  periodKey: string;
  calculationMethod: string;
  form: TaxDeclarationForm;
  taxpayer: TaxpayerInfo;
  amendment: number;
};

/** "[01b] Quý 3 năm 2026" and the like, as the form words it. */
export function formPeriodText(periodType: string, periodKey: string) {
  const year = periodKey.slice(0, 4);
  if (periodType === "quarterly") return `[01b] Quý ${periodKey.slice(6)} năm ${year}`;
  if (periodType === "monthly") return `[01a] Tháng ${Number(periodKey.slice(5))} năm ${year}`;
  if (periodType === "per_occurrence") return `[01c] Lần phát sinh ngày ${viDay(periodKey)}`;
  return `Năm ${year}`;
}

export function viDay(key: string) {
  return key.split("-").reverse().join("/");
}

/** Last day of a half-open range of business days. */
export function lastDay(toExclusive: string) {
  const date = new Date(`${toExclusive}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The return as a workbook: the form and, when tax is cut, its appendix. */
export function declarationSheets(document: DeclarationDocument): Sheet[] {
  const { form, taxpayer } = document;
  const rows = declarationFormRows(form.lines);
  const head = (labels: string[]): SheetRow => labels.map((value) => ({ value, style: "header" }));
  const line = (values: Array<string | number | null>, bold = false): SheetRow => values.map((value) => ({
    value,
    style: typeof value === "number" ? bold ? "moneyBold" : "money" : bold ? "cellBold" : "cell",
  }));
  const wide = (value: string, style: "text" | "bold" | "title" | "note" | "center" | "centerItalic" = "text"): SheetRow => [{ value, style, span: 10 }];
  const blank = Array<null>(7).fill(null);
  const main: Sheet = {
    name: "01-CNKD",
    landscape: true,
    columns: [8, 42, 9, 17, 15, 15, 16, 17, 17, 16],
    rows: [
      wide("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "center"),
      wide("Độc lập - Tự do - Hạnh phúc", "center"),
      wide("Mẫu số 01/CNKD", "note"),
      wide("TỜ KHAI THUẾ ĐỐI VỚI HỘ KINH DOANH, CÁ NHÂN KINH DOANH", "title"),
      wide(`${document.calculationMethod === "taxable_income" ? "[x] Nộp thuế TNCN theo thu nhập tính thuế" : "[x] Nộp thuế TNCN theo doanh thu tính thuế"}`),
      wide(`[01] Kỳ tính thuế: ${formPeriodText(document.periodType, document.periodKey)} (từ ${viDay(form.coversFrom)} đến ${viDay(lastDay(form.toExclusive))})`),
      wide(document.amendment > 0 ? `[02] Lần đầu: [ ]     [03] Bổ sung lần thứ: ${document.amendment}` : "[02] Lần đầu: [x]     [03] Bổ sung lần thứ: …"),
      wide(`[04] Người nộp thuế: ${taxpayer.name}`),
      wide(`[05] Mã số thuế: ${taxpayer.taxCode}`),
      [],
      wide("A. KÊ KHAI THUẾ GIÁ TRỊ GIA TĂNG (GTGT), THUẾ THU NHẬP CÁ NHÂN (TNCN)", "bold"),
      wide("Đơn vị tiền: Đồng Việt Nam", "note"),
      [
        ...head(["STT", "Nhóm ngành nghề", "Mã chỉ tiêu"]),
        { value: "Thuế GTGT", style: "header", span: 4 },
        { value: "Thuế TNCN", style: "header", span: 3 },
      ],
      head(["", "", "", "Tổng doanh thu", "Doanh thu không chịu thuế GTGT", "Doanh thu chịu thuế suất 0%", "Số thuế phải nộp", "Doanh thu chịu thuế", "Doanh thu được trừ", "Số thuế phải nộp"]),
      head(["[08]", "[09]", "[10]", "[11]", "[12]", "[13]", "[14]", "[15]", "[16]", "[17]"]),
      line(["I", "Hoạt động có địa điểm kinh doanh cố định", null, ...blank], true),
      line(["1", "Trụ sở kinh doanh", null, ...blank], true),
      ...rows.map(({ no, label, code, amounts }) => line([no, label, code, ...(amounts ? formAmounts(amounts) : blank)])),
      line(["II", "Hoạt động trên nền tảng thương mại điện tử, nền tảng số khác không có chức năng đặt hàng trực tuyến và chức năng thanh toán", null, ...blank], true),
      line(["III", "Hoạt động cấp hóa đơn điện tử có mã của cơ quan thuế theo từng lần phát sinh", null, ...blank], true),
      line(["IV", "Tổng cộng", "[18]", ...formAmounts(totalAmounts(form))], true),
      line(["V", "Số thuế được miễn", "[19]", null, null, null, 0, null, null, 0], true),
      line(["VI", "Số thuế còn phải nộp", "[20]", null, null, null, form.vatAmount, null, null, form.pitAmount], true),
      [],
      wide(`Còn được tiếp tục trừ ${form.deductionLeft.toLocaleString("vi-VN")} đồng vào doanh thu tính thuế TNCN của kỳ tiếp theo.`, "note"),
      ...signature(),
    ],
  };
  if (form.pitCut <= 0) return [main];
  const cutWide = (value: string, style: "text" | "title" | "note" = "text"): SheetRow => [{ value, style, span: 7 }];
  return [main, {
    name: "PL giảm thuế TNCN",
    landscape: true,
    columns: [8, 46, 18, 18, 18, 18, 18],
    rows: [
      cutWide("PHỤ LỤC GIẢM THUẾ THU NHẬP CÁ NHÂN", "title"),
      cutWide("Theo Nghị quyết số 43/2026/QH16 và Nghị định số 398/2026/NĐ-CP, nộp kèm tờ khai mẫu 01/CNKD", "note"),
      cutWide(`Kỳ tính thuế: ${formPeriodText(document.periodType, document.periodKey)}`),
      cutWide(`Người nộp thuế: ${taxpayer.name}     Mã số thuế: ${taxpayer.taxCode}`),
      [],
      head(["STT", "Nhóm ngành nghề", "Doanh thu chịu thuế TNCN", "Doanh thu được trừ", "Thuế TNCN phải nộp trước giảm", `Thuế TNCN được giảm ${form.pitCutPercent}%`, "Thuế TNCN còn phải nộp"]),
      ...rows.flatMap((row, index) => row.amounts ? [line([String(index + 1), row.label, row.amounts.revenue, row.amounts.deductedRevenue, row.amounts.pitBeforeCut, row.amounts.pitCut, row.amounts.pitAmount])] : []),
      line([null, "Tổng cộng", form.revenue, form.deductedRevenue, form.pitBeforeCut, form.pitCut, form.pitAmount], true),
    ],
  }];
}

function signature(): SheetRow[] {
  return [
    [],
    [{ value: null, span: 6 }, { value: "Ngày … tháng … năm …", style: "centerItalic", span: 4 }],
    [{ value: null, span: 6 }, { value: "NGƯỜI NỘP THUẾ hoặc ĐẠI DIỆN HỢP PHÁP CỦA NGƯỜI NỘP THUẾ", style: "center", span: 4 }],
    [{ value: null, span: 6 }, { value: "(Ký, ghi rõ họ tên)", style: "centerItalic", span: 4 }],
  ];
}

export function totalAmounts(form: TaxDeclarationForm): Amounts {
  return {
    revenue: form.revenue,
    vatExemptRevenue: form.lines.reduce((sum, item) => sum + item.vatExemptRevenue, 0),
    vatAmount: form.vatAmount,
    deductedRevenue: form.deductedRevenue,
    pitBeforeCut: form.pitBeforeCut,
    pitCut: form.pitCut,
    pitAmount: form.pitAmount,
  };
}

/** Columns [11] to [17]. */
export function formAmounts(amounts: Amounts) {
  return [amounts.revenue, amounts.vatExemptRevenue, 0, amounts.vatAmount, amounts.revenue, amounts.deductedRevenue, amounts.pitAmount];
}
