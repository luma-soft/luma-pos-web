import {
  searchProductCatalog,
  type ProductCatalogItem,
  type ProductCatalogWarehouse,
} from "@/lib/product-catalog";
import type { ProductListResult } from "@/lib/data/products";
import { sortVariantMembers, variantPriceRange } from "@/lib/products/variant-presentation";
import type { PriceComparison } from "@/lib/pricing/price-comparison";
import { productUnitCodes } from "@/lib/product-unit-projection";
import { compareProductsBySort, DEFAULT_PRODUCT_SORT, sortProductsBySort, type ProductSort } from "@/lib/product-sort-policy";
import { countSearchMatches, matchesSearchToken, normalizeSearch, searchableText, searchTokens, type SearchableText } from "@/lib/normalize";

export type ProductExplorerFilters = PriceComparison & {
  query?: string;
  categoryId?: string;
  brandId?: string;
  supplierId?: string;
  productKind?: ProductCatalogItem["productKind"];
  stock?: "instock" | "low" | "out";
  status?: "active" | "inactive" | "draft" | "archived" | "all";
  view?: "grouped" | "flat";
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
  cameraSkus?: ReadonlySet<string>;
  cameraMaterials?: boolean;
};

export type ProductExplorerResult = {
  rows: ProductListResult["rows"];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

type ProductRow = ProductListResult["rows"][number];
type CatalogGroup = {
  id: string;
  kind: "native" | "related";
  root: ProductCatalogItem;
  members: ProductCatalogItem[];
};

function productIsActive(product: ProductCatalogItem) {
  return product.isActive ?? product.lifecycleStatus === "active";
}

function stockQuantity(product: ProductCatalogItem) {
  return product.warehouseStock.reduce((sum, stock) => sum + Number(stock.quantity || 0), 0);
}

function effectiveSellingPrice(product: ProductCatalogItem, priceBookId?: string) {
  if (!priceBookId) return Number(product.retailPrice);
  const type = product.priceBookTypes?.[priceBookId];
  if (type === "cost") return Number(product.costPrice ?? 0);
  if (type === "purchase") {
    return product.lastPurchaseNetPrice == null ? null : Number(product.lastPurchaseNetPrice);
  }
  if (type === "retail") return Number(product.retailPrice);
  const override = product.prices[priceBookId];
  if (type === "list") return override == null ? null : Number(override);
  return override == null ? Number(product.retailPrice) : Number(override);
}

function matchesPrice(product: ProductCatalogItem, filters: ProductExplorerFilters) {
  if (!filters.priceCondition || !filters.priceAgainst) return true;
  const selling = effectiveSellingPrice(product, filters.priceBookId);
  const reference = filters.priceAgainst === "cost"
    ? (product.costPrice == null ? null : Number(product.costPrice))
    : (product.lastPurchaseNetPrice == null ? null : Number(product.lastPurchaseNetPrice));
  if (selling == null || reference == null || !Number.isFinite(selling) || !Number.isFinite(reference)) return false;
  switch (filters.priceCondition) {
    case "lt": return selling < reference;
    case "lte": return selling <= reference;
    case "eq": return selling === reference;
    case "gte": return selling >= reference;
    case "gt": return selling > reference;
  }
}

function matchesProduct(product: ProductCatalogItem, filters: ProductExplorerFilters) {
  const status = filters.status ?? "active";
  if (status === "active" && !productIsActive(product)) return false;
  if (status === "inactive" && productIsActive(product)) return false;
  if (status === "draft" && product.lifecycleStatus !== "draft") return false;
  if (status === "archived" && product.lifecycleStatus !== "archived") return false;
  if (filters.categoryId && product.categoryId !== filters.categoryId) return false;
  if (filters.brandId && product.brandId !== filters.brandId) return false;
  if (filters.supplierId && product.supplierId !== filters.supplierId && !product.supplierIDs?.includes(filters.supplierId)) return false;
  if (filters.productKind && product.productKind !== filters.productKind) return false;
  if (filters.cameraMaterials && !filters.cameraSkus?.has(product.sku) && (product.specs as Record<string, unknown> | null)?.__cameraQuoteMaterial !== true) return false;
  const quantity = stockQuantity(product);
  if (filters.stock === "instock" && quantity <= 0) return false;
  if (filters.stock === "out" && quantity > 0) return false;
  if (filters.stock === "low" && (quantity <= 0 || quantity > Number(product.minStock ?? 0))) return false;
  return matchesPrice(product, filters);
}

function groupKey(product: ProductCatalogItem): { id: string; kind: "native" | "related" } | null {
  if (product.isVariantParent) return { id: product.id, kind: "native" };
  if (product.variantGroupId) {
    return {
      id: product.variantGroupId,
      kind: product.variantGroupKind === "native" ? "native" : "related",
    };
  }
  if (product.parentProductId) return { id: product.parentProductId, kind: "native" };
  if (product.relatedProductId) return { id: product.relatedProductId, kind: "related" };
  return null;
}

function buildGroups(
  products: readonly ProductCatalogItem[],
  byId: ReadonlyMap<string, ProductCatalogItem>,
) {
  const groups = new Map<string, CatalogGroup>();
  for (const product of products) {
    const key = groupKey(product);
    if (!key) continue;
    const root = byId.get(key.id);
    if (!root) continue;
    const group = groups.get(key.id) ?? { id: key.id, kind: root.isVariantParent ? "native" : key.kind, root, members: [] };
    if (!product.isVariantParent && !group.members.some((member) => member.id === product.id)) group.members.push(product);
    groups.set(key.id, group);
  }
  for (const group of groups.values()) {
    if (group.kind === "related" && !group.members.some((member) => member.id === group.root.id)) {
      group.members.push(group.root);
    }
    group.members = sortVariantMembers(group.members);
  }
  return groups;
}

function makeProductRow(
  product: ProductCatalogItem,
  productsById: ReadonlyMap<string, ProductCatalogItem>,
  warehouses: ReadonlyMap<string, ProductCatalogWarehouse>,
): ProductRow {
  const warehouseStock = product.warehouseStock ?? [];
  const totalStock = stockQuantity(product);
  const minLevel = warehouseStock.reduce((value, stock) => Math.max(value, Number(stock.minLevel || 0)), 0);
  const comboItems = product.comboItems.map((item) => {
    const component = productsById.get(item.productId);
    return {
      productId: item.productId,
      name: component?.name ?? item.productId,
      sku: component?.sku ?? "",
      baseUnit: component?.baseUnit ?? "",
      quantity: item.quantity,
      productKind: component?.productKind === "service" ? "service" as const : "product" as const,
    };
  });
  const cost = product.costPrice ?? "0";
  const retail = product.retailPrice ?? "0";
  const row = {
    id: product.id,
    sku: product.sku,
    productKind: product.productKind,
    barcode: product.barcode,
    name: product.name,
    description: product.description ?? null,
    categoryId: product.categoryId,
    brandId: product.brandId,
    supplierId: product.supplierId ?? null,
    baseUnit: product.baseUnit,
    baseUnitDirectSale: product.baseUnitDirectSale,
    costPrice: cost,
    lastPurchasePrice: product.lastPurchasePrice ?? null,
    lastPurchaseNetPrice: product.lastPurchaseNetPrice ?? null,
    retailPrice: retail,
    wholesalePrice: product.wholesalePrice ?? null,
    contractorPrice: product.contractorPrice ?? null,
    agentPrice: product.agentPrice ?? null,
    vatRate: product.vatRate ?? null,
    priceByWeight: product.priceByWeight,
    trackBatches: product.trackBatches ?? false,
    shelfLifeDays: null,
    lifecycleStatus: product.lifecycleStatus ?? (productIsActive(product) ? "active" : "archived"),
    relatedProductId: product.relatedProductId ?? null,
    parentProductId: product.parentProductId,
    variantName: product.variantName,
    isVariantParent: product.isVariantParent,
    isActive: productIsActive(product),
    createdAt: new Date(product.createdAt ?? product.updatedAt),
    updatedAt: new Date(product.updatedAt),
    categoryName: product.categoryName,
    brandName: product.brandName,
    supplierName: product.supplierName ?? null,
    location: product.location ?? null,
    weight: product.weight ?? null,
    dimensions: product.dimensions ?? null,
    specs: product.specs,
    imageUrls: product.imageUrls ?? [],
    thumbnailImageUrl: product.imageUrls?.[0] ?? null,
    imageUpdatedAt: new Date(product.imageUpdatedAt),
    comboItems,
    childCount: 0,
    minCostPrice: cost,
    maxCostPrice: cost,
    minRetailPrice: retail,
    maxRetailPrice: retail,
    totalStock: String(totalStock),
    reservedStock: String(warehouseStock.reduce((sum, stock) => sum + Number(stock.reserved || 0), 0)),
    minLevel: String(minLevel),
    unitNames: product.units.map((unit) => unit.unitName).join(", ") || null,
    unitDefinitions: product.units,
    children: [] as ProductRow["children"],
    stockLocations: warehouseStock.map((stock) => ({
      warehouseId: stock.warehouseId,
      warehouseName: warehouses.get(stock.warehouseId)?.name ?? "",
      quantity: Number(stock.quantity),
      reserved: Number(stock.reserved),
      minLevel: Number(stock.minLevel),
    })),
    stockMovements: [] as ProductRow["stockMovements"],
    relatedProducts: [] as ProductRow["relatedProducts"],
    m2PerUnit: product.m2PerUnit ?? null,
    model: product.model ?? null,
    minStock: product.minStock ?? "0",
    isStockManaged: product.isStockManaged,
  };
  return row as unknown as ProductRow;
}

// ProductExplorer receives an immutable catalog array for each revision.
// Cache its variant-filtered search view by that identity so the trigram
// index can be reused across keystrokes, filters, sorting and pagination.
const inventorySearchViews = new WeakMap<readonly ProductCatalogItem[], readonly ProductCatalogItem[]>();
const inventoryProjections = new WeakMap<readonly ProductCatalogItem[], {
  byId: ReadonlyMap<string, ProductCatalogItem>;
  groups: ReadonlyMap<string, CatalogGroup>;
}>();
const warehouseViews = new WeakMap<readonly ProductCatalogWarehouse[], ReadonlyMap<string, ProductCatalogWarehouse>>();

function getInventoryProjection(products: readonly ProductCatalogItem[]) {
  const cached = inventoryProjections.get(products);
  if (cached) return cached;
  const byId = new Map(products.map((product) => [product.id, product]));
  const projection = { byId, groups: buildGroups(products, byId) };
  inventoryProjections.set(products, projection);
  return projection;
}

function getWarehouseView(warehouses: readonly ProductCatalogWarehouse[]) {
  const cached = warehouseViews.get(warehouses);
  if (cached) return cached;
  const view = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  warehouseViews.set(warehouses, view);
  return view;
}

/** Codes are mostly digits: a short word such as "20" would also hit SP000120. */
const MIN_CODE_WORD_LENGTH = 5;
type InventorySearchFields = { name: SearchableText; readable: SearchableText; codes: string };
const inventorySearchFields = new WeakMap<ProductCatalogItem, InventorySearchFields>();

function normalizeCode(value: string | null | undefined) {
  return normalizeSearch(value ?? "").replace(/[^a-z0-9]/g, "");
}

function getInventorySearchFields(product: ProductCatalogItem) {
  const cached = inventorySearchFields.get(product);
  if (cached) return cached;
  const publicSpecs = product.specs && typeof product.specs === "object" && !Array.isArray(product.specs)
    ? Object.fromEntries(Object.entries(product.specs).filter(([name]) => !name.startsWith("__")))
    : {};
  const fields = {
    name: searchableText([product.name]),
    readable: searchableText([
      product.name, product.variantName, product.model, product.brandName, product.categoryName, product.baseUnit,
      JSON.stringify(publicSpecs), ...product.units.map((unit) => unit.unitName),
    ]),
    codes: [product.sku, product.barcode, ...product.units.flatMap((unit) => [unit.sku, unit.barcode])]
      .map(normalizeCode).join("\n"),
  };
  inventorySearchFields.set(product, fields);
  return fields;
}

/**
 * Inventory's rule for matching one SKU, as on iOS: every word is looked up in
 * the readable text, family name included. Codes only count for a single term
 * or for a word long enough to be a code.
 */
function inventorySearchMatcher(query: string) {
  const words = searchTokens(query);
  const code = /\s/.test(query.trim()) ? "" : normalizeCode(query);
  return (product: ProductCatalogItem, group: CatalogGroup | undefined) => {
    if (words.length === 0) return false;
    const { readable, codes } = getInventorySearchFields(product);
    if (code && codes.includes(code)) return true;
    const groupName = group && getInventorySearchFields(group.root).name;
    return words.every((word) => matchesSearchToken(readable, word)
      || (groupName && matchesSearchToken(groupName, word))
      || (word.length >= MIN_CODE_WORD_LENGTH && codes.includes(word)));
  };
}

/** A search looks for one product, so its results are SKUs, never product families. */
export function productListView(
  view: ProductExplorerFilters["view"],
  query: string | undefined,
): "grouped" | "flat" {
  return query?.trim() ? "flat" : view ?? "grouped";
}

/** A list row that stands for one unit of its product. */
export type ProductUnitRow = ProductRow & { rowUnitName?: string };

/**
 * Search results show every unit on its own row, as POS does: a row is what
 * gets picked to sell or to buy, with its own code, price and stock.
 */
export function splitProductUnits(rows: readonly ProductRow[], query: string): ProductUnitRow[] {
  const tokens = searchTokens(query);
  const code = normalizeCode(query);
  return rows.flatMap((product) => {
    const units = new Map<string, ProductUnitRow>([[product.baseUnit, { ...product, rowUnitName: product.baseUnit }]]);
    for (const unit of product.unitDefinitions) {
      if (units.has(unit.unitName)) continue;
      units.set(unit.unitName, { ...product, rowUnitName: unit.unitName, ...productUnitCodes(product, unit) });
    }
    // The unit that was asked for comes first, by its code or by its name.
    const relevance = (row: ProductUnitRow) => normalizeCode(row.sku) === code
      ? tokens.length + 1
      : countSearchMatches(searchableText([row.rowUnitName]), tokens);
    return [...units.values()].sort((left, right) => relevance(right) - relevance(left));
  });
}

export function getInventorySearchableProducts(
  products: readonly ProductCatalogItem[],
): readonly ProductCatalogItem[] {
  const existing = inventorySearchViews.get(products);
  if (existing) return existing;
  const view = products.some((product) => product.isVariantParent)
    ? products.filter((product) => !product.isVariantParent)
    : products;
  inventorySearchViews.set(products, view);
  return view;
}

export function exploreProductCatalog(
  products: readonly ProductCatalogItem[],
  warehouseRows: readonly ProductCatalogWarehouse[],
  filters: ProductExplorerFilters = {},
): ProductExplorerResult {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.max(1, filters.pageSize ?? 20);
  const view = productListView(filters.view, filters.query);
  const { byId, groups } = getInventoryProjection(products);
  const warehouseById = getWarehouseView(warehouseRows);
  const q = filters.query?.trim() ?? "";
  const searchable = getInventorySearchableProducts(products);
  const groupOf = (product: ProductCatalogItem) => groups.get(groupKey(product)?.id ?? product.id);
  const matchesSearch = q ? inventorySearchMatcher(q) : null;
  const searchRows = matchesSearch
    ? searchable.filter((product) => matchesSearch(product, groupOf(product)))
    : searchable;
  const sort = filters.sort ?? DEFAULT_PRODUCT_SORT;
  // Inventory groups related SKUs into one row, while POS shows each sellable
  // SKU. Rank the group by its first matching member in the same flat order
  // POS uses instead of sorting on the group's root product fields. A search
  // ranks the canonical array to share the provider's catalog-revision index.
  const orderedProducts = q
    ? searchProductCatalog(products, q, { limit: products.length, sort })
    : sortProductsBySort(searchable, sort);
  const searchRank = new Map(orderedProducts.map((product, index) => [product.id, index]));
  const matched = new Set(searchRows.filter((product) => matchesProduct(product, filters)).map((product) => product.id));

  const candidates: Array<{ product: ProductCatalogItem; rank: number }> = [];
  if (view === "flat") {
    for (const product of searchable) {
      if (matched.has(product.id)) candidates.push({ product, rank: searchRank.get(product.id) ?? Number.MAX_SAFE_INTEGER });
    }
  } else {
    const groupedMemberIds = new Set<string>();
    for (const group of groups.values()) {
      const members = group.members.length ? group.members : [group.root];
      for (const member of members) groupedMemberIds.add(member.id);
      const matchingMembers = members.filter((member) => matched.has(member.id));
      if (matchingMembers.length === 0) continue;
      candidates.push({
        product: group.root,
        rank: Math.min(...matchingMembers.map((member) => searchRank.get(member.id) ?? Number.MAX_SAFE_INTEGER)),
      });
    }
    for (const product of searchable) {
      if (!groupedMemberIds.has(product.id) && matched.has(product.id)) {
        candidates.push({ product, rank: searchRank.get(product.id) ?? Number.MAX_SAFE_INTEGER });
      }
    }
  }

  candidates.sort((left, right) => (
    left.rank - right.rank
    || compareProductsBySort(left.product, right.product, sort)
  ));

  const total = candidates.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pageRows = candidates.slice((page - 1) * pageSize, page * pageSize).map(({ product }) => {
    const row = makeProductRow(product, byId, warehouseById);
    const group = groupOf(product);
    if (!group) return row;
    // Use the matching SKU set for group counts, rows, summaries and selection.
    const members = group.members
      .filter((member) => matched.has(member.id))
      .map((member) => makeProductRow(member, byId, warehouseById));
    const units = new Set(members.map((member) => member.baseUnit.trim().toLocaleLowerCase("vi")));
    const cost = variantPriceRange(members.map((member) => member.costPrice));
    const retail = variantPriceRange(members.map((member) => member.retailPrice));
    const totalStock = units.size <= 1 ? String(members.reduce((sum, member) => sum + Number(member.totalStock), 0)) : null;
    const projectedGroup = {
      id: group.id,
      name: group.root.name,
      kind: group.kind,
      attributes: [],
      members,
      excludedCombinationKeys: [],
      revision: 0,
      requiresReview: false,
      count: members.length,
      totalStock,
      minCostPrice: String(cost.min),
      maxCostPrice: String(cost.max),
      minRetailPrice: String(retail.min),
      maxRetailPrice: String(retail.max),
    };
    row.variantGroup = projectedGroup as ProductRow["variantGroup"];
    if (group.kind === "native") {
      row.children = members as unknown as ProductRow["children"];
      row.childCount = members.length;
      if (members.length) {
        row.minCostPrice = String(cost.min);
        row.maxCostPrice = String(cost.max);
        row.minRetailPrice = String(retail.min);
        row.maxRetailPrice = String(retail.max);
      }
    } else {
      row.relatedProducts = members as unknown as ProductRow["relatedProducts"];
    }
    return row;
  });
  return { rows: pageRows, total, page, pageSize, pageCount };
}

/** The selection set must match the status-filtered rows, including members of grouped variants. */
export function productMatchesSelectionStatus(
  product: Pick<ProductListResult["rows"][number], "isActive" | "lifecycleStatus">,
  status: ProductExplorerFilters["status"] = "all",
) {
  if (status === "active") return product.isActive;
  if (status === "inactive") return !product.isActive;
  if (status === "draft" || status === "archived") return product.lifecycleStatus === status;
  return true;
}

export function visibleProductSelections(
  rows: ProductListResult["rows"],
  grouped: boolean,
  status: ProductExplorerFilters["status"] = "all",
): Array<{ id: string; isActive: boolean }> {
  const seen = new Set<string>();
  return rows
    .flatMap((row) => grouped && row.variantGroup
      ? row.variantGroup.members
      : row.isVariantParent ? [] : [row])
    .filter((member) => {
      if (member.isVariantParent || !productMatchesSelectionStatus(member, status) || seen.has(member.id)) return false;
      seen.add(member.id);
      return true;
    })
    .map((member) => ({ id: member.id, isActive: member.isActive }));
}

export function visibleProductIds(rows: ProductListResult["rows"], grouped: boolean) {
  return visibleProductSelections(rows, grouped).map((product) => product.id);
}

export function productCatalogMatches(
  products: readonly ProductCatalogItem[],
  warehouseRows: readonly ProductCatalogWarehouse[],
  filters: ProductExplorerFilters,
) {
  return exploreProductCatalog(products, warehouseRows, { ...filters, page: 1, pageSize: 1 }).total;
}
