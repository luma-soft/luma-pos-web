import type { PosProduct } from "@/lib/data/pos";
import {
  getCatalogWarehouseStock,
  type ProductCatalogItem,
} from "@/lib/product-catalog";

/** Shared catalog contains inactive/draft/archived Inventory rows. */
export function isCatalogProductSellable(product: ProductCatalogItem): boolean {
  return product.isActive !== false
    && (product.lifecycleStatus == null || product.lifecycleStatus === "active");
}

export function catalogItemToPosProduct(
  product: ProductCatalogItem,
  catalog: readonly ProductCatalogItem[],
  warehouseId: string | null,
  costPriceBookIds: readonly string[] = [],
  childrenByParentId?: ReadonlyMap<string, readonly ProductCatalogItem[]>,
): PosProduct {
  const children = product.isVariantParent
    ? (childrenByParentId?.get(product.id) ?? catalog.filter((candidate) => candidate.parentProductId === product.id))
        .filter(isCatalogProductSellable)
    : [];
  const childPrices = children.map((child) => Number(child.retailPrice));
  const stock = product.isVariantParent
    ? children.reduce(
        (total, child) => total + (warehouseId ? getCatalogWarehouseStock(child, warehouseId) : 0),
        0,
      )
    : warehouseId
      ? getCatalogWarehouseStock(product, warehouseId)
      : 0;

  const mapChild = (child: ProductCatalogItem): PosProduct => ({
    ...catalogItemToPosProduct(child, [], warehouseId, costPriceBookIds),
    children: [],
  });

  return {
    id: product.id,
    sku: product.sku,
    barcode: product.barcode,
    name: product.name,
    productKind: product.productKind,
    imageUrls: product.imageUrls ?? [],
    imageUpdatedAt: new Date(product.imageUpdatedAt),
    specs: product.specs,
    parentProductId: product.parentProductId,
    variantName: product.variantName,
    isVariantParent: product.isVariantParent,
    baseUnit: product.baseUnit,
    baseUnitDirectSale: product.baseUnitDirectSale,
    // POS chỉ dùng giá vốn khi bảng giá nội bộ đã được server cho phép.
    costPrice: product.costPrice ?? "0",
    lastPurchasePrice: product.lastPurchasePrice ?? null,
    lastPurchaseNetPrice: product.lastPurchaseNetPrice ?? null,
    retailPrice: product.retailPrice,
    wholesalePrice: product.wholesalePrice,
    contractorPrice: product.contractorPrice,
    agentPrice: product.agentPrice,
    priceByWeight: product.priceByWeight,
    vatRate: product.vatRate,
    m2PerUnit: product.m2PerUnit,
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    lastSoldAt: product.lastSoldAt ? new Date(product.lastSoldAt) : null,
    updatedAt: new Date(product.updatedAt),
    totalStock: product.totalStock ?? "0",
    comboItems: product.comboItems,
    childCount: children.length,
    minRetailPrice: String(childPrices.length > 0 ? Math.min(...childPrices) : Number(product.retailPrice)),
    maxRetailPrice: String(childPrices.length > 0 ? Math.max(...childPrices) : Number(product.retailPrice)),
    stock: String(stock),
    // Bản sao catalog offline không chứa tổng phiếu đặt; khi offline coi như chưa có dữ liệu giữ chỗ.
    booked: "0",
    units: product.units.map((unit) => ({
      unitName: unit.unitName,
      multiplier: unit.multiplier,
      sku: unit.sku ?? null,
      barcode: unit.barcode,
      priceOverride: unit.priceOverride,
      directSale: unit.directSale,
    })),
    priceBookTypes: product.priceBookTypes,
    unlistedPriceBookIds: product.unlistedPriceBookIds,
    prices: {
      ...product.prices,
      ...Object.fromEntries(costPriceBookIds.map((bookId) => [bookId, product.costPrice ?? null])),
    },
    children: children.map(mapChild),
  };
}
