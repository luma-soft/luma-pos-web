/**
 * Keeps the data the offline shell shows (pos-boot-snapshot.ts) up to date
 * while the app is open and signed in.
 */
import { decodeRpc } from "@backend/lib/web-rpc/codec";
import type { OfflineCustomerRow, OfflineListsPayload, OfflineReceivableOverview } from "@/app/offline/lists-snapshot";
import type { OfflineInsightsPayload } from "@/app/offline/insights-snapshot";
import {
  OFFLINE_INSIGHTS_REFRESH_MS,
  OFFLINE_LISTS_REFRESH_MS,
  readOfflineInsights,
  readOfflineLists,
  saveOfflineInsights,
  saveOfflineLists,
  type OfflineListsSnapshot,
  type OfflineSession,
} from "./pos-boot-snapshot";

const RECEIVABLE_FETCH_LIMIT = 150;
const RECEIVABLE_FETCH_CONCURRENCY = 4;
/** After a failed load, so an unreachable or busy server is not asked every minute. */
const RETRY_AFTER_MS = 3 * 60_000;

async function loadSnapshot<T>(part: "lists" | "insights", known: Record<string, string>): Promise<T | null> {
  const response = await fetch("/offline/snapshot", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ part, known }),
  });
  // A redirect is the login page: the session ended.
  if (!response.ok || response.redirected) throw new Error(`OFFLINE_SNAPSHOT_${response.status}`);
  return decodeRpc<T | null>(await response.text());
}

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

/** Recent orders, their lines, customers and their open debts. */
async function refreshLists(session: OfflineSession, current: OfflineListsSnapshot | null) {
  // Reuse line items the device already has for unchanged orders.
  const previousLines = current?.orderLines ?? {};
  const known: Record<string, string> = {};
  for (const order of current?.orders ?? []) if (previousLines[order.id]) known[order.id] = order.total;
  const payload = await loadSnapshot<OfflineListsPayload>("lists", known);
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
}

/** Overview, Reports, other sales documents and suppliers. */
async function refreshInsights(session: OfflineSession, saved: NonNullable<OfflineInsightsPayload["returnDetails"]>) {
  // Keep saved return details whose status is unchanged; fetch only the rest.
  const known = Object.fromEntries(Object.values(saved).map((detail) => [detail.id, detail.status]));
  const payload = await loadSnapshot<OfflineInsightsPayload>("insights", known);
  if (!payload) return;
  const returnDetails: NonNullable<OfflineInsightsPayload["returnDetails"]> = {};
  for (const row of payload.returns ?? []) {
    const detail = payload.returnDetails?.[row.id] ?? (saved[row.id]?.status === row.status ? saved[row.id] : undefined);
    if (detail) returnDetails[row.id] = detail;
  }
  await saveOfflineInsights({ ...payload, returnDetails, scopeId: session.scopeId, userId: session.userId });
}

/** When each part is next due, by scope; spares reading the saved copy every minute. */
const dueAt = new Map<string, number>();
const running = new Map<string, Promise<void>>();

function refreshPart(key: string, maxAge: number, force: boolean, load: () => Promise<{ savedAt: string } | null>, refresh: () => Promise<void>): Promise<void> {
  if (!force && Date.now() < (dueAt.get(key) ?? 0)) return Promise.resolve();
  const active = running.get(key);
  // A forced refresh must show what was just recorded: run again afterwards.
  if (active) return force ? active.then(() => refreshPart(key, maxAge, true, load, refresh)) : active;
  const task = (async () => {
    try {
      const current = force ? null : await load();
      const age = current ? Date.now() - new Date(current.savedAt).getTime() : Infinity;
      if (age < maxAge) {
        dueAt.set(key, Date.now() + maxAge - Math.max(0, age));
        return;
      }
      await refresh();
      dueAt.set(key, Date.now() + maxAge);
    } catch {
      // Offline or server error: keep the previous snapshot and retry later.
      dueAt.set(key, Date.now() + RETRY_AFTER_MS);
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, task);
  return task;
}

export function refreshOfflineLists(session: OfflineSession, force = false): Promise<void> {
  // Technicians only see their service jobs.
  if (session.role === "technician") return Promise.resolve();
  const read = () => readOfflineLists(session.scopeId);
  return refreshPart(`lists:${session.scopeId}`, OFFLINE_LISTS_REFRESH_MS, force, read, async () => refreshLists(session, await read()));
}

export function refreshOfflineInsights(session: OfflineSession): Promise<void> {
  const read = () => readOfflineInsights(session.scopeId);
  return refreshPart(`insights:${session.scopeId}`, OFFLINE_INSIGHTS_REFRESH_MS, false, read,
    async () => refreshInsights(session, (await read())?.returnDetails ?? {}));
}
