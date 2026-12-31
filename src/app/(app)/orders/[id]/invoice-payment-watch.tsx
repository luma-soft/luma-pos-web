"use client";

import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";

const POLL_MS = 4000;
const POLL_LIMIT_MS = 15 * 60_000;

/**
 * Reloads an open invoice once its paid amount or status changes on the server,
 * e.g. the customer paid the QR of its receipt. Rendered only while money is due.
 */
export function InvoicePaymentWatch({ orderId, status, amountPaid }: { orderId: string; status: string; amountPaid: number }) {
  const router = useRouter();
  const reloadIfChanged = useEffectEvent((next: { status: string; amountPaid: number }) => {
    if (next.status !== status || next.amountPaid !== amountPaid) router.refresh();
  });
  useEffect(() => {
    let active = true;
    let startedAt = Date.now();
    const check = async () => {
      if (Date.now() - startedAt > POLL_LIMIT_MS || document.visibilityState === "hidden" || !navigator.onLine) return;
      try {
        const response = await fetch(`/api/mobile/invoices/${encodeURIComponent(orderId)}/payment`, { cache: "no-store" });
        const result = await response.json() as { ok: boolean; data?: { status: string; amountPaid: number } };
        if (active && result.ok && result.data) reloadIfChanged(result.data);
      } catch {
        // Checked again on the next tick.
      }
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      startedAt = Date.now();
      void check();
    };
    const timer = window.setInterval(() => void check(), POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [orderId]);
  return null;
}
