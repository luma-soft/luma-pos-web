/**
 * "Back" for a pushed screen that can be opened from several places (the
 * notifications screen: the Home bell and the More list; reports: the Home
 * revenue card and the More list): return to the page the user came from, and
 * to `fallbackHref` only when this tab has no in-app page to return to (opened
 * from a link, a reload, a new tab).
 *
 * Entries of the same screen (a tab or period switch that pushed a new URL on
 * the same path) are skipped, so Back leaves the screen in one tap.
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

export type BackAction = { kind: "back"; steps: number } | { kind: "replace"; href: string };

/**
 * History entries before the current one, nearest first, from the Navigation
 * API: an app URL, or null for an entry of another site. Undefined when the
 * browser has no Navigation API (older Safari).
 */
type PreviousEntries = (URL | null)[] | undefined;

export function backAction(currentPathname: string, fallbackHref: string): BackAction {
  return resolveBack(currentPathname, fallbackHref, navigationPreviousEntries());
}

export function resolveBack(currentPathname: string, fallbackHref: string, previous: PreviousEntries): BackAction {
  const fallback: BackAction = { kind: "replace", href: fallbackHref };
  if (previous === undefined) {
    // Without the Navigation API only the previous screen is known, not how
    // many same-screen entries lie in between: step back once.
    return previousPath && previousPath !== currentPathname ? { kind: "back", steps: 1 } : fallback;
  }
  for (let index = 0; index < previous.length; index += 1) {
    const entry = previous[index];
    if (!entry) return fallback; // another site: never leave the app
    if (entry.pathname !== currentPathname) return { kind: "back", steps: index + 1 };
  }
  return fallback;
}

type NavigationLike = { currentEntry?: { index: number } | null; entries?: () => { url: string | null }[] };

function navigationPreviousEntries(): PreviousEntries {
  if (typeof window === "undefined") return [];
  const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
  if (typeof nav?.entries !== "function") return undefined;
  const index = nav.currentEntry?.index ?? -1;
  if (index < 1) return [];
  const entries = nav.entries();
  const result: (URL | null)[] = [];
  for (let at = index - 1; at >= 0; at -= 1) {
    const url = entries[at]?.url;
    let parsed: URL | null = null;
    try {
      parsed = url ? new URL(url) : null;
    } catch {
      parsed = null;
    }
    result.push(parsed && parsed.origin === window.location.origin ? parsed : null);
  }
  return result;
}
