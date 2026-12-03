/**
 * Camera scan matching, ported from the iOS app's POSScanMatcher: a scanned
 * value (plain code, JSON, URL or "sku:" style prefix) is matched against
 * search results by exact barcode, then exact SKU, then normalized codes and
 * names. Unit-level barcodes/SKUs select that unit.
 */

export type ScanFields = {
  id?: string | null;
  barcode?: string | null;
  sku?: string | null;
  name?: string | null;
  /** Results that cannot be added directly (variant group rows). */
  skip?: boolean;
};

const LOOKUP_KEYS = ["barcode", "sku", "code", "id", "productId"] as const;
const PREFIXES = ["barcode:", "sku:", "code:", "product:"] as const;

/** The raw value plus any code embedded in JSON, a URL or a "sku:" prefix. */
export function scanLookupValues(rawValue: string): string[] {
  const raw = rawValue.trim();
  if (!raw) return [];
  const values = [raw];
  const add = (value: unknown) => {
    if (value == null) return;
    const trimmed = String(value).trim();
    if (trimmed && !values.includes(trimmed)) values.push(trimmed);
  };
  if (raw.startsWith("{")) {
    try {
      const object = JSON.parse(raw) as Record<string, unknown>;
      for (const key of LOOKUP_KEYS) add(object[key]);
    } catch {
      // Not JSON: keep the raw value.
    }
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.includes("?")) {
    try {
      const url = new URL(raw, "https://scan.invalid");
      for (const key of LOOKUP_KEYS) add(url.searchParams.get(key));
      add(url.pathname.split("/").filter(Boolean).pop());
    } catch {
      // Not a URL.
    }
  }
  const lower = raw.toLowerCase();
  for (const prefix of PREFIXES) {
    if (lower.startsWith(prefix)) add(raw.slice(prefix.length));
  }
  return values;
}

export function normalizeScanText(value: string) {
  return value
    .trim()
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

export function normalizeScanCode(value: string) {
  return normalizeScanText(value).replace(/[^0-9a-z]/g, "");
}

const exact = (candidate: string | null | undefined, value: string) =>
  Boolean(candidate && candidate.trim() && candidate.trim() === value);

/** The first item matching the scanned value, or null. */
export function pickScannedItem<T>(
  rawValue: string,
  items: readonly T[],
  fields: (item: T) => ScanFields,
): T | null {
  const values = scanLookupValues(rawValue);
  if (values.length === 0) return null;
  const candidates = items
    .map((item) => ({ item, view: fields(item) }))
    .filter(({ view }) => !view.skip);

  for (const value of values) {
    const hit = candidates.find(({ view }) => exact(view.barcode, value));
    if (hit) return hit.item;
  }
  for (const value of values) {
    const hit = candidates.find(({ view }) => exact(view.sku, value));
    if (hit) return hit.item;
  }
  const texts = new Set(values.map(normalizeScanText).filter(Boolean));
  const codes = new Set(values.map(normalizeScanCode).filter(Boolean));
  for (const { item, view } of candidates) {
    for (const field of [view.barcode, view.sku, view.id, view.name]) {
      if (!field) continue;
      const text = normalizeScanText(field);
      const code = normalizeScanCode(field);
      if ((text && texts.has(text)) || (code && codes.has(code))) return item;
    }
  }
  return null;
}

type UnitResultLike = {
  product: {
    id: string;
    name?: string;
    sku?: string | null;
    barcode?: string | null;
    isVariantParent: boolean;
  };
  unitName: string | null;
  alternateUnit?: { sku?: string | null; barcode?: string | null } | null;
};

/** Scan fields for a unit search result: an alternate unit scans by its own codes. */
export function unitResultScanFields(result: UnitResultLike): ScanFields {
  const { product, alternateUnit } = result;
  return {
    id: product.id,
    name: product.name,
    barcode: alternateUnit ? alternateUnit.barcode : product.barcode,
    sku: alternateUnit ? alternateUnit.sku : product.sku,
    skip: product.isVariantParent,
  };
}
