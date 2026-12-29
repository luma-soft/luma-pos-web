/**
 * Next (16.2) hears of every history change. While the page is being refreshed
 * in the background, its answer to one is an urgent render that waits for the
 * server and blocks every other update, so a click that opens a modal did
 * nothing until the refresh ended. During a refresh the change therefore goes
 * to the browser history only, `useModalSearchParams` reads it from here at
 * once, and the router is told when the refresh is over.
 * `from`: the route the router still shows; the change counts only until it moves on.
 */
export type ModalUrlAhead = { from: string; query: string };
let ahead: ModalUrlAhead | null = null;
const listeners = new Set<() => void>();
let routerRefreshing = false;

export function modalRouteKey(pathname: string, search: string) {
  return `${pathname}?${new URLSearchParams(search).toString()}`;
}

function setAhead(next: ModalUrlAhead | null) {
  if (ahead === next) return;
  ahead = next;
  listeners.forEach((listener) => listener());
}

function moveAhead(from: string, pathname: string, search: string) {
  const isBack = modalRouteKey(pathname, search) === from;
  const samePage = from.startsWith(`${pathname}?`);
  setAhead(isBack || !samePage ? null : { from, query: new URLSearchParams(search).toString() });
}

function onPopState() {
  if (ahead) moveAhead(ahead.from, window.location.pathname, window.location.search);
}

/** Called by the provider that refreshes the page in the background. */
export function setRouterRefreshing(refreshing: boolean) {
  if (routerRefreshing === refreshing) return;
  routerRefreshing = refreshing;
  if (refreshing || !ahead || !ahead.from.startsWith(`${window.location.pathname}?`)) return;
  // The finished refresh wrote the router's URL back; put the open modal in both.
  window.history.replaceState(null, "", `${window.location.pathname}?${ahead.query}${window.location.hash}`);
}

export function subscribeModalUrl(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("popstate", onPopState);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("popstate", onPopState);
    ahead = null;
  };
}

export function getModalUrlAhead() {
  return ahead;
}

/** The router caught up or went elsewhere: its own query is right again. */
export function settleModalUrl(routeKey: string) {
  if (ahead && ahead.from !== routeKey) setAhead(null);
}

/** Change URL-owned overlay state without re-requesting the parent Server Component tree.
 * Only use for detail overlays whose content is already present on the client.
 * Real list filtering, mutations and page changes must still use Next.js navigation.
 */
export function updateModalUrlQuery(
  changes: Record<string, string | null>,
  mode: "push" | "replace" = "replace",
) {
  const url = new URL(window.location.href);
  const from = ahead?.from ?? modalRouteKey(url.pathname, url.search);
  let changed = false;
  for (const [key, value] of Object.entries(changes)) {
    const previous = url.searchParams.get(key);
    if (value === null) {
      if (previous !== null) {
        url.searchParams.delete(key);
        changed = true;
      }
    } else if (previous !== value) {
      url.searchParams.set(key, value);
      changed = true;
    }
  }
  if (!changed) return;
  const method = mode === "push" ? "pushState" : "replaceState";
  // Without a reader nobody would show or settle it.
  const hasReader = listeners.size > 0;
  // Next leaves a change that carries its own state (`__NA`) alone.
  const state = routerRefreshing && hasReader ? { ...window.history.state, __NA: true } : null;
  window.history[method](state, "", `${url.pathname}${url.search}${url.hash}`);
  if (hasReader) moveAhead(from, url.pathname, url.search);
}
