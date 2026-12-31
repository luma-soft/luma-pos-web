"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ellipsis, FileText, House, Loader2, Package, RefreshCw, ShoppingCart, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { PosClient } from "@/app/(pos)/pos/pos-client";
import type { PosBootProps } from "@/app/(pos)/pos/pos-boot-props";
import { ProductCatalogProductsContent } from "@/app/(app)/inventory/tabs/product-catalog-products-content";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { MobileTabBarFrame, MobileTabItemContent, mobileTabItemClass } from "@/components/mobile-tabbar";
import { MobileTopBar } from "@/components/mobile-ui";
import { ProductCatalogProvider } from "@/components/product-catalog-provider";
import { TenantClientScopeProvider } from "@/components/tenant-client-scope";
import { Button } from "@/components/ui/button";
import {
  OFFLINE_SHELL_PATH,
  readOfflineInsights,
  readOfflineLists,
  readOfflineSession,
  readPosBootSnapshot,
  type OfflineInsightsSnapshot,
  type OfflineListsSnapshot,
  type OfflineSession,
  type PosBootSnapshot,
} from "@/lib/offline/pos-boot-snapshot";
import { flushOfflineQueues } from "@/lib/offline/flush-queues";
import { refreshOfflineData } from "@/lib/offline/snapshot-refresh";
import { useServerReachable } from "@/lib/offline/use-server-reachable";
import { canViewPurchasePrices } from "@/lib/pricing/system-price-books";
import { parseProductSort } from "@/lib/product-sort-policy";
import { Routes } from "@/lib/routes";
import { OfflineProductDetail } from "./offline-product-detail";
import { ServiceJobsView } from "@/app/(app)/services/jobs/service-jobs-view";
import { OfflineCustomerDetail, OfflineCustomersScreen, OfflineOrderDetail, OfflineOrdersScreen } from "./offline-sales-screens";
import {
  OfflineMoreScreen,
  OfflineOverviewScreen,
  OfflineReportsScreen,
  OfflineReturnDetail,
  OfflineSupplierDetail,
  OfflineSuppliersScreen,
  readDashboardRange,
  readReportPeriod,
  readReportTab,
} from "./offline-insights-screens";
import { OFFLINE_ORDER_TABS, OFFLINE_SCREENS, offlineScreenParams, type OfflineOrderTab, type OfflineScreen } from "@/lib/offline/offline-routes";

type Screen = OfflineScreen;
type TabId = "overview" | "pos" | "inventory" | "orders" | "more";

function readScreen(value: string | null, role: string): Screen {
  if (OFFLINE_SCREENS.includes(value as Screen)) return value as Screen;
  // Default screen: the Overview tab, like the app's start page. Technicians
  // only have the More tab online, so they start there.
  return role === "technician" ? "more" : "overview";
}

function readOrderTab(value: string | null): OfflineOrderTab | null {
  return OFFLINE_ORDER_TABS.includes(value as OfflineOrderTab) ? value as OfflineOrderTab : null;
}

function tabOf(screen: Screen): TabId {
  if (screen === "product") return "inventory";
  if (screen === "order" || screen === "returnDoc") return "orders";
  if (screen === "overview" || screen === "pos" || screen === "inventory" || screen === "orders") return screen;
  return "more";
}

const ONLINE_ROUTE: Record<Screen, string> = {
  overview: Routes.Dashboard,
  pos: Routes.POS,
  inventory: Routes.Inventory,
  product: Routes.Inventory,
  orders: Routes.Sales,
  order: Routes.Sales,
  customers: Routes.Customers,
  customer: Routes.Customers,
  suppliers: Routes.Suppliers,
  supplier: Routes.Suppliers,
  returnDoc: `${Routes.Sales}?tab=returns`,
  reports: Routes.Reports,
  serviceJobs: Routes.ServiceJobs,
  more: Routes.More,
};

function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

/** Leave the shell for the live app; the service worker brings it back if the server is still down. */
function reconnect(screen: Screen) {
  window.location.assign(ONLINE_ROUTE[screen]);
}

const AUTO_RETURN_KEY = "luma.offline.auto-return.v1";
const AUTO_RETURN_CHECK_MS = 2_000;
/** A live page that fails to load lands here again: do not bounce back and forth. */
const AUTO_RETURN_PAUSE_MS = 2 * 60_000;

/** Nothing half done on screen: no dialog open, no field being typed in. */
function isIdle() {
  const focused = document.activeElement;
  return !document.querySelector('[role="dialog"], [role="alertdialog"]')
    && !(focused instanceof HTMLElement && focused.matches("input, textarea, select, [contenteditable=true]"));
}

/** True at most once per pause, across reloads of this tab. */
function claimAutoReturn() {
  try {
    if (Date.now() - Number(window.sessionStorage.getItem(AUTO_RETURN_KEY) ?? 0) < AUTO_RETURN_PAUSE_MS) return false;
    window.sessionStorage.setItem(AUTO_RETURN_KEY, String(Date.now()));
    return true;
  } catch {
    return false; // Without storage a failing live page could loop.
  }
}

/** Same-document navigation between offline screens: no server round trip. */
function openParams(params: URLSearchParams) {
  window.history.pushState(null, "", `${OFFLINE_SHELL_PATH}?${params.toString()}`);
  document.getElementById("offline-scroll")?.scrollTo({ top: 0 });
}

function openScreen(screen: Screen, extra?: Record<string, string>) {
  openParams(new URLSearchParams({ screen, ...extra }));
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
  const recordId = params.get("id") ?? "";
  const [session, setSession] = useState<OfflineSession | null | undefined>(undefined);
  const [pos, setPos] = useState<PosBootSnapshot<PosBootProps> | null | undefined>(undefined);
  const [lists, setLists] = useState<OfflineListsSnapshot | null | undefined>(undefined);
  const [insights, setInsights] = useState<OfflineInsightsSnapshot | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const screen = readScreen(params.get("screen"), session?.role ?? "");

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
      readOfflineInsights(current.scopeId)
        .then((snapshot) => { if (!cancelled) setInsights(snapshot); })
        .catch(() => { if (!cancelled) setInsights(null); });
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // The server answers again: send what was taken offline, then return to the
  // live app. In POS a sale may be under way and a record may be being read, so
  // there the banner offers it and only the saved data is updated.
  const serverReachable = useServerReachable();
  const [queuesSent, setQueuesSent] = useState(false);
  const staysOpen = screen === "pos" || Boolean(recordId);
  useEffect(() => {
    if (!serverReachable || !session) return;
    let current = true;
    // Scope ids start with the store id (productCatalogScopeId).
    void flushOfflineQueues(session.scopeId, session.scopeId.split(":")[0]).then(() => { if (current) setQueuesSent(true); });
    return () => { current = false; setQueuesSent(false); };
  }, [serverReachable, session]);
  useEffect(() => {
    if (!queuesSent || !session) return;
    if (staysOpen) {
      void refreshOfflineData(session, "open");
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && isIdle() && claimAutoReturn()) reconnect(screen);
    }, AUTO_RETURN_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [queuesSent, session, screen, staysOpen]);

  const goReconnect = useCallback(() => reconnect(screen), [screen]);
  const openRecord = useCallback((target: "order" | "customer" | "supplier" | "returnDoc", id: string) => openScreen(target, { id }), []);
  const goBack = useCallback((fallback: Screen) => {
    if (window.history.length > 1) window.history.back();
    else openScreen(fallback);
  }, []);

  /** Short toast, e.g. for pages and actions that only work with a connection. */
  const showNotice = useCallback((message: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3000);
  }, []);
  const showNeedsConnection = useCallback(() => showNotice(t("offline.needsConnectionNotice")), [showNotice, t]);
  const showActionNeedsConnection = useCallback(() => showNotice(t("offline.actionNeedsConnection")), [showNotice, t]);

  /**
   * Keep in-app links inside the shell: screens reused from the online app
   * (dashboard tiles, "See all", partner and order links) link to online
   * routes. Pages with an offline version open it here; the rest explain
   * that they need a connection instead of leaving to a failing load.
   */
  const interceptLinks = useCallback((event: React.MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    event.preventDefault();
    const next = offlineScreenParams(url);
    if (next && next.get("screen")) {
      openParams(next);
      return;
    }
    showNeedsConnection();
  }, [showNeedsConnection]);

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

  const bannerText = serverReachable ? t("offline.bannerReachable")
    : screen === "pos" && pos
    ? t("offline.bannerSavedAt", { time: formatSavedAt(pos.savedAt) })
    : t("offline.banner");
  const insightsMissing = <MissingNotice title={t("offline.insightsMissingTitle")} body={t("offline.insightsMissingBody")} onReconnect={goReconnect} />;
  const listsMissing = <MissingNotice title={t("offline.listsMissingTitle")} body={t("offline.listsMissingBody")} onReconnect={goReconnect} />;
  const manager = session.role === "owner" || session.role === "manager";
  const technician = session.role === "technician";
  const tabs = (technician ? [{ id: "more", label: t("nav.more"), icon: Ellipsis }] : [
    { id: "overview", label: t("nav.dashboard"), icon: House },
    { id: "pos", label: t("nav.mobileSales"), icon: ShoppingCart },
    { id: "inventory", label: t("nav.mobileInventory"), icon: Package },
    { id: "orders", label: t("nav.mobileOrders"), icon: FileText },
    { id: "more", label: t("nav.more"), icon: Ellipsis },
  ]) as Array<{ id: TabId; label: string; icon: typeof House }>;

  let content: React.ReactNode = null;
  const serviceJobsSaved = Boolean(insights?.serviceJobs);
  const moreScreen = insights === undefined ? null
    : <OfflineMoreScreen role={session.role} features={insights?.features} serviceJobsSaved={serviceJobsSaved} />;
  if (screen === "serviceJobs") {
    const scope = params.get("scope") === "week" ? "week" : "today";
    content = insights === undefined ? null
      : insights?.serviceJobs ? (
        <ServiceJobsView
          jobs={insights.serviceJobs[scope]}
          scope={scope}
          subtitle={t("offline.savedAt", { time: formatSavedAt(insights.savedAt) })}
        />
      ) : insightsMissing;
  } else if (technician) {
    // Technicians only have the More tab online; their service jobs are the only other screen.
    content = moreScreen;
  } else if (screen === "pos") {
    content = pos === undefined ? null
      : pos ? <div className="h-full"><PosClient {...pos.props} /></div>
        : <MissingNotice title={t("offline.posMissingTitle")} body={t("offline.posMissingBody")} onReconnect={goReconnect} />;
  } else if (screen === "inventory") {
    content = (
      <div className="min-h-full bg-surface">
        <MobileTopBar title={t("nav.mobileInventory")} className="pt-3" />
        <div className="px-4 pb-4 sm:px-6">
          <ProductCatalogProductsContent showPriceComparison={canViewPurchasePrices(session.role)} />
        </div>
      </div>
    );
  } else if (screen === "product") {
    content = <OfflineProductDetail productId={recordId} showCost={canViewPurchasePrices(session.role)} onBack={() => goBack("inventory")} />;
  } else if (screen === "overview") {
    content = insights === undefined ? null
      : insights?.dashboard ? <OfflineOverviewScreen insights={insights} range={readDashboardRange(params.get("range"))} />
        : insightsMissing;
  } else if (screen === "reports") {
    content = insights === undefined ? null
      : !manager ? moreScreen
        : insights?.reports ? <OfflineReportsScreen insights={insights} period={readReportPeriod(params.get("period"))} tab={readReportTab(params.get("tab"))} onBack={() => goBack("more")} />
          : insightsMissing;
  } else if (screen === "more") {
    content = moreScreen;
  } else if (screen === "returnDoc") {
    content = insights === undefined ? null
      : !insights?.returns ? insightsMissing
        : <OfflineReturnDetail insights={insights} returnId={recordId} onBack={() => goBack("orders")} />;
  } else if (screen === "suppliers" || screen === "supplier") {
    content = insights === undefined ? null
      : !insights?.suppliers ? insightsMissing
        : screen === "suppliers" ? <OfflineSuppliersScreen insights={insights} onOpen={openRecord} />
          : <OfflineSupplierDetail insights={insights} supplierId={recordId} onBack={() => goBack("suppliers")} />;
  } else {
    content = lists === undefined || insights === undefined ? null
      : !lists ? listsMissing
        : screen === "orders" ? <OfflineOrdersScreen lists={lists} insights={insights} tab={readOrderTab(params.get("tab"))} onOpen={openRecord} />
          : screen === "order" ? <OfflineOrderDetail lists={lists} insights={insights} orderId={recordId} onBack={() => goBack("orders")} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} onNotice={showNotice} />
            : screen === "customers" ? <OfflineCustomersScreen lists={lists} owingOnly={params.get("owing") === "1"} onOpen={openRecord} />
              : <OfflineCustomerDetail lists={lists} customerId={recordId} onBack={() => goBack("customers")} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} onNotice={showNotice} />;
  }

  return (
    <TenantClientScopeProvider scopeId={session.scopeId}>
      <AppDataSyncProvider revision={`offline:${session.scopeId}`}>
        <ProductCatalogProvider
          key={session.scopeId}
          userId={session.userId}
          scopeId={session.scopeId}
          initialDefaultSort={parseProductSort(session.initialDefaultSort)}
        >
          <div className="flex h-dvh flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)]" onClickCapture={interceptLinks}>
            <div
              role="status"
              className={cn(
                "flex h-9 shrink-0 items-center gap-2 border-b pl-4 pr-2 text-xs",
                serverReachable
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100"
                  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100",
              )}
            >
              {/* One line: each screen already shows when its data was saved. */}
              {serverReachable ? <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate">{bannerText}</span>
              <button
                type="button"
                onClick={goReconnect}
                className="-my-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t("offline.reconnect")}
              </button>
            </div>

            {/* Wide screens have no floating tab bar, so the same tabs sit here. */}
            <nav aria-label={t("common.primaryNavigation")} className="hidden h-12 shrink-0 items-center gap-1 border-b border-border bg-surface px-4 lg:flex">
              {tabs.map((tab) => {
                const active = tabOf(screen) === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => { if (screen !== tab.id) openScreen(tab.id); }}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                      active ? "bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-400" : "text-ios-label-secondary hover:bg-black/5 dark:hover:bg-white/10",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Screens' fixed large-title bars start under the banner (h-9); the
                shell already clears the safe area above it. */}
            <div
              id="offline-scroll"
              className="min-h-0 flex-1 overflow-y-auto pb-(--mobile-tabbar-space) [--mobile-bar-top:calc(env(safe-area-inset-top)+2.25rem)] [--mobile-safe-top:0px] lg:pb-0"
            >
              {content}
            </div>

            {notice && (
              <div role="alert" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--mobile-tabbar-space,5rem)+0.5rem)] z-50 mx-auto max-w-sm rounded-2xl bg-ios-label/90 px-4 py-3 text-center text-[15px] font-medium text-white shadow-lg dark:bg-white/90 dark:text-black">
                {notice}
              </div>
            )}

            <MobileTabBarFrame>
              {tabs.map((tab) => {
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
