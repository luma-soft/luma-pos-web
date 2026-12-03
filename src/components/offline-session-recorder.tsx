"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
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
import { loadOfflineListsSnapshot, type OfflineCustomerRow, type OfflineReceivableOverview } from "@/app/offline/snapshot-actions";
import { loadOfflineInsightsSnapshot } from "@/app/offline/insights-actions";
import { addPayment } from "@/lib/actions/orders";
import { collectCustomerReceivable } from "@/lib/actions/receivables";
import { flushQueuedPayments } from "@/lib/offline/payment-queue";

let listsRefreshInFlight = false;

const RECEIVABLE_FETCH_LIMIT = 150;
const RECEIVABLE_FETCH_CONCURRENCY = 4;

/**
 * Open invoices and bank accounts of customers with debt, for offline debt
 * collection: the same data the online form loads. Saved overviews are kept
 * while the customer's debt is unchanged; only new or changed ones are fetched.
 */
async function loadReceivables(customers: OfflineCustomerRow[], saved: Record<string, OfflineReceivableOverview>) {
  const result: Record<string, OfflineReceivableOverview> = {};
  const stale: OfflineCustomerRow[] = [];
  for (const customer of customers) {
    if (Number(customer.currentDebt) <= 0) continue;
    const previous = saved[customer.id];
    if (previous?.debt === customer.currentDebt) result[customer.id] = previous;
    else stale.push(customer);
  }
  const batch = stale.slice(0, RECEIVABLE_FETCH_LIMIT);
  for (let start = 0; start < batch.length; start += RECEIVABLE_FETCH_CONCURRENCY) {
    await Promise.all(batch.slice(start, start + RECEIVABLE_FETCH_CONCURRENCY).map(async (customer) => {
      try {
        const response = await fetch(`/api/mobile/customers/${encodeURIComponent(customer.id)}/receivables`, { cache: "no-store" });
        const json = await response.json();
        if (!response.ok || !json.ok) return;
        const data = json.data as OfflineReceivableOverview;
        result[customer.id] = {
          debt: customer.currentDebt,
          currentDebt: Number(data.currentDebt),
          invoices: data.invoices.map((invoice) => ({ id: invoice.id, code: invoice.code, createdAt: String(invoice.createdAt), remaining: Number(invoice.remaining) })),
          bankAccounts: data.bankAccounts.map((account) => ({ id: account.id, bankCode: account.bankCode, accountNumber: account.accountNumber, accountName: account.accountName, isDefault: account.isDefault })),
        };
      } catch {
        // Skip this customer; the next refresh retries it.
      }
    }));
  }
  return result;
}

/** Refresh recent orders + customers for the offline shell when they are stale. */
async function refreshOfflineLists(session: OfflineSession, force = false) {
  if (listsRefreshInFlight || session.role === "technician") return;
  listsRefreshInFlight = true;
  try {
    const current = await readOfflineLists(session.scopeId);
    if (!force && current && Date.now() - new Date(current.savedAt).getTime() < OFFLINE_LISTS_REFRESH_MS) return;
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
    // Debt collection is for sales roles, like the online form.
    const sales = session.role === "owner" || session.role === "manager" || session.role === "cashier";
    const receivables = sales ? await loadReceivables(payload.customers, current?.receivables ?? {}) : undefined;
    await saveOfflineLists({ ...payload, orderLines, receivables, scopeId: session.scopeId, userId: session.userId });
  } catch {
    // Offline or server error: keep the previous snapshot and retry later.
  } finally {
    listsRefreshInFlight = false;
  }
}

let insightsRefreshInFlight = false;

/** Refresh Overview, Reports, other sales documents and suppliers when stale. */
async function refreshOfflineInsights(session: OfflineSession) {
  if (insightsRefreshInFlight) return;
  insightsRefreshInFlight = true;
  try {
    const current = await readOfflineInsights(session.scopeId);
    if (current && Date.now() - new Date(current.savedAt).getTime() < OFFLINE_LISTS_REFRESH_MS) return;
    // Keep saved return details whose status is unchanged; fetch only the rest.
    const saved = current?.returnDetails ?? {};
    const known = Object.fromEntries(Object.values(saved).map((detail) => [detail.id, detail.status]));
    const payload = await loadOfflineInsightsSnapshot(known);
    if (!payload) return;
    const returnDetails: NonNullable<typeof payload.returnDetails> = {};
    for (const row of payload.returns ?? []) {
      const detail = payload.returnDetails?.[row.id] ?? (saved[row.id]?.status === row.status ? saved[row.id] : undefined);
      if (detail) returnDetails[row.id] = detail;
    }
    await saveOfflineInsights({ ...payload, returnDetails, scopeId: session.scopeId, userId: session.userId });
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

  // Payments collected in the offline shell. Drained even with offline sync
  // switched off, so money taken earlier is never left on the device.
  const router = useRouter();
  useEffect(() => {
    const session = { scopeId, userId, role, initialDefaultSort };
    const flush = () => {
      void flushQueuedPayments(scopeId, { order: addPayment, customer: collectCustomerReceivable }).then((recorded) => {
        if (recorded === 0) return;
        router.refresh();
        // Saved balances still show the old debt; refresh them now.
        void refreshOfflineLists(session, true);
      }).catch(() => {});
    };
    flush();
    const timer = window.setInterval(flush, 30_000);
    window.addEventListener("online", flush);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", flush);
    };
  }, [router, scopeId, userId, role, initialDefaultSort]);
  return null;
}
