"use client";

import dynamic from "next/dynamic";

/**
 * PurchaseDetailModal in its own chunk for the @purchaseModal slot. The slot's
 * catch-all page is part of every (app) screen, and Next loads a segment's
 * client code even when the page renders nothing: imported directly, the
 * modal (and the supplier/customer screens it pulls in) shipped with every
 * screen. Now it loads only when a purchase is opened.
 */
export const LazyPurchaseDetailModal = dynamic(
  () => import("./purchase-detail-modal").then((module) => module.PurchaseDetailModal),
);
