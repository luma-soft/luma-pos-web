import { addPayment } from "@/lib/actions/orders";
import { collectCustomerReceivable } from "@/lib/actions/receivables";
import { flushQueuedOrders } from "./order-queue";
import { flushQueuedPayments } from "./payment-queue";

/** Sends the sales, then the payments taken offline (see onQueueRecorded). */
export async function flushOfflineQueues(scopeId: string, storeId: string): Promise<void> {
  await flushQueuedOrders(scopeId, storeId);
  await flushQueuedPayments(scopeId, { order: addPayment, customer: collectCustomerReceivable }).catch(() => 0);
}
