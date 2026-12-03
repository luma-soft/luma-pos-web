import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const priceWrites = [];
mock.module("@/lib/actions/price-books", () => ({
  createPriceBook: async () => ({ ok: false }),
  renamePriceBook: async () => ({ ok: false }),
  deletePriceBook: async () => ({ ok: false }),
  setProductPrice: async (input) => { priceWrites.push(input); return { ok: true }; },
  setProductCostPrice: async () => ({ ok: true }),
  applyPriceFormulaAll: async () => ({ ok: false }),
}));

let tableProps;
mock.module("next/navigation", () => ({
  useRouter: () => ({ refresh() {} }), usePathname: () => "/inventory", useSearchParams: () => new URLSearchParams(),
}));
mock.module("next-intl", () => ({ useTranslations: () => (key) => key, useLocale: () => "vi" }));
mock.module("@/components/confirm-dialog-provider", () => ({ useConfirmDialog: () => ({ confirm: async () => false }) }));
mock.module("@/components/data-table", () => ({
  DataTableShell: (props) => { tableProps = props; return null; },
  stopRowToggle: () => {},
}));

const { PriceBookEditor, PricingTable } = await import("./pricing-table.tsx");
const { PricingMobileSummaryRow } = await import("./pricing-mobile.tsx");

const books = [
  { id: "retail", name: "Giá chung", systemType: "retail", isDefault: true, sortOrder: 0 },
  { id: "cost", name: "Giá vốn", systemType: "cost", isDefault: false, sortOrder: 1 },
  { id: "purchase", name: "Giá nhập cuối", systemType: "purchase", isDefault: false, sortOrder: 2 },
  { id: "list", name: "Giá chưa chiết khấu", systemType: "list", isDefault: false, sortOrder: 3 },
];
const customBook = { id: "trade", name: "Giá thợ", systemType: null, isDefault: false, sortOrder: 4 };
const row = {
  id: "p1", sku: "SP001", name: "Ống nhựa", baseUnit: "m",
  costPrice: 90000, lastPurchase: null,
  prices: { retail: 120000, cost: 90000, purchase: null, list: null, trade: 110000 },
};
const labels = {
  formulaTitle: "Đặt giá theo công thức", belowCost: "Giá bán thấp hơn giá vốn",
  noData: "Chưa có dữ liệu",
};
const noop = () => {};

function editor(book, value = row) {
  return renderToStaticMarkup(createElement(PriceBookEditor, {
    row: value, book, defaultBookId: "retail", saving: false, saved: false,
    labels, onOpenFormula: noop, onChange: noop, onCommit: noop,
  }));
}

describe("pricing table sources and editing", () => {
  // Phones edit in a sheet that commits through the same requestSaveCell path.
  test("a commit waits for multi-unit confirmation and ignores unchanged prices", async () => {
    priceWrites.length = 0;
    const multiUnitRow = { ...row, units: [{ unitName: "cây", multiplier: 4, priceOverride: 480000 }] };
    renderToStaticMarkup(createElement(PricingTable, { books, rows: [multiUnitRow], total: 1 }));
    const commit = (price) => tableProps.columns.find((column) => column.key === "book:retail").render(multiUnitRow).props.onCommit(price);
    await commit(130000);
    expect(priceWrites).toEqual([]);
    await commit(120000);
    expect(priceWrites).toEqual([]);
  });

  test("a changed single-unit cell still saves directly", async () => {
    priceWrites.length = 0;
    renderToStaticMarkup(createElement(PricingTable, { books, rows: [{ ...row, units: [] }], total: 1 }));
    await tableProps.columns.find((column) => column.key === "book:retail").render(row).props.onCommit(130000);
    expect(priceWrites).toEqual([{ priceBookId: "retail", productId: row.id, price: 130000, unitName: "m", unitPriceMode: "keep",
      expected: { baseUnit: "m", retailPrice: 120000, basePrice: 120000, units: [] } }]);
  });

  test("price inputs preserve fractional prices from a synchronized unit source", () => {
    const html = editor(books[0], { ...row, prices: { ...row.prices, retail: 41.67 } });
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('value="41,67"');
  });

  test.each(books.filter((book) => ["cost", "purchase"].includes(book.systemType)))("$name exposes no price input or formula action", (book) => {
    const html = editor(book);
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<button");
  });

  test("missing purchase price is explicit and never falls back to retail", () => {
    const html = editor(books[2]);
    expect(html).toContain("Chưa có dữ liệu");
    expect(html).not.toContain("120.000");
  });

  test("shows variant name and attributes on desktop and mobile", () => {
    const variantRow = {
      ...row,
      name: "Đèn pha",
      variantName: "Phiên bản A",
      specs: { "Ánh sáng": ["Trắng"], "Công suất": ["100W"], __privateNote: ["ẩn"] },
    };
    const expected = "Đèn pha · Phiên bản A · Trắng · 100W";

    const mobile = renderToStaticMarkup(createElement(PricingMobileSummaryRow, {
      row: variantRow, book: books[0], defaultBookId: "retail", showCost: true, editable: true, onOpen: noop,
    }));
    renderToStaticMarkup(createElement(PricingTable, { books, rows: [variantRow], total: 1 }));
    const desktop = renderToStaticMarkup(tableProps.columns.find((column) => column.key === "product").render(variantRow));

    expect(mobile).toContain(expected);
    expect(desktop).toContain(expected);
    expect(mobile).not.toContain("ẩn");
    expect(desktop).not.toContain("ẩn");
  });

  test("a zero purchase price is a valid amount", () => {
    const html = editor(books[2], { ...row, prices: { ...row.prices, purchase: 0 } });
    expect(html).not.toContain("Chưa có dữ liệu");
    expect(html).toContain("0");
  });

  test.each([books[0], books[3], customBook])("$name exposes price and formula editors", (book) => {
    const html = editor(book);
    expect(html).toContain("<input");
    expect(html).toContain("Đặt giá theo công thức");
  });

  test("missing company catalogue price never uses a retail placeholder", () => {
    const html = editor(books[3]);
    expect(html).toContain('placeholder="Chưa có dữ liệu"');
    expect(html).not.toContain("120.000");
  });

  test("custom books keep their retail fallback placeholder", () => {
    const html = editor(customBook, { ...row, prices: { ...row.prices, trade: null } });
    expect(html).toContain('placeholder="120.000');
  });

  test("phones list the selected book's prices without inline inputs (iOS price book rows)", () => {
    const unitRow = { ...row, units: [{ unitName: "cuộn", multiplier: 100 }] };
    const html = renderToStaticMarkup(createElement(PricingMobileSummaryRow, {
      row: unitRow, book: books[0], defaultBookId: "retail", showCost: true, editable: true, onOpen: noop,
    }));
    expect(html).not.toContain("<input");
    expect(html).toContain("120.000 đ / m");
    expect(html).toContain("SP001 · m");
    expect(html).toContain("costPrice");
    expect(html).toContain("/ cuộn");

    const hiddenCost = renderToStaticMarkup(createElement(PricingMobileSummaryRow, {
      row, book: books[2], defaultBookId: "retail", showCost: false, editable: false, onOpen: noop,
    }));
    expect(hiddenCost).not.toContain("costPrice");
    expect(hiddenCost).toContain("noPrice");
    expect(hiddenCost).toContain("readOnly");
  });

  test("the table renders phone rows for the selected (default) book", () => {
    renderToStaticMarkup(createElement(PricingTable, { books, rows: [row], total: 1, canViewPurchasePrices: true }));
    const html = renderToStaticMarkup(tableProps.renderMobileRow({ row }));
    expect(html).toContain("120.000 đ / m");
    expect(html).not.toContain("<input");
  });

  test("desktop fixes the four system columns before custom books regardless of legacy sort order", () => {
    renderToStaticMarkup(createElement(PricingTable, {
      books: [customBook, ...books], rows: [row], total: 1, canViewPurchasePrices: true,
    }));
    expect(tableProps.columns.map((column) => column.key)).toEqual([
      "product", "book:cost", "book:purchase", "book:list", "book:retail", "book:trade",
    ]);
    expect(tableProps.columns.slice(1, 5).every((column) => column.required && column.defaultVisible)).toBe(true);
    expect(tableProps.columns[5].required).toBe(false);
  });

  test("keeps the shared header action and uses an embedded table frame without an empty column", () => {
    const html = renderToStaticMarkup(createElement(PricingTable, {
      books, rows: [row], total: 1, canViewPurchasePrices: true,
    }));
    expect(html).toContain('aria-haspopup="menu"');
    expect(tableProps.showColumnMenu).not.toBe(false);
    expect(tableProps.embedded).toBe(true);
    const dataWidth = tableProps.columns.reduce((sum, column) => sum + parseInt(column.width, 10), 0);
    expect(tableProps.minWidth).toBe(`${dataWidth}px`);
  });
});
