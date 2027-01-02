import { beforeEach, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

let query = "";
mock.module("server-only", () => ({}));
/** Keeps a module as it is, except for the hooks that need the app around them. */
async function replaceHooks(path, hooks) {
  const original = await import(path);
  mock.module(path, () => ({ ...original, ...hooks }));
}
await replaceHooks("next/navigation", {
  usePathname: () => "/products/pipe",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(query),
});
await replaceHooks("next-intl", {
  useLocale: () => "vi",
  useTranslations: (scope) => (key, values) =>
    [scope ? `${scope}.${key}` : key, ...Object.values(values ?? {})].join(" "),
});
await replaceHooks("@/components/product-catalog-provider", { useProductCatalog: () => ({ snapshot: null }) });
await replaceHooks("@/components/confirm-dialog-provider", { useConfirmDialog: () => ({}) });
await replaceHooks("@/components/app-data-sync-provider", { useRefreshAppDataOnReturn: () => () => {} });

const { ProductDetailCode, ProductDetailView } = await import("./products-table.tsx");

const pipe = {
  id: "pipe", sku: "SP000051", barcode: "893051", name: "Ống 21 C2", productKind: "product",
  isActive: true, isVariantParent: false, children: [], parentProductId: null,
  baseUnit: "m", costPrice: "7904", retailPrice: "13000",
  totalStock: "89.3", reservedStock: "8", minLevel: "20",
  unitDefinitions: [
    { unitName: "Cây", multiplier: "4.0000", sku: "SP001441", barcode: null, priceOverride: null },
    { unitName: "Bó", multiplier: "40.0000", sku: null, barcode: "893040", priceOverride: "500000" },
  ],
  categoryName: "Ống nước", brandName: null, location: null, weight: null, dimensions: null,
  imageUrls: [], specs: {}, comboItems: [], relatedProducts: [], stockMovements: [], stockLocations: [],
};

const roll = { ...pipe, id: "roll", sku: "SP000099", variantName: "Cuộn", retailPrice: "9000", unitDefinitions: [] };
/** The pipe as one product of a group, with the other `members`. */
function inGroup(members) {
  const product = { ...pipe, variantName: "21 / C2" };
  return { ...product, variantGroup: { id: "pipes", name: "Ống", kind: "native", count: members.length + 1, members: [product, ...members] } };
}

/** The rendered texts, in order. */
function texts(element) {
  return renderToStaticMarkup(element).split(/<[^>]*>/).map((text) => text.replaceAll("\u00a0", " ").trim()).filter(Boolean);
}
const detail = (product = pipe) => texts(createElement(ProductDetailView, { product }));
/** Every value printed right after a label, on phones and on computers. */
const valuesOf = (rendered, label) => rendered.flatMap((text, index) => text === label ? [rendered[index + 1]] : []);

beforeEach(() => { query = ""; });

test("a product opened by its larger unit shows that unit's code, prices and stock", () => {
  query = "unit=C%C3%A2y";
  const rendered = detail();
  expect(valuesOf(rendered, "products.fields.sku")).toEqual(["SP001441"]);
  expect(valuesOf(rendered, "mobile.products.sku")).toEqual(["SP001441"]);
  // The product's own barcode sells one metre, not one pipe.
  expect(valuesOf(rendered, "products.fields.barcode")).toEqual(["—"]);
  expect(new Set(valuesOf(rendered, "products.pricing.retailPrice"))).toEqual(new Set(["52.000 ₫"]));
  expect(new Set(valuesOf(rendered, "products.pricing.costPrice"))).toEqual(new Set(["31.616đ", "31.616 ₫"]));
  expect(new Set(valuesOf(rendered, "products.stock.current"))).toEqual(new Set(["22,3 Cây", "22,325 Cây"]));
  expect(rendered).toContain("mobile.products.stockLeft 22,3 Cây");
  expect(rendered).toContain("SP001441 · Ống nước");
});

test("the base unit of the product stays named as such", () => {
  query = "unit=C%C3%A2y";
  const rendered = detail();
  expect(rendered[rendered.indexOf("mobile.products.baseUnitHint") + 1]).toBe("m");
});

test("phones list every unit with its conversion, and mark the shown one", () => {
  const units = () => [...renderToStaticMarkup(createElement(ProductDetailView, { product: pipe }))
    .matchAll(/<button type="button" aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)]
    .map(([, pressed, html]) => [pressed, html.split(/<[^>]*>/).map((text) => text.replaceAll("\u00a0", " ").trim()).filter(Boolean).join(" ")]);
  query = "unit=C%C3%A2y";
  const rows = units();
  expect(rows.map(([pressed]) => pressed)).toEqual(["false", "true", "false"]);
  expect(rows[0][1]).toStartWith("m products.expand.unitConversion.base");
  expect(rows[1][1]).toStartWith("Cây 1 Cây = 4 m");
  expect(rows[1][1]).toContain("52.000đ");
  expect(rows[2][1]).toContain("500.000đ");
  // The unit can still be changed from a converted one, in the phone header and on computers.
  const markup = renderToStaticMarkup(createElement(ProductDetailView, { product: pipe }));
  expect(markup.split('aria-label="Đơn vị tính Ống 21 C2"').length - 1).toBe(2);
});

test("a unit without a code of its own keeps the product's code and shows its own barcode and price", () => {
  query = "unit=B%C3%B3";
  const rendered = detail();
  expect(valuesOf(rendered, "products.fields.sku")).toEqual(["SP000051"]);
  expect(valuesOf(rendered, "products.fields.barcode")).toEqual(["893040"]);
  expect(new Set(valuesOf(rendered, "products.pricing.retailPrice"))).toEqual(new Set(["500.000 ₫"]));
});

test("without a unit, or with one the product does not have, the base unit is shown", () => {
  for (query of ["", "unit=H%E1%BB%99p"]) {
    const rendered = detail();
    expect(valuesOf(rendered, "products.fields.sku")).toEqual(["SP000051"]);
    expect(valuesOf(rendered, "products.fields.barcode")).toEqual(["893051"]);
    expect(new Set(valuesOf(rendered, "products.stock.current"))).toEqual(new Set(["89,3 m"]));
  }
});

test("the stock tab counts in the shown unit", () => {
  query = "detailTab=stock&unit=C%C3%A2y";
  const rendered = detail();
  expect(rendered.filter((text) => text.startsWith("22,325"))).toContain("22,325 Cây");
  expect(valuesOf(rendered, "mobile.products.reserved")).toEqual(["2 Cây"]);
  expect(valuesOf(rendered, "mobile.products.minimum")).toEqual(["5 Cây"]);
});

test("the variant picker shows every variant in the shown unit it has", () => {
  const chips = () => [...renderToStaticMarkup(createElement(ProductDetailView, { product: inGroup([roll]) }))
    .matchAll(/role="radio"[^>]* title="([^"]*)"/g)].map(([, title]) => title.replaceAll("\u00a0", " ")).slice(0, 2);
  query = "unit=C%C3%A2y";
  expect(chips()).toEqual(["SP001441 · 52.000 ₫", "SP000099 · 9.000 ₫"]);
  const manyVariants = inGroup(Array.from({ length: 21 }, (_, index) => ({ ...roll, id: `roll-${index}` })));
  const rendered = detail(manyVariants);
  expect(rendered).toContain("21 / C2 · SP001441");
  expect(rendered).toContain("52.000 ₫ · products.variants.stock 22,325 Cây");
  query = "";
  expect(chips()).toEqual(["SP000051 · 13.000 ₫", "SP000099 · 9.000 ₫"]);
  expect(detail(manyVariants)).toContain("21 / C2 · SP000051");
});

test("the list of the group goes by the codes of the shown unit, on phones and on computers", () => {
  const codes = () => {
    const rendered = detail(inGroup([roll]));
    return rendered.slice(rendered.indexOf("products.variants.count 2")).filter((text) => /^SP\d+$/.test(text));
  };
  query = "detailTab=related&unit=C%C3%A2y";
  expect(codes()).toEqual(["SP001441", "SP000099", "SP001441", "SP000099"]);
  query = "detailTab=related";
  expect(codes()).toEqual(["SP000051", "SP000099", "SP000051", "SP000099"]);
});

test("a purchase started from the detail is in the shown unit", () => {
  const purchaseLink = () => renderToStaticMarkup(createElement(ProductDetailView, { product: pipe }))
    .match(/href="(\/purchases\/new[^"]*)"/)?.[1].replaceAll("&amp;", "&");
  query = "unit=C%C3%A2y";
  expect(purchaseLink()).toBe("/purchases/new?productId=pipe&unit=C%C3%A2y");
  query = "";
  expect(purchaseLink()).toBe("/purchases/new?productId=pipe");
});

test("the header names the code and unit that are shown", () => {
  const header = (product) => texts(createElement(ProductDetailCode, { product })).join("");
  query = "unit=C%C3%A2y";
  expect(header(pipe)).toBe("SP001441 · Cây");
  query = "";
  expect(header(pipe)).toBe("SP000051 · m");
  expect(header({ ...pipe, unitDefinitions: [] })).toBe("SP000051");
});
