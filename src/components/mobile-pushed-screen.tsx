"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { DetailCloseContext, MobileDetailNav } from "@/components/mobile-detail-nav";
import { cn } from "@/lib/utils";
import { useHideMobileTabBar } from "@/components/mobile-tabbar-visibility";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { iosMotionEnabled } from "@/components/ios-motion";
import { claimPendingPush, popUnderlay, pushUnderlay } from "@/components/mobile-push-stack";

/**
 * A screen pushed onto the phone navigation stack (SwiftUI navigationDestination):
 * covers the page and the tab bar, shows the iOS detail bar (back, centred title,
 * "…" actions) and scrolls its own content on the grouped background.
 * Phones only; callers render their desktop UI separately.
 */
export function MobilePushedScreen({
  title,
  actions,
  onBack,
  children,
  className,
  layer = 0,
}: {
  title: ReactNode;
  actions?: ReactNode;
  onBack: () => void;
  children: ReactNode;
  className?: string;
  /** Nesting depth, so a screen pushed from a pushed screen stacks above it. */
  layer?: number;
}) {
  useHideMobileTabBar();
  const layerSurfaceRef = useRef<HTMLDivElement>(null);
  // Pop: slide the screen back out to the right before the caller unmounts it.
  const [leaving, setLeaving] = useState(false);
  const leaveTimerRef = useRef<number | undefined>(undefined);
  const ownerRef = useRef({});
  const releaseUnderlay = useCallback(() => popUnderlay(ownerRef.current), []);
  // Slide in, unless the list already pushed a placeholder for this screen
  // (server-rendered details); set before the first paint so it never flashes.
  const enteredRef = useRef(false);
  useLayoutEffect(() => {
    // A remounted effect (React StrictMode) keeps the screen aside without sliding again.
    if (enteredRef.current) {
      pushUnderlay(ownerRef.current);
      return;
    }
    enteredRef.current = true;
    if (claimPendingPush(ownerRef.current)) return;
    pushUnderlay(ownerRef.current);
    layerSurfaceRef.current?.classList.add("ios-push-in");
  }, []);
  useEffect(() => {
    return () => {
      window.clearTimeout(leaveTimerRef.current);
      releaseUnderlay();
    };
  }, [releaseUnderlay]);
  const back = useCallback(() => {
    if (leaving) return;
    releaseUnderlay();
    if (!iosMotionEnabled()) {
      onBack();
      return;
    }
    setLeaving(true);
    leaveTimerRef.current = window.setTimeout(onBack, 300);
  }, [leaving, onBack, releaseUnderlay]);
  useModalLayer({ onEscape: back, elementRef: layerSurfaceRef });

  return createPortal(
    <DetailCloseContext.Provider value={back}>
      <div ref={layerSurfaceRef}
        role="dialog"
        aria-modal="true"
        className={cn(
          "fixed inset-0 flex flex-col overflow-y-auto overscroll-contain bg-canvas lg:hidden",
          leaving && "ios-push-out pointer-events-none",
          className,
        )}
        style={{ zIndex: 95 + layer }}
      >
        <MobileDetailNav title={title} actions={actions} />
        <div className="flex-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </DetailCloseContext.Provider>,
    document.body,
  );
}

/** iOS inset-grouped section: optional grey header and a rounded card of rows. */
export function MobileGroupedSection({
  title,
  children,
  className,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2", className)}>
      {title != null && <h3 className="px-4 text-[15px] font-semibold leading-5 text-ios-label-secondary">{title}</h3>}
      <div className="overflow-hidden rounded-[26px] bg-surface [&>*+*]:bg-[linear-gradient(var(--color-border),var(--color-border))] [&>*+*]:bg-[length:calc(100%-16px)_1px] [&>*+*]:bg-right-top [&>*+*]:bg-no-repeat">
        {children}
      </div>
    </section>
  );
}
