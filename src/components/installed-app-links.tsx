"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isFileLink, isInstalledApp, opensInPlace } from "@/lib/installed-app";
import { shareDownload } from "@/lib/save-file";

/**
 * Home Screen app only. Files open the share sheet: iOS shows a downloaded
 * file over the whole app, with no way back but closing it. Links meant for a
 * new tab navigate inside the app instead, so the page is not reloaded and an
 * unsaved form stays underneath (product links open as an overlay, as anywhere
 * else).
 */
export function InstalledAppLinks() {
  const router = useRouter();
  useEffect(() => {
    if (!isInstalledApp()) return;
    let pending: HTMLAnchorElement | null = null;
    // Before React: next/link leaves `_blank` links to the browser.
    const onCapture = (event: MouseEvent) => {
      pending = null;
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      const link = { href: anchor.href, target: anchor.target, download: anchor.hasAttribute("download") };
      if (isFileLink(link, window.location.origin) && shareDownload(anchor.href, anchor.download)) {
        event.preventDefault();
        return;
      }
      if (!opensInPlace(link, window.location.origin)) return;
      anchor.removeAttribute("target");
      pending = anchor;
    };
    // After React: a plain <a> was not handled by next/link.
    const onBubble = (event: MouseEvent) => {
      const anchor = pending;
      pending = null;
      if (!anchor || event.defaultPrevented) return;
      event.preventDefault();
      const url = new URL(anchor.href);
      router.push(url.pathname + url.search + url.hash);
    };
    window.addEventListener("click", onCapture, true);
    window.addEventListener("click", onBubble);
    return () => {
      window.removeEventListener("click", onCapture, true);
      window.removeEventListener("click", onBubble);
    };
  }, [router]);
  return null;
}
