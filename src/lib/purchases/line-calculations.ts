export type PurchaseLineAmount = {
  quantity: number;
  unitCost: number;
  discInput: number;
  discMode: "vnd" | "pct";
};

/** Round to whole VND, nudging binary values like 3130550.4999… back to their decimal half. */
function roundVnd(value: number) {
  return Math.round(value + Math.max(1, Math.abs(value)) * Number.EPSILON * 4);
}

function grossLineAmount(line: PurchaseLineAmount) {
  return line.quantity * line.unitCost;
}

/**
 * Percentage discounts follow KiotViet: the discounted unit price is kept exact
 * and the line total (not the discount) is rounded to whole VND.
 * e.g. 305 × 13.330 at 23% → 305 × 10.264,1 = 3.130.550,5 → 3.130.551.
 */
export function purchaseLineTotal(line: PurchaseLineAmount) {
  const gross = grossLineAmount(line);
  if (line.discMode === "pct") {
    const percent = Math.min(100, Math.max(0, line.discInput));
    return Math.max(0, roundVnd((gross * (100 - percent)) / 100));
  }
  return Math.max(0, gross - line.discInput);
}

export function purchaseLineDiscount(line: PurchaseLineAmount) {
  return line.discMode === "pct"
    ? Math.max(0, grossLineAmount(line) - purchaseLineTotal(line))
    : line.discInput;
}

export function purchaseUnitCostFromTotal(line: PurchaseLineAmount, desiredTotal: number) {
  if (line.quantity <= 0) return 0;
  const safeTotal = Math.max(0, desiredTotal);
  const gross = line.discMode === "pct"
    ? line.discInput >= 100
      ? 0
      : safeTotal / (1 - Math.max(0, line.discInput) / 100)
    : safeTotal + Math.max(0, line.discInput);
  return Math.max(0, Math.round((gross / line.quantity) * 100) / 100);
}
