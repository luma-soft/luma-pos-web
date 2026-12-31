import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/actions/common";
import { LogoutButton } from "@/components/logout-button";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { ModeSwitcher } from "@/components/mode-switcher";
import { AppNav } from "@/components/app-nav";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { MobileNavBackdrop } from "@/components/mobile-nav";
import { MobileTabBar } from "@/components/mobile-tabbar";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { AiAssistantLauncher } from "@/components/ai-assistant-launcher";
import { TenantClientScopeProvider } from "@/components/tenant-client-scope";
import { Text } from "@/components/ui/text";
import { Routes } from "@/lib/routes";
import { getTheme, getMode, getSidebarState } from "@/lib/theme/cookie";
import { getStoreSettings } from "@/lib/data/settings";
import { ProductCatalogProvider } from "@/components/product-catalog-provider";
import { requireStoreContext } from "@/lib/auth/store-context";
import { getProductCatalogRevision } from "@/lib/data/product-catalog";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { OfflineSessionRecorder } from "@/components/offline-session-recorder";
import { productCatalogScopeId } from "@/lib/product-catalog";
import { getProductSortPreference } from "@/lib/product-sort-preference-server";
import { randomUUID } from "node:crypto";
import { RouteTransitions } from "@/components/route-transitions";
import { MobilePendingPushHost } from "@/components/mobile-push-stack";
import { OrderOpeningHost } from "@/components/order-detail-opening";
import { StaleVersionNotice } from "@/components/stale-version-notice";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
  productModal,
  orderModal,
  purchaseModal,
  projectModal,
}: {
  children: React.ReactNode;
  productModal: React.ReactNode;
  orderModal: React.ReactNode;
  purchaseModal: React.ReactNode;
  projectModal: React.ReactNode;
}) {
  // Both calls check the same session; run them together. A failed user check
  // still wins (→ login), as when they ran one after the other.
  const [userResult, contextResult] = await Promise.allSettled([requireUser(), requireStoreContext()]);
  if (userResult.status === "rejected") redirect(Routes.Login);
  if (contextResult.status === "rejected") throw contextResult.reason;
  const user = userResult.value;
  const context = contextResult.value;
  const role = context.role;

  const [store, catalogRevision, initialDefaultSort, t, theme, mode, sidebar] = await Promise.all([
    getStoreSettings(context.storeId),
    getProductCatalogRevision(context.storeId),
    getProductSortPreference(context.storeId, role),
    getTranslations(),
    getTheme(),
    getMode(),
    getSidebarState(),
  ]);
  if (!store.onboarded) redirect("/onboarding");
  const catalogScopeId = productCatalogScopeId(context.storeId, user.id, role);

  return (
    <TenantClientScopeProvider scopeId={catalogScopeId}>
    <AppDataSyncProvider revision={randomUUID()}>
    <ProductCatalogProvider key={catalogScopeId} userId={user.id} scopeId={catalogScopeId} serverRevision={catalogRevision} initialDefaultSort={initialDefaultSort}>
    <div className="flex min-h-dvh bg-canvas">
      <OfflineSessionRecorder scopeId={catalogScopeId} storeId={context.storeId} userId={user.id} role={role} initialDefaultSort={initialDefaultSort} />
      <MobileNavBackdrop />

      <div className="app-sidebar-shell">
      <SidebarToggle initial={sidebar} />
      <aside id="app-sidebar" className="app-sidebar w-60 shrink-0 bg-surface border-border flex flex-col overflow-hidden max-lg:border-r lg:absolute lg:inset-y-0 lg:right-0">
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-border lg:pr-12">
          <div className="w-9 h-9 rounded-xl shrink-0 grid place-items-center text-white font-extrabold bg-gradient-to-br from-primary-600 to-primary-400">
            H
          </div>
          <div className="min-w-0 flex-1">
            <Text as="h1" weight="bold" truncate className="leading-tight" text={store.name || t("common.appName")} />
            <Text as="p" variant="muted" truncate className="text-[11px]" text={role === "owner" ? "Admin" : role} />
          </div>
        </div>
        <AppNav
          aiConfigured={store.prefs.ai.openaiApiKeySet}
          features={context.features}
          role={role}
        />
        <div className="p-3 border-t border-border space-y-2">
          <ModeSwitcher current={mode} />
          <ThemeSwitcher current={theme} />
          <LanguageSwitcher />
          <LogoutButton userId={user.id} />
        </div>
      </aside>
      </div>

      <main className="min-w-0 flex-1 overflow-x-hidden max-lg:overflow-x-clip">
        <RouteTransitions><div data-route-layer className="pb-(--mobile-tabbar-space) lg:pb-0">{children}</div></RouteTransitions>
        <MobilePendingPushHost />
        <OrderOpeningHost />
          <StaleVersionNotice />
        <MobileTabBar role={role} />
        <PullToRefresh />
        {context.features.ai_assistant && store.prefs.ai.openaiApiKeySet && store.prefs.ai.showFloatingLauncher && <AiAssistantLauncher />}
      </main>
      {orderModal}
      {purchaseModal}
      {productModal}
      {projectModal}
    </div>
    </ProductCatalogProvider>
    </AppDataSyncProvider>
    </TenantClientScopeProvider>
  );
}
