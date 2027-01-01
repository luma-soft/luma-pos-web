/**
 * Customer debt as it will be once this device's queue is recorded. Saved
 * debts come from the server; money collected and goods sold on credit while
 * it was unreachable are added here, so every screen shows the same number.
 */
import type { OutboxOrder } from "./pos-store";
import { queuedAmountForCustomer, type QueuedPayment } from "./payment-queue";
import { queuedSaleDebt, type QueuedSalePayload } from "./queued-sale";

export type PendingDebt = {
  /** Receipts and invoice payments waiting to be sent. */
  collected: number;
  /** Unpaid part of the sales waiting to be sent. */
  sold: number;
};

export type PendingDebts = ReadonlyMap<string, PendingDebt>;

const NOTHING: PendingDebt = { collected: 0, sold: 0 };

/** By customer id. Entries the server refused do not count: they are not in the books. */
export function pendingDebts(sales: readonly OutboxOrder[], payments: QueuedPayment[]): PendingDebts {
  const debts = new Map<string, PendingDebt>();
  const add = (customerId: string, change: Partial<PendingDebt>) => {
    const current = debts.get(customerId) ?? NOTHING;
    debts.set(customerId, { collected: current.collected + (change.collected ?? 0), sold: current.sold + (change.sold ?? 0) });
  };
  for (const sale of sales) {
    const customerId = (sale.payload as QueuedSalePayload | null)?.customerId;
    if (customerId && !sale.failed) add(customerId, { sold: queuedSaleDebt(sale) });
  }
  for (const customerId of new Set(payments.map((entry) => entry.customerId))) {
    if (customerId) add(customerId, { collected: queuedAmountForCustomer(payments, customerId) });
  }
  return debts;
}

export function pendingDebtOf(debts: PendingDebts, customerId: string): PendingDebt {
  return debts.get(customerId) ?? NOTHING;
}

/** The same customers with their debt brought up to date; the same array when nothing is waiting. */
export function withPendingDebts<T extends { id: string; currentDebt: string }>(customers: T[], debts: PendingDebts): T[] {
  if (debts.size === 0) return customers;
  return customers.map((customer) => {
    const { collected, sold } = pendingDebtOf(debts, customer.id);
    return collected === sold ? customer : { ...customer, currentDebt: String(Number(customer.currentDebt) + sold - collected) };
  });
}

/** What the queue changes in the store's total receivables. */
export function pendingDebtTotal(debts: PendingDebts): number {
  return [...debts.values()].reduce((sum, { collected, sold }) => sum + sold - collected, 0);
}
