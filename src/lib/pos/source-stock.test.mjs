import { describe, expect, it } from "bun:test";
import { cartLineStock, sourceStockByProduct } from "./source-stock";

describe("stock while editing a document", () => {
  const items = [
    { productId: "sino", quantity: 2, unitMultiplier: 1 },
    { productId: "sino", quantity: 1, unitMultiplier: 10 },
    { productId: "led", quantity: 3 },
  ];
  it("sums what the edited document holds in base units", () => {
    expect([...sourceStockByProduct({ mode: "edit", items })]).toEqual([["sino", 12], ["led", 3]]);
  });
  it("holds nothing for a copy, a draft, a return or a new sale", () => {
    for (const mode of ["copy", "draft_edit", "return"]) expect(sourceStockByProduct({ mode, items }).size).toBe(0);
    expect(sourceStockByProduct(null).size).toBe(0);
  });
  it("gives an invoice back the stock it took", () => {
    expect(cartLineStock({ kind: "invoice", stock: 0, booked: 1, held: 2 })).toEqual({ stock: 2, onHand: 0, returned: 2, booked: 1 });
  });
  it("keeps warehouse stock and the returned part apart", () => {
    expect(cartLineStock({ kind: "invoice", stock: 8.4, booked: 0, held: 127.2 })).toMatchObject({ onHand: 8.4, returned: 127.2 });
    expect(cartLineStock({ kind: undefined, stock: 5, booked: 0, held: 0 })).toMatchObject({ stock: 5, onHand: 5, returned: 0 });
  });
  it("releases what a booking reserved", () => {
    expect(cartLineStock({ kind: "booking", stock: 5, booked: 4, held: 3 })).toEqual({ stock: 5, onHand: 5, returned: 0, booked: 1 });
    expect(cartLineStock({ kind: "booking", stock: 5, booked: 0, held: 3 }).booked).toBe(0);
  });
  it("leaves a quote alone: it never moved stock", () => {
    expect(cartLineStock({ kind: "quote", stock: 5, booked: 4, held: 3 })).toEqual({ stock: 5, onHand: 5, returned: 0, booked: 4 });
  });
});
