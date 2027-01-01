"use client";

import { useEffect, useRef } from "react";
import { useAppDataRefresh, useAppDataRevision } from "@/components/app-data-sync-provider";
import { OfflineSyncIssues } from "@/components/offline-sync-issues";
import { flushOfflineQueues } from "@/lib/offline/flush-queues";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import { saveOfflineSession, warmOfflineShell, type OfflineSession } from "@/lib/offline/pos-boot-snapshot";
import { onQueueRecorded } from "@/lib/offline/queue-database";
import { CHANGED_LISTS_MAX_AGE_MS, noteServerChange, onServerChange, refreshOfflineData, refreshOfflineLists } from "@/lib/offline/snapshot-refresh";

const REFRESH_CHECK_MS = 60_000;
const FLUSH_INTERVAL_MS = 30_000;
/** Lets the first screen load before the background refresh. */
const OPEN_DELAY_MS = 1_000;
/** After a change, so a sale and what follows it are saved together. */
const CHANGE_DELAY_MS = 3_000;
/** Set once this launch refreshed; moving between POS and the other screens remounts the recorder. */
let launched = false;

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
    // Opening the app from its icon, or coming back to it, brings the saved
    // data up to date; an app left open keeps refreshing while on screen.
    const refresh = (reason: "open" | "timer") => {
      if (document.visibilityState === "visible") void refreshOfflineData(session, reason);
    };
    const onOpen = () => refresh("open");
    const start = window.setTimeout(() => {
      refresh(launched ? "timer" : "open");
      launched = true;
    }, OPEN_DELAY_MS);
    const timer = window.setInterval(() => refresh("timer"), REFRESH_CHECK_MS);
    // A credit sale or receipt must show in the offline debts even when the
    // server goes away soon after it. The second try is for lists that were
    // saved just before the change; it does nothing once they include it.
    let changeTimers: number[] = [];
    const stopChanges = onServerChange(() => {
      changeTimers.forEach((id) => window.clearTimeout(id));
      changeTimers = [CHANGE_DELAY_MS, CHANGE_DELAY_MS + CHANGED_LISTS_MAX_AGE_MS]
        .map((delay) => window.setTimeout(() => void refreshOfflineLists(session, "timer"), delay));
    });
    window.addEventListener("online", onOpen);
    document.addEventListener("visibilitychange", onOpen);
    return () => {
      window.clearTimeout(start);
      changeTimers.forEach((id) => window.clearTimeout(id));
      stopChanges();
      window.clearInterval(timer);
      window.removeEventListener("online", onOpen);
      document.removeEventListener("visibilitychange", onOpen);
    };
  }, [offlineSyncEnabled, scopeId, userId, role, initialDefaultSort]);

  // A new server render follows every change saved in this tab.
  const revision = useAppDataRevision();
  useEffect(() => { noteServerChange(); }, [revision]);

  // Sales and payments taken offline. Drained even with offline sync switched
  // off, so money taken earlier is never left on the device.
  const { refresh: refreshScreen } = useAppDataRefresh();
  const refreshScreenRef = useRef(refreshScreen);
  useEffect(() => { refreshScreenRef.current = refreshScreen; }, [refreshScreen]);
  useEffect(() => {
    const session = { scopeId, userId, role, initialDefaultSort };
    const stopRecorded = onQueueRecorded(() => {
      refreshScreenRef.current();
      // Saved lists still show the old debt and miss the new sales.
      void refreshOfflineLists(session, "recorded");
    });
    const flush = () => { void flushOfflineQueues(scopeId, storeId); };
    const flushVisible = () => { if (document.visibilityState === "visible") flush(); };
    flush();
    const timer = window.setInterval(flushVisible, FLUSH_INTERVAL_MS);
    window.addEventListener("online", flushVisible);
    document.addEventListener("visibilitychange", flushVisible);
    return () => {
      stopRecorded();
      window.clearInterval(timer);
      window.removeEventListener("online", flushVisible);
      document.removeEventListener("visibilitychange", flushVisible);
    };
  }, [scopeId, storeId, userId, role, initialDefaultSort]);

  return <OfflineSyncIssues scopeId={scopeId} />;
}
