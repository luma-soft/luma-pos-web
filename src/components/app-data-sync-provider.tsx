"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { isInstalledApp } from "@/lib/installed-app";
import { serverAnswers } from "@/lib/offline/use-server-reachable";
import { markRouteFetched, routeFetchedAt, routeFreshnessKey, routerCacheEmptied } from "@/lib/sync/route-freshness";
import { shouldRefreshDeferredAppPath, shouldRefreshOnResume } from "@/lib/sync/deferred-app-route-refresh";
import { rememberListLocation } from "@/lib/list-return-navigation";
import { setRouterRefreshing } from "@/lib/modal-url-query";

const AppDataRevisionContext = createContext<string | null>(null);
const RefreshOnReturnContext = createContext<((path: string) => void) | null>(null);
const RefreshNowContext = createContext<{ refresh: () => void; refreshing: boolean } | null>(null);

/**
 * The client router cache keeps visited screens (next.config staleTimes), so
 * switching tabs shows the previous screen at once, like native tab roots.
 * A screen older than this is then revalidated silently in the background
 * instead of being replaced by a loading skeleton.
 */
const BACKGROUND_REVALIDATE_AFTER_MS = 30_000;
/** How often a refresh still pending is given another render (see below). */
const REFRESH_NUDGE_MS = 400;

/** Before router.refresh(): this screen is new again, every other one leaves the router cache. */
function markRefreshed(routeKey: string) {
  markRouteFetched(routeKey);
  routerCacheEmptied(routeKey);
}

/** A new server render invalidates client-owned read models, not edit drafts. */
export function AppDataSyncProvider({
  revision,
  children,
}: {
  revision: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const hasProductModal = searchParams.has("productModal");
  const routeKey = routeFreshnessKey(pathname, query);
  const previousRouteKeyRef = useRef(routeKey);
  const pendingRefreshPathsRef = useRef<Set<string>>(new Set());
  const [localRevision, setLocalRevision] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const [revalidating, startRevalidate] = useTransition();
  const currentRevision = localRevision ? `${revision}:${localRevision}` : revision;

  // Modals opened meanwhile must not wait for the refresh (lib/modal-url-query).
  const routerRefreshing = refreshing || revalidating;
  useEffect(() => {
    setRouterRefreshing(routerRefreshing);
    return () => setRouterRefreshing(false);
  }, [routerRefreshing]);

  // A refresh whose answer has arrived sometimes stays unpainted until the next
  // unrelated render (a tap, a mouse move). Any state change releases it.
  const [, nudge] = useState(0);
  useEffect(() => {
    if (!routerRefreshing) return;
    const timer = window.setInterval(() => nudge((count) => count + 1), REFRESH_NUDGE_MS);
    return () => window.clearInterval(timer);
  }, [routerRefreshing]);

  const scheduleRefreshOnReturn = useCallback((path: string) => {
    pendingRefreshPathsRef.current.add(path);
  }, []);

  useEffect(() => {
    rememberListLocation(pathname, query);
  }, [pathname, query]);

  const refresh = useCallback(() => {
    markRefreshed(routeKey);
    startRefresh(() => {
      setLocalRevision((current) => current + 1);
      router.refresh();
    });
  }, [routeKey, router]);

  // Stale-while-revalidate for screens served from the router cache.
  useEffect(() => {
    const fetchedAt = routeFetchedAt(routeKey);
    const now = Date.now();
    if (fetchedAt === undefined) {
      markRouteFetched(routeKey, now);
      return;
    }
    if (now - fetchedAt < BACKGROUND_REVALIDATE_AFTER_MS || hasProductModal) return;
    // Offline the refetch can only fail; keep the cached screen and leave the
    // timestamp alone so the next visit online revalidates it.
    if (!navigator.onLine) return;
    markRefreshed(routeKey);
    const frame = window.requestAnimationFrame(() => {
      startRevalidate(() => {
        setLocalRevision((current) => current + 1);
        router.refresh();
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hasProductModal, routeKey, router]);

  // Home Screen app: revalidate the screen it comes back to (browser tabs have reload).
  useEffect(() => {
    if (!isInstalledApp()) return;
    let checking = false;
    const due = () => shouldRefreshOnResume({
      age: Date.now() - (routeFetchedAt(routeKey) ?? 0),
      staleAfter: BACKGROUND_REVALIDATE_AFTER_MS,
      currentPath: pathname,
      modalOpen: hasProductModal || document.body.hasAttribute("data-scroll-locked")
        || [...document.querySelectorAll('[aria-modal="true"]')].some((element) => element.getClientRects().length > 0),
      editing: Boolean(document.activeElement?.matches("input, textarea, select, [contenteditable='true']")),
    });
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || checking || !due()) return;
      checking = true;
      // A refresh the server cannot answer makes Next reload the page, which
      // would drop a readable screen for the offline one.
      const answers = await serverAnswers();
      checking = false;
      if (!alive || !answers || document.visibilityState !== "visible" || !due()) return;
      markRefreshed(routeKey);
      startRevalidate(() => {
        setLocalRevision((current) => current + 1);
        router.refresh();
      });
    };
    let alive = true;
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hasProductModal, pathname, routeKey, router]);

  useEffect(() => {
    markRouteFetched(previousRouteKeyRef.current);
  }, [revision]);

  useEffect(() => {
    const routeChanged = previousRouteKeyRef.current !== routeKey;
    previousRouteKeyRef.current = routeKey;
    if (!shouldRefreshDeferredAppPath({
      routeChanged,
      pendingPath: pendingRefreshPathsRef.current.has(pathname) ? pathname : null,
      currentPath: pathname,
      modalOpen: hasProductModal,
    })) return;

    pendingRefreshPathsRef.current.delete(pathname);
    markRefreshed(routeKey);
    const frame = window.requestAnimationFrame(() => {
      startRevalidate(() => {
        setLocalRevision((current) => current + 1);
        router.refresh();
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hasProductModal, pathname, revision, routeKey, router]);

  return (
    <AppDataRevisionContext.Provider value={currentRevision}>
      <RefreshOnReturnContext.Provider value={scheduleRefreshOnReturn}>
        <RefreshNowContext.Provider value={{ refresh, refreshing }}>
          {children}
        </RefreshNowContext.Provider>
      </RefreshOnReturnContext.Provider>
    </AppDataRevisionContext.Provider>
  );
}

export function useAppDataRevision() {
  return useContext(AppDataRevisionContext);
}

export function useRefreshAppDataOnReturn() {
  const scheduleRefresh = useContext(RefreshOnReturnContext);
  if (!scheduleRefresh) throw new Error("useRefreshAppDataOnReturn must be used inside AppDataSyncProvider");
  return scheduleRefresh;
}

/** Pull-to-refresh: re-render the current screen from the server in place. */
export function useAppDataRefresh() {
  const value = useContext(RefreshNowContext);
  if (!value) throw new Error("useAppDataRefresh must be used inside AppDataSyncProvider");
  return value;
}
