"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ellipsis, FileText, House, Loader2, Package, RefreshCw, ShoppingCart, WifiOff } from "lucide-react";
import { PosClient } from "@/app/(pos)/pos/pos-client";
import type { PosBootProps } from "@/app/(pos)/pos/pos-boot-props";
import { PosDesktopHeader } from "@/app/(pos)/pos/pos-desktop-header";
import { INVENTORY_PAGE_CLASS, InventoryHeader } from "@/app/(app)/inventory/inventory-header";
import { ProductCatalogProductsContent } from "@/app/(app)/inventory/tabs/product-catalog-products-content";
import { AppNav } from "@/components/app-nav";
import { AppSidebar } from "@/components/app-sidebar";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { MobileTabBarFrame, MobileTabItemContent, mobileTabItemClass } from "@/components/mobile-tabbar";
import { useMobileTabBarHideRequested } from "@/components/mobile-tabbar-visibility";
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
import type { Role } from "@/lib/auth/roles";
import { NEW_STORE_FEATURE_DEFAULTS, type StoreFeatureSet } from "@/lib/tenancy/store-features";
import { flushOfflineQueues } from "@/lib/offline/flush-queues";
import { useOfflineQueue } from "@/lib/offline/use-offline-queue";
import { onQueueRecorded } from "@/lib/offline/queue-database";
import { refreshOfflineData, refreshOfflineLists } from "@/lib/offline/snapshot-refresh";
import { useServerReachable } from "@/lib/offline/use-server-reachable";
import { canViewPurchasePrices } from "@/lib/pricing/system-price-books";
import { parseProductSort } from "@/lib/product-sort-policy";
import { Routes } from "@/lib/routes";
import type { OfflineMoreFeatures } from "./insights-snapshot";
import { OfflineDetailScreen, formatSavedAt } from "./offline-parts";
import { OfflineStatusCard, OfflineStatusPill } from "./offline-status";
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
  // Technicians only have the More tab online; their service jobs are the only other screen.
  if (role === "technician") return value === "serviceJobs" ? "serviceJobs" : "more";
  if (value === "reports" && role !== "owner" && role !== "manager") return "more";
  if (OFFLINE_SCREENS.includes(value as Screen)) return value as Screen;
  // Default screen: the Overview tab, like the app's start page.
  return "overview";
}

function readOrderTab(value: string | null): OfflineOrderTab | null {
  return OFFLINE_ORDER_TABS.includes(value as OfflineOrderTab) ? value as OfflineOrderTab : null;
}

/** The phone tab bar shows on these only; the rest are pushed over it, like online. */
const TAB_ROOTS: readonly Screen[] = ["overview", "pos", "inventory", "orders", "more"];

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

/** The sidebar entry of the online page a screen stands for. */
function sidebarPath(screen: Screen) {
  if (screen === "customers" || screen === "customer" || screen === "suppliers" || screen === "supplier") return Routes.Partners;
  if (screen === "serviceJobs") return Routes.Services;
  return ONLINE_ROUTE[screen].split("?")[0];
}

/** The sidebar hides what the store has not switched on; the device keeps those switches. */
function sidebarFeatures(features: OfflineMoreFeatures | undefined): StoreFeatureSet {
  return {
    ...NEW_STORE_FEATURE_DEFAULTS,
    camera_quote_builder: Boolean(features?.cameraQuote),
    hunonic_price_list: Boolean(features?.hunonicPriceList),
    rang_dong_price_list: Boolean(features?.rangDongPriceList),
    field_services: Boolean(features?.fieldServices),
    ai_assistant: Boolean(features?.ai),
  };
}

/** Leave the shell for the live app; the service worker brings it back if the server is still down. */
function reconnect(screen: Screen) {
  window.location.assign(ONLINE_ROUTE[screen]);
}

const AUTO_RETURN_KEY = "luma.offline.auto-return.v1";
const FLUSH_INTERVAL_MS = 30_000;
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
  const current = new URLSearchParams(window.location.search);
  // Another tab, range or period of the same screen is not a new step back.
  const sameScreen = !params.has("id") && current.get("screen") === params.get("screen");
  window.history[sameScreen ? "replaceState" : "pushState"](null, "", `${OFFLINE_SHELL_PATH}?${params.toString()}`);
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
    const send = () => flushOfflineQueues(session.scopeId, session.scopeId.split(":")[0]);
    void send().then(() => { if (current) setQueuesSent(true); });
    const timer = window.setInterval(() => { void send(); }, FLUSH_INTERVAL_MS);
    return () => { current = false; window.clearInterval(timer); setQueuesSent(false); };
  }, [serverReachable, session]);
  // What was queued is in the books now: show the server's debts instead.
  useEffect(() => {
    if (!session) return;
    let current = true;
    const stop = onQueueRecorded(() => {
      void refreshOfflineLists(session, "recorded")
        .then(() => readOfflineLists(session.scopeId))
        .then((saved) => { if (current && saved) setLists(saved); });
    });
    return () => { current = false; stop(); };
  }, [session]);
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

  const queue = useOfflineQueue(session?.scopeId ?? "");
  const waiting = [...queue.sales, ...queue.payments].filter((item) => !item.failed).length;

  // Customer debts come from the newer of the two copies.
  const posProps = useMemo(() => {
    if (!pos) return null;
    if (!lists || lists.savedAt <= pos.savedAt) return pos.props;
    const debts = new Map(lists.customers.map((customer) => [customer.id, customer.currentDebt]));
    const customers = pos.props.data.customers.map((customer) => ({ ...customer, currentDebt: debts.get(customer.id) ?? customer.currentDebt }));
    return { ...pos.props, data: { ...pos.props.data, customers } };
  }, [pos, lists]);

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
    if (!anchor || anchor.hasAttribute("download") || !anchor.protocol.startsWith("http")) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    event.preventDefault();
    const next = offlineScreenParams(url);
    // The back button of a reused header returns to where the user came from.
    if (anchor.hasAttribute("data-history-back")) {
      goBack((next?.get("screen") as Screen | null) ?? "more");
      return;
    }
    if (next && next.get("screen")) {
      openParams(next);
      return;
    }
    showNeedsConnection();
  }, [goBack, showNeedsConnection]);
  const tabBarHideRequested = useMobileTabBarHideRequested();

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

  const subScreen = !TAB_ROOTS.includes(screen);
  const technician = session.role === "technician";
  // Pushed screens have no tab bar, so a missing copy still needs a way back.
  const missingNotice = (title: string, body: string) => {
    const missing = <MissingNotice title={title} body={body} onReconnect={goReconnect} />;
    return subScreen ? <OfflineDetailScreen title="" onBack={() => goBack(tabOf(screen))}>{missing}</OfflineDetailScreen> : missing;
  };
  const insightsMissing = missingNotice(t("offline.insightsMissingTitle"), t("offline.insightsMissingBody"));
  const listsMissing = missingNotice(t("offline.listsMissingTitle"), t("offline.listsMissingBody"));
  const tabs = (technician ? [{ id: "more", label: t("nav.more"), icon: Ellipsis }] : [
    { id: "overview", label: t("nav.dashboard"), icon: House },
    { id: "pos", label: t("nav.mobileSales"), icon: ShoppingCart },
    { id: "inventory", label: t("nav.mobileInventory"), icon: Package },
    { id: "orders", label: t("nav.mobileOrders"), icon: FileText },
    { id: "more", label: t("nav.more"), icon: Ellipsis },
  ]) as Array<{ id: TabId; label: string; icon: typeof House }>;

  const pillClears = screen === "pos" ? "tabBarAndCheckout"
    : screen === "customers" || screen === "suppliers" ? "searchBar"
      : subScreen ? "nothing" : "tabBar";

  // When the data on screen was saved.
  const savedAt = (screen === "pos" ? pos?.savedAt
    : screen === "order" || screen === "customers" || screen === "customer" || (screen === "orders" && !readOrderTab(params.get("tab"))) ? lists?.savedAt
      : insights?.savedAt) ?? null;
  const status = { reachable: serverReachable, savedAt: savedAt && formatSavedAt(savedAt), waiting, onReconnect: goReconnect };

  let content: React.ReactNode = null;
  if (screen === "serviceJobs") {
    const scope = params.get("scope") === "week" ? "week" : "today";
    content = insights === undefined ? null
      : insights?.serviceJobs ? <ServiceJobsView jobs={insights.serviceJobs[scope]} scope={scope} /> : insightsMissing;
  } else if (screen === "more") {
    content = insights === undefined ? null
      : <OfflineMoreScreen role={session.role} features={insights?.features} serviceJobsSaved={Boolean(insights?.serviceJobs)} />;
  } else if (screen === "pos") {
    content = pos === undefined || lists === undefined ? null : (
      <div className="flex h-full flex-col max-lg:pt-[env(safe-area-inset-top)]">
        <PosDesktopHeader><OfflineStatusCard {...status} inline /></PosDesktopHeader>
        <div className="min-h-0 flex-1">
          {posProps ? <PosClient {...posProps} serverReachable={serverReachable} /> : missingNotice(t("offline.posMissingTitle"), t("offline.posMissingBody"))}
        </div>
      </div>
    );
  } else if (screen === "inventory") {
    content = (
      <div className={INVENTORY_PAGE_CLASS}>
        <InventoryHeader activeTab="products" />
        <ProductCatalogProductsContent showPriceComparison={canViewPurchasePrices(session.role)} />
      </div>
    );
  } else if (screen === "product") {
    content = <OfflineProductDetail productId={recordId} showCost={canViewPurchasePrices(session.role)} onBack={() => goBack("inventory")} />;
  } else if (screen === "overview") {
    content = insights === undefined || lists === undefined ? null
      : insights?.dashboard ? <OfflineOverviewScreen insights={insights} lists={lists ?? null} range={readDashboardRange(params.get("range"))} />
        : insightsMissing;
  } else if (screen === "reports") {
    const tab = readReportTab(params.get("tab"));
    content = insights === undefined ? null
      : insights?.reports ? <OfflineReportsScreen insights={insights} period={readReportPeriod(params.get("period"))} tab={tab} onPeriod={(period) => openScreen("reports", { tab, period })} />
        : insightsMissing;
  } else if (screen === "returnDoc") {
    content = insights === undefined ? null
      : !insights?.returns ? insightsMissing
        : <OfflineReturnDetail insights={insights} returnId={recordId} onBack={() => goBack("orders")} />;
  } else if (screen === "suppliers" || screen === "supplier") {
    content = insights === undefined ? null
      : !insights?.suppliers ? insightsMissing
        : screen === "suppliers" ? <OfflineSuppliersScreen suppliers={insights.suppliers} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} />
          : <OfflineSupplierDetail suppliers={insights.suppliers} supplierId={recordId} onBack={() => goBack("suppliers")} />;
  } else {
    content = lists === undefined || insights === undefined ? null
      : !lists ? listsMissing
        : screen === "orders" ? <OfflineOrdersScreen lists={lists} insights={insights} tab={readOrderTab(params.get("tab"))} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} />
          : screen === "order" ? <OfflineOrderDetail lists={lists} insights={insights} orderId={recordId} onBack={() => goBack("orders")} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} onNotice={showNotice} />
            : screen === "customers" ? <OfflineCustomersScreen key={params.get("owing")} lists={lists} owingOnly={params.get("owing") === "1"} onOpen={openRecord} onNeedsConnection={showActionNeedsConnection} />
              : (
                <OfflineCustomerDetail
                  lists={lists}
                  customerId={recordId}
                  showOrders={params.get("view") === "orders"}
                  onOpenOrders={() => openScreen("customer", { id: recordId, view: "orders" })}
                  onBack={() => goBack("customers")}
                  onOpen={openRecord}
                  onNeedsConnection={showActionNeedsConnection}
                  onNotice={showNotice}
                />
              );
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
          <div className="flex h-dvh overflow-hidden bg-canvas" onClickCapture={interceptLinks}>
            {screen !== "pos" && (
              <AppSidebar storeName={insights?.storeName ?? ""} role={session.role as Role} initial="expanded" footer={<OfflineStatusCard {...status} />}>
                <AppNav aiConfigured={Boolean(insights?.features?.ai)} features={sidebarFeatures(insights?.features)} role={session.role as Role} activePath={sidebarPath(screen)} />
              </AppSidebar>
            )}

            {/* The screens clear the status bar themselves, exactly as they do online. */}
            <main
              id="offline-scroll"
              className="relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden pb-(--mobile-tabbar-space) lg:pb-0"
            >
              {content}
            </main>

            {/* Pushed screens stay clean while offline; once the server answers, every screen offers the live app. */}
            <OfflineStatusPill {...status} clears={pillClears} hidden={subScreen && !serverReachable} />

            {notice && (
              <div role="alert" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--mobile-tabbar-space,5rem)+0.5rem)] z-50 mx-auto max-w-sm rounded-2xl bg-ios-label/90 px-4 py-3 text-center text-[15px] font-medium text-white shadow-lg dark:bg-white/90 dark:text-black">
                {notice}
              </div>
            )}

            <MobileTabBarFrame hidden={subScreen || tabBarHideRequested}>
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
