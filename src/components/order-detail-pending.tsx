"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

/** A server render that takes longer than this is retried once. */
const RETRY_AFTER_MS = 8_000;

/**
 * Shown in the order modal slot while the order is rendered on the server.
 * Without it the URL already names the order but nothing appears until the
 * response streams in, and a stalled response leaves the screen unchanged
 * until a reload. Phones slide in their own placeholder (beginPendingPush).
 */
export function OrderDetailPending() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("detailOrderId");
  const retriedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!orderId || retriedRef.current === orderId) return;
    const timer = window.setTimeout(() => {
      retriedRef.current = orderId;
      router.refresh();
    }, RETRY_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [orderId, router]);

  if (!orderId) return null;

  const close = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("detailOrderId");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return <OrderDetailFrame onClose={close} />;
}

/** The desktop order dialog, empty: the order is on its way. */
export function OrderDetailFrame({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[100] hidden items-center justify-center bg-slate-950/45 p-5 backdrop-blur-[2px] lg:flex"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-label="Đang tải hóa đơn"
        className="flex h-[min(92dvh,920px)] w-full max-w-[1600px] flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border-soft px-6 py-3">
          <div className="min-w-0 space-y-2 py-0.5">
            <div className="h-5 w-48 animate-pulse rounded bg-surface-2" />
            <div className="h-4 w-32 animate-pulse rounded bg-surface-2" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết hóa đơn"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-surface-2 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 gap-4 p-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-12 animate-pulse rounded-lg bg-surface-2" />)}
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-8 animate-pulse rounded-lg bg-surface-2" />)}
          </div>
        </div>
      </div>
    </div>
  );
}
