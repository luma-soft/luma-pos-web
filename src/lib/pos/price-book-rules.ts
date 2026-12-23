import {
  priceBookAllowsCustomer,
  priceBookStatus,
  type PriceBookRules,
} from "@backend/lib/pricing/price-book-rules";

type Book = PriceBookRules & { id: string; isDefault?: boolean };
type Product = { id: string; unlistedPriceBookIds?: string[] };
type SourceInvoice = { mode: string; items?: { productId: string; priceBookId?: string | null }[] } | null | undefined;

/**
 * Price book rules of one POS draft, as the server checks them when the order is
 * saved. Books and products already on the invoice being edited are exempt, and
 * returned goods follow no rule: they only restate a past sale.
 */
export function posPriceBookRules<T extends Book>(options: {
  books: readonly T[];
  source?: SourceInvoice;
  customerType?: string | null;
  isReturn?: boolean;
  now: number;
}) {
  const retained = options.source && ["edit", "draft_edit"].includes(options.source.mode) ? options.source.items ?? [] : [];
  const keptBooks = new Set(retained.map((item) => item.priceBookId));
  const keptProducts = new Set(retained.map((item) => `${item.priceBookId}:${item.productId}`));
  // POS drafts use "" for the default book.
  const find = (bookId: string) => bookId ? options.books.find((book) => book.id === bookId) : options.books.find((book) => book.isDefault);

  const isRetained = (book: Book) => !!options.isReturn || keptBooks.has(book.id);
  const allowsCustomer = (book: Book, customerType = options.customerType) =>
    isRetained(book) || priceBookAllowsCustomer(book, customerType);
  const isCurrent = (book: Book, now = options.now) => isRetained(book) || priceBookStatus(book, now) === "active";
  const isOutside = (book: Book, product: Product) =>
    !options.isReturn && !keptProducts.has(`${book.id}:${product.id}`) && !!product.unlistedPriceBookIds?.includes(book.id);

  return {
    find,
    allowsCustomer,
    isCurrent,
    /** Checked when money is about to be collected, not when the page last rendered. */
    isCurrentNow: (book: Book) => isCurrent(book, Date.now()),
    canUse: (book: Book) => isCurrent(book) && allowsCustomer(book),
    /** What adding a product to a draft in this book means for the cashier. */
    outsideRule(bookId: string, product: Product): "warn" | "block" | null {
      const book = find(bookId);
      if (!book || !isOutside(book, product)) return null;
      return book.missingItemPolicy === "block" ? "block" : book.missingItemPolicy === "warn" ? "warn" : null;
    },
  };
}
