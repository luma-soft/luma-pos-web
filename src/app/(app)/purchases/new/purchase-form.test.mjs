import { beforeEach, describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const translate = (key) => key;
const productId = "00000000-0000-4000-8000-000000000001";
const purchaseId = "00000000-0000-4000-8000-000000000002";
const options = { suppliers: [{ id: "supplier", name: "Nhà cung cấp", currentDebt: "125000" }], warehouses: [{ id: "warehouse", name: "Kho" }] };
const products = [{ id: productId, name: "Ống nhựa", sku: "SP001", baseUnit: "m", costPrice: "100000", units: [] }];
const purchase = {
  id: purchaseId, code: "PN001", status: "received", supplierId: "supplier", warehouseId: "warehouse",
  supplierName: "Nhà cung cấp", warehouseName: "Kho", createdAt: new Date("2026-09-04T00:00:00Z"),
  subtotal: "190000", discount: "10000", vatRate: "10", tax: "18000", shippingFee: "20000",
  total: "218000", amountPaid: "50000", note: "", invoiceNumber: "",
  items: [{ id: "item", productId, productName: "Ống nhựa", sku: "SP001", baseUnit: "m", quantity: "2", unitCost: "100000", discount: "10000", total: "190000" }],
};

mock.module("server-only", () => ({}));
const navigation = await import("next/navigation");
mock.module("next/navigation", () => ({ ...navigation, useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => "/purchases/new", useSearchParams: () => new URLSearchParams(), notFound: () => { throw new Error("Not found"); }, redirect: () => { throw new Error("Redirect"); } }));
mock.module("next-intl", () => ({ useTranslations: () => translate, useLocale: () => "vi" }));
mock.module("next-intl/server", () => ({ getTranslations: async () => translate }));
mock.module("@/lib/auth/store-context", () => ({ requireStoreContext: async () => ({ storeId: "store-1", role: "owner" }) }));
mock.module("@/components/tenant-client-scope", () => ({ useTenantClientScope: () => ({ storeId: "store-1", userId: "owner" }) }));
mock.module("@/components/product-catalog-provider", () => ({ useProductCatalog: () => ({ products: [], status: "synced", search: () => [], refresh: async () => {} }) }));
mock.module("@/components/mobile-pushed-screen", () => ({
  MobilePushedScreen: ({ title, children }) => createElement("main", null, title, children),
  MobileGroupedSection: ({ title, children }) => createElement("section", null, title, children),
}));
mock.module("@/components/app-data-sync-provider", () => ({ useRefreshAppDataOnReturn: () => () => {} }));
mock.module("@/components/ai-quick-actions/ai-quick-action-button", () => ({ AiQuickActionButton: () => null }));
mock.module("@/components/ai-quick-actions/ai-quick-action-modal", () => ({ AiQuickActionModal: () => null }));
mock.module("@/lib/actions/purchases", () => ({ createPurchase: async () => ({ ok: false }), savePurchaseDraft: async () => ({ ok: false }), updatePurchase: async () => ({ ok: false }), cancelPurchase: async () => ({ ok: false }) }));
mock.module("@/lib/actions/purchase-search", () => ({ resolvePurchaseDraftProducts: async () => [] }));
mock.module("@/lib/data/inventory", () => ({ getPurchase: async () => purchase, getPurchaseEditHistory: async () => [], getPurchaseFormOptions: async () => options, getPurchaseProductRowsByIds: async () => products }));
mock.module("@/lib/print/template", () => ({ getPrintTemplate: async () => ({ paperDefault: "a4", options: { showDebt: true } }), getPrintTemplatesForDoc: async () => [] }));

const { PurchaseForm } = await import("./purchase-form.tsx");
const { default: EditPurchasePage } = await import("../[id]/edit/page.tsx");
const { default: NewPurchasePage } = await import("./page.tsx");
const { MobilePurchaseDetail } = await import("../../inventory/tabs/purchase-detail-mobile.tsx");
const { default: PrintPurchasePage } = await import("../[id]/print/page.tsx");
const { ConfirmDialogProvider } = await import("@/components/confirm-dialog-provider");

const purchaseLine = purchase.items[0];
beforeEach(() => { purchase.shippingFee = "20000"; purchase.status = "received"; purchase.items = [purchaseLine]; });

function initialValues(shippingFee) {
  return {
    supplierId: "supplier", warehouseId: "warehouse", discount: 10000, vatRate: 10,
    shippingFee, invoiceNumber: "", amountPaid: 50000, note: "",
    items: [{ productId, quantity: 2, unitCost: 100000, discount: 10000 }],
  };
}

describe("purchase freight", () => {
  test("shows the selected supplier's existing payable separately from this receipt debt", () => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, { options, initialProducts: products, initialValues: initialValues(20000), mode: "edit", purchaseId }));
    expect(html).toContain("purchases.currentSupplierDebt");
    expect(html).toContain("125.000");
    expect(html).toContain("168.000");
  });

  test("form includes freight after discount and VAT in total and debt", () => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, { options, initialProducts: products, initialValues: initialValues(20000), mode: "edit", purchaseId }));
    expect(html).toContain('for="purchase-shipping-fee"');
    expect(html).toContain("Phí vận chuyển");
    expect(html).toContain('id="purchase-shipping-fee"');
    expect(html).toContain('value="20.000"');
    expect(html).toContain("218.000");
    expect(html).toContain("168.000");
  });

  test("older form seeds without freight default to zero", () => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, { options, initialProducts: products, initialValues: initialValues(undefined), mode: "edit", purchaseId }));
    expect(html).toContain("198.000");
    expect(html).toContain("148.000");
    expect(html).not.toContain("NaN");
  });

  test("edit and copy keep the recorded freight", async () => {
    const edit = await EditPurchasePage({ params: Promise.resolve({ id: purchaseId }) });
    const copy = await NewPurchasePage({ searchParams: Promise.resolve({ copyFrom: purchaseId }) });
    expect(edit.props.initialValues.shippingFee).toBe(20000);
    expect(copy.props.initialValues.shippingFee).toBe(20000);
  });

  test("returning from product creation passes the created product back to the form", async () => {
    const page = await NewPurchasePage({ searchParams: Promise.resolve({ createdProductId: productId }) });
    expect(page.props.createdProductIds).toEqual([productId]);
    expect(page.props.initialProducts.map((product) => product.id)).toEqual([productId]);
    expect(renderToStaticMarkup(page)).toContain("Ống nhựa");
  });

  test("detail explains the freight included in the purchase total", () => {
    const html = renderToStaticMarkup(createElement(ConfirmDialogProvider, null, createElement(MobilePurchaseDetail, { purchase, onBack() {} })));
    expect(html).toContain("shipping");
    expect(html).toContain("20.000");
    expect(html).toContain("218.000");
  });

  test("print passes freight as a separate total with the saved grand total", async () => {
    const page = await PrintPurchasePage({ params: Promise.resolve({ id: purchaseId }), searchParams: Promise.resolve({}) });
    const doc = page.props.children[1].props.children;
    expect(doc.props.totals).toContainEqual({ label: "Phí vận chuyển", value: 20000, kind: "shipping" });
    expect(doc.props.grandTotal).toBe(218000);
  });

  test("print names the size bought and the unit its quantity and price are in", async () => {
    const printedLine = async () => {
      const page = await PrintPurchasePage({ params: Promise.resolve({ id: purchaseId }), searchParams: Promise.resolve({}) });
      return renderToStaticMarkup(page.props.children[1].props.children).match(/<tbody>.*?<\/tbody>/s)[0].replace(/<[^>]+>/g, "|");
    };
    expect(await printedLine()).toMatch(/\|Ống nhựa\|.*\|m\|/); // an old receipt without a unit was in the base unit
    purchase.items = [{ ...purchaseLine, unitName: "Cây", productVariantName: "21 / C2" }];
    expect(await printedLine()).toMatch(/\|Ống nhựa · 21 \/ C2\|.*\|Cây\|/);
  });
});

describe("automatic receipt company price", () => {
  test.each([false, true, undefined])("capability %s never shows a manual company-price control", (canEditCompanyPrices) => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, {
      options, initialProducts: products, initialValues: initialValues(0),
      mode: "edit", purchaseId, canEditCompanyPrices,
    }));
    expect(html).not.toContain("Cập nhật giá công ty");
  });
});


describe("purchase edit return navigation", () => {
  test("back opens the same purchase in the inventory detail modal", () => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, {
      options, initialProducts: products, initialValues: initialValues(0), mode: "edit", purchaseId,
    }));
    expect(html).toContain(`href="/inventory?tab=purchases&amp;detailPurchaseId=${purchaseId}"`);
  });

  test("new purchases still return to the purchase list", () => {
    const html = renderToStaticMarkup(createElement(PurchaseForm, { options }));
    expect(html).toContain('href="/purchases"');
    expect(html).not.toContain("detailPurchaseId=");
  });
});


describe("purchase draft actions", () => {
  function renderForm(props = {}) {
    return renderToStaticMarkup(createElement(PurchaseForm, { options, initialProducts: products, ...props }));
  }
  function button(html, label) {
    return [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].map((match) => match[0]).find((value) => value.includes(label));
  }
  test("new purchase exposes draft and receive with a positive fractional quantity", () => {
    const values = initialValues(0);
    values.items[0].quantity = 0.5;
    const html = renderForm({ initialValues: values });
    expect(button(html, "purchases.saveDraft")).toBeDefined();
    expect(button(html, "purchases.saveDraft")).not.toContain('disabled=""');
    expect(button(html, "purchases.complete")).not.toContain('disabled=""');
    expect(html).toContain("purchases.draftHint");
  });
  test("new purchase exposes the create-product action but edit does not", () => {
    const createHtml = renderForm();
    const editHtml = renderForm({ mode: "edit", purchaseId });

    expect(button(createHtml, "purchases.addProduct")).toBeDefined();
    expect(button(editHtml, "purchases.addProduct")).toBeUndefined();
  });
  test("receive action keeps a concise label without repeating the total", () => {
    const html = renderForm({ initialValues: initialValues(0) });
    const receiveButton = button(html, "purchases.complete");

    expect(receiveButton).toBeDefined();
    expect(receiveButton).not.toContain("·");
    expect(receiveButton).not.toContain("198.000");
  });
  test("empty or invalid quantities disable both mutations", () => {
    for (const quantity of [0, -1, NaN]) {
      const values = initialValues(0);
      values.items[0].quantity = quantity;
      const html = renderForm({ initialValues: values });
      expect(button(html, "purchases.saveDraft")).toContain('disabled=""');
      expect(button(html, "purchases.complete")).toContain('disabled=""');
    }
    const html = renderForm({ initialProducts: [] });
    expect(button(html, "purchases.saveDraft")).toContain('disabled=""');
  });
  test("missing supplier or warehouse disables saving", () => {
    for (const key of ["supplierId", "warehouseId"]) {
      const html = renderForm({ initialValues: { ...initialValues(0), [key]: "" } });
      expect(button(html, "purchases.saveDraft")).toContain('disabled=""');
      expect(button(html, "purchases.complete")).toContain('disabled=""');
    }
  });
  test("editing a draft can keep the draft or receive it", async () => {
    purchase.status = "draft";
    const page = await EditPurchasePage({ params: Promise.resolve({ id: purchaseId }) });
    expect(page.props.purchaseStatus).toBe("draft");
    const html = renderToStaticMarkup(page);
    expect(button(html, "purchases.saveDraft")).toBeDefined();
    expect(button(html, "purchases.complete")).toBeDefined();
    expect(button(html, "purchases.saveChanges")).toBeUndefined();
  });
  test("received receipt cannot downgrade from edit form", async () => {
    const page = await EditPurchasePage({ params: Promise.resolve({ id: purchaseId }) });
    expect(page.props.purchaseStatus).toBe("received");
    const html = renderToStaticMarkup(page);
    expect(button(html, "purchases.saveDraft")).toBeUndefined();
    expect(button(html, "purchases.saveChanges")).toBeDefined();
  });
});
