import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { ONLINE_SALES_ENABLED } from "@/lib/features";
import { getProduct } from "@/lib/data/products";
import { Pagination } from "@/components/pagination";
import { DesktopPagination } from "@/components/mobile-load-more";
import { loadCategoriesPage } from "./load-more-actions";
import { parsePageSize } from "@/lib/pagination";
import { MobileInventoryCatalogSkeleton } from "@/components/mobile-inventory-catalog-skeleton";
import { ShopeeListingModal } from "./shopee-listing-modal";
import { CAMERA_QUOTE_DETAIL_MATERIAL_SKUS, CAMERA_QUOTE_MATERIAL_SKUS } from "@/lib/data/camera-quote-constants";
import { getCategoriesWithCounts } from "@/lib/data/categories";
import { CategoriesManager } from "../../products/categories/categories-manager";
import { ProductCatalogSwitcher } from "./product-catalog-switcher";
import { ProductCatalogProductsContent } from "./product-catalog-products-content";
import { requireStoreContext } from "@/lib/auth/store-context";
import { canViewPurchasePrices } from "@/lib/pricing/system-price-books";
import { KeepPreviousContent } from "@/components/keep-previous-content";
import { ProductEditorModal } from "./product-editor-modal";
import { productModalHref, UUID_RE, type SP } from "./product-editor-data";

export { ProductEditorModal };

export function ProductsTabLoading() {
  return <MobileInventoryCatalogSkeleton />;
}

export async function ProductsTab({ searchParams }: { searchParams: SP }) {
  const context = await requireStoreContext();
  const t = await getTranslations();
  const params = searchParams;
  const cameraMaterials = params.cameraMaterials === "1";
  const catalogView = params.catalog === "categories" ? "categories" : "products";

  if (!cameraMaterials && catalogView === "categories") {
    const page = Number(params.page) || 1;
    const pageSize = parsePageSize(params.size);
    const categoryData = await getCategoriesWithCounts(context.storeId, { page, pageSize });
    return (
      <>
        <ProductCatalogSwitcher activeView="categories" categoryCount={categoryData.total} />
        <CategoriesManager categories={categoryData.rows} parentOptions={categoryData.roots} total={categoryData.total} loadMore={{ page, pageCount: categoryData.pageCount, loadPage: loadCategoriesPage.bind(null, params) }} />
        <DesktopPagination>
          <Pagination page={page} pageCount={categoryData.pageCount} total={categoryData.total} pageSize={pageSize} unitLabel={t("categories.unitLabel")} />
        </DesktopPagination>
      </>
    );
  }

  return (
    <>
      {cameraMaterials && <div className="mb-4"><h2 className="text-lg font-bold">Vật tư lắp camera</h2><p className="text-sm text-slate-500">Thêm, sửa, xóa các vật tư dùng trong báo giá lắp đặt camera.</p></div>}

      <KeepPreviousContent fallback={<MobileInventoryCatalogSkeleton />}>
        <ProductCatalogProductsContent
          showPriceComparison={canViewPurchasePrices(context.role)}
          cameraMaterials={cameraMaterials}
          cameraSkus={[...CAMERA_QUOTE_MATERIAL_SKUS, ...CAMERA_QUOTE_DETAIL_MATERIAL_SKUS]}
        />
      </KeepPreviousContent>

      <ProductEditorModal searchParams={params} />
      {ONLINE_SALES_ENABLED && <ShopeeListingModalShell searchParams={params} />}
    </>
  );
}

async function ShopeeListingModalShell({ searchParams }: { searchParams: SP }) {
  const context = await requireStoreContext();
  const productId = searchParams.onlineProductId ?? searchParams.shopeeProductId;
  if (!productId && searchParams.onlineListing !== "1") return null;
  if (!productId) return <ShopeeListingModal key="new-online-listing" product={null} closeHref={productModalHref(searchParams, {})} />;
  if (!UUID_RE.test(productId)) notFound();
  const product = await getProduct(context.storeId, productId);
  if (!product) notFound();
  return <ShopeeListingModal key={product.id} product={product} closeHref={productModalHref(searchParams, {})} />;
}
