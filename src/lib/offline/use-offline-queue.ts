"use client";

import { useEffect, useMemo, useState } from "react";
import { getQueuedPayments, onQueuedPaymentsChange, type QueuedPayment } from "./payment-queue";
import { getOutbox, onQueuedOrdersChange, type OutboxOrder } from "./pos-store";
import { pendingDebts } from "./pending-debt";

/** Sales and payments waiting on this device for `scopeId`, kept current while they change. */
export function useOfflineQueue(scopeId: string) {
  const [sales, setSales] = useState<OutboxOrder[]>([]);
  const [payments, setPayments] = useState<QueuedPayment[]>([]);
  useEffect(() => {
    let alive = true;
    const loadSales = () => { void getOutbox(scopeId).then((rows) => { if (alive) setSales(rows); }); };
    const loadPayments = () => { void getQueuedPayments(scopeId).then((rows) => { if (alive) setPayments(rows); }); };
    loadSales();
    loadPayments();
    const stops = [onQueuedOrdersChange(loadSales), onQueuedPaymentsChange(loadPayments)];
    return () => { alive = false; for (const stop of stops) stop(); };
  }, [scopeId]);
  const debts = useMemo(() => pendingDebts(sales, payments), [sales, payments]);
  return { sales, payments, debts };
}
