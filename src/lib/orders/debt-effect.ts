type DebtOrder = {
  total: string | number;
  amountPaid: string | number;
  returns?: ReadonlyArray<{ status: string | null; refundMethod: string | null; totalRefund: string | number }>;
};

/**
 * How much an order changed the customer's debt: what it charged, minus what
 * was paid on it, minus refunds of its returns deducted from debt. Not clamped
 * at zero — an overpaid order is credit, and the customer's debt counts it.
 */
export function orderDebtEffect(order: DebtOrder) {
  const debtDeducted = (order.returns ?? [])
    .filter((row) => row.status === "completed" && row.refundMethod === "debt_deduct")
    .reduce((sum, row) => sum + Number(row.totalRefund), 0);
  return Number(order.total) - Number(order.amountPaid) - debtDeducted;
}
