import { expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

class UnauthorizedError extends Error {}
let requireUserImpl = async () => ({ id: "user-1" });
let requireStoreContextImpl = async () => ({ storeId: "store-1", role: "cashier" });

mock.module("next/navigation", () => ({
  redirect: (path) => { throw new Error(`redirect:${path}`); },
  usePathname: () => "/pos",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));
mock.module("@/lib/actions/common", () => ({
  requireUser: () => requireUserImpl(),
}));
mock.module("@/lib/auth/store-context", () => ({
  requireStoreContext: () => requireStoreContextImpl(),
  UnauthorizedError,
}));
mock.module("@/components/product-catalog-provider", () => ({
  ProductCatalogProvider: ({ children }) => children,
}));
mock.module("@/components/mobile-tabbar", () => ({ MobileTabBar: () => null }));
mock.module("@/lib/product-sort-preference-server", () => ({ getProductSortPreference: async () => "name" }));
mock.module("@/components/pull-to-refresh", () => ({ PullToRefresh: () => null }));
mock.module("@/components/offline-session-recorder", () => ({ OfflineSessionRecorder: () => null }));

const { useTenantClientScope } = await import("@/components/tenant-client-scope");
const { default: PosLayout } = await import("./layout");

function CustomerDialogScopeProbe() {
  return createElement("span", null, useTenantClientScope());
}

test("POS provides the tenant scope required when the customer dialog mounts", async () => {
  const tree = await PosLayout({ children: createElement(CustomerDialogScopeProbe) });

  expect(() => renderToStaticMarkup(tree)).not.toThrow();
  expect(renderToStaticMarkup(tree)).toContain("user-1:cashier");
});

test("POS sends a signed-out user or one without a store to login", async () => {
  requireUserImpl = async () => { throw new UnauthorizedError(); };
  requireStoreContextImpl = async () => { throw new UnauthorizedError(); };
  await expect(PosLayout({ children: null })).rejects.toThrow("redirect:/login");

  requireUserImpl = async () => ({ id: "user-1" });
  await expect(PosLayout({ children: null })).rejects.toThrow("redirect:/login");

  requireStoreContextImpl = async () => { throw new Error("BACKEND_UNAVAILABLE: down"); };
  await expect(PosLayout({ children: null })).rejects.toThrow("BACKEND_UNAVAILABLE");
});
