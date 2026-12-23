export type ProductListUnit = {
  unitName: string;
  multiplier: string;
  priceOverride: string | null;
};

export type ProductUnitProjectionInput = {
  baseUnit: string;
  costPrice: number | string;
  retailPrice: number | string;
  totalStock: number | string;
  reservedStock: number | string;
  minLevel: number | string;
  unitDefinitions: readonly ProductListUnit[];
  selectedUnitName?: string;
};

export type ProductUnitProjection = {
  unitName: string;
  multiplier: number;
  costPrice: number;
  retailPrice: number;
  totalStock: number;
  reservedStock: number;
  minLevel: number;
  hasAlternateUnits: boolean;
};

function finiteNumber(value: number | string | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function projectProductUnit(
  input: ProductUnitProjectionInput,
): ProductUnitProjection {
  const selected = input.unitDefinitions.find(
    (unit) => unit.unitName === input.selectedUnitName,
  );
  const rawMultiplier = selected ? finiteNumber(selected.multiplier) : 1;
  const multiplier = rawMultiplier > 0 ? rawMultiplier : 1;
  const override = selected?.priceOverride;
  const hasValidOverride =
    override !== null
    && override !== undefined
    && Number.isFinite(Number(override));

  return {
    unitName: selected?.unitName ?? input.baseUnit,
    multiplier,
    costPrice: finiteNumber(input.costPrice) * multiplier,
    retailPrice: hasValidOverride
      ? Number(override)
      : finiteNumber(input.retailPrice) * multiplier,
    totalStock: finiteNumber(input.totalStock) / multiplier,
    reservedStock: finiteNumber(input.reservedStock) / multiplier,
    minLevel: finiteNumber(input.minLevel) / multiplier,
    hasAlternateUnits: input.unitDefinitions.length > 0,
  };
}

/**
 * The codes of a product in one of its units; without a unit, its own.
 * A unit without a code of its own is sold under the product's code.
 */
export function productUnitCodes(
  product: { sku: string; barcode?: string | null },
  unit: { sku?: string | null; barcode?: string | null } | undefined,
): { sku: string; barcode: string | null } {
  return unit
    ? { sku: unit.sku || product.sku, barcode: unit.barcode ?? null }
    : { sku: product.sku, barcode: product.barcode ?? null };
}

/**
 * The code of a document line, which only keeps the name of its unit. The base
 * unit goes by the product's code, and so does a unit the product no longer has.
 */
export function documentLineSku(
  product: { sku: string; baseUnit: string; units: readonly { unitName: string; sku?: string | null }[] },
  unitName: string,
) {
  const key = unitName.toLowerCase();
  const unit = key === product.baseUnit.toLowerCase()
    ? undefined
    : product.units.find((candidate) => candidate.unitName.toLowerCase() === key);
  return productUnitCodes(product, unit).sku;
}

/** A stock movement, kept per base unit, counted and priced by a unit of `multiplier` base units. */
export function projectStockMovement<T extends {
  quantity: string;
  stockAfter: string;
  unitCost: string | null;
  transactionPrice: string | null;
}>(movement: T, multiplier: number): T {
  if (multiplier === 1) return movement;
  const price = (value: string | null) => value == null ? null : String(finiteNumber(value) * multiplier);
  return {
    ...movement,
    quantity: String(finiteNumber(movement.quantity) / multiplier),
    stockAfter: String(finiteNumber(movement.stockAfter) / multiplier),
    unitCost: price(movement.unitCost),
    transactionPrice: price(movement.transactionPrice),
  };
}

/**
 * Stock seldom divides evenly into a larger unit: 94.8 m2 are 65.8333 boxes.
 * Lists show one decimal, as the app does; a small rest never reads as none.
 */
export function displayedUnitStock(
  { totalStock, multiplier }: Pick<ProductUnitProjection, "totalStock" | "multiplier">,
): number {
  if (multiplier === 1) return totalStock;
  return Math.round(totalStock * 10) / 10 || totalStock;
}
