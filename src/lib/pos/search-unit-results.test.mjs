import { describe, expect, test } from "bun:test";
import { expandPosSearchUnitResults, rankProductSearchUnitResults } from "./search-unit-results";

describe("POS search selling units", () => {
  test("shows one result for the base unit and each distinct converted unit", () => {
    const product = {
      id: "pipe",
      baseUnit: "m",
      isVariantParent: false,
      units: [
        { unitName: "cây", multiplier: "4" },
        { unitName: "m", multiplier: "1" },
        { unitName: "cây", multiplier: "4" },
      ],
    };

    expect(expandPosSearchUnitResults([product]).map((row) => ({
      id: row.product.id,
      unitName: row.unitName,
      multiplier: row.alternateUnit?.multiplier ?? "1",
    }))).toEqual([
      { id: "pipe", unitName: "m", multiplier: "1" },
      { id: "pipe", unitName: "cây", multiplier: "4" },
    ]);
  });

  test("keeps a variant parent as one picker result", () => {
    const [row] = expandPosSearchUnitResults([{
      baseUnit: "cái",
      isVariantParent: true,
      units: [{ unitName: "hộp" }],
    }]);

    expect(row.unitName).toBeNull();
    expect(row.alternateUnit).toBeNull();
  });

  test("cached ranking facts match uncached results when the query changes", () => {
    const products = [
      {
        id: "elbow-110",
        name: "Cút góc PVC 110",
        sku: "CUT-110",
        barcode: "893110",
        baseUnit: "cái",
        baseUnitDirectSale: true,
        isVariantParent: false,
        units: [{ unitName: "cây", sku: "CUT-110-CAY", directSale: true }],
      },
      {
        id: "pipe-110",
        name: "Ống PVC 110",
        sku: "ONG-110",
        barcode: null,
        baseUnit: "cây",
        baseUnitDirectSale: true,
        isVariantParent: false,
        units: [{ unitName: "bó", sku: null, directSale: true }],
      },
    ];
    const rows = expandPosSearchUnitResults(products);
    const label = (product) => product.name;
    const factsCache = new WeakMap();

    for (const query of ["cút 110", "cây", "PVC 110", "110 cút", "ống bó"]) {
      expect(rankProductSearchUnitResults(rows, query, label, {
        sellableOnly: true,
        factsCache,
      })).toEqual(rankProductSearchUnitResults(rows, query, label, { sellableOnly: true }));
    }

    expect(rankProductSearchUnitResults(rows, "cút 110", label, {
      sellableOnly: true,
      factsCache,
    }).map(({ product, unitName }) => [product.id, unitName])).toEqual([
      ["elbow-110", "cái"],
      ["elbow-110", "cây"],
      ["pipe-110", "cây"],
      ["pipe-110", "bó"],
    ]);
  });

  test("ranks by a size however it is typed and by words typed without spaces", () => {
    const row = (name, categoryName = null) => ({
      name, sku: name, categoryName, baseUnit: "cái", baseUnitDirectSale: true, isVariantParent: false, units: [],
    });
    const rank = (query, products) => rankProductSearchUnitResults(
      expandPosSearchUnitResults(products), query, (product) => product.name, { sellableOnly: true },
    ).map(({ product }) => product.name);
    const tiles = [row("Keo 60"), row("Gạch 30*60"), row("Gạch 60*60")];

    for (const query of ["gach 60x60", "gach 60*60"]) expect(rank(query, tiles)[0]).toBe("Gạch 60*60");
    expect(rank("60x60", tiles)).toEqual(["Gạch 60*60"]);
    expect(rank("bulong", [row("Long đen", "Bu lông"), row("Thanh bu lông M10")])).toEqual(["Thanh bu lông M10", "Long đen"]);
  });

  test("matches native catalog parity fixtures for exact codes, exact names, and prefixes", () => {
    const products = [
      { id: "prefix", name: "Other", sku: "AB123X", barcode: null, baseUnit: "cái", isVariantParent: false, units: [] },
      { id: "name", name: "AB 123", sku: "OTHER", barcode: null, baseUnit: "cái", isVariantParent: false, units: [] },
      { id: "barcode", name: "Third", sku: "OTHER2", barcode: "AB123", baseUnit: "cái", isVariantParent: false, units: [] },
      { id: "sku", name: "Fourth", sku: "AB123", barcode: null, baseUnit: "cái", isVariantParent: false, units: [] },
    ];
    const results = rankProductSearchUnitResults(
      expandPosSearchUnitResults(products),
      "AB 123",
      (product) => product.name,
    );

    expect(results.map(({ product }) => product.id)).toEqual(["sku", "barcode", "name", "prefix"]);
  });
});
