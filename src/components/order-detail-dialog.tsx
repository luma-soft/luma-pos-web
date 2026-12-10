"use client";

import { type ReactNode, useCallback, useLayoutEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { DetailCloseContext } from "@/components/mobile-detail-nav";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { iosMotionEnabled } from "@/components/ios-motion";
import { claimPendingPush, popUnderlay, pushUnderlay } from "@/components/mobile-push-stack";

export function OrderDetailDialog({
  orderId,
  title,
  subtitle,
  children,
}: {
  orderId: string;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}) {
  const searchParams = useSearchParams();
  const isOpen = searchParams.get("detailOrderId") === orderId;
  const dialogRef = useRef<HTMLDivElement>(null);
  // Phones push the detail like a navigation screen: it slides in (unless the
  // list already slid in a placeholder for it) and slides out on back.
  // The motion classes go straight onto the dialog: they are purely visual.
  const leavingRef = useRef(false);
  const enteredRef = useRef(false);
  const ownerRef = useRef({});
  // Layout effect: start the slide before the first paint, so it never flashes.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) {
      enteredRef.current = false;
      // The URL left this order without closing it (e.g. a product link):
      // release the underlay, or the list stays slid aside under nothing.
      popUnderlay(ownerRef.current);
      return;
    }
    if (enteredRef.current) return;
    enteredRef.current = true;
    leavingRef.current = false;
    dialog.classList.remove("ios-push-out", "pointer-events-none");
    if (claimPendingPush(ownerRef.current)) return;
    pushUnderlay(ownerRef.current);
    dialog.classList.add("ios-push-in");
  }, [isOpen]);

  const removeFromUrl = useCallback(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("detailOrderId") !== orderId) return;

    // URL-only change: do not navigate/re-fetch the server-rendered list on close.
    // Passing null lets Next.js sync useSearchParams and preserve its router state.
    url.searchParams.delete("detailOrderId");
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [orderId]);

  const close = useCallback(() => {
    if (leavingRef.current) return;
    popUnderlay(ownerRef.current);
    const dialog = dialogRef.current;
    if (!iosMotionEnabled() || !dialog) {
      removeFromUrl();
      return;
    }
    leavingRef.current = true;
    dialog.classList.remove("ios-push-in");
    dialog.classList.add("ios-push-out", "pointer-events-none");
    window.setTimeout(removeFromUrl, 300);
  }, [removeFromUrl]);

  useModalLayer({ open: isOpen, onEscape: close, lockScroll: true, elementRef: dialogRef });

  // The server-rendered parallel route can remain mounted after a shallow URL update.
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] max-lg:bg-transparent max-lg:backdrop-blur-none sm:items-center sm:p-5"
      onMouseDown={close}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-detail-title"
        data-scroll-lock
        className="flex h-dvh w-full max-w-[1600px] flex-col overflow-hidden bg-surface shadow-2xl max-lg:bg-canvas sm:h-[min(92dvh,920px)] sm:rounded-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Phones use the detail's own native nav bar (MobileDetailNav). */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border-soft px-4 py-3 max-lg:hidden sm:px-6">
          <div className="min-w-0">
            <h2 id="order-detail-title" className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            <p className="truncate text-sm text-slate-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Đóng chi tiết hóa đơn"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-surface-2 hover:text-slate-700 dark:hover:text-slate-200 lg:h-9 lg:w-9"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          <DetailCloseContext.Provider value={close}>{children}</DetailCloseContext.Provider>
        </div>
      </div>
    </div>
  );
}
