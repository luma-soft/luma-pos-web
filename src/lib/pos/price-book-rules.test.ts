import assert from "node:assert/strict";
import test from "node:test";
import { posPriceBookRules } from "./price-book-rules";

const now = Date.parse("2026-12-23T05:00:00Z");
const books = [
  { id: "common", isDefault: true },
  { id: "block", missingItemPolicy: "block" as const },
  { id: "warn", missingItemPolicy: "warn" as const },
  { id: "agents", customerTypes: ["agent"] },
  { id: "ended", validTo: "2026-12-22T00:00:00Z" },
];
const product = { id: "p", unlistedPriceBookIds: ["block", "warn"] };

test("a product outside the book is blocked or warned about", () => {
  const rules = posPriceBookRules({ books, now });
  assert.equal(rules.outsideRule("block", product), "block");
  assert.equal(rules.outsideRule("warn", product), "warn");
  assert.equal(rules.outsideRule("agents", { id: "p", unlistedPriceBookIds: ["agents"] }), null);
  assert.equal(rules.outsideRule("block", { id: "q", unlistedPriceBookIds: [] }), null);
  assert.equal(rules.outsideRule("", product), null);
});

test("ended books and other customer groups cannot use a book", () => {
  const usable = (customerType: string | null) => {
    const rules = posPriceBookRules({ books, now, customerType });
    return books.filter(rules.canUse).map((book) => book.id);
  };
  assert.deepEqual(usable(null), ["common", "block", "warn"]);
  assert.deepEqual(usable("agent"), ["common", "block", "warn", "agents"]);
});

test("books and products on the invoice being edited stay usable, but not on a copy", () => {
  const items = [{ productId: "p", priceBookId: "block" }, { productId: "p", priceBookId: "ended" }];
  const edit = posPriceBookRules({ books, now, source: { mode: "edit", items } });
  assert.equal(edit.outsideRule("block", product), null);
  assert.equal(edit.outsideRule("block", { ...product, id: "other" }), "block");
  assert.equal(edit.canUse(books[4]), true);
  assert.equal(posPriceBookRules({ books, now, source: { mode: "copy", items } }).canUse(books[4]), false);
});

test("returned goods follow no rule", () => {
  const rules = posPriceBookRules({ books, now, isReturn: true });
  assert.equal(rules.outsideRule("block", product), null);
  assert.equal(books.every(rules.canUse), true);
});

test("a book that ends while the order is open is caught at payment", () => {
  const rules = posPriceBookRules({ books: [{ id: "short", validTo: "2026-12-23T05:00:30Z" }], now });
  assert.equal(rules.isCurrent({ id: "short", validTo: "2026-12-23T05:00:30Z" }), true);
  assert.equal(rules.isCurrent({ id: "short", validTo: "2026-12-23T05:00:30Z" }, now + 60_000), false);
});
