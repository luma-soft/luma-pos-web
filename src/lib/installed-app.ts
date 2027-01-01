/** True in the web app opened from the Home Screen icon (no tabs, no browser chrome). */
export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
    || window.matchMedia("(display-mode: standalone)").matches;
}

export type NewTabLink = { href: string; target: string; download: boolean };

/** A same-origin link that answers with a file to keep: exports, library and project downloads. */
export function isFileLink({ href, target, download }: NewTabLink, origin: string): boolean {
  let url: URL;
  try { url = new URL(href, origin); } catch { return false; }
  if (download) return url.origin === origin; // blob: URLs carry this origin too
  return target === "_blank" && url.origin === origin && url.pathname.startsWith("/api/")
    && (url.searchParams.has("download") || url.searchParams.has("open"));
}

/**
 * Whether a "new tab" link should open as a normal in-app navigation. The
 * installed app has no tabs: iOS loads such links over the current page, which
 * reloads the whole app and throws away a form being filled in.
 *
 * Print pages and the PDF reader live outside the app's layout; files and API
 * downloads are not screens. Those keep their own behaviour.
 */
export function opensInPlace({ href, target, download }: NewTabLink, origin: string): boolean {
  if (target !== "_blank" || download) return false;
  let url: URL;
  try { url = new URL(href, origin); } catch { return false; }
  if (url.origin !== origin) return false;
  return !/^\/(api|library\/pdf|portal|s)(\/|$)|\/print(\/|$)|\.[a-z0-9]{2,5}$/i.test(url.pathname);
}
