"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { OrderDetailFrame } from "@/components/order-detail-pending";
import { useModalLayer } from "@/components/ui/use-modal-layer";

/**
 * Next keeps the current screen, URL included, until the server answers a
 * navigation, so a slow or lost answer made a click on an order do nothing
 * visible. This shows the order frame from the click itself, and loads the
 * page directly when the router still has nothing after a while.
 */

/** Opens faster than this show no frame, so they do not flash. */
const FRAME_DELAY_MS = 150;
const LOAD_DIRECTLY_AFTER_MS = 8_000;

/** `from`: the query the click happened on. */
type Opening = { orderId: string; href: string; from: string };
let opening: Opening | null = null;
const listeners = new Set<() => void>();

function setOpening(next: Opening | null) {
  if (opening === next) return;
  opening = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** The order a same-origin URL opens over the current page, or null. */
export function orderOpenedBy(target: string, current: string): string | null {
  const url = new URL(target, current);
  const from = new URL(current);
  if (url.origin !== from.origin || url.pathname !== from.pathname) return null;
  const orderId = url.searchParams.get("detailOrderId");
  return orderId && orderId !== from.searchParams.get("detailOrderId") ? orderId : null;
}

/** Call right before navigating to `href`, which carries `detailOrderId`. */
export function beginOrderOpen(href: string) {
  const orderId = orderOpenedBy(href, window.location.href);
  if (orderId) setOpening({ orderId, href, from: window.location.search });
}

/** The user left before the order arrived. */
export function cancelOrderOpen() {
  setOpening(null);
}

/** Mounted once in the app layout. */
export function OrderOpeningHost() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const current = useSyncExternalStore(subscribe, () => opening, () => null);

  // Any navigation that lands settles it: the order's own dialog takes over,
  // or the user went somewhere else.
  // Closing one order and opening the next at once: the late update for the
  // close still matches `from` and must not settle the new one.
  useEffect(() => {
    if (opening && opening.from !== window.location.search) setOpening(null);
  }, [query]);
  useEffect(() => () => setOpening(null), [pathname]);

  // Plain links to an order (customer history, notes, …).
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link?.href && (!link.target || link.target === "_self")) beginOrderOpen(link.href);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return current ? <OrderOpening key={current.orderId} href={current.href} /> : null;
}

function OrderOpening({ href }: { href: string }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const show = window.setTimeout(() => setVisible(true), FRAME_DELAY_MS);
    const load = window.setTimeout(() => window.location.assign(href), LOAD_DIRECTLY_AFTER_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(load);
    };
  }, [href]);

  const close = () => {
    cancelOrderOpen();
    // Supersede the pending navigation, or the order would still pop up later.
    router.replace(`${window.location.pathname}${window.location.search}`, { scroll: false });
  };
  useModalLayer({ open: visible, onEscape: close });

  return visible ? <OrderDetailFrame onClose={close} /> : null;
}
