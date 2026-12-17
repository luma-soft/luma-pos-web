import { previousAppEntry } from "@/lib/detail-return";

/**
 * "Back" for a pushed screen that can be opened from several places (the
 * notifications screen: the Home bell and the More list): return to the page
 * the user came from, and to `fallbackHref` only when this tab has no in-app
 * page to return to (opened from a link, a reload, a new tab).
 */

/** Path of the in-app screen shown before the current one, this page load. */
let previousPath: string | null = null;
let currentPath: string | null = null;

/** Called on every in-app route change (RouteTransitions). */
export function notePathname(pathname: string) {
  if (pathname === currentPath) return;
  previousPath = currentPath;
  currentPath = pathname;
}

/** For tests. */
export function resetPathHistory() {
  previousPath = null;
  currentPath = null;
}

type PreviousEntry = URL | null | undefined;

export function backAction(currentPathname: string, fallbackHref: string) {
  return resolveBack(currentPathname, fallbackHref, navigationPreviousEntry());
}

/**
 * `previous`: the previous history entry from the Navigation API, null when
 * there is none, undefined when the browser has no Navigation API (older
 * Safari): then the path tracked by notePathname decides.
 */
export function resolveBack(
  currentPathname: string,
  fallbackHref: string,
  previous: PreviousEntry,
): { kind: "back" } | { kind: "replace"; href: string } {
  const cameFrom = previous === undefined ? previousPath : previous?.pathname ?? null;
  return cameFrom && cameFrom !== currentPathname ? { kind: "back" } : { kind: "replace", href: fallbackHref };
}

function navigationPreviousEntry(): PreviousEntry {
  if (typeof window === "undefined") return null;
  const nav = (window as unknown as { navigation?: { entries?: unknown } }).navigation;
  return typeof nav?.entries === "function" ? previousAppEntry() : undefined;
}
