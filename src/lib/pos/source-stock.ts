type SourceStockLine = { productId: string; quantity: number; unitMultiplier?: number };

/** Base-unit quantity per product that the document being edited already holds. */
export function sourceStockByProduct(
  source: { mode: string; items?: readonly SourceStockLine[] } | null | undefined,
) {
  const held = new Map<string, number>();
  // A copy, a draft and a return hold nothing: only saving an edit gives stock back.
  if (source?.mode !== "edit") return held;
  for (const item of source.items ?? []) {
    held.set(item.productId, (held.get(item.productId) ?? 0) + item.quantity * (item.unitMultiplier || 1));
  }
  return held;
}

/**
 * Stock a cart line can use. Saving an edit cancels the source first, so an
 * invoice puts back what it took and a booking releases what it reserved.
 * Same rule as the iOS line editor.
 */
export function cartLineStock(input: { kind: string | undefined; stock: number; booked: number; held: number }) {
  return {
    stock: input.kind === "invoice" ? input.stock + input.held : input.stock,
    booked: input.kind === "booking" ? Math.max(0, input.booked - input.held) : input.booked,
  };
}
