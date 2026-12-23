import { normalizeSearch } from "@/lib/normalize";
import catalogue from "./tax-wards.json";

/**
 * Wards after the 2025 merger with the tax office, treasury area and
 * collecting office of each, from the catalogues of HTKK 5.8.8.
 */
export type TaxWard = {
  code: string;
  name: string;
  provinceCode: string;
  provinceName: string;
  /** Tax office that takes the returns. */
  officeCode: string;
  officeName: string;
  /** Administrative area (địa bàn hành chính) on payment slips. */
  areaCode: string;
  /** Collecting office (cơ quan thu) on payment slips. */
  collectorCode: string;
  collectorName: string;
};

type WardRow = [code: string, name: string, office: string, area: string, collector: string, collectorName?: string];
const { offices, provinces } = catalogue as unknown as { offices: Record<string, string>; provinces: Array<[code: string, name: string, wards: WardRow[]]> };

let index: Array<{ ward: TaxWard; text: string }> | null = null;

function wards() {
  index ??= provinces.flatMap(([provinceCode, provinceName, rows]) => rows.map(([code, name, officeCode, areaCode, collectorCode, collectorName]) => {
    const officeName = offices[officeCode];
    const ward: TaxWard = { code, name, provinceCode, provinceName, officeCode, officeName, areaCode, collectorCode, collectorName: collectorName ?? `${name} - ${officeName}` };
    return { ward, text: normalizeSearch(`${name} ${provinceName}`) };
  }));
  return index;
}

export function findTaxWard(code: string): TaxWard | null {
  return wards().find(({ ward }) => ward.code === code)?.ward ?? null;
}

/** Wards whose name and province hold every word of the query; names that start with it come first. */
export function searchTaxWards(query: string, limit = 30): TaxWard[] {
  const text = normalizeSearch(query);
  const words = text.split(/\s+/).filter(Boolean);
  const found = wards().filter((item) => words.every((word) => item.text.includes(word)));
  const starts = (item: { text: string }) => text !== "" && item.text.replace(/^(?:phuong|xa|dac khu) /, "").startsWith(text) ? 0 : 1;
  return found.sort((a, b) => starts(a) - starts(b)).slice(0, limit).map(({ ward }) => ward);
}
