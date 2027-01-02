/**
 * How old each screen in the client router cache is, by route key
 * (`/sales?tab=returns`). Module scope: survives the (app) ↔ (pos) layout switch.
 */
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();

/** next.config staleTimes: the router cache drops a screen after this. */
export const ROUTER_CACHE_MS = 300_000;

export function routeFreshnessKey(pathname: string, query: string) {
  return query ? `${pathname}?${query}` : pathname;
}

export function routeFetchedAt(key: string) {
  return fetchedAt.get(key);
}

export function markRouteFetched(key: string, at = Date.now()) {
  fetchedAt.set(key, at);
}

/**
 * A refresh empties the whole router cache, not only the screen it reloads.
 * The others then come from the server on their next visit, so their old age
 * must not make them load a second time.
 */
export function routerCacheEmptied(currentKey: string) {
  for (const key of [...fetchedAt.keys()]) if (key !== currentKey) fetchedAt.delete(key);
  for (const listener of [...listeners]) listener();
}

export function subscribeRouterCacheEmptied(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The screen is about to be loaded ahead of its visit; one still in the cache keeps its age. */
export function markRouteWarmed(key: string, now = Date.now()) {
  const at = fetchedAt.get(key);
  if (at === undefined || (at > 0 && now - at >= ROUTER_CACHE_MS)) fetchedAt.set(key, now);
}

/** Something was saved outside the router (an order through the relay): every kept screen reloads on its next visit. */
export function markRoutesChanged() {
  for (const key of fetchedAt.keys()) fetchedAt.set(key, 0);
}
