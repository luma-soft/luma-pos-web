type SoldProduct = { id: string; lastSoldAt?: Date | string | null };

/** One result per product, latest sale first; products never sold are left out. */
export function recentlySoldResults<T extends { product: SoldProduct }>(results: readonly T[], limit: number): T[] {
  const seen = new Set<string>();
  return results
    .flatMap((result) => {
      const time = result.product.lastSoldAt ? new Date(result.product.lastSoldAt).getTime() : Number.NaN;
      if (!Number.isFinite(time) || seen.has(result.product.id)) return [];
      seen.add(result.product.id);
      return [{ result, time }];
    })
    .sort((a, b) => b.time - a.time)
    .slice(0, limit)
    .map(({ result }) => result);
}
