"use client";

import { useEffect } from "react";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import {
  OFFLINE_LISTS_REFRESH_MS,
  readOfflineInsights,
  readOfflineLists,
  saveOfflineInsights,
  saveOfflineLists,
  saveOfflineSession,
  warmOfflineShell,
  type OfflineListsSnapshot,
  type OfflineSession,
} from "@/lib/offline/pos-boot-snapshot";
import { loadOfflineListsSnapshot } from "@/app/offline/snapshot-actions";
import { loadOfflineInsightsSnapshot } from "@/app/offline/insights-actions";

let listsRefreshInFlight = false;

/** Refresh recent orders + customers for the offline shell when they are stale. */
async function refreshOfflineLists(session: OfflineSession) {
  if (listsRefreshInFlight || session.role === "technician") return;
  listsRefreshInFlight = true;
  try {
    const current = await readOfflineLists(session.scopeId);
    if (current && Date.now() - new Date(current.savedAt).getTime() < OFFLINE_LISTS_REFRESH_MS) return;
    // Reuse line items the device already has for unchanged orders.
    const previousLines = current?.orderLines ?? {};
    const totals = new Map((current?.orders ?? []).map((order) => [order.id, order.total]));
    const known: Record<string, string> = {};
    for (const id of Object.keys(previousLines)) {
      const total = totals.get(id);
      if (total != null) known[id] = total;
    }
    const payload = await loadOfflineListsSnapshot(known);
    if (!payload) return;
    const orderLines: OfflineListsSnapshot["orderLines"] = {};
    for (const order of payload.orders) {
      const lines = payload.orderLines[order.id] ?? (known[order.id] === order.total ? previousLines[order.id] : undefined);
      if (lines) orderLines[order.id] = lines;
    }
    await saveOfflineLists({ ...payload, orderLines, scopeId: session.scopeId, userId: session.userId });
  } catch {
    // Offline or server error: keep the previous snapshot and retry later.
  } finally {
    listsRefreshInFlight = false;
  }
}

let insightsRefreshInFlight = false;

/** Refresh Overview, Reports, other sales documents and suppliers when stale. */
async function refreshOfflineInsights(session: OfflineSession) {
  if (insightsRefreshInFlight || session.role === "technician") return;
  insightsRefreshInFlight = true;
  try {
    const current = await readOfflineInsights(session.scopeId);
    if (current && Date.now() - new Date(current.savedAt).getTime() < OFFLINE_LISTS_REFRESH_MS) return;
    const payload = await loadOfflineInsightsSnapshot();
    if (payload) await saveOfflineInsights({ ...payload, scopeId: session.scopeId, userId: session.userId });
  } catch {
    // Keep the previous snapshot and retry later.
  } finally {
    insightsRefreshInFlight = false;
  }
}

/**
 * Remembers who is signed in on this device (ids only), keeps the public
 * offline shell cached and refreshes the on-device lists, so a cold launch
 * without a server can still open every main tab with the last saved data.
 */
export function OfflineSessionRecorder({ scopeId, userId, role, initialDefaultSort }: OfflineSession) {
  const offlineSyncEnabled = useOfflineSyncEnabled();
  useEffect(() => {
    if (!offlineSyncEnabled) return;
    const session = { scopeId, userId, role, initialDefaultSort };
    if (!saveOfflineSession(session)) return;
    warmOfflineShell();
    // Lists first: Sales screens need them most. Insights follow.
    const timer = window.setTimeout(() => {
      void refreshOfflineLists(session).then(() => refreshOfflineInsights(session));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [offlineSyncEnabled, scopeId, userId, role, initialDefaultSort]);
  return null;
}
