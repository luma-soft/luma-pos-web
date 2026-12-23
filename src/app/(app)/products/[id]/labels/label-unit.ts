/** What the label of one unit says: the code that finds this unit, and the price of one of it. */
export function labelUnit(
  product: { sku: string; barcode?: string | null; retailPrice: string },
  unit: { multiplier: string; sku?: string | null; barcode?: string | null; priceOverride: string | null },
) {
  return {
    sku: unit.sku || product.sku,
    // The product's own barcode sells its base unit, so it is only for a unit without any code.
    barcode: unit.barcode || unit.sku || product.barcode,
    retailPrice: unit.priceOverride
      ?? String(Math.round(Number(product.retailPrice) * (Number(unit.multiplier) || 1))),
  };
}
