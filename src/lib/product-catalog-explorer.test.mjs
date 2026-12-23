import { expect, test } from "bun:test";
import {
  exploreProductCatalog, getInventorySearchableProducts, productCatalogMatches, productListView, splitProductUnits,
  visibleProductSelections,
} from "./product-catalog-explorer";

function product(overrides = {}) {
  return {
    id: "p-1",
    sku: "SKU-1",
    barcode: null,
    name: "Sản phẩm mẫu",
    productKind: "product",
    isActive: true,
    lifecycleStatus: "active",
    trackBatches: false,
    supplierId: null,
    supplierIDs: [],
    minStock: "2",
    totalStock: "5",
    brandId: null,
    brandName: null,
    model: null,
    categoryId: null,
    categoryName: null,
    baseUnit: "cái",
    baseUnitDirectSale: true,
    costPrice: "10",
    lastPurchasePrice: "11",
    lastPurchaseNetPrice: "8",
    retailPrice: "20",
    wholesalePrice: null,
    contractorPrice: null,
    agentPrice: null,
    imageUrls: [],
    imageUpdatedAt: "2026-01-01T00:00:00.000Z",
    specs: {},
    parentProductId: null,
    relatedProductId: null,
    variantGroupId: null,
    variantGroupKind: null,
    combinationKey: null,
    optionValueIds: [],
    variantName: null,
    isVariantParent: false,
    m2PerUnit: null,
    priceByWeight: false,
    vatRate: null,
    isStockManaged: true,
    comboItems: [],
    units: [],
    priceBookTypes: {},
    prices: {},
    warehouseStock: [{ warehouseId: "w1", quantity: "5", reserved: "1", minLevel: "2" }],
    updatedAt: "2026-01-01T00:00:00.000Z",
    lastSoldAt: null,
    ...overrides,
  };
}

test("groups legacy related products locally and separates them while searching", () => {
  const root = product({ id: "root", sku: "ROOT", name: "Ống PVC", relatedProductId: null });
  const member = product({
    id: "member", sku: "PVC-110", name: "Ống PVC 110",
    categoryId: "pipes", categoryName: "Ống nước", relatedProductId: "root",
    variantGroupId: "root", variantGroupKind: "related", variantName: "110",
  });

  const browsed = exploreProductCatalog([root, member], [], {
    categoryId: "pipes",
    view: "grouped",
    status: "active",
    page: 1,
    pageSize: 20,
  });
  expect(browsed.total).toBe(1);
  expect(browsed.rows[0].id).toBe("root");
  expect(browsed.rows[0].variantGroup?.kind).toBe("related");
  expect(browsed.rows[0].variantGroup?.members.map((row) => row.id)).toEqual(["member"]);
  expect(browsed.rows[0].variantGroup?.count).toBe(1);

  const searched = exploreProductCatalog([root, member], [], { query: "PVC 110", view: "grouped", status: "active" });
  expect(searched.rows.map((row) => row.id)).toEqual(["member"]);
  expect(searched.total).toBe(1);
});

test("search lists one row per SKU and matches codes only where a code is meant", () => {
  const family = { variantGroupId: "coupling-20", variantGroupKind: "related" };
  const catalog = [
    product({ id: "coupling-20", sku: "SP000300", name: "Măng Sông Tiền Phong", specs: { SIZE: ["20"] }, lastSoldAt: "2026-12-01T00:00:00.000Z", ...family }),
    product({ id: "coupling-34", sku: "SP000120", name: "Măng Sông Tiền Phong", specs: { SIZE: ["34"] }, lastSoldAt: "2026-12-02T00:00:00.000Z", ...family }),
    // Found by the name of its family, like the rows the group used to hold.
    product({ id: "renamed", sku: "SP000500", name: "Nối thẳng 42", lastSoldAt: null, ...family }),
    product({ id: "camera", sku: "DH-F4C-PV", name: "Camera Imou", brandName: "Dahua", specs: { __supplierNote: "mang song" }, units: [{ unitName: "Thùng", sku: null, barcode: null }] }),
    product({ id: "tile", sku: "SP000600", name: "Gạch Lâm Hưng 30*60" }),
    product({ id: "card", sku: "", name: "Thẻ nhớ Lexar", isVariantParent: true }),
    product({ id: "card-64", sku: "SP000400", name: "Thẻ nhớ Lexar", parentProductId: "card", variantName: "64GB" }),
    product({ id: "card-128", sku: "SP000401", name: "Thẻ nhớ Lexar", parentProductId: "card", variantName: "128GB" }),
  ];
  const ids = (query) => {
    const result = exploreProductCatalog(catalog, [], { query, view: "grouped", sort: "recent_sales", pageSize: 50 });
    expect(result.total).toBe(result.rows.length);
    expect(productCatalogMatches(catalog, [], { query, view: "grouped" })).toBe(result.total);
    return result.rows.map((row) => row.id);
  };

  expect(ids("mang song 20")).toEqual(["coupling-20"]);
  expect(ids("mang song")).toEqual(["coupling-34", "coupling-20", "renamed"]);
  expect(ids("mang song 42")).toEqual(["renamed"]);
  expect(ids("the nho").toSorted()).toEqual(["card-128", "card-64"]);
  expect(ids("128gb lexar")).toEqual(["card-128"]);
  expect(ids("camera thung")).toEqual(["camera"]);
  expect(ids("dahua")).toEqual(["camera"]);
  expect(ids("gach 3060")).toEqual(["tile"]);
  // "lam hung" holds "mhu" only across its two words.
  expect(ids("mhu")).toEqual([]);
  expect(ids("0120")).toEqual(["coupling-34"]);
  expect(ids("DH-F4C-PV")).toEqual(["camera"]);
  expect(ids("mang song sp000120")).toEqual(["coupling-34"]);
  expect(ids("mang song 0120")).toEqual([]);
  expect(ids("--")).toEqual([]);

  const pages = [1, 2, 3].map((page) => exploreProductCatalog(catalog, [], { query: "sp000", page, pageSize: 2 }));
  expect(new Set(pages.flatMap((page) => page.rows.map((row) => row.id))).size).toBe(6);
  expect(pages[0].total).toBe(6);
  expect(pages[0].pageCount).toBe(3);
});

test("search reads a size however it is typed, and words typed without spaces", () => {
  const names = ["Gạch 60*60 - 6001", "Gạch 30*60", "Gương 6080", "Bu lông Trắng - 10*12", "Bu lông Trắng - 12*10", "Dây điện 2*1.5"];
  const catalog = names.map((name, index) => product({ id: name, name, sku: `SP00${index}` }));
  const names60 = ["Gạch 60*60 - 6001"];
  const found = (query) => exploreProductCatalog(catalog, [], { query, pageSize: 50 }).rows.map((row) => row.id).toSorted();

  for (const query of ["gach 60x60", "gach 60*60", "gach 6060", "60 x 60", "60x60cm"]) expect(found(query)).toEqual(names60);
  expect(found("60x30")).toEqual(["Gạch 30*60"]);
  expect(found("guong 80x60")).toEqual(["Gương 6080"]);
  expect(found("bulong 12x10")).toEqual(["Bu lông Trắng - 12*10"]);
  expect(found("daydien 2x1,5")).toEqual(["Dây điện 2*1.5"]);
});

test("a search result has one row per unit, each with its own code", () => {
  const pipe = product({
    id: "pipe", sku: "SP000051", barcode: "893051", name: "Ống nhựa", baseUnit: "m",
    units: [
      { unitName: "Cây", multiplier: "4", priceOverride: null, directSale: true, sku: "SP001441", barcode: null },
      { unitName: "Bó", multiplier: "40", priceOverride: null, directSale: true, sku: null, barcode: null },
    ],
  });
  const tile = product({ id: "tile", sku: "SP000600", name: "Gạch", baseUnit: "Viên" });
  const split = (query) => splitProductUnits(exploreProductCatalog([pipe, tile], [], { query, pageSize: 50 }).rows, query)
    .map((row) => [row.id, row.rowUnitName, row.sku, row.barcode]);

  expect(split("ống")).toEqual([
    ["pipe", "m", "SP000051", "893051"], ["pipe", "Cây", "SP001441", null], ["pipe", "Bó", "SP000051", null],
  ]);
  expect(split("gạch")).toEqual([["tile", "Viên", "SP000600", null]]);
  // The unit that was asked for comes first.
  expect(split("SP001441").map(([, unit]) => unit)).toEqual(["Cây", "m", "Bó"]);
  expect(split("ống bó").map(([, unit]) => unit)).toEqual(["Bó", "m", "Cây"]);
});

test("the list keeps its view until something is searched", () => {
  expect(productListView("grouped", "")).toBe("grouped");
  expect(productListView(undefined, "  ")).toBe("grouped");
  expect(productListView("flat", "")).toBe("flat");
  expect(productListView("grouped", "ong 21")).toBe("flat");
});

test("ranks the complete local candidate set before pagination", () => {
  const rows = [
    product({ id: "prefix", sku: "AB123X", name: "Other" }),
    product({ id: "name", sku: "OTHER", name: "AB 123" }),
    product({ id: "exact", sku: "AB123", name: "Third" }),
  ];
  const result = exploreProductCatalog(rows, [], { query: "AB123", view: "flat", page: 1, pageSize: 1 });
  expect(result.rows.map((row) => row.id)).toEqual(["exact"]);
  expect(result.total).toBe(3);
});

test("orders a grouped family by its first SKU in the configured product order", () => {
  const parent = product({
    id: "variant-parent",
    sku: "PARENT",
    name: "Family",
    isVariantParent: true,
    lastSoldAt: null,
  });
  const newestMember = product({
    id: "variant-newest",
    sku: "SKU-NEWEST",
    name: "Family newest",
    parentProductId: "variant-parent",
    lastSoldAt: "2026-11-05T00:00:00.000Z",
  });
  const olderMember = product({
    id: "variant-older",
    sku: "SKU-OLDER",
    name: "Family older",
    parentProductId: "variant-parent",
    lastSoldAt: "2026-11-01T00:00:00.000Z",
  });
  const standalone = product({
    id: "standalone",
    sku: "SKU-STANDALONE",
    name: "Standalone",
    lastSoldAt: "2026-11-03T00:00:00.000Z",
  });
  const catalog = [parent, olderMember, standalone, newestMember];

  const flat = exploreProductCatalog(catalog, [], {
    status: "active", view: "flat", sort: "recent_sales",
  });
  const grouped = exploreProductCatalog(catalog, [], {
    status: "active", view: "grouped", sort: "recent_sales",
  });

  expect(flat.rows.map((row) => row.id)).toEqual([
    "variant-newest", "standalone", "variant-older",
  ]);
  expect(grouped.rows.map((row) => row.id)).toEqual(["variant-parent", "standalone"]);
});

test("applies lifecycle and price comparisons locally", () => {
  const rows = [
    product({ id: "active", sku: "A", priceBookTypes: { costBook: "cost" } }),
    product({ id: "inactive", sku: "B", isActive: false, lifecycleStatus: "archived", priceBookTypes: { costBook: "cost" } }),
  ];
  const active = exploreProductCatalog(rows, [], {
    status: "active", view: "flat", priceCondition: "eq", priceAgainst: "cost", priceBookId: "costBook",
  });
  const inactive = exploreProductCatalog(rows, [], { status: "inactive", view: "flat" });
  expect(active.rows.map((row) => row.id)).toEqual(["active"]);
  expect(inactive.rows.map((row) => row.id)).toEqual(["inactive"]);
});


test("reuses the Inventory searchable view while excluding variant parent placeholders", () => {
  const parent = product({ id: "parent", sku: "PARENT", isVariantParent: true });
  const sku = product({ id: "sku", sku: "SKU" });
  const catalog = [parent, sku];
  const first = getInventorySearchableProducts(catalog);
  expect(first).toEqual([sku]);
  expect(getInventorySearchableProducts(catalog)).toBe(first);
  expect(getInventorySearchableProducts([...catalog])).not.toBe(first);

  const noParents = [sku];
  expect(getInventorySearchableProducts(noParents)).toBe(noParents);
});

test("group SKU counts and expanded rows use active filters", () => {
  const parent = product({ id: "parent", sku: "GROUP", isVariantParent: true });
  const active = product({
    id: "active", sku: "TILE-1", parentProductId: "parent",
    categoryId: "tile", brandId: "brand-a",
  });
  const stopped = product({
    id: "stopped", sku: "TILE-2", parentProductId: "parent",
    isActive: false, lifecycleStatus: "archived", categoryId: "tile", brandId: "brand-a",
  });
  const otherBrand = product({
    id: "other-brand", sku: "TILE-3", parentProductId: "parent",
    categoryId: "tile", brandId: "brand-b",
  });
  const catalog = [parent, active, stopped, otherBrand];

  const activeResult = exploreProductCatalog(catalog, [], {
    status: "active", brandId: "brand-a", view: "grouped",
  });
  expect(activeResult.total).toBe(1);
  expect(activeResult.rows[0].variantGroup?.count).toBe(1);
  expect(activeResult.rows[0].variantGroup?.members.map((row) => row.id)).toEqual(["active"]);
  expect(activeResult.rows[0].childCount).toBe(1);
  expect(activeResult.rows[0].children.map((row) => row.id)).toEqual(["active"]);

  const stoppedResult = exploreProductCatalog(catalog, [], { status: "inactive", view: "grouped" });
  expect(stoppedResult.total).toBe(1);
  expect(stoppedResult.rows[0].variantGroup?.count).toBe(1);
  expect(stoppedResult.rows[0].variantGroup?.members.map((row) => row.id)).toEqual(["stopped"]);

  const searchedStopped = exploreProductCatalog(catalog, [], { status: "inactive", query: "TILE-2", view: "grouped" });
  expect(searchedStopped.total).toBe(1);
  expect(searchedStopped.rows.map((row) => row.id)).toEqual(["stopped"]);

  const flatResult = exploreProductCatalog(catalog, [], {
    status: "active", brandId: "brand-a", view: "flat",
  });
  expect(flatResult.total).toBe(1);
  expect(flatResult.rows.map((row) => row.id)).toEqual(["active"]);
});

test("bulk selection respects active/inactive variants and skips parents and duplicates", () => {
  const parent = product({ id: "parent", isVariantParent: true });
  const active = product({ id: "active-child", parentProductId: "parent" });
  const inactive = product({
    id: "inactive-child", parentProductId: "parent",
    isActive: false, lifecycleStatus: "archived",
  });
  const groupRow = { ...parent, variantGroup: { members: [parent, active, inactive, active] } };
  const standalone = product({ id: "inactive-standalone", isActive: false, lifecycleStatus: "archived" });
  const rows = [groupRow, standalone];

  expect(visibleProductSelections(rows, true, "active")).toEqual([
    { id: "active-child", isActive: true },
  ]);
  expect(visibleProductSelections(rows, true, "inactive")).toEqual([
    { id: "inactive-child", isActive: false },
    { id: "inactive-standalone", isActive: false },
  ]);
  expect(visibleProductSelections(rows, true, "all")).toEqual([
    { id: "active-child", isActive: true },
    { id: "inactive-child", isActive: false },
    { id: "inactive-standalone", isActive: false },
  ]);
});
