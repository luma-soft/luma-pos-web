import { declarationPeriod, type DeclarationPeriod, type DeclarationPeriodType } from "@backend/lib/accounting/tax-declaration";
import { declarationFormRows, lastDay, totalAmounts, viDay, type DeclarationDocument } from "./declaration-form";
import type { TaxWard } from "./tax-wards";

/** Why a return cannot be written as a file for the tax portal. */
export type DeclarationXmlProblem = "enterprise" | "period" | "amendment" | "notPrepared" | "taxpayer" | "taxCode" | "ward";

/** Names the portal's catalogue gives the activity groups, in the order of the form. */
const GROUPS = [
  "Phân phối, cung cấp hàng hóa",
  "Dịch vụ, xây dựng không bao thầu nguyên vật liệu",
  "Hoạt động cho thuê tài sản trừ bất động sản",
  "Sản xuất, vận tải, dịch vụ có gắn với hàng hóa, xây dựng có bao thầu nguyên vật liệu",
  "Hoạt động cung cấp sản phẩm nội dung thông tin số về giải trí, trò chơi điện tử, phim số, ảnh số, nhạc số, quảng cáo số",
  "Hoạt động kinh doanh khác",
];
const FIXED_PLACE = "Hoạt động sản xuất, kinh doanh hàng hóa, cung cấp dịch vụ có địa điểm kinh doanh cố định";
const VAT = { code: "1701", name: "Thuế giá trị gia tăng hàng sản xuất, kinh doanh trong nước (gồm cả dịch vụ trong lĩnh vực dầu khí)" };
const PIT = { code: "1003", name: "Thuế thu nhập từ hoạt động sản xuất, kinh doanh của cá nhân" };
const REVENUE_COLUMNS = ["ct09_ma", "ct09_ten", "ct10", "ct11", "ct12", "ct13", "ct14_maTieuMuc", "ct14_tenTieuMuc", "ct14_soThue", "ct15", "ct16", "ct17_maTieuMuc", "ct17_tenTieuMuc", "ct17_soThue"];
const TAX_CODE = /^(?:\d{10}(?:-\d{3})?|\d{12})$/;

/** What still keeps this return from being written, or null when it can be. */
export function declarationXmlProblem(input: { document: DeclarationDocument; household: boolean; frozen: boolean; ward: TaxWard | null }): DeclarationXmlProblem | null {
  const { document, ward } = input;
  if (!input.household) return "enterprise";
  if (document.periodType !== "monthly" && document.periodType !== "quarterly") return "period";
  if (!input.frozen || !document.form.required) return "notPrepared";
  // A supplementary return also needs form 01/KHBS, which is only filled in on the portal.
  if (document.amendment > 0) return "amendment";
  if (!document.taxpayer.name) return "taxpayer";
  if (!TAX_CODE.test(document.taxpayer.taxCode)) return "taxCode";
  return ward ? null : "ward";
}

type Value = string | number | boolean | null;
type Node = readonly [tag: string, content: Value | readonly Node[], id?: string];

/**
 * Form 01/CNKD (Circular 50/2026/TT-BTC) as the XML file the tax portal takes
 * under "Nộp XML": schema 3.1.0 of HTKK 5.8.8. The file is unsigned; the
 * portal asks for the signature.
 */
export function declarationXml(input: { document: DeclarationDocument; ward: TaxWard; formerTaxCode: string; dueDay: string | null; today: string }): string {
  const { document, ward, today, dueDay } = input;
  const { form, taxpayer } = document;
  const period = declarationPeriod(document.periodType as DeclarationPeriodType, document.periodKey);
  if (!period) throw new Error("Unknown declaration period");
  // The form wants the store's own 10 or 13 digit code where there is one beside the personal number.
  const placeCode = TAX_CODE.test(input.formerTaxCode) ? input.formerTaxCode : taxpayer.taxCode;
  const total = totalAmounts(form);
  const formRows = declarationFormRows(form.lines);
  // The form needs a row even for a period without revenue.
  if (form.lines.length === 0) formRows[0].amounts = total;
  const rows = formRows.flatMap(({ amounts }, index) => amounts ? [{ amounts, code: `0${index + 1}`, name: GROUPS[index], letter: `(${"abcdef"[index]})` }] : []);

  const address = (area: TaxWard | null): Node => ["diaChi_diaDiemKD", [
    ["diaChi", area && taxpayer.address],
    ["ma_xaPhuong", area?.code ?? null],
    ["ten_xaPhuong", area?.name ?? null],
    ["ma_tinh", area?.provinceCode ?? null],
    ["ten_tinh", area?.provinceName ?? null],
  ]];
  const place = (area: TaxWard | null): Node[] => [
    ["mst_diaDiemKD", area && placeCode],
    ["ma_diaDiemKD", null],
    ["ten_diaDiemKD", area && taxpayer.name],
    address(area),
  ];
  // Sections this store does not declare still need one empty row each.
  const noRevenue: Node = ["DoanhThuThueGTGTTNCN", [...place(null), ["CTietDoanhThu", empty(REVENUE_COLUMNS), "ID_1"]]];
  const noOtherTax = (tag: string, amount: string, first: number): Node[] => [
    [tag, [
      ...empty(["ct2_ma", "ct2_ten", "truSoChinh", "ct3_mst_diaDiemKD", "ct3_ma_diaDiemKD", "ct4_ten_diaDiemKD"]),
      address(null),
      ...empty(["ct5", "ct6", "ct7", "ct8", "ct9", "ct10_maTieuMuc", "ct10_tenTieuMuc", amount]),
    ], "ID_1"],
    [`tongCongCT${first}`, 0],
    [`soThueMienCT${first + 1}`, 0],
    [`soThueConPhaiNopCT${first + 2}`, 0],
  ];
  const payment = (tax: typeof VAT, amount: number, id: string): Node => ["ChiTietThongTinNopTHue", [
    ["ct38_mst", placeCode],
    ["ct38_ma", null],
    ["ct38_ten", taxpayer.name],
    ["ct39", tax.name],
    ["ct40", amount],
    ["soTienChenhLech", null],
    ["ct41_ma", null],
    ["ct42_ma", tax.code],
    ["ct43_maDBHC", ward.areaCode],
    ["ct43_tenDBHC", ward.name],
    ["ct44_maCQThu", ward.collectorCode],
    ["ct44_tenCQThu", ward.collectorName],
    ["ct45_maCQThue", ward.officeCode],
    ["ct45_tenCQThue", ward.officeName],
    ["ct46", dueDay],
    ["idKhoanNopTam", null],
  ], id];
  const payments = [...(total.pitAmount > 0 && total.vatAmount <= 0 ? [] : [payment(VAT, total.vatAmount, "ID_1")]), ...(total.pitAmount > 0 ? [payment(PIT, total.pitAmount, "ID_2")] : [])];

  const main: Node = ["CTieuTKhaiChinh", [
    ["mst_cu", placeCode],
    ["Header", [
      ["nopThueTNCNDoanhThu", document.calculationMethod !== "taxable_income"],
      ["nopThueTNCNThunhapTinhThue", document.calculationMethod === "taxable_income"],
      ["hoatDongTMDT", false],
      ["hoatDongKhac", false],
      ["hoatDongLPS", false],
      ["ToChucNopThueThay", [["ct6_ten", null], ["ct6_1_ma", null], ["ct6_2_so", null], ["ct6_2_ngay", null]]],
    ]],
    ["KhaiThueGTGTTNCN", [
      ["KinhDoanhDiaDiemCoDinh", [["DoanhThuThueGTGTTNCN", [
        ["stt", "1"],
        ["truSoChinh", true],
        ...place(ward),
        ...rows.map(({ amounts, code, name, letter }, index): Node => ["CTietDoanhThu", [
          ["ct09_ma", code],
          ["ct09_ten", name],
          ["ct10", letter],
          ["ct11", amounts.revenue],
          ["ct12", amounts.vatExemptRevenue],
          ["ct13", 0],
          ["ct14_maTieuMuc", VAT.code],
          ["ct14_tenTieuMuc", VAT.name],
          ["ct14_soThue", amounts.vatAmount],
          ["ct15", amounts.revenue],
          ["ct16", amounts.deductedRevenue],
          ["ct17_maTieuMuc", PIT.code],
          ["ct17_tenTieuMuc", PIT.name],
          ["ct17_soThue", amounts.pitAmount],
        ], `ID_${index + 1}`]),
      ], "ID_1"]]],
      ["KinhDoanhTMDT", [noRevenue]],
      ["KinhDoanhLPS", [noRevenue]],
      ["TongCongCT18", [
        ["tongCT11", total.revenue],
        ["tongCT12", total.vatExemptRevenue],
        ["tongCT13", 0],
        ["tongCT14", total.vatAmount],
        ["tongCT15", total.revenue],
        ["tongCT16", total.deductedRevenue],
        ["tongCT17", total.pitAmount],
      ]],
      ["SoThueMienCT19", [["soThueDuocMienCT14", 0], ["soThueDuocMienCT17", 0]]],
      ["SoThueConPhaiNopCT20", [["soThueGTGT_ct14", total.vatAmount], ["soThueTNCN_ct17", total.pitAmount]]],
    ]],
    ["KKhaiThueTTDB", [
      ["NoiDungKhaiThueTTDB", [
        ...empty(["stt", "truSoChinh"]),
        ...place(null),
        ["doanhThuHangHoaTTDB", empty(["ct2_ma", "ct2_ten", "ct3", "ct4", "ct5", "ct6", "ct7_maTieuMuc", "ct7_tenTieuMuc", "ct7_soTien"]), "ID_1"],
      ], "ID_1"],
      ["TongCongCT22", [["tongCT5", 0], ["tongCT7", 0]]],
      ["soThueMienCT23", 0],
      ["soThueConPhaiNopCT24", 0],
    ]],
    ["KKhaiTaiNguyen", [
      ["ThueTaiNguyen", noOtherTax("CTietThueTaiNguyen", "ct10_soTien", 26)],
      ["ThueBVMT", noOtherTax("CTietThueBVMT", "ct10_soThue", 30)],
      ["PhiBVMT", noOtherTax("CTietPhiBVMT", "ct10_soThue", 34)],
    ]],
    ["HoTroThongTinNopThue", [
      ...payments,
      ["tongTienCT47", total.vatAmount + total.pitAmount],
    ]],
    ["soTienTruKyTiep", form.deductionLeft],
  ]];

  const appendix: Node[] = form.pitCut <= 0 ? [] : [["PLuc_01_GiamTNCN_NQ43", [
    ...rows.map(({ amounts, code, name }, index): Node => ["CTietGiamTNCN", [
      ["mst_diaDiemKD", placeCode],
      ["ma_diaDiemKD", null],
      ["ten_diaDiemKD", taxpayer.name],
      ["ma_hoatDongSXKD", "01"],
      ["ten_hoatDongSXKD", FIXED_PLACE],
      ["ma_nhomNNKD", code],
      ["ten_nhomNNKD", name],
      ["soThueTNCN_phaiNop", amounts.pitBeforeCut],
      ["soThueTNCN_duocGiam", amounts.pitCut],
      ["maTieuMuc", PIT.code],
      ["tenTieuMuc", PIT.name],
    ], `ID_${index + 1}`]),
    ["TongCong", [["tongSoThueTNCN_phaiNop", total.pitBeforeCut], ["tongsoThueTNCN_duocGiam", total.pitCut]]],
  ]]];

  const file: Node = ["HSoKhaiThue", [
    ["TTinChung", [
      ["TTinDVu", [["maDVu", "LUMAPOS"], ["tenDVu", "LumaPOS"], ["pbanDVu", "1.0"], ["ttinNhaCCapDVu", "LumaPOS"]]],
      ["TTinTKhaiThue", [
        ["TKhaiThue", [
          ["maTKhai", "1266"],
          ["tenTKhai", "TỜ KHAI THUẾ ĐỐI VỚI HỘ KINH DOANH, CÁ NHÂN KINH DOANH"],
          ["moTaBMau", "(Kèm theo Thông tư số 50/2026/TT-BTC ngày 05/3/2026 của Bộ trưởng Bộ Tài chính)"],
          ["pbanTKhaiXML", "3.1.0"],
          ["loaiTKhai", "C"],
          ["soLan", 0],
          ["KyKKhaiThue", periodNodes(period)],
          ["maCQTNoiNop", ward.officeCode],
          ["tenCQTNoiNop", ward.officeName],
          ["ngayLapTKhai", today],
          ["nguoiKy", taxpayer.name],
          ["ngayKy", today],
          ["nganhNgheKD", ""],
        ]],
        ["NNT", [
          ["mst", taxpayer.taxCode],
          ["tenNNT", taxpayer.name],
          ["dchiNNT", taxpayer.address],
          ["phuongXa", ward.name],
          ["maHuyenNNT", null],
          ["tenHuyenNNT", null],
          ["maTinhNNT", ward.provinceCode],
          ["tenTinhNNT", ward.provinceName],
          ["dthoaiNNT", taxpayer.phone],
          ["faxNNT", ""],
          ["emailNNT", taxpayer.email],
        ]],
      ]],
    ]],
    main,
    ...(appendix.length > 0 ? [["PLuc", appendix] as const] : []),
  ], "ID_1"];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<HSoThueDTu xmlns="http://kekhaithue.gdt.gov.vn/TKhaiThue" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${write(file, "  ")}</HSoThueDTu>\n`;
}

/** "3/2026" for a quarter and "09/2026" for a month, with its first and last days and months. */
function periodNodes(period: DeclarationPeriod): Node[] {
  const from = viDay(period.from);
  const to = viDay(lastDay(period.toExclusive));
  const quarter = period.periodType === "quarterly";
  return [
    ["kieuKy", quarter ? "Q" : "M"],
    ["kyKKhai", quarter ? `${period.periodKey.slice(6)}/${period.year}` : from.slice(3)],
    ["kyKKhaiTuNgay", from],
    ["kyKKhaiDenNgay", to],
    ["kyKKhaiTuThang", from.slice(3)],
    ["kyKKhaiDenThang", to.slice(3)],
  ];
}

function empty(tags: string[]): Node[] {
  return tags.map((tag) => [tag, null]);
}

function write([tag, content, id]: Node, indent: string): string {
  const open = id ? `${tag} id="${id}"` : tag;
  if (content === null) return `${indent}<${open} xsi:nil="true"/>\n`;
  if (typeof content !== "object") return `${indent}<${open}>${escapeText(String(content))}</${tag}>\n`;
  return `${indent}<${open}>\n${content.map((child) => write(child, `${indent}  `)).join("")}${indent}</${tag}>\n`;
}

function escapeText(value: string) {
  // Control characters are not allowed in XML at all, not even escaped.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
