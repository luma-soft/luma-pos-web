import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { StockTab } from "./tabs/stock";
import { ProductsTab, ProductsTabLoading } from "./tabs/products";
import { PricingTab } from "./tabs/pricing";
import { PurchasesTab } from "./tabs/purchases";
import { PurchaseReturnsTab } from "./tabs/purchase-returns";
import { InternalUseTab } from "./tabs/internal-use";
import { MovementsTab } from "./tabs/movements";
import { INVENTORY_PAGE_CLASS, InventoryHeader } from "./inventory-header";
import { InventoryTabErrorBoundary } from "./inventory-tab-error-boundary";
import { KeepPreviousContent } from "@/components/keep-previous-content";

export const dynamic = "force-dynamic";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const t = await getTranslations();
  const params = await searchParams;
  const requestedTab = params.tab ?? "products";
  if (requestedTab === "stocktakes") {
    const redirectedParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (!value || key === "tab") continue;
      redirectedParams.set(key === "q" ? "stocktakeQ" : key, value);
    }
    redirectedParams.set("tab", "stock");
    redirect(`${Routes.Inventory}?${redirectedParams.toString()}`);
  }
  const tab = requestedTab === "categories" ? "products" : requestedTab;
  const effectiveParams = requestedTab === "categories"
    ? { ...params, tab: "products", catalog: "categories" }
    : params;
  const tabTitle = requestedTab === "categories" ? t("categories.title")
    : tab === "camera-materials" ? t("inventory.cameraMaterials")
      : tab === "purchases" ? t("nav.purchases")
        : tab === "stock" ? t("inventory.warehouseTab")
          : tab === "movements" ? t("inventory.movementsTab.tab")
          : tab === "pricing" ? t("nav.pricing")
            : tab === "purchase-returns" ? t("purchaseReturns.title")
              : tab === "internal" ? t("nav.internalUse")
                  : t("nav.products");
  const tabContent = tab === "products" || tab === "camera-materials" ? <ProductsTab searchParams={tab === "camera-materials" ? { ...effectiveParams, cameraMaterials: "1" } : effectiveParams} />
    : tab === "pricing" ? <PricingTab searchParams={params} />
      : tab === "purchases" ? <PurchasesTab searchParams={params} />
        : tab === "purchase-returns" ? <PurchaseReturnsTab searchParams={params} />
          : tab === "internal" ? <InternalUseTab searchParams={params} />
            : tab === "movements" ? <MovementsTab />
                : <StockTab searchParams={params} />;
  const showProductListLoadingBoundary =
    tab === "products" && !effectiveParams.productModal && effectiveParams.catalog !== "categories";

  return (
    <div className={INVENTORY_PAGE_CLASS}>
      <InventoryHeader activeTab={tab} />

      <InventoryTabErrorBoundary tabTitle={tabTitle}>
        {tab === "products" && effectiveParams.catalog !== "categories" ? (
          <Suspense fallback={<ProductsTabLoading />}>
            <KeepPreviousContent
              fallback={showProductListLoadingBoundary ? <ProductsTabLoading /> : null}
            >
              {tabContent}
            </KeepPreviousContent>
          </Suspense>
        ) : tabContent}
      </InventoryTabErrorBoundary>
    </div>
  );
}
