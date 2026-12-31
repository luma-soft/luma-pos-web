export type LineUnit = { unitName: string; unitMultiplier: number };

type LineAmounts = LineUnit & { quantity: number; unitCost: number; returnUnitCost: number };

type ReceiptReturnLine = { purchaseOrderItemId?: string; quantity: number; unitMultiplier: number };

/** Quantities are stored with 4 decimals. */
const QUANTITY_SCALE = 10_000;

const multiplierOf = (value: number) => (value > 0 ? value : 1);

/** Largest quantity in a unit that stays within `baseQuantity` once stored. */
export function quantityWithinBase(baseQuantity: number, multiplier: number): number {
  // The small offset absorbs float noise (8.4 / 1.2 = 7.000000000000001).
  return Math.max(0, Math.floor(baseQuantity / multiplierOf(multiplier) * QUANTITY_SCALE + 1e-4) / QUANTITY_SCALE);
}

/** Units a document line can use; a unit since removed from the product stays selectable on its own line. */
export function documentLineUnits(
  product: { baseUnit: string; units: ReadonlyArray<{ unitName: string; multiplier: string | number }> } | undefined,
  line: LineUnit,
): LineUnit[] {
  const units = new Map<string, number>();
  if (product) {
    units.set(product.baseUnit, 1);
    for (const unit of product.units) {
      const multiplier = Number(unit.multiplier);
      if (multiplier > 0 && !units.has(unit.unitName)) units.set(unit.unitName, multiplier);
    }
  }
  if (!units.has(line.unitName)) units.set(line.unitName, multiplierOf(line.unitMultiplier));
  return [...units].map(([unitName, unitMultiplier]) => ({ unitName, unitMultiplier }));
}

/**
 * Same goods and money in another unit. Rounding the converted quantity must
 * not push a line that fit its receipt over `maxBaseQuantity`.
 */
export function withLineUnit<T extends LineAmounts>(line: T, unit: LineUnit, maxBaseQuantity?: number): T {
  const from = multiplierOf(line.unitMultiplier);
  const to = multiplierOf(unit.unitMultiplier);
  const baseQuantity = line.quantity * from;
  const rounded = Math.round(baseQuantity / to * QUANTITY_SCALE) / QUANTITY_SCALE;
  const fitted = maxBaseQuantity != null && baseQuantity <= maxBaseQuantity + 1e-9
    ? Math.min(rounded, quantityWithinBase(maxBaseQuantity, to))
    : rounded;
  return {
    ...line,
    unitName: unit.unitName,
    unitMultiplier: to,
    quantity: fitted,
    unitCost: Math.round(line.unitCost / from * to),
    returnUnitCost: Math.round(line.returnUnitCost / from * to),
  };
}

/**
 * Replaces `line` with its version in another unit. Each unit of a product is
 * its own line, so a line that lands on the unit of an equal one is added to it.
 */
export function replaceOrFoldLine<T extends { quantity: number }>(
  lines: readonly T[],
  line: T,
  next: T,
  canFold: (sibling: T) => boolean,
): T[] {
  const sibling = lines.find((item) => item !== line && canFold(item));
  if (!sibling) return lines.map((item) => item === line ? next : item);
  const quantity = Math.round((sibling.quantity + next.quantity) * QUANTITY_SCALE) / QUANTITY_SCALE;
  return lines.flatMap((item) => item === line ? [] : [item === sibling ? { ...sibling, quantity } : item]);
}

/** What a line may still take of a receipt line, after the other lines returning from it. */
export function baseQuantityLeftForLine(
  receiptBaseQuantity: number,
  lines: readonly ReceiptReturnLine[],
  line: ReceiptReturnLine,
): number {
  const taken = lines.reduce((sum, item) => item !== line && item.purchaseOrderItemId === line.purchaseOrderItemId
    ? sum + item.quantity * multiplierOf(item.unitMultiplier) : sum, 0);
  return Math.max(0, receiptBaseQuantity - taken);
}

/** A base quantity shown in another unit. */
export function quantityInUnit(baseQuantity: number, multiplier: number): number {
  return Math.round(baseQuantity / multiplierOf(multiplier) * QUANTITY_SCALE) / QUANTITY_SCALE;
}

/**
 * Base quantity of a count typed in another unit. A count that reads the same
 * as the system stock is the system stock, so rounding (10 / 3 = 3.3333) never
 * creates a difference.
 */
export function countedBaseQuantity(quantity: number, multiplier: number, systemBaseQuantity: number): number {
  if (quantity === quantityInUnit(systemBaseQuantity, multiplier)) return systemBaseQuantity;
  return Math.round(quantity * multiplierOf(multiplier) * QUANTITY_SCALE) / QUANTITY_SCALE;
}
