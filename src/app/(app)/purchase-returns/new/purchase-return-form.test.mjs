import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const translate = (key) => key;
const productId = "00000000-0000-4000-8000-000000000001";
const options = { suppliers: [{ id: "supplier", name: "Nhà cung cấp" }], warehouses: [{ id: "warehouse", name: "Kho" }] };
const purchaseWith = (item) => ({
  id: "purchase", code: "PN001", supplierId: "supplier", warehouseId: "warehouse",
  items: [{
    id: "item", productId, productName: "Gạch 40*80", sku: "SP001", unitName: "m2", unitMultiplier: "1",
    quantity: "24.32", remainingReturnBaseQuantity: "24.32", unitCost: "200000", total: "4864000", ...item,
  }],
});

mock.module("server-only", () => ({}));
const navigation = await import("next/navigation");
mock.module("next/navigation", () => ({ ...navigation, useRouter: () => ({ push() {}, back() {}, refresh() {} }), usePathname: () => "/purchase-returns/new", useSearchParams: () => new URLSearchParams() }));
mock.module("next-intl", () => ({ useTranslations: () => translate, useLocale: () => "vi" }));
mock.module("@/components/tenant-client-scope", () => ({ useTenantClientScope: () => ({ storeId: "store-1", userId: "owner" }) }));
mock.module("@/components/product-catalog-provider", () => ({ useProductCatalog: () => ({ products: [], status: "synced", search: () => [], refresh: async () => {} }) }));
mock.module("@/components/app-data-sync-provider", () => ({ useRefreshAppDataOnReturn: () => () => {} }));
mock.module("@/lib/actions/purchase-returns", () => ({ createPurchaseReturn: async () => ({}), updatePurchaseReturn: async () => ({}) }));

const { PurchaseReturnForm } = await import("./purchase-return-form");
const render = (item = {}) => renderToStaticMarkup(createElement(PurchaseReturnForm, { options, initialPurchase: purchaseWith(item) }));
const productLinks = (html) => html.match(/<a [^>]*href="\/products\/[^>]*>/g) ?? [];

describe("purchase return form product links", () => {
  test("opens the product in a new tab, so the unsaved return stays", () => {
    const links = productLinks(render());
    expect(links).toHaveLength(2); // phone card + desktop row
    for (const link of links) {
      expect(link).toContain(`/products/${productId}`);
      expect(link).toContain('target="_blank"');
    }
  });

  test("a deleted product stays plain text", async () => {
    const { isDeletedProductName } = await import("@/lib/products/deleted-product");
    const name = "Gạch 40*80 {DEL}";
    expect(isDeletedProductName(name)).toBe(true);
    const html = render({ productName: name });
    expect(html).toContain("Gạch 40*80");
    expect(productLinks(html)).toHaveLength(0);
  });
});
