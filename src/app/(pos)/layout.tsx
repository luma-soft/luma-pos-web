import { redirect } from "next/navigation";
import { requireUser } from "@/lib/actions/common";
import { requireStoreContext, UnauthorizedError } from "@/lib/auth/store-context";
import { Routes } from "@/lib/routes";
import { ProductCatalogProvider } from "@/components/product-catalog-provider";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { MobileTabBar } from "@/components/mobile-tabbar";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { StaleVersionNotice } from "@/components/stale-version-notice";
import { TenantClientScopeProvider } from "@/components/tenant-client-scope";
import { WebPushHost } from "@/components/web-push-host";
import { OfflineSessionRecorder } from "@/components/offline-session-recorder";
import { productCatalogScopeId } from "@/lib/product-catalog";
import { getProductSortPreference } from "@/lib/product-sort-preference-server";
import { randomUUID } from "node:crypto";

/**
 * Layout riêng cho màn bán hàng — full màn hình, KHÔNG có sidebar quản trị
 * (giống KiotViet). Vẫn yêu cầu đăng nhập.
 */
export default async function PosLayout({ children }: { children: React.ReactNode }) {
  // requireUser and requireStoreContext check the same session; run them
  // together. No user, or no store for the user → login, as before; other
  // failures (backend down…) still throw.
  const [userResult, contextResult] = await Promise.allSettled([requireUser(), requireStoreContext()]);
  if (userResult.status === "rejected") redirect(Routes.Login);
  if (contextResult.status === "rejected") {
    if (contextResult.reason instanceof UnauthorizedError) redirect(Routes.Login);
    throw contextResult.reason;
  }
  const user = userResult.value;
  // Locale and messages come from the NextIntlClientProvider in the root layout.
  const storeContext = contextResult.value;
  const role = storeContext.role;
  const catalogScopeId = productCatalogScopeId(storeContext.storeId, user.id, role);
  const initialDefaultSort = await getProductSortPreference(storeContext.storeId, role);

  return (
    <TenantClientScopeProvider scopeId={catalogScopeId}>
      <AppDataSyncProvider revision={randomUUID()}>
        <ProductCatalogProvider key={catalogScopeId} userId={user.id} scopeId={catalogScopeId} initialDefaultSort={initialDefaultSort}>
          <div className="h-dvh overflow-hidden bg-canvas pb-(--mobile-bar-bottom) lg:pb-0">
            <OfflineSessionRecorder scopeId={catalogScopeId} storeId={storeContext.storeId} userId={user.id} role={role} initialDefaultSort={initialDefaultSort} />
            <WebPushHost userId={user.id} />
            {children}
            <MobileTabBar role={role} />
            <PullToRefresh />
            <StaleVersionNotice />
          </div>
        </ProductCatalogProvider>
      </AppDataSyncProvider>
    </TenantClientScopeProvider>
  );
}
