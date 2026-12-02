"use client";

import { ViewTransition, useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { iosMotionEnabled } from "@/components/ios-motion";

type NavKind = "push" | "back" | "none";

const PUSHED_UNDER = { transform: "translateX(-30%)", filter: "brightness(0.92)" };
const RESTING = { transform: "translateX(0)", filter: "brightness(1)" };
const OFFSCREEN = { transform: "translateX(100%)" };

/**
 * Runs once per navigation, when React's view transition is ready: slides the
 * old/new route snapshots, then clears the direction so a later commit for the
 * same screen (loading skeleton → content) does not slide a second time.
 */
function slideRoute() {
  const root = document.documentElement;
  const kind = root.dataset.nav;
  root.dataset.nav = "none";
  if (kind !== "push" && kind !== "back") return;
  const timing = {
    duration: 420,
    easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    fill: "both" as const,
  };
  const oldLayer = "::view-transition-old(luma-route)";
  const newLayer = "::view-transition-new(luma-route)";
  if (kind === "push") {
    root.animate([RESTING, PUSHED_UNDER], { ...timing, pseudoElement: oldLayer });
    root.animate([OFFSCREEN, { transform: "translateX(0)" }], { ...timing, pseudoElement: newLayer });
  } else {
    // The screen being popped stays on top while it slides away.
    root.animate([{ transform: "translateX(0)", zIndex: 1 }, { ...OFFSCREEN, zIndex: 1 }], { ...timing, pseudoElement: oldLayer });
    root.animate([PUSHED_UNDER, RESTING], { ...timing, pseudoElement: newLayer });
  }
}

/**
 * Phones: animates route changes like UINavigationController. A link or
 * router.push to another path slides the new screen in from the right over the
 * old one; going back (in-app back button or history) slides it away again.
 * Tab bar switches, query-only changes and refreshes stay instant, and Safari's
 * own swipe-back animation is not doubled. Desktop never animates.
 *
 * The pending direction lives in <html data-nav>; React starts the view
 * transition for the navigation and `slideRoute` animates it.
 * `children` must be a single element: it becomes the animated "luma-route" layer.
 */
export function RouteTransitions({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const resetTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const root = document.documentElement;
    const mark = (kind: NavKind) => {
      root.dataset.nav = kind;
      window.clearTimeout(resetTimerRef.current);
      // Clears a direction whose navigation never happened (e.g. a link whose
      // handler opened an overlay instead).
      resetTimerRef.current = window.setTimeout(() => { delete root.dataset.nav; }, 4000);
    };

    const markPush = (href: string, source?: Element | null) => {
      let url: URL;
      try { url = new URL(href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      if (source?.closest("[data-nav-transition='none']") || !iosMotionEnabled()) {
        mark("none");
        return;
      }
      mark("push");
    };

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      markPush(anchor.href, anchor);
    };

    const onPopState = (event: PopStateEvent) => {
      const sameScreen = window.location.pathname === pathnameRef.current;
      // Safari's edge-swipe back already animated the page.
      const uaAnimated = (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
      mark(sameScreen || uaAnimated || !iosMotionEnabled() ? "none" : "back");
    };

    // Programmatic pushes (row taps that call router.push) slide in too: Next
    // pushes history while React commits, before the slide is styled.
    const originalPushState = window.history.pushState;
    window.history.pushState = function pushState(this: History, ...args: Parameters<History["pushState"]>) {
      const target = args[2];
      if (target != null && !root.dataset.nav) markPush(String(target));
      return originalPushState.apply(this, args);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState, true);
      window.history.pushState = originalPushState;
    };
  }, []);

  useEffect(() => {
    pathnameRef.current = pathname;
    const root = document.documentElement;
    if (!root.dataset.nav) return;
    // Keep the direction until the slide has finished, then go back to instant.
    window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => { delete root.dataset.nav; }, 600);
  }, [pathname]);

  return (
    <ViewTransition name="luma-route" update="auto" default="none" onUpdate={slideRoute}>
      {children}
    </ViewTransition>
  );
}
