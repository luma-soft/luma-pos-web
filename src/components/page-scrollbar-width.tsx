"use client";

import { useEffect } from "react";

/** Width a classic scrollbar takes here; 0 where scrollbars overlay the content. */
function probeScrollbarWidth() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll";
  document.body.appendChild(probe);
  const width = probe.offsetWidth - probe.clientWidth;
  probe.remove();
  return width;
}

function pageScrollbarWidth() {
  const root = document.documentElement;
  if (getComputedStyle(document.body).overflowY !== "hidden") {
    return Math.max(0, window.innerWidth - root.clientWidth);
  }
  // Scroll is locked, so the scrollbar is hidden: use the width it will take
  // when the lock ends, if the page is long enough to need one.
  return root.scrollHeight > window.innerHeight ? probeScrollbarWidth() : 0;
}

/**
 * Keeps `--page-scrollbar-width` on <html> equal to the space the page
 * scrollbar takes. The scroll lock in globals.css pads the body by it, so
 * opening a modal does not shift the page behind.
 *
 * It is measured ahead of time because the CSS lock applies as soon as a modal
 * is in the DOM, before any effect of that modal could measure.
 */
export function PageScrollbarWidth() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.style.setProperty("--page-scrollbar-width", `${pageScrollbarWidth()}px`);
    update();
    // The root's width changes whenever the scrollbar appears or disappears;
    // the body's height changes when a page grows behind an open modal.
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(document.body);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--page-scrollbar-width");
    };
  }, []);
  return null;
}
