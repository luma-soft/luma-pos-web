import { expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

const productId = "00000000-0000-4000-8000-000000000001";
const pipe = {
  id: productId, name: "Ống 21 C2", sku: "SP000051", baseUnit: "m", costPrice: "7904", lastPurchasePrice: "8000", retailPrice: "13000",
  units: [{ unitName: "Cây", multiplier: "4.0000", priceOverride: null }],
};

/** Keeps a module as it is, except for what needs the app or the server around it. */
async function replaceParts(path, parts) {
  const original = await import(path);
  mock.module(path, () => ({ ...original, ...parts }));
}
mock.module("server-only", () => ({}));
await replaceParts("next/navigation", {
  useRouter: () => ({}),
  usePathname: () => "/purchases/new",
  useSearchParams: () => new URLSearchParams(),
});
await replaceParts("next-intl", { useLocale: () => "vi", useTranslations: () => (key) => key });
await replaceParts("@/lib/auth/store-context", { requireStoreContext: async () => ({ storeId: "store", role: "owner" }) });
await replaceParts("@/components/tenant-client-scope", { useTenantClientScope: () => ({ storeId: "store", userId: "owner" }) });
await replaceParts("@/components/product-catalog-provider", {
  useProductCatalog: () => ({ products: [], status: "synced", search: () => [], refresh: async () => {} }),
});
await replaceParts("@/components/confirm-dialog-provider", { useConfirmDialog: () => ({}) });
await replaceParts("@/components/app-data-sync-provider", { useRefreshAppDataOnReturn: () => () => {} });
await replaceParts("@/lib/data/inventory", {
  getPurchaseFormOptions: async () => ({ suppliers: [], warehouses: [{ id: "warehouse", name: "Kho" }] }),
  getPurchaseProductRowsByIds: async () => [pipe],
});

const { default: NewPurchasePage } = await import("./page.tsx");

/** The unit, quantity and unit cost of the only line. */
async function firstLine(query) {
  const page = await NewPurchasePage({ searchParams: Promise.resolve(query) });
  const html = renderToStaticMarkup(page);
  const values = [...html.matchAll(/value="([^"]*)"/g)].map((match) => match[1]);
  return { html, values };
}

test("a product opened by its larger unit is received in that unit, at that unit's cost", async () => {
  const { html, values } = await firstLine({ productId, unit: "Cây" });
  expect(values).toContain("32.000");
  expect(values).not.toContain("8.000");
  expect(html).toContain(`/products/${productId}?unit=C%C3%A2y`);
});

test("without a unit, or with one the product does not have, the base unit is received", async () => {
  for (const query of [{ productId }, { productId, unit: "Hộp" }]) {
    const { html, values } = await firstLine(query);
    expect(values).toContain("8.000");
    expect(html).toContain(`/products/${productId}?unit=m`);
  }
});
