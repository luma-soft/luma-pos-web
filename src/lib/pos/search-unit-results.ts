import {
  compactSearchText, countSearchMatches, matchesSearchToken, normalizeSearch, searchableText, searchTokens,
  type SearchableText,
} from "@/lib/normalize";

export type PosSearchUnitLike = {
  unitName: string;
  directSale?: boolean;
  sku?: string | null;
  barcode?: string | null;
};

export type PosSearchProductLike = {
  name?: string;
  baseUnit: string;
  baseUnitDirectSale?: boolean;
  isVariantParent: boolean;
  sku?: string | null;
  barcode?: string | null;
  enName?: string | null;
  variantName?: string | null;
  model?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  specs?: unknown;
  units: readonly PosSearchUnitLike[];
};

export type PosSearchUnitResult<TProduct extends PosSearchProductLike> = {
  product: TProduct;
  unitName: string | null;
  alternateUnit: TProduct["units"][number] | null;
};

export type PosSearchRankFacts = {
  label: string;
  compactName: string;
  skuCodes: readonly string[];
  barcodeCodes: readonly string[];
  name: SearchableText;
  codes: SearchableText;
  metadata: SearchableText;
  everything: SearchableText;
  unitFactsByName: Map<string, { rowLabelKey: string; name: SearchableText }>;
};

export type PosSearchRankFactsCache<TProduct extends PosSearchProductLike> =
  WeakMap<TProduct, WeakMap<(product: TProduct) => string, Map<boolean, PosSearchRankFacts>>>;

function normalizeCode(value: string | null | undefined): string {
  return normalizeSearch(value ?? "").replace(/[^a-z0-9]/g, "");
}

/** Rank expanded product/unit rows the same way across product pickers. */
export function rankProductSearchUnitResults<TProduct extends PosSearchProductLike>(
  results: readonly PosSearchUnitResult<TProduct>[],
  query: string,
  productLabel: (product: TProduct) => string,
  {
    sellableOnly = false,
    factsCache,
  }: {
    sellableOnly?: boolean;
    factsCache?: PosSearchRankFactsCache<TProduct>;
  } = {},
): PosSearchUnitResult<TProduct>[] {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return [...results];

  const queryKey = compactSearchText(query);
  const queryCode = normalizeCode(query);
  const productFacts = new Map<TProduct, PosSearchRankFacts>();
  const ranked = results.map((result, index) => {
    let facts = productFacts.get(result.product);
    if (!facts) {
      facts = factsCache?.get(result.product)?.get(productLabel)?.get(sellableOnly);
      if (!facts) {
        const { product } = result;
        const label = productLabel(product);
        const name = product.name ?? label;
        const units = product.units.filter((unit) => !sellableOnly || unit.directSale === true);
        const includeBaseMetadata = !sellableOnly || (!product.isVariantParent && product.baseUnitDirectSale === true);
        const codes = [product.sku, product.barcode, ...units.flatMap((unit) => [unit.sku, unit.barcode])];
        facts = {
          label,
          compactName: compactSearchText(name),
          skuCodes: [product.sku, ...units.map((unit) => unit.sku)].map(normalizeCode).filter(Boolean),
          barcodeCodes: [...(includeBaseMetadata ? [product.barcode] : []), ...units.map((unit) => unit.barcode)]
            .map(normalizeCode).filter(Boolean),
          name: searchableText([name]),
          codes: searchableText(codes),
          metadata: searchableText([
            product.sku,
            ...(includeBaseMetadata ? [product.barcode, product.baseUnit] : []),
            ...units.flatMap((unit) => [unit.unitName, unit.sku, unit.barcode]),
          ]),
          everything: searchableText([
            name, label, product.baseUnit, ...codes, ...units.map((unit) => unit.unitName),
            product.enName, product.variantName, product.model, product.brandName, product.categoryName,
            JSON.stringify(product.specs ?? {}),
          ]),
          unitFactsByName: new Map(),
        };

        if (factsCache) {
          const labelCache = factsCache.get(result.product) ?? new WeakMap<(product: TProduct) => string, Map<boolean, PosSearchRankFacts>>();
          const modes = labelCache.get(productLabel) ?? new Map<boolean, PosSearchRankFacts>();
          modes.set(sellableOnly, facts);
          labelCache.set(productLabel, modes);
          factsCache.set(result.product, labelCache);
        }
      }
      productFacts.set(result.product, facts);
    }

    const { name, compactName, skuCodes, barcodeCodes } = facts;
    const unitName = result.unitName ?? "";
    let unitFacts = facts.unitFactsByName.get(unitName);
    if (!unitFacts) {
      unitFacts = { rowLabelKey: compactSearchText(`${facts.label} ${unitName}`), name: searchableText([unitName]) };
      facts.unitFactsByName.set(unitName, unitFacts);
    }
    const unit = unitFacts.name;

    return {
      result,
      index,
      exactSKU: Number(Boolean(queryCode) && skuCodes.includes(queryCode)),
      exactBarcode: Number(Boolean(queryCode) && barcodeCodes.includes(queryCode)),
      exactName: Number(compactName === queryKey),
      prefixCode: Number(Boolean(queryCode) && [...skuCodes, ...barcodeCodes].some((value) => value.startsWith(queryCode))),
      prefixName: Number(Boolean(queryKey) && compactName.startsWith(queryKey)),
      rowExact: Number(unitFacts.rowLabelKey === queryKey),
      visibleMatches: tokens.filter((token) => matchesSearchToken(name, token) || matchesSearchToken(unit, token)).length,
      productMatches: countSearchMatches(name, tokens),
      codeMatches: countSearchMatches(facts.codes, tokens),
      unitMatches: countSearchMatches(unit, tokens),
      metadataMatches: countSearchMatches(facts.metadata, tokens),
      otherMatches: countSearchMatches(facts.everything, tokens),
    };
  });

  ranked.sort((left, right) => {
    return right.exactSKU - left.exactSKU
      || right.exactBarcode - left.exactBarcode
      || right.exactName - left.exactName
      || right.rowExact - left.rowExact
      || right.prefixCode - left.prefixCode
      || right.prefixName - left.prefixName
      || right.visibleMatches - left.visibleMatches
      || right.productMatches - left.productMatches
      || right.codeMatches - left.codeMatches
      || right.unitMatches - left.unitMatches
      || right.metadataMatches - left.metadataMatches
      || right.otherMatches - left.otherMatches
      || left.index - right.index;
  });
  return ranked
    .filter(({ exactSKU, exactBarcode, exactName, rowExact, prefixCode, prefixName, visibleMatches, productMatches, codeMatches, unitMatches, metadataMatches, otherMatches }) => (
      !sellableOnly
      || exactSKU > 0
      || exactBarcode > 0
      || exactName > 0
      || rowExact > 0
      || prefixCode > 0
      || prefixName > 0
      || visibleMatches > 0
      || productMatches > 0
      || codeMatches > 0
      || unitMatches > 0
      || metadataMatches > 0
      || otherMatches > 0
    ))
    .map(({ result }) => result);
}

/** Every configured unit, used by operational pickers where non-sale units are valid. */
export function expandProductSearchUnitResults<TProduct extends PosSearchProductLike>(
  products: readonly TProduct[],
): PosSearchUnitResult<TProduct>[] {
  return expandUnitResults(products, () => true, () => true);
}

/**
 * Sellable products appear once per selling unit in POS search. Variant parents
 * remain a single row because the cashier must choose a child SKU first.
 */
export function expandPosSearchUnitResults<TProduct extends PosSearchProductLike>(
  products: readonly TProduct[],
): PosSearchUnitResult<TProduct>[] {
  return expandUnitResults(
    products,
    (product) => product.baseUnitDirectSale !== false,
    (unit) => unit.directSale !== false,
  );
}

function expandUnitResults<TProduct extends PosSearchProductLike>(
  products: readonly TProduct[],
  includeBase: (product: TProduct) => boolean,
  includeUnit: (unit: TProduct["units"][number]) => boolean,
): PosSearchUnitResult<TProduct>[] {
  return products.flatMap((product) => {
    if (product.isVariantParent) {
      return [{ product, unitName: null, alternateUnit: null }];
    }

    const seen = new Set<string>();
    const results: PosSearchUnitResult<TProduct>[] = [];
    const baseUnit = product.baseUnit.trim();
    // Services may have no unit; they are still sold by their (blank) base unit.
    if (includeBase(product)) {
      seen.add(baseUnit);
      results.push({ product, unitName: product.baseUnit, alternateUnit: null });
    }

    for (const unit of product.units) {
      const unitName = unit.unitName.trim();
      if (!unitName || !includeUnit(unit) || seen.has(unitName)) continue;
      seen.add(unitName);
      results.push({ product, unitName: unit.unitName, alternateUnit: unit });
    }
    return results;
  });
}
