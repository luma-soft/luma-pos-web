"use client";

import { useEffect } from "react";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import { saveOfflineSession, warmOfflineShell, type OfflineSession } from "@/lib/offline/pos-boot-snapshot";

/**
 * Remembers who is signed in on this device (ids only) and keeps the public
 * offline shell cached, so a cold launch without a server can still open
 * Sales and Inventory from on-device data.
 */
export function OfflineSessionRecorder({ scopeId, userId, role, initialDefaultSort }: OfflineSession) {
  const offlineSyncEnabled = useOfflineSyncEnabled();
  useEffect(() => {
    if (!offlineSyncEnabled) return;
    if (saveOfflineSession({ scopeId, userId, role, initialDefaultSort })) warmOfflineShell();
  }, [offlineSyncEnabled, scopeId, userId, role, initialDefaultSort]);
  return null;
}
