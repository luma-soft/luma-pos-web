"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { iosMotionEnabled } from "@/components/ios-motion";

/**
 * Phone navigation stack shared by screens pushed as overlays (order detail,
 * MobilePushedScreen). Like UINavigationController it:
 * - slides the screen underneath 30% to the left while something is pushed;
 * - lets a list push its detail immediately, showing the detail's nav bar and
 *   a skeleton until the server-rendered detail arrives (`beginPendingPush`).
 */

const ROUTE_LAYER = "[data-route-layer]";
// Owners of the current push (a token per pushed screen): idempotent, so a
// remounted effect (React StrictMode) never counts the same screen twice.
const owners = new Set<object>();

// An overlay push/pop already animates the screen; a route change caused by the
// same tap (intercepted routes, history back) must not slide a second time.
let routeSlideSuppressedUntil = 0;
function suppressRouteSlide() {
  routeSlideSuppressedUntil = performance.now() + 1500;
}
/** True while an overlay push or pop is animating or loading. */
export function routeSlideSuppressed() {
  return pending !== null || owners.size > 0 || performance.now() < routeSlideSuppressedUntil;
}

function routeLayer() {
  return document.querySelector<HTMLElement>(ROUTE_LAYER);
}

/**
 * True for a pushed screen that is the page itself, not an overlay on it: a
 * detail opened from a link or reloaded. Nothing lies underneath, so it shows
 * at once instead of sliding in.
 */
export function isRouteScreen(screen: Element | null) {
  return Boolean(screen?.closest(ROUTE_LAYER));
}

/**
 * A pushed screen appeared: move the screen underneath aside. A page that is
 * itself such a screen stays where it is, also under what is pushed over it: a
 * moved page becomes the containing block of the fixed screen inside it and
 * carries it out of view, leaving the phone blank.
 */
export function pushUnderlay(owner: object, screen: Element | null = null) {
  if (owners.has(owner)) return;
  owners.add(owner);
  suppressRouteSlide();
  const layer = routeLayer();
  if (!layer) return;
  if (isRouteScreen(screen)) {
    // An order opened over it by the same link may have mounted first.
    layer.classList.remove("ios-under-pushed");
    return;
  }
  if (owners.size !== 1 || !iosMotionEnabled()) return;
  layer.classList.remove("ios-under-returning");
  layer.classList.add("ios-under-pushed");
}

/** A pushed screen is leaving: bring the screen underneath back. */
export function popUnderlay(owner: object) {
  if (!owners.delete(owner)) return;
  suppressRouteSlide();
  if (owners.size !== 0) return;
  const layer = routeLayer();
  if (!layer || !layer.classList.contains("ios-under-pushed")) return;
  layer.classList.remove("ios-under-pushed");
  if (!iosMotionEnabled()) return;
  layer.classList.add("ios-under-returning");
  window.setTimeout(() => layer.classList.remove("ios-under-returning"), 360);
}

type PendingPush = { title: string; onBack: () => void } | null;
let pending: PendingPush = null;
const PENDING_OWNER = {};
let leaving = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Phones: push a detail screen right away while its data loads. `onBack`
 * runs when the user leaves before the detail has arrived.
 */
export function beginPendingPush(title: string, onBack: () => void) {
  if (!iosMotionEnabled()) return;
  pushUnderlay(PENDING_OWNER);
  pending = { title, onBack };
  leaving = false;
  emit();
}

/**
 * Called by the real detail when it mounts: takes over the pending push for
 * `owner`. Returns true when a pending push already slid in, so the detail
 * shows without sliding in a second time.
 */
export function claimPendingPush(owner: object) {
  if (!pending) return false;
  pending = null;
  if (owners.delete(PENDING_OWNER)) owners.add(owner);
  emit();
  return true;
}

function cancelPendingPush() {
  if (!pending || leaving) return;
  const { onBack } = pending;
  leaving = true;
  emit();
  popUnderlay(PENDING_OWNER);
  window.setTimeout(() => {
    pending = null;
    leaving = false;
    emit();
    onBack();
  }, 300);
}

/** Renders the pending push (nav bar + skeleton). Mounted once in the app layout. */
export function MobilePendingPushHost() {
  const t = useTranslations();
  const current = useSyncExternalStore(subscribe, () => pending, () => null);
  const isLeaving = useSyncExternalStore(subscribe, () => leaving, () => false);
  if (!current) return null;
  const circle = "grid size-11 shrink-0 place-items-center rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)] backdrop-blur-md dark:border-white/10";
  return createPortal(
    <div
      aria-busy="true"
      className={`fixed inset-0 z-[99] flex flex-col bg-canvas lg:hidden ${isLeaving ? "ios-push-out" : "ios-push-in"}`}
    >
      <div className="flex items-center gap-3 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <button type="button" onClick={cancelPendingPush} aria-label={t("common.back")} data-button-radius="pill" className={`${circle} text-ios-label`}>
          <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{current.title}</h1>
        <span className="size-11 shrink-0" aria-hidden="true" />
      </div>
      <div className="space-y-ios-section px-ios-inset pt-3" aria-hidden="true">
        {[132, 300, 180].map((height) => (
          <div key={height} className="animate-pulse rounded-[22px] bg-surface p-ios-inset" style={{ height }}>
            <div className="h-5 w-1/2 rounded-full bg-black/[0.07] dark:bg-white/10" />
            <div className="mt-3 h-4 w-1/3 rounded-full bg-black/[0.05] dark:bg-white/[0.07]" />
            <div className="mt-3 h-4 w-2/3 rounded-full bg-black/[0.05] dark:bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
