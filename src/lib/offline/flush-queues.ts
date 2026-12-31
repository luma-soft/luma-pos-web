import { addPayment } from "@/lib/actions/orders";
import { collectCustomerReceivable } from "@/lib/actions/receivables";
import { flushQueuedOrders } from "./order-queue";
import { flushQueuedPayments } from "./payment-queue";

/** Sends the sales, then the payments taken offline; returns how many the server recorded. */
export async function flushOfflineQueues(scopeId: string, storeId: string): Promise<number> {
  const orders = await flushQueuedOrders(scopeId, storeId);
  const payments = await flushQueuedPayments(scopeId, { order: addPayment, customer: collectCustomerReceivable }).catch(() => 0);
  return orders + payments;
}
