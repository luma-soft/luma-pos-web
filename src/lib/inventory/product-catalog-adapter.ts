import type { PurchaseProductRow } from "@/lib/data/inventory";
import type { PurchaseReturnProductRow } from "@/lib/data/purchase-returns";
import {
  getCatalogWarehouseStock,
  type ProductCatalogItem,
} from "@/lib/product-catalog";

export function catalogItemToPurchaseProduct(
  product: ProductCatalogItem,
): PurchaseProductRow {
  return {
    id: product.id,
    name: product.name,
    variantName: product.variantName,
    specs: product.specs,
    sku: product.sku,
    baseUnit: product.baseUnit,
    costPrice: product.costPrice ?? "0",
    lastPurchasePrice: product.lastPurchasePrice ?? null,
    retailPrice: product.retailPrice,
    totalStock: String(product.warehouseStock.reduce(
      (total, stock) => total + Number(stock.quantity),
      0,
    )),
    units: product.units.map((unit) => ({
      unitName: unit.unitName,
      multiplier: unit.multiplier,
      sku: unit.sku ?? null,
      barcode: unit.barcode,
      priceOverride: unit.priceOverride ?? null,
    })),
  };
}

export function catalogItemToPurchaseReturnProduct(
  product: ProductCatalogItem,
  warehouseId: string,
): PurchaseReturnProductRow {
  return {
    id: product.id,
    name: product.name,
    variantName: product.variantName,
    specs: product.specs,
    sku: product.sku,
    baseUnit: product.baseUnit,
    costPrice: product.costPrice ?? "0",
    totalStock: String(getCatalogWarehouseStock(product, warehouseId)),
  };
}
