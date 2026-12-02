"use client";

import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileText, Loader2, Package, RefreshCw, ShoppingCart, UsersRound, WifiOff } from "lucide-react";
import { PosClient } from "@/app/(pos)/pos/pos-client";
import { ProductCatalogProductsContent } from "@/app/(app)/inventory/tabs/product-catalog-products-content";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { MobileTabBarFrame, MobileTabItemContent, mobileTabItemClass } from "@/components/mobile-tabbar";
import { MobileTopBar } from "@/components/mobile-ui";
import { ProductCatalogProvider } from "@/components/product-catalog-provider";
import { TenantClientScopeProvider } from "@/components/tenant-client-scope";
import { Button } from "@/components/ui/button";
import {
  OFFLINE_SHELL_PATH,
  readOfflineLists,
  readOfflineSession,
  readPosBootSnapshot,
  type OfflineListsSnapshot,
  type OfflineSession,
  type PosBootSnapshot,
} from "@/lib/offline/pos-boot-snapshot";
import { canViewPurchasePrices } from "@/lib/pricing/system-price-books";
import { parseProductSort } from "@/lib/product-sort-policy";
import { Routes } from "@/lib/routes";
import { OfflineProductDetail } from "./offline-product-detail";
import { OfflineCustomerDetail, OfflineCustomersScreen, OfflineOrderDetail, OfflineOrdersScreen } from "./offline-sales-screens";

type PosBootProps = Omit<ComponentProps<typeof PosClient>, "initialSourceInvoice" | "initialContext" | "createdProductId" | "offlineBoot">;
type Screen = "pos" | "inventory" | "product" | "orders" | "order" | "customers" | "customer";
type TabId = "pos" | "inventory" | "orders" | "customers";
const SCREENS: readonly Screen[] = ["pos", "inventory", "product", "orders", "order", "customers", "customer"];

function readScreen(value: string | null): Screen {
  return SCREENS.includes(value as Screen) ? value as Screen : "pos";
}

function tabOf(screen: Screen): TabId {
  if (screen === "product") return "inventory";
  if (screen === "order") return "orders";
  if (screen === "customer") return "customers";
  return screen;
}

const ONLINE_ROUTE: Record<TabId, string> = {
  pos: Routes.POS,
  inventory: Routes.Inventory,
  orders: Routes.Sales,
  customers: `${Routes.Partners}?tab=customers`,
};

function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

/** Leave the shell for the live app; the service worker brings it back if the server is still down. */
function reconnect(screen: Screen) {
  window.location.assign(ONLINE_ROUTE[tabOf(screen)]);
}

/** Same-document navigation between offline screens: no server round trip. */
function openScreen(screen: Screen, extra?: Record<string, string>) {
  const params = new URLSearchParams({ screen, ...extra });
  window.history.pushState(null, "", `${OFFLINE_SHELL_PATH}?${params.toString()}`);
  window.scrollTo({ top: 0 });
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-dvh place-items-center bg-canvas p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">{children}</main>;
}

function MissingNotice({ title, body, onReconnect }: { title: string; body: string; onReconnect: () => void }) {
  const t = useTranslations();
  return (
    <div className="mx-auto max-w-sm py-16 text-center">
      <WifiOff className="mx-auto mb-4 h-10 w-10 text-ios-label-tertiary" aria-hidden="true" />
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-ios-label-secondary">{body}</p>
      <Button type="button" className="mt-5" onClick={onReconnect}>
        <RefreshCw className="h-4 w-4" />
        {t("offline.reconnect")}
      </Button>
    </div>
  );
}

export function OfflineShell() {
  const t = useTranslations();
  const params = useSearchParams();
  const screen = readScreen(params.get("screen"));
  const recordId = params.get("id") ?? "";
  const [session, setSession] = useState<OfflineSession | null | undefined>(undefined);
  const [pos, setPos] = useState<PosBootSnapshot<PosBootProps> | null | undefined>(undefined);
  const [lists, setLists] = useState<OfflineListsSnapshot | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const current = readOfflineSession();
    queueMicrotask(() => { if (!cancelled) setSession(current); });
    if (current) {
      readPosBootSnapshot<PosBootProps>(current.scopeId)
        .then((snapshot) => { if (!cancelled) setPos(snapshot); })
        .catch(() => { if (!cancelled) setPos(null); });
      readOfflineLists(current.scopeId)
        .then((snapshot) => { if (!cancelled) setLists(snapshot); })
        .catch(() => { if (!cancelled) setLists(null); });
    }
    return () => { cancelled = true; };
  }, []);

  const goReconnect = useCallback(() => reconnect(screen), [screen]);
  const openRecord = useCallback((target: "order" | "customer", id: string) => openScreen(target, { id }), []);
  const goBack = useCallback((fallback: Screen) => {
    if (window.history.length > 1) window.history.back();
    else openScreen(fallback);
  }, []);

  if (session === undefined) {
    return (
      <Centered>
        <div className="flex items-center gap-2 text-sm text-ios-label-secondary">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("offline.loading")}
        </div>
      </Centered>
    );
  }

  if (!session) {
    return <Centered><MissingNotice title={t("offline.missingTitle")} body={t("offline.missingBody")} onReconnect={goReconnect} /></Centered>;
  }

  const bannerText = screen === "pos" && pos
    ? t("offline.bannerSavedAt", { time: formatSavedAt(pos.savedAt) })
    : t("offline.banner");

  return (
    <TenantClientScopeProvider scopeId={session.scopeId}>
      <AppDataSyncProvider revision={`offline:${session.scopeId}`}>
        <ProductCatalogProvider
          key={session.scopeId}
          userId={session.userId}
          scopeId={session.scopeId}
          initialDefaultSort={parseProductSort(session.initialDefaultSort)}
        >
          <div className="flex h-dvh flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)]">
            <div
              role="status"
              className="flex shrink-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{bannerText}</span>
              <button
                type="button"
                onClick={goReconnect}
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:bg-amber-900/40"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t("offline.reconnect")}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-(--mobile-tabbar-space) lg:pb-0">
              {screen === "pos" && (
                pos === undefined ? null
                  : pos ? <div className="h-full"><PosClient {...pos.props} /></div>
                    : <MissingNotice title={t("offline.posMissingTitle")} body={t("offline.posMissingBody")} onReconnect={goReconnect} />
              )}
              {screen === "inventory" && (
                <div className="min-h-full bg-surface">
                  <MobileTopBar title={t("nav.mobileInventory")} className="pt-3" />
                  <div className="px-4 pb-4 sm:px-6">
                    <ProductCatalogProductsContent showPriceComparison={canViewPurchasePrices(session.role)} />
                  </div>
                </div>
              )}
              {screen === "product" && (
                <OfflineProductDetail
                  productId={recordId}
                  showCost={canViewPurchasePrices(session.role)}
                  onBack={() => goBack("inventory")}
                />
              )}
              {(screen === "orders" || screen === "order" || screen === "customers" || screen === "customer") && (
                lists === undefined ? null
                  : !lists ? <MissingNotice title={t("offline.listsMissingTitle")} body={t("offline.listsMissingBody")} onReconnect={goReconnect} />
                    : screen === "orders" ? <OfflineOrdersScreen lists={lists} onOpen={openRecord} />
                      : screen === "order" ? <OfflineOrderDetail lists={lists} orderId={recordId} onBack={() => goBack("orders")} onOpen={openRecord} />
                        : screen === "customers" ? <OfflineCustomersScreen lists={lists} onOpen={openRecord} />
                          : <OfflineCustomerDetail lists={lists} customerId={recordId} onBack={() => goBack("customers")} onOpen={openRecord} />
              )}
            </div>

            <MobileTabBarFrame>
              {(session.role === "technician" ? [] : [
                { id: "pos", label: t("nav.mobileSales"), icon: ShoppingCart },
                { id: "inventory", label: t("nav.mobileInventory"), icon: Package },
                { id: "orders", label: t("nav.mobileOrders"), icon: FileText },
                { id: "customers", label: t("mobile.customers.title"), icon: UsersRound },
              ] as const).map((tab) => {
                const active = tabOf(screen) === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { if (screen !== tab.id) openScreen(tab.id); }}
                    aria-current={active ? "page" : undefined}
                    data-button-radius="pill"
                    className={mobileTabItemClass(active)}
                  >
                    <MobileTabItemContent icon={tab.icon} label={tab.label} active={active} />
                  </button>
                );
              })}
            </MobileTabBarFrame>
          </div>
        </ProductCatalogProvider>
      </AppDataSyncProvider>
    </TenantClientScopeProvider>
  );
}
