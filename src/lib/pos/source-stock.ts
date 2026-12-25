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
 *
 * `stock` is what the line may sell: `onHand` in the warehouse plus what the
 * source invoice has `returned`.
 */
export function cartLineStock(input: { kind: string | undefined; stock: number; booked: number; held: number }) {
  const returned = input.kind === "invoice" ? input.held : 0;
  return {
    stock: input.stock + returned,
    onHand: input.stock,
    returned,
    booked: input.kind === "booking" ? Math.max(0, input.booked - input.held) : input.booked,
  };
}
