import { Suspense } from "react";
import { OfflineShell } from "./offline-shell";

/**
 * Public offline shell (Sales + Inventory). Rendered without any store, user
 * or order data, so the service worker may cache it; the screens read only
 * this device's own scoped data (src/lib/offline/pos-boot-snapshot.ts and the
 * Product Catalog IndexedDB).
 */
export default function OfflinePage() {
  return (
    <Suspense>
      <OfflineShell />
    </Suspense>
  );
}
