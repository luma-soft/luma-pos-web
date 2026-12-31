import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LayoutDashboard } from "lucide-react";
import { getPosData } from "@/lib/data/pos";
import { getEnabledPaymentBankAccounts } from "@/lib/data/payment-bank-accounts";
import { CAMERA_QUOTE_UTILITY_SKUS } from "@/lib/data/camera-quote-constants";
import { getStoreSettings } from "@/lib/data/settings";
import { getOrder } from "@/lib/data/orders";
import { readOrderLinePricing } from "@/lib/orders/line-pricing-snapshot";
import { mergeEquivalentOrderItems } from "@/lib/orders/merge-order-items";
import { getIssuedEInvoiceOrderIds } from "@/lib/data/web-pages";
import { sourceInvoicePriceBookId } from "@/lib/pos/source-invoice-price-book";
import { getPrintTemplatesForDoc } from "@/lib/print/template";
import { Routes } from "@/lib/routes";
import { formatDate } from "@/lib/utils";
import { requireStoreContext } from "@/lib/auth/store-context";
import { productCatalogScopeId } from "@/lib/product-catalog";
import { getProductSortPreference } from "@/lib/product-sort-preference-server";
import { getSyncRelayConfig } from "@/lib/sync/config";
import { PosClient, type PosSourceInvoice } from "./pos-client";
import type { PosInitialContext } from "./pos-client";
import { ProductEditorModal } from "@/app/(app)/inventory/tabs/product-editor-modal";
import { EditBlockedNotice } from "@/components/edit-blocked-notice";

export const dynamic = "force-dynamic";

type PosSearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function csvUuids(value: string | string[] | undefined) {
  const raw = one(value);
  if (!raw) return [];
  return raw.split(",").map((item) => item.trim()).filter((item) => UUID_RE.test(item));
}

type BlockedSourceEdit = {
  id: string;
  code: string;
  replacementId: string | null;
  /** i18n key for the specific reason; defaults to the generic stale message. */
  reason?: string;
};

/**
 * Mirrors the save-time guard in createOrderForUser: an edit opened from a
 * stale page (the invoice was already edited, i.e. cancelled and replaced,
 * merged or returned meanwhile) must stop here, not after the user re-enters
 * every line and only then hits "notEditable" on save.
 */
function sourceEditable(mode: "edit" | "draft_edit", order: { status: string; documentType: string; replacedByOrderId: string | null }) {
  if (order.replacedByOrderId) return false;
  if (mode === "draft_edit") return order.status === "draft" && order.documentType === "sale";
  return order.status === "completed" || order.status === "quote" || order.status === "confirmed" || order.status === "draft";
}

async function sourceInvoiceFromParams(
  storeId: string,
  params: PosSearchParams,
): Promise<{ source: PosSourceInvoice | null; blocked: BlockedSourceEdit | null }> {
  const none = { source: null, blocked: null };
  const mode = one(params.sourceMode);
  if (mode === "merge") return mergeSourceFromParams(storeId, params);
  const kind = one(params.sourceKind);
  const orderId = one(params.sourceOrderId);
  if ((mode !== "edit" && mode !== "draft_edit" && mode !== "copy" && mode !== "return") || !orderId || !UUID_RE.test(orderId)) return none;
  const order = await getOrder(storeId, orderId);
  if (!order) return none;
  if ((mode === "edit" || mode === "draft_edit") && !sourceEditable(mode, order)) {
    return { source: null, blocked: { id: order.id, code: order.code, replacementId: order.replacedByOrderId } };
  }
  // Mirrors SOURCE_HAS_RETURNS in createOrderForUser: an invoice with a
  // completed return cannot be edited in place, so stop before the cart loads.
  if (mode === "edit" && order.returns.some((row) => row.status === "completed")) {
    return { source: null, blocked: { id: order.id, code: order.code, replacementId: null, reason: "orderEdit.errors.hasReturns" } };
  }
  // A return only offers what earlier returns left of each line.
  const returnable = new Map((mode === "return" ? order.refundBasis?.lines ?? [] : [])
    .map((line) => [line.orderItemId, Math.max(0, line.quantity - line.returnedQuantity)]));
  const sourceQuantity = (item: (typeof order.items)[number]) => returnable.get(item.id) ?? Number(item.quantity);
  const sourceKind = mode === "return"
    ? "return_invoice"
      : kind === "quote" || kind === "booking" || kind === "invoice"
        ? kind
      : order.status === "quote"
        ? "quote"
        : order.status === "confirmed"
          ? "booking"
          : "invoice";
  return { source: {
    mode,
    kind: sourceKind,
    id: order.id,
    code: order.code,
    saleTime: formatDate(order.createdAt),
    customerId: order.customerId ?? "",
    projectId: order.projectId ?? "",
    projectName: order.projectName ?? "",
    note: order.note ?? "",
    discount: Number(order.discount),
    shippingFee: Number(order.shippingFee),
    tax: Number(order.tax ?? 0),
    subtotal: Number(order.subtotal),
    amountPaid: Number(order.amountPaid),
    refundBasis: mode === "return" ? order.refundBasis : null,
    priceBookId: sourceInvoicePriceBookId(order.items),
    items: order.items.filter((item) => mode !== "return" || sourceQuantity(item) > 0).map((item) => {
      const pricing = readOrderLinePricing(item);
      return {
        productId: item.productId,
        unitName: item.unitName,
        unitMultiplier: Number(item.unitMultiplier),
        quantity: sourceQuantity(item),
        unitPrice: mode === "return" ? pricing.netUnitPrice : pricing.unitPrice,
        lineDiscount: mode === "return" ? 0 : pricing.lineDiscount,
        lineDiscountMode: mode === "return" ? "vnd" : pricing.lineDiscountMode,
        lineDiscountValue: mode === "return" ? 0 : pricing.lineDiscountValue,
        priceBookId: item.priceBookId,
        note: item.note ?? "",
      };
    }),
  }, blocked: null };
}

/**
 * Merge-on-save: load the selected completed invoices as one editable cart.
 * Nothing is written here; saving in POS sends source.mode "merge" and the
 * server merges (cancel sources, carry payments/debt/stock) in one go.
 */
async function mergeSourceFromParams(
  storeId: string,
  params: PosSearchParams,
): Promise<{ source: PosSourceInvoice | null; blocked: BlockedSourceEdit | null }> {
  const ids = [...new Set(csvUuids(params.mergeOrderIds))].slice(0, 20);
  if (ids.length < 2) return { source: null, blocked: null };
  const loaded = await Promise.all(ids.map((id) => getOrder(storeId, id).catch(() => null)));
  const orders = loaded.filter((order): order is NonNullable<typeof order> => order !== null);
  const first = orders[0];
  if (!first) return { source: null, blocked: null };
  const blocked = (reason?: string) => ({
    source: null,
    blocked: { id: first.id, code: orders.map((order) => order.code).join(", "), replacementId: null, reason },
  });
  if (orders.length !== ids.length) return blocked();
  const stale = orders.find((order) => order.replacedByOrderId);
  if (stale) return { source: null, blocked: { id: stale.id, code: stale.code, replacementId: stale.replacedByOrderId, reason: undefined } };
  if (orders.some((order) => order.status !== "completed")) return blocked("merge.errors.onlyCompleted");
  if (!first.customerId || orders.some((order) => order.customerId !== first.customerId)) return blocked("merge.errors.sameCustomer");
  if (orders.some((order) => order.returns.some((row) => row.status === "completed"))) return blocked("merge.errors.hasReturns");
  if ((await getIssuedEInvoiceOrderIds(storeId, ids)).length > 0) return blocked("merge.errors.hasEInvoice");

  const merged = mergeEquivalentOrderItems(orders.flatMap((order) => order.items));
  const sum = (pick: (order: (typeof orders)[number]) => unknown) =>
    orders.reduce((total, order) => total + Number(pick(order) ?? 0), 0);
  const projectIds = new Set(orders.map((order) => order.projectId ?? ""));
  const notes = [...new Set(orders.map((order) => order.note?.trim()).filter((note): note is string => Boolean(note)))];
  return { source: {
    mode: "edit",
    kind: "invoice",
    id: first.id,
    code: orders.map((order) => order.code).join(", "),
    mergeOrderIds: orders.map((order) => order.id),
    mergeOrderCodes: orders.map((order) => order.code),
    customerId: first.customerId,
    projectId: projectIds.size === 1 ? first.projectId ?? "" : "",
    projectName: projectIds.size === 1 ? first.projectName ?? "" : "",
    note: notes.join("; "),
    discount: sum((order) => order.discount),
    shippingFee: sum((order) => order.shippingFee),
    tax: sum((order) => order.tax),
    subtotal: sum((order) => order.subtotal),
    amountPaid: sum((order) => order.amountPaid),
    priceBookId: sourceInvoicePriceBookId(orders.flatMap((order) => order.items)),
    items: merged.map(({ item }) => {
      const pricing = readOrderLinePricing(item);
      return {
        productId: item.productId,
        unitName: item.unitName,
        unitMultiplier: Number(item.unitMultiplier),
        quantity: Number(item.quantity),
        unitPrice: pricing.unitPrice,
        lineDiscount: pricing.lineDiscount,
        lineDiscountMode: pricing.lineDiscountMode,
        lineDiscountValue: pricing.lineDiscountValue,
        priceBookId: item.priceBookId,
        note: item.note ?? "",
      };
    }),
  }, blocked: null };
}

function initialContextFromParams(params: PosSearchParams): PosInitialContext | null {
  const kind = one(params.draft);
  if (kind !== "quote" && kind !== "invoice" && kind !== "booking" && kind !== "return_quick") return null;
  const projectId = one(params.projectId);
  const customerId = one(params.customerId);
  // A link may say "no project" with an empty name.
  const projectName = one(params.projectName)?.trim() ?? (kind === "quote" ? "Báo giá" : "Hóa đơn");
  const rawItems = Array.isArray(params.item) ? params.item : params.item ? [params.item] : [];
  const items = rawItems.slice(0, 50).flatMap((raw) => {
    try {
      const item = JSON.parse(raw) as Record<string, unknown>;
      const itemProductId = typeof item.productId === "string" ? item.productId : "";
      const unitName = typeof item.unitName === "string" ? item.unitName.trim() : "";
      const quantity = Number(item.quantity);
      if (!UUID_RE.test(itemProductId) || !Number.isFinite(quantity) || quantity <= 0) return [];
      return [{ productId: itemProductId, unitName, quantity }];
    } catch {
      return [];
    }
  });
  return {
    kind,
    projectId: projectId && UUID_RE.test(projectId) ? projectId : "",
    projectName,
    customerId: customerId && UUID_RE.test(customerId) ? customerId : "",
    items,
  };
}

export default async function POSPage({ searchParams }: { searchParams: Promise<PosSearchParams> }) {
  const params = await searchParams;
  const context = await requireStoreContext();
  const { source: sourceInvoice, blocked: blockedEdit } = await sourceInvoiceFromParams(context.storeId, params);
  if (blockedEdit) {
    const t = await getTranslations();
    return (
      <EditBlockedNotice
        code={blockedEdit.code}
        documentHref={Routes.order(blockedEdit.id)}
        replacementHref={blockedEdit.replacementId ? Routes.order(blockedEdit.replacementId) : null}
        message={blockedEdit.reason ? t(blockedEdit.reason as never) : undefined}
      />
    );
  }
  const baseInitialContext = initialContextFromParams(params);
  const bulkProductIds = csvUuids(params.productIds);
  const aiProductIds = csvUuids(params.aiProducts);
  const createdProductId = one(params.createdProductId);
  const validCreatedProductId = createdProductId && UUID_RE.test(createdProductId) ? createdProductId : null;
  const productModalParams = {
    productModal: one(params.productModal),
    productKind: one(params.productKind),
    returnTo: one(params.returnTo),
  };
  const includeProductIds = [
    ...(sourceInvoice?.items?.map((item) => item.productId) ?? []),
    ...(baseInitialContext?.items?.map((item) => item.productId) ?? []),
    ...bulkProductIds,
    ...aiProductIds,
    ...(validCreatedProductId ? [validCreatedProductId] : []),
  ];
  const defaultSort = await getProductSortPreference(context.storeId, context.role);
  const syncRelayEnabled = getSyncRelayConfig().enabled;
  const [data, bankAccounts, settings, t, orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates] = await Promise.all([
    getPosData(context.storeId, {
      includeProductIds,
      // Lines already sold on the invoice(s) being edited/merged stay loadable
      // even if the product was discontinued since (mirrors the checkout rule).
      retainedProductIds: sourceInvoice && sourceInvoice.mode !== "copy" && sourceInvoice.mode !== "return"
        ? sourceInvoice.items?.map((item) => item.productId) ?? []
        : [],
      includeProductSkus: CAMERA_QUOTE_UTILITY_SKUS,
      includeProductCategories: ["Camera giám sát"],
      retainedPriceBookIds: sourceInvoice && sourceInvoice.mode !== "copy"
        ? [sourceInvoice.priceBookId, ...(sourceInvoice.items ?? []).map((item) => item.priceBookId)].filter((id): id is string => !!id)
        : [],
      role: context.role,
      userId: context.userId,
      sort: defaultSort,
    }),
    getEnabledPaymentBankAccounts(context.storeId),
    getStoreSettings(context.storeId),
    getTranslations(),
    getPrintTemplatesForDoc(context.storeId, "order"),
    getPrintTemplatesForDoc(context.storeId, "quote"),
    getPrintTemplatesForDoc(context.storeId, "booking"),
    getPrintTemplatesForDoc(context.storeId, "return"),
  ]);
  // Lines whose product POS cannot load (e.g. deleted) would silently drop
  // out of the cart and lower the total: tell the cashier instead.
  const loadedProductIds = new Set(data.products.map((product) => product.id));
  const missingSourceLines = sourceInvoice?.items?.filter((item) => !loadedProductIds.has(item.productId)).length ?? 0;
  const sourceInvoiceForPos = sourceInvoice && missingSourceLines > 0
    ? { ...sourceInvoice, missingLineCount: missingSourceLines }
    : sourceInvoice;
  const bulkItems = bulkProductIds.flatMap((productId) => {
    const product = data.products.find((candidate) => candidate.id === productId);
    return product?.baseUnit
      ? [{ productId, unitName: product.baseUnit, quantity: 1 }]
      : [];
  });
  const initialContext = baseInitialContext && bulkItems.length > 0
    ? {
        ...baseInitialContext,
        items: [
          ...(baseInitialContext.items ?? []),
          ...bulkItems.filter((item) => !(baseInitialContext.items ?? []).some((existing) => existing.productId === item.productId)),
        ],
      }
    : baseInitialContext;
  return (
    <>
    {/* Phones: no title bar, like the native Sales tab; content starts below the status bar. */}
    <div className="h-full flex flex-col max-lg:pt-[env(safe-area-inset-top)]">
      {/* top bar gọn — thay cho sidebar admin (giống KiotViet) */}
      <header className="hidden shrink-0 h-[58px] px-4 sm:px-6 lg:flex items-center justify-between bg-surface border-b border-border">
        <Link
          href={Routes.Home}
          className="flex items-center gap-2.5 min-w-0 rounded-lg pr-2 transition hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label={t("common.appName")}
        >
          <div className="w-7 h-7 rounded-lg grid place-items-center text-white font-extrabold text-sm bg-gradient-to-br from-primary-600 to-primary-400">H</div>
          <span className="font-bold text-sm truncate">{t("common.appName")}</span>
          <span className="text-xs text-slate-400 hidden sm:inline">· {t("nav.pos")}</span>
        </Link>
        <Link
          href={Routes.Dashboard}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary-600 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <LayoutDashboard className="w-4 h-4" />
          <span className="hidden sm:inline">{t("nav.dashboard")}</span>
        </Link>
      </header>
      <div className="flex-1 min-h-0">
        <PosClient
          storageScope={productCatalogScopeId(context.storeId, context.userId, context.role)}
          storeId={context.storeId}
          syncRelayEnabled={syncRelayEnabled}
          canRecoverLegacyOutbox={context.role === "owner" || context.role === "manager"}
          data={data}
          transferAccounts={bankAccounts.map((account) => ({
            id: account.id,
            bankCode: account.bankCode,
            gateway: account.gateway,
            accountNumber: account.accountNumber,
            accountName: account.accountName,
            isDefault: account.isDefault,
            autoConfirm: account.provider === "sepay" && account.webhookEnabled && settings.prefs.payments.sepayNotificationsEnabled,
          }))}
          orderPrintTemplates={orderPrintTemplates}
          quotePrintTemplates={quotePrintTemplates}
          bookingPrintTemplates={bookingPrintTemplates}
          returnPrintTemplates={returnPrintTemplates}
          initialSourceInvoice={sourceInvoiceForPos}
          initialContext={initialContext}
          createdProductId={validCreatedProductId}
          posPrefs={settings.prefs.pos}
          taxPrefs={settings.prefs.tax}
          cameraQuoteSettings={settings.prefs.cameraQuote}
          offlineBoot={{ userId: context.userId }}
        />
      </div>
    </div>
    {productModalParams.productModal === "create" && (
      <ProductEditorModal
        searchParams={productModalParams}
        closeNavigation="replace"
        cancelNavigation="replace"
      />
    )}
    </>
  );
}
