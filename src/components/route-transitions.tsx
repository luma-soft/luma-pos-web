"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { iosMotionEnabled } from "@/components/ios-motion";
import { routeSlideSuppressed } from "@/components/mobile-push-stack";
import { notePathname } from "@/lib/back-navigation";
import { pinBarsWhileSliding } from "@/lib/route-slide-pins";

type NavKind = "push" | "back" | "none";

/**
 * Phones: animates route changes like UINavigationController. A link or
 * router.push to another path slides the new screen in from the right over the
 * old one; going back (in-app back button or history) slides it away again.
 * Tab bar switches, query-only changes and refreshes stay instant, and Safari's
 * own swipe-back animation is not doubled. Desktop never animates.
 *
 * The pending direction lives in <html data-nav>. Once the new screen has
 * rendered, the route layer ([data-route-layer]) slides in from the right
 * (push) or settles back from the left (pop). Plain CSS on the new screen, not
 * a View Transition: those freeze the page while a slow screen loads.
 */
export function RouteTransitions({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  // Where in-app Back buttons return to (lib/back-navigation).
  useEffect(() => notePathname(pathname), [pathname]);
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

  // Layout effect: start the slide before the new screen's first paint.
  useLayoutEffect(() => {
    if (pathnameRef.current === pathname) return;
    pathnameRef.current = pathname;
    const root = document.documentElement;
    const kind = root.dataset.nav;
    delete root.dataset.nav;
    window.clearTimeout(resetTimerRef.current);
    // Overlay screens (order/product detail) animate themselves.
    if ((kind !== "push" && kind !== "back") || routeSlideSuppressed() || !iosMotionEnabled()) return;
    const layer = document.querySelector<HTMLElement>("[data-route-layer]");
    if (!layer) return;
    const motion = kind === "push" ? "ios-route-push-in" : "ios-route-pop-in";
    layer.classList.remove("ios-route-push-in", "ios-route-pop-in");
    void layer.offsetWidth; // restart the animation if one is still running
    layer.classList.add(motion);
    const unpin = pinBarsWhileSliding(layer);
    const onEnd = (event: AnimationEvent) => { if (event.target === layer) finish(); };
    let finished = false;
    const finish = () => {
      // A newer slide may be running on the same layer by the time the fallback timer fires.
      if (finished) return;
      finished = true;
      layer.classList.remove(motion);
      unpin();
      layer.removeEventListener("animationend", onEnd);
    };
    layer.addEventListener("animationend", onEnd);
    window.setTimeout(finish, 600);
  }, [pathname]);

  return children;
}
