import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/vi.json";

mock.module("next-intl/server", () => ({
  getLocale: async () => "vi",
  getTranslations: async () => createTranslator({ locale: "vi", messages }),
}));
mock.module("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {} }),
  usePathname: () => "/orders/order-1",
  useSearchParams: () => new URLSearchParams(),
}));
mock.module("@/lib/auth/store-context", () => ({
  requireStoreContext: async () => ({ storeId: "store-1" }),
}));
mock.module("@/lib/data/settings", () => ({
  getStoreSettings: async () => ({ prefs: { zalo: { enabled: false }, tax: { priceIncludesTax: false } } }),
}));
mock.module("@/lib/data/orders", () => ({ getOrderEditHistory: async () => [] }));
mock.module("@/lib/print/template", () => ({
  getPrintTemplate: async () => null,
  getPrintTemplatesForDoc: async () => [],
}));
mock.module("./order-actions", () => ({
  OrderActions: () => null,
  PaymentForm: () => null,
  SendOrderZaloButton: () => null,
}));
mock.module("./share-print-doc-button", () => ({ SharePrintDocButton: () => null }));
mock.module("../../quotes/quote-actions", () => ({
  BookingCreateOrderButton: () => null,
  QuoteDeleteButton: () => null,
}));

mock.module("./order-detail-lazy-parts", () => ({
  OrderActions: () => null,
  PaymentForm: () => null,
  SendOrderZaloButton: () => null,
  SharePrintDocButton: () => null,
  BookingCreateOrderButton: () => null,
  InvoicePaymentWatch: ({ orderId, status, amountPaid }) => createElement("i", { "data-watch": `${orderId}:${status}:${amountPaid}` }),
  QuoteDeleteButton: () => null,
  PrintTemplateMenu: () => null,
  QuickEditDate: () => null,
  QuickEditDateButton: () => null,
  QuickEditNoteButton: () => null,
  QuickEditNoteCard: () => null,
  UnmergeOrderButton: () => null,
}));

const { OrderDetailPanel } = await import("./order-detail-panel.tsx");

async function renderPanel({ compact = false, ...overrides } = {}) {
  const panel = await OrderDetailPanel({
    compact,
    order: {
      id: "order-1",
      code: "DH-260904-063137ZV",
      customerId: "customer-1",
      customerName: "Anh Nhật",
      status: "completed",
      paymentStatus: "paid",
      total: "0",
      amountPaid: "0",
      amountDue: 0,
      subtotal: "0",
      discount: "0",
      tax: "0",
      shippingFee: "0",
      createdAt: new Date("2026-09-04T00:00:00Z"),
      items: [],
      payments: [],
      returns: [],
      returnedByItem: {},
      mergedFromCodes: [],
      grossProfit: null,
      ...overrides,
    },
  });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, {
    locale: "vi", messages, timeZone: "Asia/Ho_Chi_Minh",
  }, panel));
}

describe("order detail customer navigation", () => {
  for (const compact of [false, true]) {
    const view = compact ? "dialog" : "full page";

    test(`${view}: heading and customer card open the customer's detail in a new tab`, async () => {
      const html = await renderPanel({ compact });
      const heading = html.match(/<h2\b[^>]*>[\s\S]*?<\/h2>/)?.[0];
      expect(heading).toContain('href="/partners?tab=customers&amp;detailCustomerId=customer-1"');
      const customerLinks = (html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? [])
        .filter((link) => link.includes('href="/partners?tab=customers&amp;detailCustomerId=customer-1"'));
      expect(customerLinks).toHaveLength(2);
      for (const link of customerLinks) {
        expect(link).toContain("Anh Nhật");
        expect(link).toContain('target="_blank"');
        expect(link).toContain('rel="noopener noreferrer"');
      }
    });

    test(`${view}: walk-in customers stay plain text without a broken customer link`, async () => {
      const html = await renderPanel({ compact, customerId: null, customerName: null });
      const heading = html.match(/<h2\b[^>]*>[\s\S]*?<\/h2>/)?.[0];
      expect(heading).toContain(messages.orders.walkIn);
      expect(heading).not.toContain("<a");
      expect(html).not.toContain("detailCustomerId=");
    });
  }

  test("edit action opens the POS editor in a new tab", async () => {
    const html = await renderPanel();
    const editLink = (html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? [])
      .find((link) => link.includes("sourceMode=edit"));

    expect(editLink).toBeDefined();
    expect(editLink).toContain('target="_blank"');
    expect(editLink).toContain('rel="noopener noreferrer"');
  });
});

describe("order detail amount due", () => {
  const label = messages.orders.detail.deductedCredit;
  const money = (amount) => new Intl.NumberFormat("vi-VN").format(amount);

  test("shows the credit that lowers the remaining amount", async () => {
    const html = await renderPanel({ paymentStatus: "partial", total: "6137132", amountPaid: "3497000", amountDue: 2440132 });
    expect(html).toContain(label);
    expect(html).toContain(money(200000));
    expect(html).toContain(money(2440132));
    expect(html).not.toContain(money(2640132));
  });

  test("hides the credit line when nothing was deducted", async () => {
    const html = await renderPanel({ paymentStatus: "partial", total: "6137132", amountPaid: "3497000", amountDue: 2640132 });
    expect(html).not.toContain(label);
    expect(html).toContain(money(2640132));
  });
});

describe("order detail returns", () => {
  const row = { id: "return-1", code: "TH-1", status: "completed", reason: null, refundMethod: "debt_deduct", totalRefund: "304000", createdAt: new Date("2026-11-02T00:00:00Z") };
  const phonePart = (html) => html.slice(html.indexOf('id="order-returns-mobile"'), html.indexOf("max-lg:hidden", html.indexOf('id="order-returns-mobile"')));

  test("a return without a reason shows how it was refunded and no message key", async () => {
    const html = await renderPanel({ returns: [row] });
    expect(html).not.toContain("returns.reasons");
    expect(html).toContain("Đã trả hàng (1)");
    expect(phonePart(html)).toContain(messages.returns.refundMethods.debt_deduct);
  });

  test("a cancelled return is marked on phones and does not count as returned", async () => {
    const html = await renderPanel({ returns: [{ ...row, status: "cancelled", reason: "other" }] });
    expect(html).not.toContain("Đã trả hàng (");
    expect(phonePart(html)).toContain(messages.returns.status.cancelled);
    expect(phonePart(html)).toContain(messages.returns.reasons.other);
  });
});

describe("order detail payment watch", () => {
  const due = { paymentStatus: "unpaid", total: "2000", amountPaid: "0", amountDue: 2000 };

  test("an invoice with money due follows payments made elsewhere", async () => {
    expect(await renderPanel(due)).toContain('data-watch="order-1:completed:0"');
  });

  test("paid, cancelled and quote documents are not polled", async () => {
    expect(await renderPanel({ ...due, amountPaid: "2000", amountDue: 0 })).not.toContain("data-watch");
    expect(await renderPanel({ ...due, status: "cancelled" })).not.toContain("data-watch");
    expect(await renderPanel({ ...due, status: "quote" })).not.toContain("data-watch");
  });
});
