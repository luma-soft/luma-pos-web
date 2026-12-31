"use client";

import { useEffect, useRef } from "react";
import { useAppDataRefresh } from "@/components/app-data-sync-provider";
import { OfflineSyncIssues } from "@/components/offline-sync-issues";
import { addPayment } from "@/lib/actions/orders";
import { collectCustomerReceivable } from "@/lib/actions/receivables";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import { flushQueuedOrders } from "@/lib/offline/order-queue";
import { flushQueuedPayments } from "@/lib/offline/payment-queue";
import { saveOfflineSession, warmOfflineShell, type OfflineSession } from "@/lib/offline/pos-boot-snapshot";
import { refreshOfflineInsights, refreshOfflineLists } from "@/lib/offline/snapshot-refresh";

const REFRESH_CHECK_MS = 60_000;
const FLUSH_INTERVAL_MS = 30_000;

/** Ask the browser not to evict queued sales and saved data when space is low. */
async function keepStorage() {
  const storage = navigator.storage;
  if (!storage?.persist || await storage.persisted()) return;
  await storage.persist();
}

/**
 * Mounted on every signed-in screen. Remembers who is signed in on this device
 * (ids only), keeps the public offline shell cached and its data fresh, so a
 * cold launch without a server can still open every main tab, and sends what
 * was sold or collected offline once the server answers.
 */
export function OfflineSessionRecorder({ scopeId, storeId, userId, role, initialDefaultSort }: OfflineSession & { storeId: string }) {
  const offlineSyncEnabled = useOfflineSyncEnabled();
  useEffect(() => {
    if (!offlineSyncEnabled) return;
    const session = { scopeId, userId, role, initialDefaultSort };
    if (!saveOfflineSession(session)) return;
    warmOfflineShell();
    void keepStorage().catch(() => {});
    // An installed app stays open for days: refresh while it is on screen, not
    // only when it starts. Sales screens need the lists most; insights follow.
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void refreshOfflineLists(session).then(() => refreshOfflineInsights(session));
    };
    const start = window.setTimeout(refresh, 3000);
    const timer = window.setInterval(refresh, REFRESH_CHECK_MS);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, [offlineSyncEnabled, scopeId, userId, role, initialDefaultSort]);

  // Sales and payments taken offline. Drained even with offline sync switched
  // off, so money taken earlier is never left on the device.
  const { refresh: refreshScreen } = useAppDataRefresh();
  const refreshScreenRef = useRef(refreshScreen);
  useEffect(() => { refreshScreenRef.current = refreshScreen; }, [refreshScreen]);
  useEffect(() => {
    const session = { scopeId, userId, role, initialDefaultSort };
    let stopped = false;
    const flush = async () => {
      const orders = await flushQueuedOrders(scopeId, storeId);
      const payments = await flushQueuedPayments(scopeId, { order: addPayment, customer: collectCustomerReceivable }).catch(() => 0);
      if (stopped || orders + payments === 0) return;
      refreshScreenRef.current();
      // Saved lists still show the old debt and miss the new sales.
      void refreshOfflineLists(session, true);
    };
    const flushVisible = () => { if (document.visibilityState === "visible") void flush(); };
    void flush();
    const timer = window.setInterval(flushVisible, FLUSH_INTERVAL_MS);
    window.addEventListener("online", flushVisible);
    document.addEventListener("visibilitychange", flushVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("online", flushVisible);
      document.removeEventListener("visibilitychange", flushVisible);
    };
  }, [scopeId, storeId, userId, role, initialDefaultSort]);

  return <OfflineSyncIssues scopeId={scopeId} />;
}
