import { describe, expect, test } from "bun:test";
import { declarationXml, declarationXmlProblem } from "./declaration-xml.ts";
import { findTaxWard, searchTaxWards } from "./tax-wards.ts";

const line = (activityId, revenue, vatRate, pitRate, deductedRevenue = 0) => {
  const pitBeforeCut = Math.round((revenue - deductedRevenue) * pitRate / 100);
  const pitCut = Math.round(pitBeforeCut * 0.3);
  return { activityId, activityName: activityId, vatRate, pitRate, revenue, vatExemptRevenue: 0, vatAmount: Math.round(revenue * vatRate / 100), deductedRevenue, pitBeforeCut, pitCut, pitAmount: pitBeforeCut - pitCut };
};
const sum = (lines, key) => lines.reduce((total, item) => total + item[key], 0);

function returnOf(lines, change = {}) {
  return {
    periodType: "quarterly", periodKey: "2026-Q3", calculationMethod: "revenue_percentage", amendment: 0,
    taxpayer: { name: "Hộ kinh doanh A & B <mới>", taxCode: "001080001234", address: "12 Phố Huế", phone: "0900000000", email: "" },
    form: {
      coversFrom: "2026-07-01", toExclusive: "2026-10-01", required: true, lines, deductionLeft: 0,
      ...Object.fromEntries(["revenue", "vatAmount", "deductedRevenue", "pitBeforeCut", "pitCut", "pitAmount"].map((key) => [key, sum(lines, key)])),
    },
    ...change,
  };
}

const ward = findTaxWard("10129087");
const write = (document, formerTaxCode = "0101234567") => declarationXml({ document, ward, formerTaxCode, dueDay: "2026-11-02", today: "2026-10-05" });
const values = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(?: id="[^"]*")?>([^<]*)</${tag}>`, "g"))].map((match) => match[1]);

describe("form 01/CNKD as a tax portal file", () => {
  const goodsAndServices = [line("direct-goods", 1_200_000_000, 1, 0.5, 400_000_000), line("direct-services", 100_000_000, 5, 2)];

  test("writes the period, the tax office and each activity under its code", () => {
    const xml = write(returnOf(goodsAndServices));
    expect(values(xml, "kyKKhai")).toEqual(["3/2026"]);
    expect([values(xml, "kyKKhaiTuNgay"), values(xml, "kyKKhaiDenNgay"), values(xml, "kyKKhaiTuThang"), values(xml, "kyKKhaiDenThang")]).toEqual([["01/07/2026"], ["30/09/2026"], ["07/2026"], ["09/2026"]]);
    expect(values(xml, "maCQTNoiNop")).toEqual(["10129"]);
    expect(values(xml, "ct09_ma")).toEqual(["01", "02"]);
    expect(values(xml, "ct10")).toEqual(["(a)", "(b)"]);
    expect(values(xml, "ct14_soThue")).toEqual(["12000000", "5000000"]);
    expect(values(xml, "ct16")).toEqual(["400000000", "0"]);
    expect(values(xml, "tongCT17")).toEqual(["4200000"]);
    expect(values(xml, "ct40")).toEqual(["17000000", "4200000"]);
    expect(values(xml, "tongTienCT47")).toEqual(["21200000"]);
  });

  test("keeps the personal number as tax code and the store's code for the place", () => {
    const xml = write(returnOf(goodsAndServices));
    expect(values(xml, "mst")).toEqual(["001080001234"]);
    expect(values(xml, "mst_cu")).toEqual(["0101234567"]);
    expect(values(write(returnOf(goodsAndServices), "không rõ"), "mst_cu")).toEqual(["001080001234"]);
  });

  test("escapes names and says who wrote the file", () => {
    const xml = write(returnOf(goodsAndServices));
    expect(values(xml, "tenNNT")).toEqual(["Hộ kinh doanh A &amp; B &lt;mới&gt;"]);
    expect(values(xml, "ttinNhaCCapDVu")).toEqual(["LumaPOS"]);
  });

  test("adds the reduction appendix only when tax is cut", () => {
    const xml = write(returnOf(goodsAndServices));
    expect(values(xml, "tongSoThueTNCN_phaiNop")).toEqual(["6000000"]);
    expect(values(xml, "tongsoThueTNCN_duocGiam")).toEqual(["1800000"]);
    expect(write(returnOf([{ ...line("direct-goods", 500_000_000, 1, 0.5, 500_000_000) }]))).not.toContain("PLuc");
  });

  test("tells what is still missing, the return itself first", () => {
    const document = returnOf(goodsAndServices);
    const problem = (change) => declarationXmlProblem({ document, household: true, frozen: true, ward, ...change });
    expect(problem({})).toBeNull();
    expect(problem({ household: false })).toBe("enterprise");
    expect(problem({ frozen: false, ward: null })).toBe("notPrepared");
    expect(problem({ document: { ...document, amendment: 1 } })).toBe("amendment");
    expect(problem({ document: { ...document, taxpayer: { ...document.taxpayer, taxCode: "123" } }, ward: null })).toBe("taxCode");
    expect(problem({ ward: null })).toBe("ward");
  });
});

describe("tax wards", () => {
  test("are found without accents, by ward and province", () => {
    expect(searchTaxWards("son tay ha noi")[0]).toMatchObject({ code: "10129087", officeCode: "10129", areaCode: "09574", collectorCode: "1140759" });
    expect(searchTaxWards("khong co xa nay")).toEqual([]);
    expect(searchTaxWards("", 5)).toHaveLength(5);
  });
});
