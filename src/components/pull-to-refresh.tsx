"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAppDataRefresh } from "@/components/app-data-sync-provider";
import { useProductCatalog } from "@/components/product-catalog-provider";

const TRIGGER_DISTANCE = 72;
const MAX_PULL = 120;

/**
 * Safari's own pull-to-refresh is missing once the app runs from the Home
 * Screen (display-mode standalone). Browser tabs keep the native one, so the
 * gesture is only added to the installed app (or with localStorage
 * "luma:pull-to-refresh" = "1" for testing).
 */
function pullToRefreshEnabled() {
  if (window.matchMedia("(min-width: 1024px)").matches) return false;
  try {
    if (localStorage.getItem("luma:pull-to-refresh") === "1") return true;
  } catch {}
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** A touch may start a refresh only when nothing between it and the page is scrolled or modal. */
function canStartPull(target: EventTarget | null) {
  if (window.scrollY > 0 || document.body.style.overflow === "hidden") return false;
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    if (el.matches("[role=dialog], [aria-modal=true], input, textarea, select, [contenteditable=true], [data-no-pull-refresh]")) return false;
    if (el.scrollTop > 0) return false;
    el = el.parentElement;
  }
  return true;
}

/**
 * UIRefreshControl-style pull-to-refresh: an activity indicator fills in its
 * spokes while the screen is pulled, spins while the server re-renders the
 * current screen (router.refresh, client state kept) and the product catalog
 * re-syncs.
 */
export function PullToRefresh() {
  const t = useTranslations();
  const { refresh, refreshing } = useAppDataRefresh();
  const catalog = useProductCatalog();
  const [pull, setPull] = useState(0);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const busy = refreshing || catalogBusy;
  const actionsRef = useRef({ refresh, catalogRefresh: catalog.refresh, busy });
  useEffect(() => {
    actionsRef.current = { refresh, catalogRefresh: catalog.refresh, busy };
  });

  useEffect(() => {
    if (!pullToRefreshEnabled()) return;
    let startY: number | null = null;
    let distance = 0;

    const onStart = (event: TouchEvent) => {
      startY = event.touches.length === 1 && !actionsRef.current.busy && canStartPull(event.target)
        ? event.touches[0].clientY
        : null;
      distance = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (startY === null) return;
      const delta = event.touches[0].clientY - startY;
      if (delta <= 0 || window.scrollY > 0) {
        distance = 0;
        setPull(0);
        if (delta < 0) startY = null;
        return;
      }
      // Rubber-band resistance, like UIScrollView.
      distance = Math.min(MAX_PULL, delta * 0.55);
      setPull(distance);
    };
    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      const triggered = distance >= TRIGGER_DISTANCE;
      distance = 0;
      setPull(0);
      if (!triggered) return;
      navigator.vibrate?.(10);
      const { refresh: refreshScreen, catalogRefresh } = actionsRef.current;
      refreshScreen();
      setCatalogBusy(true);
      catalogRefresh().catch(() => {}).finally(() => setCatalogBusy(false));
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const progress = busy ? 1 : Math.min(1, pull / TRIGGER_DISTANCE);
  if (!busy && pull === 0) return null;

  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center lg:hidden"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 8px)",
        transform: `translateY(${busy ? 8 : Math.max(0, pull - 36)}px)`,
        transition: pull === 0 ? "transform 250ms cubic-bezier(0.32,0.72,0,1)" : undefined,
      }}
    >
      <span className="grid h-9 w-9 place-items-center rounded-full bg-surface shadow-[0_2px_10px_rgb(0_0_0/0.18)] ring-1 ring-black/5 dark:ring-white/10">
        <ActivitySpokes progress={progress} spinning={busy} />
      </span>
    </div>
  );
}

function ActivitySpokes({ progress, spinning }: { progress: number; spinning: boolean }) {
  const count = 8;
  const visible = Math.ceil(progress * count);
  return (
    <svg
      viewBox="0 0 24 24"
      className={spinning ? "h-5 w-5 animate-[spin_0.8s_steps(8)_infinite] text-ios-label-secondary" : "h-5 w-5 text-ios-label-secondary"}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <line
          key={i}
          x1="12" y1="3.5" x2="12" y2="7.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          transform={`rotate(${i * 45} 12 12)`}
          opacity={spinning ? 0.25 + (i / count) * 0.75 : i < visible ? 0.85 : 0}
        />
      ))}
    </svg>
  );
}
