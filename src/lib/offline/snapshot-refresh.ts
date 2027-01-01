/**
 * Keeps the data the offline shell shows (pos-boot-snapshot.ts) up to date
 * while the app is open and signed in.
 */
import { decodeRpc } from "@backend/lib/web-rpc/codec";
import type { OfflineCustomerRow, OfflineListsPayload, OfflineReceivableOverview } from "@/app/offline/lists-snapshot";
import type { OfflineInsightsPayload } from "@/app/offline/insights-snapshot";
import type { PosBootProps } from "@/app/(pos)/pos/pos-boot-props";
import {
  OFFLINE_INSIGHTS_REFRESH_MS,
  OFFLINE_LISTS_REFRESH_MS,
  offlineDataEpoch,
  readOfflineInsights,
  readOfflineLists,
  readPosBootSnapshot,
  saveOfflineInsights,
  saveOfflineLists,
  savePosBootSnapshot,
  type OfflineListsSnapshot,
  type OfflineSession,
} from "./pos-boot-snapshot";

const RECEIVABLE_FETCH_LIMIT = 150;
const RECEIVABLE_FETCH_CONCURRENCY = 4;
/** After a failed load, so an unreachable or busy server is not asked every minute. */
const RETRY_AFTER_MS = 3 * 60_000;
/** Opening the app brings anything older than this up to date at once. */
const OPEN_MAX_AGE_MS = 2 * 60_000;
const OPEN_INSIGHTS_MAX_AGE_MS = 10 * 60_000;
/** Debts are in the lists: after a change they wait at most this long. */
export const CHANGED_LISTS_MAX_AGE_MS = 15_000;

async function loadSnapshot<T>(part: "pos" | "lists" | "insights", known: Record<string, string>): Promise<T | null> {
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
  const previousAmounts = current?.orderAmounts ?? {};
  const known: Record<string, string> = {};
  for (const order of current?.orders ?? []) if (previousLines[order.id] && previousAmounts[order.id]) known[order.id] = order.total;
  const payload = await loadSnapshot<OfflineListsPayload>("lists", known);
  if (!payload) return;
  const orderLines: OfflineListsSnapshot["orderLines"] = {};
  const orderAmounts: NonNullable<OfflineListsSnapshot["orderAmounts"]> = {};
  const savedTotals = new Map(current?.orders.map((order) => [order.id, order.total]));
  for (const order of payload.orders) {
    const unchanged = savedTotals.get(order.id) === order.total;
    const lines = payload.orderLines[order.id] ?? (unchanged ? previousLines[order.id] : undefined);
    const amounts = payload.orderAmounts?.[order.id] ?? (unchanged ? previousAmounts[order.id] : undefined);
    if (lines) orderLines[order.id] = lines;
    if (amounts) orderAmounts[order.id] = amounts;
  }
  // Debt collection is for sales roles, like the online form.
  const sales = session.role === "owner" || session.role === "manager" || session.role === "cashier";
  const receivables = sales ? await loadReceivables(payload.customers, current?.receivables ?? {}) : undefined;
  await saveOfflineLists({ ...payload, orderLines, orderAmounts, receivables, scopeId: session.scopeId, userId: session.userId });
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

/** Why a refresh runs: the app came on screen, its timer, or something was just recorded. */
export type RefreshReason = "open" | "timer" | "recorded";

let changedAt = 0;
const changeListeners = new Set<() => void>();
/** Something was saved on the server: what selling and debts need is then brought up to date sooner. */
export function noteServerChange() {
  changedAt = Date.now();
  for (const listener of changeListeners) listener();
}

export function onServerChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => { changeListeners.delete(listener); };
}

/** Per part and scope; spares reading the saved copy every minute. */
const savedAt = new Map<string, number>();
const retryAt = new Map<string, number>();
const running = new Map<string, Promise<void>>();

function refreshPart(part: string, reason: RefreshReason, maxAge: number, load: () => Promise<{ savedAt: string } | null>, refresh: () => Promise<void>): Promise<void> {
  const key = `${offlineDataEpoch}:${part}`;
  const force = reason === "recorded";
  const active = running.get(key);
  // A forced refresh must show what was just recorded: run again afterwards.
  if (active) return force ? active.then(() => refreshPart(part, reason, maxAge, load, refresh)) : active;
  if (reason === "timer" && Date.now() < (retryAt.get(key) ?? 0)) return Promise.resolve();
  const fresh = () => Math.abs(Date.now() - (savedAt.get(key) ?? 0)) < maxAge;
  if (!force && fresh()) return Promise.resolve();
  const task = (async () => {
    try {
      if (!force && !savedAt.has(key)) {
        const current = await load();
        if (current) savedAt.set(key, new Date(current.savedAt).getTime());
        if (fresh()) return;
      }
      await refresh();
      savedAt.set(key, Date.now());
      retryAt.delete(key);
    } catch {
      // Offline or server error: keep the previous snapshot and retry later.
      retryAt.set(key, Date.now() + RETRY_AFTER_MS);
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, task);
  return task;
}

/** Sales and debts change through the day; an untouched copy can wait longer. */
function salesMaxAge(key: string, reason: RefreshReason, changedMaxAge = OPEN_MAX_AGE_MS) {
  if (changedAt > (savedAt.get(`${offlineDataEpoch}:${key}`) ?? 0)) return changedMaxAge;
  return reason === "open" ? OPEN_MAX_AGE_MS : OFFLINE_LISTS_REFRESH_MS;
}

/** What the POS opens with, so selling offline works without opening POS first. */
function refreshPos(session: OfflineSession, reason: RefreshReason): Promise<void> {
  const { scopeId, userId } = session;
  return refreshPart(`pos:${scopeId}`, reason, salesMaxAge(`pos:${scopeId}`, reason), () => readPosBootSnapshot(scopeId), async () => {
    const props = await loadSnapshot<PosBootProps>("pos", {});
    if (props) await savePosBootSnapshot({ scopeId, userId, props });
  });
}

export function refreshOfflineLists(session: OfflineSession, reason: RefreshReason): Promise<void> {
  // Technicians only see their service jobs.
  if (session.role === "technician") return Promise.resolve();
  const read = () => readOfflineLists(session.scopeId);
  return refreshPart(`lists:${session.scopeId}`, reason, salesMaxAge(`lists:${session.scopeId}`, reason, CHANGED_LISTS_MAX_AGE_MS), read, async () => refreshLists(session, await read()));
}

function refreshOfflineInsights(session: OfflineSession, reason: RefreshReason): Promise<void> {
  const read = () => readOfflineInsights(session.scopeId);
  return refreshPart(`insights:${session.scopeId}`, reason, reason === "open" ? OPEN_INSIGHTS_MAX_AGE_MS : OFFLINE_INSIGHTS_REFRESH_MS, read,
    async () => refreshInsights(session, (await read())?.returnDetails ?? {}));
}

/** Everything the offline screens need, what selling needs first. */
export async function refreshOfflineData(session: OfflineSession, reason: "open" | "timer"): Promise<void> {
  if (session.role !== "technician") await refreshPos(session, reason);
  await refreshOfflineLists(session, reason);
  await refreshOfflineInsights(session, reason);
}
