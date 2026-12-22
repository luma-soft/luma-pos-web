import { expect, mock, test } from "bun:test";
import * as navigation from "next/navigation";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readSource } from "../../../../test-support/read-source.mjs";

mock.module("server-only", () => ({}));
mock.module("next/navigation", () => ({
  ...navigation,
  usePathname: () => "/inventory",
  useRouter: () => ({ push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
mock.module("next-intl", () => ({
  useLocale: () => "vi",
  useTranslations: () => (key) => key === "products.kind.labels.product" ? "Sản phẩm" : key,
}));
mock.module("@/components/confirm-dialog-provider", () => ({
  useConfirmDialog: () => ({ confirm: async () => false }),
}));
mock.module("@/lib/actions/products", () => ({
  deleteProduct: async () => ({}),
  setCameraMaterial: async () => ({}),
  setProductActive: async () => ({}),
}));
mock.module("./product-selection", () => ({
  useProductSelection: () => ({
    selectedIds: new Set(), selectedVisibleIds: [], allSelected: false,
    toggle() {}, toggleMany() {}, toggleAll() {},
  }),
}));
mock.module("@/components/data-table", () => ({
  stopRowToggle() {},
  DataTableShell: (props) => {
    const productColumn = props.columns.find((column) => column.key === "product");
    return createElement("table", null, createElement("tbody", null, props.rows.map((row) => [
      createElement("tr", { key: row.id }, createElement("td", null, productColumn.render(row))),
      props.renderFollowingRows(row, [productColumn]),
    ])));
  },
}));

const { ProductsTable } = await import("./products-table.tsx");

const member = {
  id: "variant-64", sku: "LEXAR-64", name: "Thẻ nhớ Lexar MicroSD - 64GB",
  productKind: "product", variantName: "64GB", isVariantParent: false,
  isActive: true, baseUnit: "cái", costPrice: "0", retailPrice: "355000",
  minCostPrice: "0", maxCostPrice: "0", minRetailPrice: "355000", maxRetailPrice: "355000",
  totalStock: "0", reservedStock: "0", units: [], stockMovements: [], comboItems: [],
};
const root = {
  ...member,
  id: "lexar-group",
  sku: "LEXAR",
  name: "Thẻ nhớ Lexar MicroSD",
  isVariantParent: true,
  variantGroup: {
    id: "lexar-group", name: "Thẻ nhớ Lexar MicroSD", kind: "native",
    count: 1, members: [member], minCostPrice: "0", maxCostPrice: "0",
    minRetailPrice: "355000", maxRetailPrice: "355000", totalStock: "0",
  },
};

test("searched variants are rows of their own and keep the product-kind badge", () => {
  const html = renderToStaticMarkup(createElement(ProductsTable, {
    rows: [member], grouped: false, selectionEnabled: false,
  }));

  expect(html).toContain("Thẻ nhớ Lexar MicroSD - 64GB");
  expect(html).toContain(">Sản phẩm</span>");
});

test("groups list their variants, with the product-kind badge, only once opened", () => {
  const html = renderToStaticMarkup(createElement(ProductsTable, {
    rows: [root], grouped: true, selectionEnabled: false,
  }));
  expect(html).toContain("Thẻ nhớ Lexar MicroSD");
  expect(html).not.toContain("Thẻ nhớ Lexar MicroSD - 64GB");

  const table = readSource("./products-table.tsx", import.meta.url);
  const openedRows = table.slice(table.indexOf("renderFollowingRows="), table.indexOf("renderMobileRow="));
  expect(openedRows).toContain("<ProductKindBadge kind={child.productKind} />");
});
