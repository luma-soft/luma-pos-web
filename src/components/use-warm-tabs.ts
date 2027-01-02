"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { isPhoneLayout } from "@/lib/mobile-keyboard";
import { markRouteWarmed, routeFreshnessKey, routerCacheEmptied, subscribeRouterCacheEmptied } from "@/lib/sync/route-freshness";

/** Leaves the screen just opened time to load and settle first. */
const WARM_AFTER_MS = 1_200;

function currentRouteKey() {
  return routeFreshnessKey(window.location.pathname, new URLSearchParams(window.location.search).toString());
}

/**
 * Phones: loads the other tab roots while the current screen is idle, so a tab
 * opens at once like a native one instead of showing a skeleton for a round
 * trip to the store. A background refresh empties the router cache; the tabs
 * are then loaded again. Screens still cached cost no request.
 */
export function useWarmTabs(hrefs: readonly string[]) {
  const router = useRouter();
  const pathname = usePathname();
  const [round, setRound] = useState(0);

  useEffect(() => subscribeRouterCacheEmptied(() => setRound((current) => current + 1)), []);

  useEffect(() => {
    if (!hrefs.includes(pathname) || !isPhoneLayout()) return;
    let notified = false;
    // Next calls this while it updates its own state, once per loaded tab.
    const onInvalidate = () => {
      if (notified) return;
      notified = true;
      window.setTimeout(() => routerCacheEmptied(currentRouteKey()), 0);
    };
    const warm = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const current = currentRouteKey();
      for (const href of hrefs) {
        if (href === current) continue;
        markRouteWarmed(href);
        router.prefetch(href, { kind: PrefetchKind.FULL, onInvalidate });
      }
    };
    const timer = window.setTimeout(warm, WARM_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [hrefs, pathname, round, router]);
}
