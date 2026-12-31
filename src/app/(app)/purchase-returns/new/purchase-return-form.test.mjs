import { afterEach, describe, expect, mock, test } from "bun:test";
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
let saveResult = { ok: true, data: { id: "return-1" } };
const save = async () => saveResult;
mock.module("@/lib/actions/purchase-returns", () => ({ createPurchaseReturn: save, updatePurchaseReturn: save }));
// Captures the form's buttons, so a test can press "complete" without a DOM.
const button = { ...await import("@/components/ui/button") };
let buttons = [];
mock.module("@/components/ui/button", () => ({ ...button, Button: (props) => { buttons.push(props); return createElement(button.Button, props); } }));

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

describe("purchase return form after saving", () => {
  const originalWindow = globalThis.window;
  afterEach(() => { globalThis.window = originalWindow; });

  const complete = async (result) => {
    const opened = [];
    saveResult = result;
    buttons = [];
    const purchase = purchaseWith({});
    renderToStaticMarkup(createElement(PurchaseReturnForm, {
      options, initialPurchase: purchase,
      initial: { id: "return-1", code: "THN001", status: "draft", supplierId: "supplier", warehouseId: "warehouse", debtAmount: "0", items: [{ ...purchase.items[0], quantity: "5.12", purchaseOrderItemId: "item" }] },
    }));
    globalThis.window = { location: { assign: (href) => opened.push(href) } };
    await buttons.find((props) => props.children === "Hoàn tất phiếu trả").onClick();
    return opened;
  };

  test("leaves the form and opens the saved return", async () => {
    expect(await complete({ ok: true, data: { id: "return-1" } })).toEqual(["/inventory?tab=purchase-returns&expanded=return-1"]);
  });

  test("stays on the form when the save fails", async () => {
    expect(await complete({ ok: false, error: "errors.serverError" })).toEqual([]);
  });
});
