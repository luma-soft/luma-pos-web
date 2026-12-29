"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getModalUrlAhead, modalRouteKey, settleModalUrl, subscribeModalUrl } from "@/lib/modal-url-query";

/**
 * `useSearchParams` for modals opened with `updateModalUrlQuery`: a change shows
 * at once, even while a background refresh holds back the router's own update.
 */
export function useModalSearchParams(): URLSearchParams {
  const pathname = usePathname();
  const routed = useSearchParams().toString();
  const routeKey = modalRouteKey(pathname, routed);
  const ahead = useSyncExternalStore(subscribeModalUrl, getModalUrlAhead, () => null);
  useEffect(() => settleModalUrl(routeKey), [routeKey]);
  const query = ahead?.from === routeKey ? ahead.query : routed;
  return useMemo(() => new URLSearchParams(query), [query]);
}
