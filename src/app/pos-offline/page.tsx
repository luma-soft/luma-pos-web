import { PosOfflineShell } from "./pos-offline-shell";

/**
 * Public offline shell for the POS. Rendered without any store, user or order
 * data, so the service worker may cache it; the POS data comes from the
 * device's own snapshot (src/lib/offline/pos-boot-snapshot.ts).
 */
export default function PosOfflinePage() {
  return <PosOfflineShell />;
}
