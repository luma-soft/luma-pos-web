"use client";

import dynamic from "next/dynamic";

// The interactive parts of OrderDetailPanel, each loaded on demand. The panel
// renders in the @orderModal slot, whose catch-all page is part of every (app)
// screen; Next loads a segment's client code even when it renders nothing, so
// importing these directly shipped them with every screen. The server still
// renders them into the HTML; they become interactive once their chunk loads.
export const OrderActions = dynamic(() => import("./order-actions").then((m) => m.OrderActions));
export const AwaitingTransfer = dynamic(() => import("./awaiting-transfer").then((m) => m.AwaitingTransfer));
export const PaymentForm = dynamic(() => import("./order-actions").then((m) => m.PaymentForm));
export const InvoicePaymentWatch = dynamic(() => import("./invoice-payment-watch").then((m) => m.InvoicePaymentWatch));
export const UnmergeOrderButton = dynamic(() => import("./order-actions").then((m) => m.UnmergeOrderButton));
export const SendOrderZaloButton = dynamic(() => import("./order-actions").then((m) => m.SendOrderZaloButton));
export const SharePrintDocButton = dynamic(() => import("./share-print-doc-button").then((m) => m.SharePrintDocButton));
export const BookingCreateOrderButton = dynamic(() => import("../../quotes/quote-actions").then((m) => m.BookingCreateOrderButton));
export const QuoteDeleteButton = dynamic(() => import("../../quotes/quote-actions").then((m) => m.QuoteDeleteButton));
export const PrintTemplateMenu = dynamic(() => import("@/components/print/print-template-menu").then((m) => m.PrintTemplateMenu));
export const QuickEditDate = dynamic(() => import("@/components/document-quick-edit").then((m) => m.QuickEditDate));
export const QuickEditDateButton = dynamic(() => import("@/components/document-quick-edit").then((m) => m.QuickEditDateButton));
export const QuickEditNoteButton = dynamic(() => import("@/components/document-quick-edit").then((m) => m.QuickEditNoteButton));
export const QuickEditNoteCard = dynamic(() => import("@/components/document-quick-edit").then((m) => m.QuickEditNoteCard));
