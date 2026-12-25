"use client";

import { FitText } from "@/components/fit-text";
import { positiveQuantityOrDefault } from "@/lib/quantity";
import { resolvePosBasePrice, resolvePosUnitPrice } from "@/lib/pos/price-book-price";
import { posPriceBookRules } from "@/lib/pos/price-book-rules";
import { unpaidSourceInvoicePaymentDraft } from "@/lib/pos/source-invoice-payment";
import { prepareInvoicePriceBookSwitch, prepareLinePriceBookSwitch, resolveSelectedPosUnitPrice, selectedPosUnitPrice } from "@/lib/pos/price-book-switch";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";

import { DateInput } from "@/components/ui/date-input";
import { DocumentTimeField, documentTimeDate, documentTimePayload } from "@/components/document-time-field";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { TriangleAlert, Search, Plus, ListPlus, Trash2, Loader2, ShoppingCart, X, GripVertical, WifiOff, RefreshCw, Printer, CheckCircle2, FileText, ClipboardList, UserPlus, RotateCcw, MoreHorizontal, Pencil, ChevronDown, ShieldCheck, SlidersHorizontal, Star, UserRound, PackagePlus, Sparkles, Package, Minus, AlertTriangle, Clock3 } from "lucide-react";
import { formatCurrency, formatNumber, cn } from "@/lib/utils";
import { editSettlement } from "@/lib/pos/edit-settlement";
import { calculateRefund, pickReturnLines, type RefundBasis } from "@backend/lib/returns/refund-allocation";
import { OverpaySummary, type OverpayChoice } from "@/components/pos/overpay-summary";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { Combobox } from "@/components/combobox";
import { buttonVariants } from "@/components/ui/button-variants";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LumaActionMenu } from "@/components/ui/action-menu";
import { RowPreviewModal } from "@/components/data-table";
import { QuantityInput } from "@/components/ui/quantity-input";
import { PrintDoc, type PrintLine } from "@/components/print/print-doc";
import { AiQuickActionButton } from "@/components/ai-quick-actions/ai-quick-action-button";
import type { CustomerCreateResult } from "@/components/partners/customer-create-dialog";
import { CameraQuotePanel, type CameraQuotePackage } from "@/components/pos/camera-quote-panel";
import { PosQuickLineDialog, type QuickPosLineInput } from "@/components/pos/pos-quick-line-dialog";
import {
  CAMERA_QUOTE_CARD_SKUS,
  CAMERA_QUOTE_DETAIL_MATERIAL_SKUS,
  CAMERA_QUOTE_INSTALL_SKUS,
  CAMERA_QUOTE_MATERIAL_SKUS,
} from "@/lib/data/camera-quote-constants";
import {
  cameraQuoteInstallationProfile,
  cameraQuotePrice,
  cameraQuoteProfileProducts,
  resolveCameraQuoteDefaults,
  type CameraQuoteSettings,
} from "@/lib/camera-quote-settings";
import { FreeLinePriceControl } from "@/components/pos/free-line-price-control";
import {
  buildPosUnitOptions,
  PosCartScrollSurface,
  PosQuantitySlot,
  posUnitSuffix,
} from "@/components/pos/pos-mobile-layout";
import { ProductSearchPicker } from "@/components/product-search/product-search-picker";
import { PRODUCT_SEARCH_DEBOUNCE_MS } from "@/components/product-search/product-search-state";
import { LumaWebPicker } from "@/app/(app)/sales/tabs/filter-drawer-shared";
import { ProductSearchResultLayout, ProductSearchStockLabel, productSearchMetaClass, productSearchNameClass, productSearchPriceClass } from "@/components/product-search/product-search-layout";
import { ProductCreateMenu, type ProductKind } from "@/app/(app)/inventory/tabs/product-create-menu";
import { shouldShowPrintTax, type PaperSize, type PrintTemplate } from "@/lib/print/template-shared";
import type { StorePrefs } from "@/lib/schemas/settings";
import type { AiActionPreview } from "@/lib/ai/actions";
import { createOrder } from "@/lib/actions/orders";
import { createPosReturn } from "@/lib/actions/returns";
import { searchPosProducts } from "@/lib/actions/pos-search";
import { createPosCustomer } from "@/lib/actions/pos-customers";
import {
  enqueueOrder,
  getQuarantinedOutbox,
  getQuarantinedOutboxCount,
  getOutbox,
  getOrCreateSyncDeviceId,
  removeOutbox,
  markFailed,
  storeRelayEventId,
  storeRelaySubmission,
} from "@/lib/offline/pos-store";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import { savePosBootSnapshot, warmOfflineShell } from "@/lib/offline/pos-boot-snapshot";
import {
  fetchSyncRelayReceipts,
  stableSyncEventId,
  submitSyncRelayEvent,
  SyncRelayRequestError,
} from "@/lib/sync/relay-client";
import { buildPrintDocumentBaseName } from "@/lib/print/share-document";
import { Routes } from "@/lib/routes";
import type { PosData, PosProduct, PosUnit } from "@/lib/data/pos";
import { isProductStockManaged } from "@/lib/product-stock";
import { cartLineStock, sourceStockByProduct } from "@/lib/pos/source-stock";
import { rehydrateCartProducts } from "@/lib/pos/rehydrate-cart-products";
import {
  LEGACY_POS_ACTIVE_DRAFT_KEY,
  LEGACY_POS_DRAFTS_KEY,
  loadPosDraftSnapshot,
  parkPosDraftSnapshot,
  reconcilePosDraftTaxDefaults,
  savePosDraftSnapshot,
} from "@/lib/pos/draft-storage";
import {
  sharedPosRecordToDraft,
  webDraftToSharedPayload,
  type SharedPosDraftRecord,
} from "@/lib/pos/shared-drafts-wire";
import {
  canSwitchPosDraftKind,
  isSwitchablePosDraftKind,
  switchPosDraftKind,
  SWITCHABLE_POS_DRAFT_KINDS,
  type SwitchablePosDraftKind,
} from "@/lib/pos/draft-kind-switch";
import { nextRequest, type UnansweredRequest } from "@/lib/pos/unanswered-request";
import { buildPosOrderItemPayload } from "@/lib/pos/order-item-payload";
import { PosMobileCheckout } from "@/components/pos/pos-mobile-checkout";
import { PosPrintPreviewScreen } from "@/components/pos/pos-print-preview-screen";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { buildExpectedPosPricing, countPosPricingConflicts, requestPosOrder } from "@/lib/pos/checkout-pricing";
import { defaultPosSellableUnitName, isPosUnitSellable, resolvePosCartUnit } from "@/lib/pos/cart-unit";
import { movePosCartLine, upsertPosCartLine } from "@/lib/pos/cart-line-order";
import { useLineReorder } from "@/components/pos/use-line-reorder";
import { canAddCatalogProductsToPosDraft, canEditPriceBookForPosDraft } from "@/lib/pos/catalog-add-policy";
import {
  expandPosSearchUnitResults,
  rankProductSearchUnitResults,
  type PosSearchRankFacts,
  type PosSearchUnitResult,
} from "@/lib/pos/search-unit-results";
import { narrowsSearch, searchTokens } from "@/lib/normalize";
import {
  createLinePriceEditorState,
  posLineTotal,
  resolveLinePriceEditor,
  setLineDiscountInput,
  setLineDiscountMode,
  setLineFree,
  setLinePriceInput,
  type LineDiscountMode,
} from "@/lib/pos/line-price-editor";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { catalogItemToPosProduct, isCatalogProductSellable } from "@/lib/pos/product-catalog-adapter";
import {
  prepareProductCatalogSearchIndex,
  searchProductCatalog,
  type ProductCatalogItem,
  getCatalogWarehouseStock,
} from "@/lib/product-catalog";
import {
  PosAmountModeInput,
  PosStockQuantityTooltip,
  usePosStockLines,
  PosSummaryAdjustRow,
} from "@/components/pos/pos-summary-controls";
import { PosProductThumbnail } from "@/components/pos/pos-product-thumbnail";
import {
  resolveAiCartDraftItems,
  type PosAiUnresolvedItem,
} from "@/lib/pos/ai-cart-resolution";
import { buildPrintPaymentQr, formatPrintPaymentReference, resolvePrintPaymentQrAccount, type PrintPaymentQr } from "@/lib/print/payment-qr";
import { waitForPrintImages } from "@/lib/print/wait-for-images";
import { isSellPriceBelowPurchase, purchasePriceForSoldUnit } from "@/lib/pos/below-purchase-warning";
import { calculateTaxBreakdown } from "@/lib/tax/calculations";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { sortProductsBySort } from "@/lib/product-sort-policy";
import { sameOriginVietQrImageUrl } from "@/lib/payments/vietqr";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { unitResultScanFields } from "@/lib/scan-match";

// Opened on demand and only usable online (AI, creating a customer on the
// server), so they load as their own chunks after the screen is interactive
// instead of in its first load. They stay mounted, so the chunks still load
// (and are cached by the service worker) right after hydration.
const AiQuickActionModal = dynamic(() => import("@/components/ai-quick-actions/ai-quick-action-modal").then((module) => module.AiQuickActionModal));
const CustomerCreateDialog = dynamic(() => import("@/components/partners/customer-create-dialog").then((module) => module.CustomerCreateDialog));

type CartLine = {
  key: string;
  product: PosProduct;
  unitName: string;
  unitMultiplier: number;
  unitPrice: number;      // đơn giá niêm yết của đơn vị đang chọn
  quantity: number;
  returnSoldQuantity?: number;
  lineDiscount?: number;  // giảm giá tay (VND) trên mỗi đơn vị
  lineDiscountMode?: LineDiscountMode;
  lineDiscountValue?: number;
  manualPrice?: boolean;  // đã sửa đơn giá tay → bỏ qua KM tự động
  isQuickLine?: boolean;
  /** undefined = theo bảng giá của hóa đơn; "" = Giá Chung được chọn riêng. */
  priceBook?: PriceBook;
  /** Giá cần khôi phục khi thu ngân tắt trạng thái miễn phí. */
  freeRestore?: { unitPrice: number; lineDiscount: number; lineDiscountMode?: LineDiscountMode; lineDiscountValue?: number; priceBook?: PriceBook };
  note?: string;
};

type PosAiCartDraftPayload = {
  previewId?: string;
  intent?: string;
  items?: unknown[];
  payload?: Record<string, unknown>;
  createdAt?: number;
};

type PayMethod = "cash" | "bank_transfer" | "credit";
type PosDraftKind = "invoice" | "quote" | "booking" | "return_quick" | "return_invoice";
type PosPrintDocType = "order" | "quote" | "booking" | "return";
type PosPrintTemplateSelections = Record<PosPrintDocType, string>;
type SavedPosPrintSettings = {
  templates?: Partial<PosPrintTemplateSelections>;
};
type PosPrintJob = {
  template: PrintTemplate;
  title: string;
  code: string;
  date: string;
  partyName: string;
  partyPhone?: string | null;
  projectName?: string | null;
  items: PrintLine[];
  totals: { subtotal: number; discount: number; tax: number; taxRate?: number; shipping: number };
  grandTotal: number;
  paid: number;
  remaining: number;
  payMethod: PayMethod;
  isTemporarySlip: boolean;
  showPaymentTotals: boolean;
  paymentQr?: PrintPaymentQr | null;
  /** Print page of the saved document, for sharing from the phone preview. */
  shareHref?: string | null;
  /** Invoice note, printed under the totals. */
  note?: string | null;
};
type SepayCheckout = {
  paymentId: string;
  orderId: string | null;
  orderCode: string;
  reference: string;
  amount: number;
  qrImageUrl: string;
  status: string;
  /** False when SePay auto-confirmation is off; the cashier must confirm the transfer. Missing = legacy server (auto). */
  autoConfirm?: boolean;
  bankAccount: {
    bankCode: string;
    gateway: string | null;
    accountNumber: string;
    subAccount: string | null;
    accountName: string;
  };
};
type PosCustomer = PosData["customers"][number];
export type PosSourceInvoice = {
  id?: string;
  mode: "edit" | "draft_edit" | "copy" | "return";
  kind: PosDraftKind;
  code: string;
  saleTime?: string;
  customerId?: string;
  projectId?: string;
  projectName?: string;
  note?: string;
  discount?: number;
  shippingFee?: number;
  tax?: number;
  subtotal?: number;
  amountPaid?: number;
  /** What the invoice's lines refund when returned (mode "return"). */
  refundBasis?: RefundBasis | null;
  /** Merge-on-save (mode "edit"): every invoice folded into this cart. */
  mergeOrderIds?: string[];
  /** Set instead of items when the draft was started on another device. */
  stockByProduct?: Record<string, number>;
  mergeOrderCodes?: string[];
  /** Source lines whose product could not be loaded (left out of the cart). */
  missingLineCount?: number;
  priceBookId?: string | null;
  items?: Array<{
    productId: string;
    unitName: string;
    unitMultiplier?: number;
    quantity: number;
    unitPrice: number;
    lineDiscount?: number;
    lineDiscountMode?: LineDiscountMode;
    lineDiscountValue?: number;
    priceBookId?: string | null;
    note?: string;
  }>;
};

export type PosInitialContext = {
  kind: "invoice" | "quote" | "booking" | "return_quick";
  customerId?: string;
  projectId: string;
  projectName: string;
  cameraQuote?: boolean;
  cameraId?: string;
  items?: Array<{ productId: string; unitName: string; quantity: number }>;
};

/**
 * Một hóa đơn đang soạn (tab). Cho phép mở nhiều đơn cùng lúc — bán cho nhiều
 * khách song song mà không mất giỏ (giống KiotViet/Sapo). Lưu localStorage.
 */
/** Bảng giá áp cho hóa đơn = id bảng giá ("" = bảng giá mặc định/giá lẻ). */
export type PriceBook = string;

interface PosDraft {
  id: string;
  kind: PosDraftKind;
  displayName?: string;
  cameraQuote?: boolean;
  cameraInitialId?: string;
  cameraPackages?: CameraQuotePackage[];
  source?: PosSourceInvoice;
  cart: CartLine[];
  customerId: string;
  projectId: string;
  projectName: string;
  deliveryDate?: string;
  /** Local "YYYY-MM-DDTHH:mm" chosen by the cashier; empty = sell at current time. */
  saleTime?: string;
  priceBook: PriceBook;
  discountInput: number;
  discountMode: "vnd" | "pct";
  taxRate: number;
  shippingFee: number;
  payMethod: PayMethod;
  paidInput: number | null;
  /** New sale paid above the total: give change or keep it as customer credit. */
  overpay?: OverpayChoice;
  note?: string;
  returnOrderId?: string;
  returnOrderCode?: string;
  heldAt?: string;
  syncUpdatedAt?: string;
}

type POSOrderDraftRecord = SharedPosDraftRecord & {
  orderId: string;
  code: string;
  status: string;
};

const INV_KEY = LEGACY_POS_DRAFTS_KEY;
const ACT_KEY = LEGACY_POS_ACTIVE_DRAFT_KEY;
const PRINT_SETTINGS_KEY = "pos-print-settings";
const AI_POS_DRAFT_KEY = "luma-pos-ai-cart-draft";
const FIRST_INV_ID = "inv-1"; // id ổn định cho SSR (tránh hydration mismatch)
const SOURCE_INV_ID = "inv-source";

function orderSharedDraftRecords<T extends SharedPosDraftRecord>(records: readonly T[]): T[] {
  return [...records].sort((left, right) => {
    const leftNumber = Number(left.payload.number);
    const rightNumber = Number(right.payload.number);
    const hasLeftNumber = Number.isFinite(leftNumber);
    const hasRightNumber = Number.isFinite(rightNumber);
    if (hasLeftNumber && hasRightNumber && leftNumber !== rightNumber) return leftNumber - rightNumber;
    if (hasLeftNumber !== hasRightNumber) return hasLeftNumber ? -1 : 1;
    const timeOrder = Date.parse(left.updatedAt) - Date.parse(right.updatedAt);
    return Number.isFinite(timeOrder) && timeOrder !== 0 ? timeOrder : left.id.localeCompare(right.id);
  });
}

/** Đơn rỗng. id truyền vào để lần đầu dùng id cố định, các tab sau dùng Date.now. */
function makeDraft(id?: string, kind: PosDraftKind = "invoice", defaultTaxRate = 0): PosDraft {
  return {
    id: id ?? `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    kind,
    cart: [], customerId: "", projectId: "", projectName: "", priceBook: "",
    discountInput: 0, discountMode: "vnd", taxRate: defaultTaxRate,
    shippingFee: 0, payMethod: "cash", paidInput: null,
  };
}

function makeInvoice(id?: string, defaultTaxRate = 0): PosDraft {
  return makeDraft(id, "invoice", defaultTaxRate);
}

function makeDraftFromContext(context: PosInitialContext, products: PosProduct[], id = SOURCE_INV_ID, defaultTaxRate = 0): PosDraft {
  return {
    ...makeDraft(id, context.kind, defaultTaxRate),
    cameraQuote: context.cameraQuote,
    cameraInitialId: context.cameraId,
    customerId: context.customerId ?? "",
    projectId: context.projectId,
    projectName: context.projectName,
    cart: (context.items ?? []).flatMap((item) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      if (!product) return [];
      const alternateUnit = item.unitName === product.baseUnit
        ? null
        : product.units.find((unit) => unit.unitName === item.unitName) ?? null;
      return [{
        key: `${item.productId}-${item.unitName}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        product,
        unitName: item.unitName,
        unitMultiplier: alternateUnit ? Number(alternateUnit.multiplier) : 1,
        unitPrice: unitPriceFor(product, alternateUnit),
        quantity: item.quantity,
      }];
    }),
  };
}

function makeDraftFromSource(
  source: PosSourceInvoice,
  products: PosProduct[],
  id = FIRST_INV_ID,
  priceBooks?: PosData["priceBooks"],
): PosDraft {
  const afterDiscount = Math.max(0, (source.subtotal ?? 0) - (source.discount ?? 0));
  const taxRate = afterDiscount > 0 && source.tax ? Math.round(((source.tax / afterDiscount) * 100) * 100) / 100 : 0;
  const paymentDraft = unpaidSourceInvoicePaymentDraft(source);
  // A copy is a new sale: a book that has ended since falls back to the common one.
  const lineBook = (bookId: string | null | undefined) =>
    source.mode === "copy" && priceBooks && !priceBooks.some((book) => book.id === bookId) ? "" : bookId ?? "";
  if (source.mode === "return") {
    return {
      ...makeDraft(id, "return_invoice"),
      source,
      priceBook: source.priceBookId ?? "",
      cart: (source.items ?? []).flatMap((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return [];
        const unit = item.unitName === product.baseUnit ? null : product.units.find((u) => u.unitName === item.unitName) ?? null;
        return [{
          key: `${item.productId}-${item.unitName}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product,
          unitName: item.unitName,
          unitMultiplier: unit ? Number(unit.multiplier) : 1,
          unitPrice: Math.max(0, item.unitPrice),
          quantity: 0,
          returnSoldQuantity: item.quantity,
          lineDiscount: Math.max(0, item.lineDiscount ?? 0),
          lineDiscountMode: item.lineDiscountMode,
          lineDiscountValue: item.lineDiscountValue,
          priceBook: item.priceBookId ?? "",
          manualPrice: true,
          note: item.note || undefined,
        }];
      }),
      returnOrderId: source.id,
      returnOrderCode: source.code,
      customerId: source.customerId ?? "",
      projectId: source.projectId ?? "",
      projectName: source.projectName ?? "",
    };
  }
  return {
    ...makeDraft(id, source.kind),
    ...(paymentDraft ?? {}),
    source,
    cart: (source.items ?? []).flatMap((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return [];
      const unit = item.unitName === product.baseUnit ? null : product.units.find((u) => u.unitName === item.unitName) ?? null;
      const listedPrice = selectedPosUnitPrice(product, item.unitName, lineBook(item.priceBookId), priceBooks);
      const unitPrice = Math.max(0, item.unitPrice);
      return [{
        key: `${item.productId}-${item.unitName}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        product,
        unitName: item.unitName,
        unitMultiplier: unit ? Number(unit.multiplier) : 1,
        unitPrice,
        quantity: item.quantity,
        lineDiscount: Math.max(0, item.lineDiscount ?? 0),
        lineDiscountMode: item.lineDiscountMode,
        lineDiscountValue: item.lineDiscountValue,
        priceBook: lineBook(item.priceBookId),
        manualPrice: listedPrice == null || Math.abs(unitPrice - listedPrice) > 0.0001,
        note: item.note || undefined,
      }];
    }),
    customerId: source.customerId ?? "",
    projectId: source.projectId ?? "",
    projectName: source.projectName ?? "",
    discountInput: source.discount ?? 0,
    discountMode: "vnd",
    taxRate,
    shippingFee: source.shippingFee ?? 0,
    note: source.note || undefined,
  };
}

function draftKind(raw: unknown): PosDraftKind {
  return raw === "quote" || raw === "booking" || raw === "return_quick" || raw === "return_invoice" ? raw : "invoice";
}

function normalizeInvoice(raw: Record<string, unknown>): PosDraft {
  const base = makeDraft(raw.id as string | undefined, draftKind(raw.kind));
  return {
    ...base,
    ...(raw as Partial<PosDraft>),
    discountInput: (raw.discountInput as number | undefined) ?? (raw.discount as number | undefined) ?? 0,
    discountMode: (raw.discountMode as "vnd" | "pct" | undefined) ?? "vnd",
    taxRate: (raw.taxRate as number | undefined) ?? 0,
  };
}

function ensureInvoiceFirst(list: PosDraft[]) {
  if ((list[0]?.kind ?? "invoice") === "invoice") return list;
  return [makeInvoice(FIRST_INV_ID), ...list.filter((draft) => draft.id !== FIRST_INV_ID)];
}

/** An untouched quote/booking/return tab: nothing the cashier would lose. */
function isPristineNonSaleDraft(draft: PosDraft) {
  return (draft.kind ?? "invoice") !== "invoice"
    && draft.cart.length === 0
    && !draft.heldAt
    && !draft.source
    && !draft.displayName?.trim()
    && !draft.customerId
    && !draft.projectId
    && !draft.note?.trim()
    && !draft.cameraPackages?.length;
}

function isReturnKind(kind: PosDraftKind) {
  return kind === "return_quick" || kind === "return_invoice";
}

function defaultPosPrintTemplate(templates: PrintTemplate[]) {
  return templates.find((template) => template.isDefault) ?? templates[0]!;
}

function scopedStorageKey(key: string, scopeId: string) {
  return `${key}:${scopeId}`;
}

function aiProductDraftItemsFromQuery(params: URLSearchParams) {
  const raw = params.get("aiProducts");
  if (!raw) return [];
  return raw.split(",")
    .map((productId) => productId.trim())
    .filter(Boolean)
    .map((productId) => ({ productId, quantity: 1 }));
}

function basePriceFor(p: PosProduct, priceBook: PriceBook = "", books?: PosData["priceBooks"]): number {
  return resolvePosBasePrice(p, priceBook, books)?.price ?? Number.NaN;
}

function unitPriceFor(p: PosProduct, unit: PosUnit | null, priceBook: PriceBook = "", books?: PosData["priceBooks"]): number {
  return resolvePosUnitPrice(p, unit, priceBook, books)?.price ?? Number.NaN;
}

function productChildren(p: PosProduct): PosProduct[] {
  return (p.children ?? []) as PosProduct[];
}

function flattenProducts(products: PosProduct[]): PosProduct[] {
  return products.flatMap((p) => [p, ...productChildren(p)]);
}

function priceLabelFor(p: PosProduct, priceBook: PriceBook = ""): string {
  const children = productChildren(p);
  if (p.isVariantParent && children.length) {
    const values = children.map((child) => basePriceFor(child, priceBook));
    if (values.some((price) => !Number.isFinite(price))) return "Chưa có dữ liệu";
    const min = Math.min(...values);
    const max = Math.max(...values);
    return min !== max ? `${formatCurrency(min)} - ${formatCurrency(max)}` : formatCurrency(max);
  }
  const price = basePriceFor(p, priceBook);
  return Number.isFinite(price) ? formatCurrency(price) : "Chưa có dữ liệu";
}

function exceedsAvailableStock(stockManaged: boolean, stock: number, ordered: number, isReturn: boolean) {
  return stockManaged && !isReturn && ordered > stock + 0.0001;
}

/** id đơn sinh ở client để khử trùng khi đồng bộ offline (ngoài render scope). */
function makeClientId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Mã phiếu tạm theo thời gian (ngoài render scope — tránh lint react-compiler). */
function makeTempSlipCode(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `TT${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function currentTimestamp(): number {
  return Date.now();
}

/** POSProductThumbnail: image, or the accent-tinted cube tile used by the native app. */
function PosLineThumbnail({ product, size = "row" }: { product: PosProduct; size?: "row" | "large" }) {
  const image = Array.isArray(product.imageUrls) && typeof product.imageUrls[0] === "string" ? product.imageUrls[0].trim() : "";
  const box = size === "large" ? "size-[72px] rounded-[16px]" : "size-[60px] rounded-[14px]";
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" loading="lazy" decoding="async" className={cn(box, "shrink-0 bg-surface object-cover")} />
  ) : (
    <span className={cn(box, "grid shrink-0 place-items-center bg-ios-accent/15 text-ios-accent")} aria-hidden="true">
      <Package className={size === "large" ? "size-8" : "size-7"} strokeWidth={1.8} />
    </span>
  );
}

/** POSQuantityStepper: tinted capsule with − value + (value in accent). */
function PosLineStepper({
  value, max, disabled, invalid, onChange, decreaseLabel, increaseLabel, quantityLabel, size = "cart", className,
}: {
  /** "search": POSQuantityStepper in product search rows (44pt tall, 36pt segments, 12pt value). */
  size?: "cart" | "search";
  className?: string;
  value: number;
  max?: number;
  disabled?: boolean;
  invalid?: boolean;
  onChange: (value: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  quantityLabel: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const parsed = Number(draft.replace(",", "."));
    if (Number.isFinite(parsed)) onChange(parsed);
    setDraft(null);
  };
  return (
    <div className={cn(
      "flex shrink-0 items-center bg-ios-accent/15 text-ios-accent",
      size === "search" ? "h-11 w-[108px] rounded-[12px]" : "h-[30px] w-[102px] rounded-[9px]",
      disabled && "opacity-50",
      className,
    )}>
      <button type="button" disabled={disabled} onClick={() => onChange(value - 1)} aria-label={decreaseLabel} className={cn("grid h-11 place-items-center", size === "search" ? "w-9" : "w-[34px]")}>
        <Minus className="size-4" strokeWidth={2.4} aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-label={quantityLabel}
        value={draft ?? formatNumber(value)}
        onFocus={(event) => { setDraft(String(value)); event.currentTarget.select(); }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        className={cn(
          "min-h-0 min-w-0 border-0 bg-transparent p-0 text-center font-mono font-bold outline-none",
          size === "search" ? "h-11 w-9 text-[12px]" : "h-[30px] w-[34px] text-[15px]",
          invalid ? "text-ios-red" : "text-ios-accent",
        )}
      />
      <button type="button" disabled={disabled || (max != null && value >= max)} onClick={() => onChange(value + 1)} aria-label={increaseLabel} className={cn("grid h-11 place-items-center disabled:opacity-40", size === "search" ? "w-9" : "w-[34px]")}>
        <Plus className="size-4" strokeWidth={2.4} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Borderless 17pt trigger used by the iOS-style customer/price-book row on phones. */
const nativePickerTrigger = "h-12 border-0 bg-transparent px-0 pr-7 text-[17px] font-semibold shadow-none hover:bg-transparent [&>span]:!text-ios-label [&>svg]:right-0 [&>svg]:size-[18px] [&>svg]:text-ios-label-secondary";

export function PosClient({
  storageScope,
  storeId,
  syncRelayEnabled,
  canRecoverLegacyOutbox,
  data,
  orderPrintTemplates,
  quotePrintTemplates,
  bookingPrintTemplates,
  returnPrintTemplates,
  initialSourceInvoice,
  initialContext,
  createdProductId,
  posPrefs,
  taxPrefs,
  cameraQuoteSettings,
  offlineBoot,
}: {
  storageScope: string;
  storeId: string;
  syncRelayEnabled: boolean;
  canRecoverLegacyOutbox: boolean;
  data: PosData;
  orderPrintTemplates: PrintTemplate[];
  quotePrintTemplates: PrintTemplate[];
  bookingPrintTemplates: PrintTemplate[];
  returnPrintTemplates: PrintTemplate[];
  initialSourceInvoice?: PosSourceInvoice | null;
  initialContext?: PosInitialContext | null;
  createdProductId?: string | null;
  posPrefs: StorePrefs["pos"];
  taxPrefs: StorePrefs["tax"];
  cameraQuoteSettings: CameraQuoteSettings;
  /**
   * Online render only: who this POS belongs to, so its props can be saved for
   * the offline cold-launch shell (/offline). Absent when the shell renders.
   */
  offlineBoot?: { userId: string } | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { confirm } = useConfirmDialog();
  const productCatalog = useProductCatalog();
  const defaultDraftTaxRate = taxPrefs.autoApplyDefaultVat && taxPrefs.vatTreatment === "taxable"
    ? taxPrefs.defaultRate
    : 0;
  const printTemplatesByType = useMemo<Record<PosPrintDocType, PrintTemplate[]>>(() => ({
    order: orderPrintTemplates,
    quote: quotePrintTemplates,
    booking: bookingPrintTemplates,
    return: returnPrintTemplates,
  }), [orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates]);
  const defaultPrintTemplates = useMemo<PosPrintTemplateSelections>(() => ({
    order: defaultPosPrintTemplate(orderPrintTemplates).id,
    quote: defaultPosPrintTemplate(quotePrintTemplates).id,
    booking: defaultPosPrintTemplate(bookingPrintTemplates).id,
    return: defaultPosPrintTemplate(returnPrintTemplates).id,
  }), [orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates]);
  const [search, setSearch] = useState("");
  const [posPriceCondition, setPosPriceCondition] = useState("");
  const [posPriceAgainst, setPosPriceAgainst] = useState("");
  const [posPriceFilterOpen, setPosPriceFilterOpen] = useState(false);
  const [quickLineOpen, setQuickLineOpen] = useState(false);
  const posPriceFilterRef = useRef<HTMLDivElement>(null);
  const [submittingMode, setSubmittingMode] = useState<"sale" | "quote" | "booking" | "return" | null>(null);
  const submitting = submittingMode !== null;
  const [error, setError] = useState("");
  const [pricingConflictId, setPricingConflictId] = useState<string | null>(null);
  const [refreshingPricing, setRefreshingPricing] = useState(false);
  const [pricingRoutePending, startPricingRefresh] = useTransition();
  const [sepayCheckout, setSepayCheckout] = useState<SepayCheckout | null>(null);
  const [sepayCheckoutLoading, setSepayCheckoutLoading] = useState(false);
  const [sepayCheckoutAmount, setSepayCheckoutAmount] = useState(0);
  const [sepayFinalizing, setSepayFinalizing] = useState(false);
  const sepayActive = sepayCheckout !== null || sepayCheckoutLoading;
  const sepayReceived = sepayCheckout !== null && ["confirmed", "reconciled", "manual_confirmed"].includes(sepayCheckout.status);
  const sepaySetupAttemptRef = useRef(0);
  const sepayFinalizingRef = useRef<string | null>(null);
  const unansweredRequestRef = useRef<UnansweredRequest | null>(null);
  const submitOrderRef = useRef<(
    mode: "sale" | "quote" | "booking",
    selectedPayMethod?: PayMethod,
    paymentSessionId?: string,
  ) => Promise<void>>(async () => undefined);
  const finalizeSepayCheckout = useCallback(async (checkout: SepayCheckout) => {
    if (
      sepayFinalizingRef.current === checkout.paymentId
      || !["confirmed", "reconciled", "manual_confirmed"].includes(checkout.status)
    ) return;
    sepayFinalizingRef.current = checkout.paymentId;
    setSepayFinalizing(true);
    try {
      await submitOrderRef.current("sale", "bank_transfer", checkout.paymentId);
    } finally {
      if (sepayFinalizingRef.current === checkout.paymentId) {
        sepayFinalizingRef.current = null;
        setSepayFinalizing(false);
      }
    }
  }, []);
  // Read out by screen readers after a line is moved.
  const [reorderMessage, setReorderMessage] = useState("");
  const phone = usePhoneLayout();
  const [mobileView, setMobileView] = useState<"catalog" | "cart">("catalog"); // chuyển đổi trên mobile
  const [mobileInvoicePickerOpen, setMobileInvoicePickerOpen] = useState(false);
  const mobileInvoicePickerRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: mobileInvoicePickerOpen, onEscape: () => setMobileInvoicePickerOpen(false), elementRef: mobileInvoicePickerRef });
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [customerOptions, setCustomerOptions] = useState<PosCustomer[]>(() => data.customers);
  const [customerCreateOpen, setCustomerCreateOpen] = useState(false);
  const [variantParent, setVariantParent] = useState<PosProduct | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // Phones keep the order note behind the bottom bar's "More" button, as on iOS.
  const [mobileNoteOpen, setMobileNoteOpen] = useState(false);
  const orderNoteInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!mobileNoteOpen) return;
    const input = orderNoteInputRef.current;
    input?.scrollIntoView({ block: "center", behavior: "smooth" });
    input?.focus({ preventScroll: true });
  }, [mobileNoteOpen]);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  // Phones edit a cart line on a full-screen editor (iOS POSLineEditor); desktop keeps the popover.
  const [editScreen, setEditScreen] = useState(false);
  const addMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [addMenuPosition, setAddMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [printSize, setPrintSize] = useState<PaperSize | null>(null); // đang in phiếu tạm
  const [selectedPrintTemplateIds, setSelectedPrintTemplateIds] = useState<PosPrintTemplateSelections>(defaultPrintTemplates);
  const [printJob, setPrintJob] = useState<PosPrintJob | null>(null);
  // Phones show the iOS-style preview first; printing starts from there.
  const [previewJob, setPreviewJob] = useState<PosPrintJob | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport == null) return;

    const updateKeyboardInset = () => {
      const inset = Math.max(
        0,
        Math.round(window.innerHeight - viewport.height - viewport.offsetTop),
      );
      // Ignore browser chrome shifts; only treat a substantial viewport loss as a keyboard.
      setKeyboardInset(inset >= 100 ? inset : 0);
    };

    updateKeyboardInset();
    viewport.addEventListener("resize", updateKeyboardInset);
    viewport.addEventListener("scroll", updateKeyboardInset);
    window.addEventListener("resize", updateKeyboardInset);
    return () => {
      viewport.removeEventListener("resize", updateKeyboardInset);
      viewport.removeEventListener("scroll", updateKeyboardInset);
      window.removeEventListener("resize", updateKeyboardInset);
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let saved: SavedPosPrintSettings = {};
      try {
        const parsed = JSON.parse(localStorage.getItem(scopedStorageKey(PRINT_SETTINGS_KEY, storageScope)) ?? "null") as SavedPosPrintSettings | null;
        saved = parsed ?? {};
      } catch { /* localStorage unavailable or invalid */ }

      const validTemplate = (type: PosPrintDocType, value: string | undefined) =>
        value && printTemplatesByType[type].some((template) => template.id === value) ? value : defaultPrintTemplates[type];
      setSelectedPrintTemplateIds({
        order: validTemplate("order", saved.templates?.order),
        quote: validTemplate("quote", saved.templates?.quote),
        booking: validTemplate("booking", saved.templates?.booking),
        return: validTemplate("return", saved.templates?.return),
      });
    });
    return () => { cancelled = true; };
  }, [storageScope, orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates, printTemplatesByType, defaultPrintTemplates]);
  // In phiếu tạm: ẩn app, chỉ hiện phiếu, gọi in trình duyệt rồi khôi phục.
  useEffect(() => {
    if (!printSize || !printJob) return;
    const previousDocumentTitle = document.title;
    if (printJob.title !== t("pos.tempSlipTitle")) {
      document.title = buildPrintDocumentBaseName(printJob.template.docType, printJob.code);
    }
    const pageStyle = document.createElement("style");
    pageStyle.dataset.posPrintPage = "true";
    pageStyle.textContent = printSize === "a4"
      ? "@page { margin: 12mm; }"
      : printSize === "a5"
        ? "@page { margin: 10mm; }"
        : "@page { margin: 0; }";
    document.head.appendChild(pageStyle);
    document.body.classList.add("pos-printing");
    const restore = () => {
      document.body.classList.remove("pos-printing");
      pageStyle.remove();
      document.title = previousDocumentTitle;
      setPrintSize(null);
      setPrintJob(null);
    };
    window.addEventListener("afterprint", restore, { once: true });
    let cancelled = false;
    void waitForPrintImages(document.querySelectorAll<HTMLImageElement>(".pos-print-root img")).then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
      window.removeEventListener("afterprint", restore);
      document.body.classList.remove("pos-printing");
      document.title = previousDocumentTitle;
      pageStyle.remove();
    };
  }, [printJob, printSize, t]);
  const [editKey, setEditKey] = useState<string | null>(null); // dòng đang mở popup sửa giá
  const [renameDraftId, setRenameDraftId] = useState<string | null>(null);
  const [renameDraftValue, setRenameDraftValue] = useState("");
  const [draftKindPickerId, setDraftKindPickerId] = useState<string | null>(null);
  const [draftKindSelection, setDraftKindSelection] = useState<SwitchablePosDraftKind>("invoice");
  const createdProductHandledRef = useRef<string | null>(null);

  // nhiều hóa đơn cùng lúc (tab). id đầu cố định để khớp SSR.
  const [invoices, setInvoices] = useState<PosDraft[]>(() => [
    makeInvoice(FIRST_INV_ID, defaultDraftTaxRate),
    ...(initialSourceInvoice
      ? [makeDraftFromSource(initialSourceInvoice, data.products, SOURCE_INV_ID, data.priceBooks)]
      : initialContext
        ? [makeDraftFromContext(initialContext, data.products, SOURCE_INV_ID, defaultDraftTaxRate)]
        : []),
  ]);
  const [activeId, setActiveId] = useState(initialSourceInvoice || initialContext ? SOURCE_INV_ID : FIRST_INV_ID);
  const hydratedScopeRef = useRef<string | null>(null);
  /** Set when the URL-opened source invoice was saved and POS returns to plain /pos. */
  const carryLiveDraftsRef = useRef(false);
  const serverDraftIdsRef = useRef<Set<string>>(new Set());
  const parkingRef = useRef(false);
  const pendingDraftDeleteIdsRef = useRef<Set<string>>(new Set());
  const draftApiRetryPendingRef = useRef(false);
  const [draftApiRetryVersion, setDraftApiRetryVersion] = useState(0);
  const [draftHydrated, setDraftHydrated] = useState(Boolean(initialSourceInvoice));
  const latestDraftStateRef = useRef({ invoices, activeId });
  useLayoutEffect(() => {
    latestDraftStateRef.current = { invoices, activeId };
  }, [activeId, invoices]);

  // load đơn đang soạn sau khi mount (tránh lệch SSR; defer cho react-compiler)
  useEffect(() => {
    if (initialSourceInvoice) return;
    // Route refresh must not rehydrate an older saved snapshot over a live cart.
    if (hydratedScopeRef.current === storageScope) return;
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const isAiDraftEntry = params.get("aiDraft") === "1" && !initialContext;
    queueMicrotask(() => {
      void (async () => {
      if (cancelled) return;
      // Legacy unscoped drafts cannot be assigned to a tenant safely.
      localStorage.removeItem(INV_KEY);
      localStorage.removeItem(ACT_KEY);
      if (params.get("aiDraft") !== "1") localStorage.removeItem(AI_POS_DRAFT_KEY);
      const snapshot = isAiDraftEntry ? null : loadPosDraftSnapshot(localStorage, storageScope);
      const currentProducts = flattenProducts(data.products);
      const localDrafts = snapshot
        ? ensureInvoiceFirst(snapshot.drafts.map(normalizeInvoice))
        : [];
      let remoteRecords: POSOrderDraftRecord[] = [];
      try {
        const response = await fetch("/api/pos/order-drafts", {
          cache: "no-store",
          signal: AbortSignal.timeout(5_000),
        });
        if (response.ok) {
          const body = await response.json() as { drafts?: POSOrderDraftRecord[] };
          remoteRecords = Array.isArray(body.drafts) ? body.drafts : [];
        }
      } catch {
        // The local snapshot remains available when the shared service is offline.
      }
      if (cancelled) return;
      remoteRecords = orderSharedDraftRecords(remoteRecords);
      serverDraftIdsRef.current = new Set(remoteRecords.filter((record) => !record.deleted).map((record) => record.id));

      const localByID = new Map(localDrafts.map((draft) => [draft.id, draft]));
      const mergedByID = new Map<string, PosDraft>(localDrafts.map((draft) => [draft.id, draft]));
      for (const record of remoteRecords) {
        const localDraft = localByID.get(record.id);
        if (record.deleted) {
          if (localDraft?.cart.some((line) => line.isQuickLine)) continue;
          mergedByID.delete(record.id);
          continue;
        }
        const remoteDraft = sharedPosRecordToDraft(record);
        if (!remoteDraft) continue;
        // "Lưu tạm" drafts are draft orders in the order list, not POS tabs.
        if (remoteDraft.heldAt && !localDraft?.cart.some((line) => line.isQuickLine)) {
          mergedByID.delete(record.id);
          continue;
        }
        const localUpdatedAt = Date.parse(localDraft?.syncUpdatedAt ?? snapshot?.updatedAt ?? "") || 0;
        const remoteUpdatedAt = Date.parse(record.updatedAt) || 0;
        if (localDraft?.cart.some((line) => line.isQuickLine)) {
          mergedByID.set(record.id, normalizeInvoice(localDraft as unknown as Record<string, unknown>));
          continue;
        }
        mergedByID.set(record.id, localDraft && localUpdatedAt > remoteUpdatedAt
          ? normalizeInvoice(localDraft as unknown as Record<string, unknown>)
          : normalizeInvoice(remoteDraft));
      }
      const saved = mergedByID.size > 0
        ? ensureInvoiceFirst([...mergedByID.values()])
        : [];
      const refreshed = snapshot
        ? reconcilePosDraftTaxDefaults(
            saved.map((draft) => ({ ...draft, cart: rehydrateCartProducts(draft.cart, currentProducts) })),
            {
              previousDefaultRate: snapshot.taxDefaultRate,
              currentDefaultRate: defaultDraftTaxRate,
            },
          )
        : saved.map((draft) => ({ ...draft, cart: rehydrateCartProducts(draft.cart, currentProducts) }));
      let nextInvoices = snapshot || saved.length ? refreshed : invoices;
      let nextActiveId = snapshot?.activeId && nextInvoices.some((draft) => draft.id === snapshot.activeId)
        ? snapshot.activeId
        : nextInvoices[0].id;

      // A saved or abandoned quote/booking/return tab must not linger empty and
      // must not take over a plain "Bán hàng" entry: drop untouched non-sale
      // tabs, and open the sale tab unless a context asks for another kind.
      nextInvoices = ensureInvoiceFirst(nextInvoices.filter((draft) =>
        !isPristineNonSaleDraft(draft) || serverDraftIdsRef.current.has(draft.id)));
      if (!initialContext) {
        const activeDraft = nextInvoices.find((draft) => draft.id === nextActiveId);
        if (!activeDraft || (activeDraft.kind ?? "invoice") !== "invoice") {
          nextActiveId = nextInvoices.find((draft) => (draft.kind ?? "invoice") === "invoice")?.id ?? nextInvoices[0].id;
        }
      }

      if (carryLiveDraftsRef.current) {
        carryLiveDraftsRef.current = false;
        // Leaving an edit/copy/return session after its save: keep tabs the
        // cashier filled meanwhile, and open a blank sale for the next one.
        const carried = invoices
          .filter((draft) => draft.id !== SOURCE_INV_ID && draft.cart.length > 0)
          .map((draft) => ({ ...draft, id: makeDraft().id }));
        const blank = nextInvoices.find((draft) => (draft.kind ?? "invoice") === "invoice"
          && draft.cart.length === 0 && !draft.heldAt && !draft.customerId && !serverDraftIdsRef.current.has(draft.id));
        const fresh = blank ?? makeInvoice(undefined, defaultDraftTaxRate);
        nextInvoices = ensureInvoiceFirst([...nextInvoices, ...carried, ...(blank ? [] : [fresh])]);
        nextActiveId = fresh.id;
      }

      if (initialContext) {
        const baseDrafts = snapshot
          ? nextInvoices
          : nextInvoices.filter((draft) => draft.id !== SOURCE_INV_ID);
        const usedIds = new Set(baseDrafts.map((draft) => draft.id));
        let contextId = SOURCE_INV_ID;
        while (usedIds.has(contextId)) contextId = makeDraft().id;
        const contextDraft = invoices.find((draft) => draft.id === SOURCE_INV_ID)
          ?? makeDraftFromContext(initialContext, data.products, SOURCE_INV_ID, defaultDraftTaxRate);
        const restoredContextDraft = { ...contextDraft, id: contextId };
        nextInvoices = ensureInvoiceFirst([...baseDrafts, restoredContextDraft]);
        nextActiveId = contextId;
      }

      latestDraftStateRef.current = { invoices: nextInvoices, activeId: nextActiveId };
      setInvoices(nextInvoices);
      setActiveId(nextActiveId);
      hydratedScopeRef.current = storageScope;
      if (initialContext) {
        const saved = savePosDraftSnapshot(localStorage, storageScope, nextInvoices, nextActiveId, {
          taxDefaultRate: defaultDraftTaxRate,
        });
        if (saved) {
          for (const key of ["draft", "projectId", "projectName", "customerId", "item", "productIds"]) {
            params.delete(key);
          }
          const query = params.toString();
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
          );
        }
      }
      setDraftHydrated(true);
      })();
    });
    return () => { cancelled = true; };
  }, [data.products, defaultDraftTaxRate, initialContext, initialSourceInvoice, invoices, storageScope]);

  // Ghi atomically cả danh sách và tab active sau khi đã đọc snapshot cũ.
  useEffect(() => {
    if (initialSourceInvoice) return;
    if (hydratedScopeRef.current !== storageScope) return;
    const didSave = savePosDraftSnapshot(localStorage, storageScope, invoices, activeId, {
      taxDefaultRate: defaultDraftTaxRate,
    });
    if (!didSave) return;
  }, [activeId, defaultDraftTaxRate, invoices, initialSourceInvoice, storageScope]);

  useEffect(() => {
    if (initialSourceInvoice || !draftHydrated) return;
    const savedDrafts = invoices.filter((draft) =>
      !draft.cart.some((line) => line.isQuickLine) &&
      (draft.heldAt || serverDraftIdsRef.current.has(draft.id)),
    );
    if (!savedDrafts.length) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const customerRows = customerOptions as unknown as Record<string, unknown>[];
      let failed = false;
      await Promise.all(savedDrafts.map(async (draft, index) => {
        if (pendingDraftDeleteIdsRef.current.has(draft.id)) return;
        const payload = webDraftToSharedPayload(draft, index, customerRows);
        try {
          const response = await fetch("/api/pos/order-drafts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "save", draftId: draft.id, payload }),
          });
          if (!response.ok) {
            failed = true;
            return;
          }
          const body = await response.json() as { draft?: POSOrderDraftRecord };
          if (!cancelled && body.draft && !body.draft.deleted) {
            serverDraftIdsRef.current.add(draft.id);
          }
        } catch {
          failed = true;
        }
      }));
      if (!cancelled) draftApiRetryPendingRef.current = failed;
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeId, customerOptions, draftApiRetryVersion, draftHydrated, invoices, initialSourceInvoice, storageScope]);

  useEffect(() => {
    if (initialSourceInvoice || !draftHydrated) return;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        for (const id of pendingDraftDeleteIdsRef.current) {
          const deleted = await fetch("/api/pos/order-drafts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", draftId: id }),
          });
          if (deleted.ok) pendingDraftDeleteIdsRef.current.delete(id);
        }
        const response = await fetch("/api/pos/order-drafts", {
          cache: "no-store",
          signal: AbortSignal.timeout(5_000),
        });
        if (!response.ok) return;
        const body = await response.json() as { drafts?: POSOrderDraftRecord[] };
        const records = orderSharedDraftRecords(Array.isArray(body.drafts) ? body.drafts : []);
        serverDraftIdsRef.current = new Set(records.filter((record) => !record.deleted).map((record) => record.id));
        if (draftApiRetryPendingRef.current) {
          draftApiRetryPendingRef.current = false;
          setDraftApiRetryVersion((version) => version + 1);
        }
        const remoteByID = new Map(records.map((record) => [record.id, record]));
        const localUpdatedAtByID = new Map(loadPosDraftSnapshot(localStorage, storageScope)?.drafts.flatMap((draft) =>
          typeof draft.id === "string" && typeof draft.syncUpdatedAt === "string"
            ? [[draft.id, draft.syncUpdatedAt] as const]
            : [],
        ) ?? []);
        setInvoices((current) => {
          let changed = false;
          const next = current.flatMap((draft) => {
            const record = remoteByID.get(draft.id);
            if (!record) return [draft];
            if (pendingDraftDeleteIdsRef.current.has(draft.id)) return [draft];
            if (draft.cart.some((line) => line.isQuickLine)) return [draft];
            const localTime = Date.parse(localUpdatedAtByID.get(draft.id) ?? draft.syncUpdatedAt ?? "") || 0;
            const remoteTime = Date.parse(record.updatedAt) || 0;
            if (record.deleted) {
              changed = true;
              return [];
            }
            const remote = sharedPosRecordToDraft(record);
            if (remote?.heldAt) {
              changed = true;
              return [];
            }
            if (remoteTime <= localTime) return [draft];
            if (!remote) return [draft];
            changed = true;
            return [normalizeInvoice(remote)];
          });
          for (const record of records) {
            if (record.deleted || pendingDraftDeleteIdsRef.current.has(record.id) || current.some((draft) => draft.id === record.id)) continue;
            const remote = sharedPosRecordToDraft(record);
            if (remote && !remote.heldAt) {
              changed = true;
              next.push(normalizeInvoice(remote));
            }
          }
          if (!changed) return current;
          const normalized = ensureInvoiceFirst(next);
          if (!normalized.some((draft) => draft.id === activeId)) {
            setActiveId(normalized[0].id);
          }
          return normalized;
        });
      } catch {
        // The local draft remains usable while the shared service is unavailable.
      } finally {
        inFlight = false;
      }
    };
    const interval = window.setInterval(() => { void refresh(); }, 10_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [activeId, draftHydrated, initialSourceInvoice, storageScope]);

  // Flush snapshot mới nhất khi rời POS hoặc browser đưa trang xuống nền.
  useEffect(() => {
    if (initialSourceInvoice) return;
    const flush = () => {
      if (hydratedScopeRef.current !== storageScope) return;
      const latest = latestDraftStateRef.current;
      savePosDraftSnapshot(
        localStorage,
        storageScope,
        latest.invoices,
        latest.activeId,
        { taxDefaultRate: defaultDraftTaxRate },
      );
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [defaultDraftTaxRate, initialSourceInvoice, storageScope]);

  useEffect(() => {
    if (!sepayCheckout || sepayCheckout.status !== "pending") return;
    let cancelled = false;
    const id = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/payments/sepay/${sepayCheckout.paymentId}`, { cache: "no-store" });
        const result = await response.json() as { ok: boolean; data?: { status?: string } };
        if (cancelled || !result.ok || !result.data?.status) return;
        setSepayCheckout((current) =>
          current?.paymentId === sepayCheckout.paymentId ? { ...current, status: result.data?.status ?? current.status } : current
        );
        if (["confirmed", "reconciled", "manual_confirmed"].includes(result.data.status)) {
          window.clearInterval(id);
          const confirmedCheckout = {
            ...sepayCheckout,
            status: result.data.status,
          };
          setSepayCheckout(confirmedCheckout);
          void finalizeSepayCheckout(confirmedCheckout);
        }
      } catch {
        // Polling is best-effort; webhook remains source of truth.
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [sepayCheckout, finalizeSepayCheckout]);

  const active = invoices.find((i) => i.id === activeId) ?? invoices[0];
  const sourceInvoice = active.source ?? null;
  const {
    cart,
    customerId,
    projectId,
    projectName,
    deliveryDate,
    saleTime,
    discountInput,
    discountMode,
    taxRate,
    shippingFee,
    payMethod,
    paidInput,
    overpay: overpayChoiceInput,
    note: orderNote,
    returnOrderId,
    returnOrderCode,
  } = active;
  const activeKind = active.kind ?? "invoice";
  const isInvoiceDraft = activeKind === "invoice";
  const isQuoteDraft = activeKind === "quote";
  const isCameraQuoteDraft = isQuoteDraft && active.cameraQuote === true;
  const isBookingDraft = activeKind === "booking";
  const isReturnDraft = isReturnKind(activeKind);
  const activePrintDocType: PosPrintDocType = isReturnDraft ? "return" : isQuoteDraft ? "quote" : isBookingDraft ? "booking" : "order";
  const selectedPrintTemplates: PosPrintTemplateSelections = {
    order: printTemplatesByType.order.find((template) => template.id === selectedPrintTemplateIds.order)?.id ?? defaultPrintTemplates.order,
    quote: printTemplatesByType.quote.find((template) => template.id === selectedPrintTemplateIds.quote)?.id ?? defaultPrintTemplates.quote,
    booking: printTemplatesByType.booking.find((template) => template.id === selectedPrintTemplateIds.booking)?.id ?? defaultPrintTemplates.booking,
    return: printTemplatesByType.return.find((template) => template.id === selectedPrintTemplateIds.return)?.id ?? defaultPrintTemplates.return,
  };
  const printTemplateForType = (type: PosPrintDocType) =>
    printTemplatesByType[type].find((template) => template.id === selectedPrintTemplates[type]) ?? defaultPosPrintTemplate(printTemplatesByType[type]);
  const activePrintTemplates = printTemplatesByType[activePrintDocType];
  const activePrintTemplate = printTemplateForType(activePrintDocType);
  const isReturnInvoiceDraft = activeKind === "return_invoice";
  const canAddCatalogProducts = canAddCatalogProductsToPosDraft(activeKind);
  const canEditPriceBook = canEditPriceBookForPosDraft(activeKind);
  const priceBook: PriceBook = active.priceBook ?? ""; // "" = bảng giá mặc định
  const defaultBook = data.priceBooks.find((b) => b.isDefault) ?? data.priceBooks[0];
  const isDefaultBook = !priceBook || priceBook === defaultBook?.id;
  const showPriceComparison = data.priceBooks.some((book) =>
    book.managerOnly || book.systemType === "cost" || book.systemType === "purchase",
  );
  const effectivePosPriceBookId = priceBook || defaultBook?.id;
  const hasPosPriceComparison =
    showPriceComparison && Boolean(posPriceCondition && posPriceAgainst);

  useEffect(() => {
    if (!posPriceFilterOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-luma-picker-surface]")) {
        return;
      }
      if (!posPriceFilterRef.current?.contains(event.target as Node)) {
        setPosPriceFilterOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setPosPriceFilterOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [posPriceFilterOpen]);

  /** Patch hóa đơn đang mở (nhận object hoặc hàm cập nhật). */
  const patchActive = useCallback((patch: Partial<PosDraft> | ((inv: PosDraft) => Partial<PosDraft>)) => {
    setInvoices((list) =>
      list.map((inv) => (inv.id === activeId ? { ...inv, ...(typeof patch === "function" ? patch(inv) : patch) } : inv))
    );
  }, [activeId]);
  // setter giữ nguyên chữ ký cũ để JSX bên dưới không phải đổi
  const setCart = useCallback((v: CartLine[] | ((c: CartLine[]) => CartLine[])) => {
    patchActive((inv) => ({ cart: typeof v === "function" ? v(inv.cart) : v }));
    // The rejected cart is gone, so its price warning no longer applies.
    if (pricingConflictId === activeId) {
      setPricingConflictId(null);
      setError("");
    }
  }, [activeId, patchActive, pricingConflictId]);
  const setProjectId = (v: string) => patchActive({ projectId: v });
  const setProjectName = (v: string) => patchActive({ projectName: v });
  const setDeliveryDate = (v: string) => patchActive({ deliveryDate: v });
  const setSaleTime = (v: string) => patchActive({ saleTime: v || undefined });
  const setDiscountInput = (v: number) => patchActive({ discountInput: v });
  const setDiscountMode = (v: "vnd" | "pct") => patchActive({ discountMode: v });
  const setTaxRate = (v: number) => patchActive({ taxRate: v });
  const setShippingFee = (v: number) => patchActive({ shippingFee: v });
  const setOrderNote = (v: string) => patchActive({ note: v });
  const setPayMethod = (v: PayMethod) => patchActive({ payMethod: v });
  const setPaidInput = (v: number | null) => patchActive({ paidInput: v });
  const setOverpayChoice = (v: OverpayChoice) => patchActive({ overpay: v });

  /** Thêm tab POS mới và chuyển sang nó. */
  function addDraft(kind: PosDraftKind, cameraQuote = false) {
    const inv = { ...makeDraft(undefined, kind, defaultDraftTaxRate), cameraQuote };
    setInvoices((list) => [...list, inv]);
    setActiveId(inv.id);
    setAddMenuOpen(false);
    setMobileInvoicePickerOpen(false);
    setError("");
  }

  /**
   * "Lưu tạm": save the cart as a draft order (it appears in the order list),
   * then give the cashier an empty cart. The draft no longer stays as a tab.
   */
  async function parkActiveDraft() {
    if (cart.length === 0 || initialSourceInvoice || initialContext || parkingRef.current) return;
    const index = invoices.findIndex((draft) => draft.id === activeId);
    const draft = invoices[index];
    if (!draft) return;
    const nextDraft = makeInvoice(undefined, defaultDraftTaxRate);
    const parkedDone = () => {
      setError("");
      setHeldSaved(true);
      window.setTimeout(() => setHeldSaved(false), 3500);
    };

    // Quick lines cannot become a server draft: keep them parked on this device.
    if (draft.cart.some((line) => line.isQuickLine)) {
      const snapshot = parkPosDraftSnapshot(localStorage, storageScope, invoices, activeId, nextDraft, {
        taxDefaultRate: defaultDraftTaxRate,
      });
      if (!snapshot) {
        setError(t("pos.held.saveFailed"));
        return;
      }
      setInvoices(snapshot.drafts);
      setActiveId(nextDraft.id);
      parkedDone();
      return;
    }

    parkingRef.current = true;
    try {
      const held = { ...draft, heldAt: new Date().toISOString() };
      const payload = webDraftToSharedPayload(held, index, customerOptions as unknown as Record<string, unknown>[]);
      const response = await fetch("/api/pos/order-drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", draftId: draft.id, payload }),
      });
      if (!response.ok) {
        setError(t("pos.held.saveFailed"));
        return;
      }
      serverDraftIdsRef.current.delete(draft.id);
      setInvoices((list) => {
        const position = list.findIndex((item) => item.id === draft.id);
        if (position < 0) return list;
        const next = [...list];
        next.splice(position, 1, nextDraft);
        return ensureInvoiceFirst(next);
      });
      setActiveId(nextDraft.id);
      parkedDone();
    } catch {
      setError(t("pos.held.saveFailed"));
    } finally {
      parkingRef.current = false;
    }
  }

  function toggleAddMenu(anchor?: HTMLElement | null) {
    const rect = (anchor ?? addMenuButtonRef.current)?.getBoundingClientRect();
    if (rect) {
      // A draft menu opened from the mobile bottom sheet must remain in view.
      const menuHeight = 4 * 44 + 16;
      const below = rect.bottom + 6;
      setAddMenuPosition({
        top: below + menuHeight > window.innerHeight ? Math.max(8, rect.top - menuHeight - 6) : below,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 210)),
      });
    }
    setAddMenuOpen((open) => !open);
  }

  /** Đóng 1 tab; luôn giữ tối thiểu 1 đơn. */
  /**
   * The invoice opened from the URL (?sourceMode=edit|copy|return|merge) was
   * saved: leave that session for plain /pos. Keeping the old query would make
   * the next server render of this page (route refresh, server action while
   * adding a product) re-check the original invoice, which an edit has just
   * replaced, and show "Không thể sửa" over the new sale.
   */
  function finishSourceSession(draftId: string) {
    if (!initialSourceInvoice || draftId !== SOURCE_INV_ID) return;
    carryLiveDraftsRef.current = true;
    router.replace(Routes.POS, { scroll: false });
  }

  function closeInvoice(id: string, preserveServerDraft = false) {
    const closingDraft = invoices.find((invoice) => invoice.id === id);
    if (!preserveServerDraft && (closingDraft?.heldAt || serverDraftIdsRef.current.has(id))) {
      serverDraftIdsRef.current.delete(id);
      pendingDraftDeleteIdsRef.current.add(id);
      void fetch("/api/pos/order-drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", draftId: id }),
      }).then((response) => {
        if (response.ok) pendingDraftDeleteIdsRef.current.delete(id);
        else draftApiRetryPendingRef.current = true;
      }).catch(() => {
        draftApiRetryPendingRef.current = true;
      });
    }
    setInvoices((list) => {
      const closingFirstInvoice = list.length > 1 && list[0]?.id === id && (list[0].kind ?? "invoice") === "invoice";
      if (closingFirstInvoice) {
        setActiveId(id);
        return [makeInvoice(id, defaultDraftTaxRate), ...list.slice(1)];
      }
      const next = list.filter((i) => i.id !== id);
      const final = ensureInvoiceFirst(next.length > 0 ? next : [makeInvoice(undefined, defaultDraftTaxRate)]);
      if (id === activeId) setActiveId(final[Math.max(0, list.findIndex((i) => i.id === id) - 1)]?.id ?? final[0].id);
      return final;
    });
  }

  function draftDefaultLabel(inv: PosDraft, index: number) {
    const kind = inv.kind ?? "invoice";
    const ordinal = invoices.slice(0, index + 1).filter((item) => (item.kind ?? "invoice") === kind).length;
    if (inv.heldAt) return t("pos.held.item", { n: ordinal });
    if (inv.cameraQuote) return t("pos.draftTabs.cameraQuote", { n: ordinal });
    return t(`pos.draftTabs.${kind}`, { n: ordinal });
  }

  function draftDisplayLabel(inv: PosDraft, index: number) {
    return inv.displayName?.trim() || draftDefaultLabel(inv, index);
  }

  function openRenameDraft(inv: PosDraft, index: number) {
    setRenameDraftId(inv.id);
    setRenameDraftValue(inv.displayName?.trim() || draftDefaultLabel(inv, index));
  }

  function saveDraftName() {
    const name = renameDraftValue.trim();
    if (!renameDraftId || !name) return;
    setInvoices((list) => list.map((inv) => inv.id === renameDraftId ? { ...inv, displayName: name.slice(0, 60) } : inv));
    setRenameDraftId(null);
    setRenameDraftValue("");
  }

  function canChangeDraftKind(inv: PosDraft) {
    return canSwitchPosDraftKind({
      kind: inv.kind,
      hasSource: inv.source != null,
      isCameraQuote: inv.cameraQuote === true,
      isHeld: inv.heldAt != null,
    });
  }

  function openDraftKindPicker(inv: PosDraft) {
    if (!canChangeDraftKind(inv) || !isSwitchablePosDraftKind(inv.kind)) return;
    setDraftKindSelection(inv.kind);
    setDraftKindPickerId(inv.id);
  }

  async function applyDraftKindChange() {
    const draft = invoices.find((inv) => inv.id === draftKindPickerId);
    const nextKind = draftKindSelection;
    if (!draft || !canChangeDraftKind(draft) || draft.kind === nextKind) {
      setDraftKindPickerId(null);
      return;
    }

    setDraftKindPickerId(null);
    if (draft.cart.length > 0) {
      const approved = await confirm({
        title: t("pos.draftActions.changeTypeConfirmTitle"),
        description: t("pos.draftActions.changeTypeConfirmDescription", {
          from: t(`pos.draftActions.kind.${draft.kind}`),
          to: t(`pos.draftActions.kind.${nextKind}`),
          count: formatNumber(draft.cart.reduce((sum, line) => sum + line.quantity, 0)),
        }),
        cancelLabel: t("common.cancel"),
        confirmLabel: t("pos.draftActions.changeTypeConfirm"),
        variant: "warning",
      });
      if (!approved) return;
    }

    setInvoices((list) => list.map((inv) => {
      if (inv.id !== draft.id || !canChangeDraftKind(inv)) return inv;
      return switchPosDraftKind(inv, nextKind);
    }));
    setError("");
  }

  async function requestDeleteDraft(inv: PosDraft, index: number) {
    const label = draftDisplayLabel(inv, index);
    const itemCount = inv.cart.reduce((sum, line) => sum + line.quantity, 0);
    const onServer = Boolean(inv.heldAt) || serverDraftIdsRef.current.has(inv.id);
    if (itemCount <= 0) {
      if (invoices.length > 1 || onServer) closeInvoice(inv.id);
      else clearInvoice(inv.id);
      return;
    }
    const approved = await confirm({
      title: t("pos.draftActions.deleteTitle"),
      description: t("pos.draftActions.deleteDescriptionWithItems", { name: label, count: formatNumber(itemCount) }),
      cancelLabel: t("pos.draftActions.keep"),
      confirmLabel: t("pos.draftActions.delete"),
      variant: "destructive",
    });
    if (!approved) return;
    // A server draft is cancelled too; closing the last tab opens a fresh one.
    if (invoices.length > 1 || onServer) closeInvoice(inv.id);
    else clearInvoice(inv.id);
  }

  const customer = useMemo(
    () => customerOptions.find((c) => c.id === customerId) ?? null,
    [customerId, customerOptions]
  );
  // Price books end while the POS stays open.
  const [priceBookClock, setPriceBookClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setPriceBookClock(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const priceBookRules = useMemo(
    () => posPriceBookRules({ books: data.priceBooks, source: sourceInvoice, customerType: customer?.type, isReturn: isReturnDraft, now: priceBookClock }),
    [customer?.type, data.priceBooks, isReturnDraft, priceBookClock, sourceInvoice],
  );
  const invoiceBookName = priceBookRules.find(priceBook)?.name ?? "";
  const priceBookOptions = data.priceBooks
    .filter((book) => (book.isDefault ? "" : book.id) === priceBook || priceBookRules.canUse(book))
    .map((book) => ({ value: book.id, label: book.name }));
  const retainedPriceBookIds = useMemo(
    () => sourceInvoice && sourceInvoice.mode !== "copy" ? [...new Set((sourceInvoice.items ?? []).flatMap((item) => item.priceBookId || []))] : [],
    [sourceInvoice],
  );
  const [priceBookNotice, setPriceBookNotice] = useState("");
  const showPriceBookNotice = useCallback((message: string) => setPriceBookNotice(message), []);
  useEffect(() => {
    if (!priceBookNotice) return;
    const timer = window.setTimeout(() => setPriceBookNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [priceBookNotice]);
  const searchableProducts = useMemo(() => flattenProducts(data.products), [data.products]);
  const productById = useMemo(() => new Map(searchableProducts.map((product) => [product.id, product])), [searchableProducts]);
  const cameraQuoteProductGroups = useMemo(() => ({
    cards: CAMERA_QUOTE_CARD_SKUS.flatMap((sku) => searchableProducts.filter((product) => product.sku === sku)),
    installations: CAMERA_QUOTE_INSTALL_SKUS.flatMap((sku) => searchableProducts.filter((product) => product.sku === sku)),
    materials: searchableProducts.filter((product) => new Set<string>([
      ...CAMERA_QUOTE_MATERIAL_SKUS,
      ...CAMERA_QUOTE_DETAIL_MATERIAL_SKUS,
    ]).has(product.sku ?? "")),
  }), [searchableProducts]);
  const cameraQuoteDefaults = useMemo(
    () => resolveCameraQuoteDefaults(cameraQuoteProductGroups, cameraQuoteSettings),
    [cameraQuoteProductGroups, cameraQuoteSettings],
  );
  const cameraPackages = active.cameraPackages ?? [];

  const cameraPackagesToCart = useCallback((packages: CameraQuotePackage[]) => {
    return packages.flatMap((pkg, packageIndex) => {
      const packageItems = [
        { productId: pkg.cameraId, quantity: pkg.quantity },
        { productId: pkg.cardId, quantity: pkg.quantity },
        { productId: pkg.installationId, quantity: pkg.quantity },
        ...pkg.materialLines.map((line) => ({ productId: line.productId, quantity: pkg.quantity * line.quantity })),
      ];
      return packageItems.flatMap((item, itemIndex) => {
        const product = productById.get(item.productId);
        if (!product) return [];
        const baseUnitPrice = unitPriceFor(product, null, priceBook, data.priceBooks);
        return [{
          key: `camera-${pkg.key}-${itemIndex}`,
          product,
          unitName: product.baseUnit,
          unitMultiplier: 1,
          unitPrice: cameraQuotePrice(item.productId, baseUnitPrice, cameraQuoteSettings),
          quantity: item.quantity,
          note: t("pos.cameraQuote.packageNote", { n: String(packageIndex + 1).padStart(2, "0") }),
        }];
      });
    });
  }, [cameraQuoteSettings, productById, priceBook, t, data.priceBooks]);

  function setCameraPackages(packages: CameraQuotePackage[]) {
    const nextCart = cameraPackagesToCart(packages);
    if (nextCart.some((line) => !Number.isFinite(line.unitPrice))) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    patchActive({ cameraPackages: packages, cart: nextCart });
  }

  useEffect(() => {
    if (!initialContext?.cameraQuote || !active.cameraQuote || active.cameraPackages?.length || !active.cameraInitialId) return;
    const camera = productById.get(active.cameraInitialId);
    const profile = camera ? cameraQuoteInstallationProfile(camera.name, {}) : "indoor";
    const profileProducts = cameraQuoteProfileProducts(cameraQuoteDefaults, profile);
    const card = cameraQuoteDefaults.defaultCard;
    const installation = profileProducts.installation;
    const material = profileProducts.material;
    if (!camera || !card || !installation || !material) return;
    const packages: CameraQuotePackage[] = [{
      key: `camera-package-${Date.now()}`,
      cameraId: camera.id,
      cardId: card.id,
      installationId: installation.id,
      materialLines: [{ productId: material.id, quantity: 1 }],
      quantity: 1,
    }];
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) patchActive({ cameraPackages: packages, cart: cameraPackagesToCart(packages), cameraInitialId: undefined });
    });
    return () => { cancelled = true; };
  }, [active.cameraInitialId, active.cameraPackages?.length, active.cameraQuote, initialContext?.cameraQuote, productById, cameraQuoteDefaults, patchActive, cameraPackagesToCart]);

  // ===== offline (Mức A) =====
  // Per-browser switch. Off: orders call the server action directly; nothing
  // new is queued. Previously queued orders are still drained below.
  const offlineSyncEnabled = useOfflineSyncEnabled();
  // Save what this server render gave the POS, so a later cold launch without
  // a server can open the same screen from the device (see /offline).
  useEffect(() => {
    if (!offlineBoot || !offlineSyncEnabled) return;
    const timer = window.setTimeout(() => {
      void savePosBootSnapshot({
        scopeId: storageScope,
        userId: offlineBoot.userId,
        props: {
          storageScope,
          storeId,
          syncRelayEnabled,
          canRecoverLegacyOutbox,
          data,
          orderPrintTemplates,
          quotePrintTemplates,
          bookingPrintTemplates,
          returnPrintTemplates,
          posPrefs,
          taxPrefs,
          cameraQuoteSettings,
        },
      }).then((saved) => { if (saved) warmOfflineShell(); });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [offlineBoot, offlineSyncEnabled, storageScope, storeId, syncRelayEnabled, canRecoverLegacyOutbox, data, orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates, posPrefs, taxPrefs, cameraQuoteSettings]);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [legacyOutboxCount, setLegacyOutboxCount] = useState(0);
  const [pricingConflicts, setPricingConflicts] = useState(0);
  const [aiUnresolvedItems, setAiUnresolvedItems] = useState<PosAiUnresolvedItem[]>([]);
  const [aiQuickOpen, setAiQuickOpen] = useState(false);
  const [aiHighlightedProductIds, setAiHighlightedProductIds] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [heldSaved, setHeldSaved] = useState(false);

  useEffect(() => {
    if (!canRecoverLegacyOutbox) return;
    let cancelled = false;
    void getQuarantinedOutboxCount().then((count) => {
      if (!cancelled) setLegacyOutboxCount(count);
    });
    return () => { cancelled = true; };
  }, [canRecoverLegacyOutbox]);

  async function exportLegacyOutboxRecoveryCopy() {
    const records = await getQuarantinedOutbox();
    setLegacyOutboxCount(records.length);
    if (records.length === 0) return;

    const blob = new Blob([
      JSON.stringify({
        format: "lumapos-legacy-offline-outbox-v1",
        exportedAt: new Date().toISOString(),
        warning: t("pos.offline.legacyOutboxExportWarning"),
        records,
      }, null, 2),
    ], { type: "application/json" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `lumapos-legacy-offline-orders-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
  }

  /** Khi chỉ có một tab, nút X sẽ làm trống hóa đơn thay vì đóng tab. */
  function clearInvoice(id: string) {
    setInvoices((list) => list.map((inv) => {
      if (inv.id !== id) return inv;
      const next = makeDraft(id, inv.kind ?? "invoice", defaultDraftTaxRate);
      next.cameraQuote = inv.cameraQuote;
      return next;
    }));
    setActiveId(id);
    setError("");
    setAiUnresolvedItems([]);
    setAiHighlightedProductIds([]);
  }

  const costPriceBookIds = useMemo(
    () => data.priceBooks.filter((book) => book.costBased).map((book) => book.id),
    [data.priceBooks],
  );
  const catalogProducts = productCatalog.products;
  /** Live stock for cart lines: a reopened cart keeps the product as it was when added. */
  const currentStockById = useMemo(() => {
    const stockById = new Map<string, number>();
    const warehouseId = data.warehouse?.id;
    if (!warehouseId || sourceInvoice) return stockById;
    const cartIds = new Set(cart.map((line) => line.product.id));
    for (const product of catalogProducts) {
      if (cartIds.has(product.id) && !product.isVariantParent) {
        stockById.set(product.id, getCatalogWarehouseStock(product, warehouseId));
      }
    }
    return stockById;
  }, [cart, catalogProducts, data.warehouse?.id, sourceInvoice]);
  const heldStockById = useMemo(() => sourceStockByProduct(sourceInvoice), [sourceInvoice]);
  const stockLines = usePosStockLines();
  // Inventory sync includes inactive/draft/archived products. POS must not
  // surface them as sale choices, even when their SKU or barcode matches.
  const sellableCatalogProducts = useMemo(
    () => catalogProducts.filter(isCatalogProductSellable),
    [catalogProducts],
  );
  const catalogChildrenByParentId = useMemo(() => {
    const childrenByParentId = new Map<string, ProductCatalogItem[]>();
    for (const product of sellableCatalogProducts) {
      if (!product.parentProductId) continue;
      const siblings = childrenByParentId.get(product.parentProductId) ?? [];
      siblings.push(product);
      childrenByParentId.set(product.parentProductId, siblings);
    }
    return childrenByParentId;
  }, [sellableCatalogProducts]);
  const catalogSearchResultsRef = useRef<{
    catalog: readonly ProductCatalogItem[];
    tokens: readonly string[];
    products: readonly ProductCatalogItem[];
  } | null>(null);
  useEffect(() => {
    if (catalogSearchResultsRef.current?.catalog !== catalogProducts) {
      catalogSearchResultsRef.current = null;
    }
    if (sellableCatalogProducts.length > 0) return prepareProductCatalogSearchIndex(sellableCatalogProducts);
  }, [catalogProducts, sellableCatalogProducts]);
  const catalogPosSearchCache = useMemo(() => ({
    products: new WeakMap<ProductCatalogItem, PosProduct>(),
    units: new WeakMap<PosProduct, readonly PosSearchUnitResult<PosProduct>[]>(),
    rankFacts: new WeakMap<PosProduct, WeakMap<(product: PosProduct) => string, Map<boolean, PosSearchRankFacts>>>(),
    catalog: sellableCatalogProducts,
    childrenByParentId: catalogChildrenByParentId,
    costPriceBookIds,
    warehouseId: data.warehouse?.id ?? null,
  }), [catalogChildrenByParentId, sellableCatalogProducts, costPriceBookIds, data.warehouse?.id]);
  const cachedPosSearchProducts = useCallback((query: string) => {
    const tokens = searchTokens(query);
    const previous = catalogSearchResultsRef.current;
    const candidates = previous?.catalog === catalogProducts && narrowsSearch(previous.tokens, tokens)
      ? previous.products
      : sellableCatalogProducts;
    const matches = tokens.length > 0
      ? searchProductCatalog(candidates, query, { limit: candidates.length, sort: productCatalog.defaultSort })
      : sortProductsBySort(candidates, productCatalog.defaultSort);
    catalogSearchResultsRef.current = { catalog: catalogProducts, tokens, products: matches };

    return matches.map((product) => {
      const cached = catalogPosSearchCache.products.get(product);
      if (cached) return cached;

      const posProduct = catalogItemToPosProduct(
        product,
        catalogPosSearchCache.catalog,
        catalogPosSearchCache.warehouseId,
        catalogPosSearchCache.costPriceBookIds,
        catalogPosSearchCache.childrenByParentId,
      );
      catalogPosSearchCache.products.set(product, posProduct);
      return posProduct;
    });
  }, [catalogPosSearchCache, catalogProducts, productCatalog.defaultSort, sellableCatalogProducts]);
  const sortSearchProducts = useCallback(
    (products: readonly PosProduct[]) => sortProductsBySort(products, productCatalog.defaultSort),
    [productCatalog.defaultSort],
  );
  const browseSearchResults = useMemo(() => {
    const products = productCatalog.snapshot
      ? sortProductsBySort(sellableCatalogProducts, productCatalog.defaultSort).map((product) =>
          catalogItemToPosProduct(
            product,
            catalogPosSearchCache.catalog,
            catalogPosSearchCache.warehouseId,
            catalogPosSearchCache.costPriceBookIds,
            catalogPosSearchCache.childrenByParentId,
          ),
        )
      : sortSearchProducts(data.products);
    return expandPosSearchUnitResults(sortSearchProducts(products));
  }, [catalogPosSearchCache, data.products, productCatalog.defaultSort, productCatalog.snapshot, sellableCatalogProducts, sortSearchProducts]);
  const loadPosSearchResults = useCallback((query: string): readonly PosSearchUnitResult<PosProduct>[] | Promise<readonly PosSearchUnitResult<PosProduct>[]> => {
    // Search ranking stays primary; the configured sort breaks equal-relevance ties.
    const formatResults = (products: readonly PosProduct[]) => rankProductSearchUnitResults(
      expandPosSearchUnitResults(products),
      query,
      productDisplayName,
      { sellableOnly: true },
    );
    const getCatalogResults = () => {
      const products = cachedPosSearchProducts(query);
      const unitResults = products.flatMap((product) => {
        const cached = catalogPosSearchCache.units.get(product);
        if (cached) return cached;
        const expanded = expandPosSearchUnitResults([product]);
        catalogPosSearchCache.units.set(product, expanded);
        return expanded;
      });
      return rankProductSearchUnitResults(unitResults, query, productDisplayName, {
        sellableOnly: true,
        factsCache: catalogPosSearchCache.rankFacts,
      });
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return hasPosPriceComparison ? [] : getCatalogResults();
    }
    if (!hasPosPriceComparison && catalogProducts.length > 0) {
      return getCatalogResults();
    }

    return searchPosProducts(query, {
      priceCondition: hasPosPriceComparison ? posPriceCondition : undefined,
      priceAgainst: hasPosPriceComparison ? posPriceAgainst : undefined,
      priceBookId: hasPosPriceComparison ? effectivePosPriceBookId : undefined,
      retainedPriceBookIds,
    }).then(formatResults).catch(() => hasPosPriceComparison ? [] : getCatalogResults());
  }, [cachedPosSearchProducts, catalogPosSearchCache, catalogProducts, effectivePosPriceBookId, hasPosPriceComparison, posPriceAgainst, posPriceCondition, retainedPriceBookIds]);

  const syncingRef = useRef(false);
  async function refreshOutboxSummary() {
    const remain = await getOutbox(storageScope);
    setPending(remain.filter((item) => !item.failed).length);
    setPricingConflicts(countPosPricingConflicts(remain));
  }

  async function flushOutbox() {
    if (!syncRelayEnabled || syncingRef.current || !navigator.onLine) return;
    const items = (await getOutbox(storageScope)).filter((x) => !x.failed);
    if (items.length === 0) return;
    syncingRef.current = true; setSyncing(true);
    try {
      const deviceId = getOrCreateSyncDeviceId();
      for (const it of items) {
        if (!navigator.onLine) break;
        let eventId = it.eventId;
        try {
          if (!eventId) {
            eventId = await stableSyncEventId(it.localId);
            await storeRelayEventId(storageScope, it.localId, eventId);
          }
          if (!it.relayPosition) {
            const submission = await submitSyncRelayEvent({
              eventId,
              storeId,
              deviceId,
              payload: it.payload as Parameters<typeof createOrder>[0],
            });
            if (submission.eventId !== eventId) throw new Error("SYNC_EVENT_ID_MISMATCH");
            await storeRelaySubmission(storageScope, it.localId, eventId, submission.position);
          }
        } catch (error) {
          if (error instanceof SyncRelayRequestError
            && error.statusCode >= 400
            && error.statusCode < 500
            && ![401, 408, 425, 429].includes(error.statusCode)) {
            await markFailed(storageScope, it.localId, error.message);
            continue;
          }
          break;
        }
      }

      if (navigator.onLine) {
        const submitted = (await getOutbox(storageScope)).filter((item) => !item.failed && item.eventId && item.relayPosition);
        const receipts = await fetchSyncRelayReceipts(storeId, submitted.map((item) => item.eventId!));
        const receiptById = new Map(receipts.map((receipt) => [receipt.eventId, receipt]));
        for (const item of submitted) {
          const receipt = item.eventId ? receiptById.get(item.eventId) : undefined;
          if (!receipt) continue;
          if (receipt.status === "accepted") {
            await removeOutbox(storageScope, item.localId);
            void productCatalog.refresh();
          } else if (receipt.status === "rejected" || receipt.status === "conflict") {
            await markFailed(storageScope, item.localId, receipt.errorCode || "SYNC_COMMAND_REJECTED");
          }
        }
      }
    } catch {
      // Keep queued commands durable and retry on the next online/focus interval.
    } finally {
      await refreshOutboxSummary();
      setSyncing(false); syncingRef.current = false;
    }
  }

  // Product Catalog được provider toàn app đồng bộ; POS chỉ theo dõi online + outbox.
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setOnline(navigator.onLine);
      getOutbox(storageScope).then((o) => {
        if (!cancelled) {
          setPending(o.filter((x) => !x.failed).length);
          setPricingConflicts(countPosPricingConflicts(o));
        }
      });
      flushOutbox();
    });
    const on = () => { setOnline(true); flushOutbox(); };
    const off = () => setOnline(false);
    const onFocus = () => { if (navigator.onLine) flushOutbox(); };
    const syncTimer = window.setInterval(onFocus, 15_000);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(syncTimer);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("focus", onFocus);
    };
    // Chỉ đăng ký listener một lần; flushOutbox dùng state khởi tạo và tự chống chạy trùng.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function usesCompanyPrice(l: CartLine) {
    return data.priceBooks.find((book) => book.id === (l.priceBook ?? priceBook))?.systemType === "list";
  }

  /** Giá công ty và chiết khấu nhập tay được áp dụng trực tiếp theo dòng. */
  function effPrice(l: CartLine): { price: number; pct: number } {
    if (l.manualPrice || (l.lineDiscount ?? 0) > 0 || (l.lineDiscountValue ?? 0) > 0 || usesCompanyPrice(l)) {
      const { sellPrice: price } = resolveLinePriceEditor(createLinePriceEditorState(l.unitPrice, l.lineDiscount ?? 0, l.lineDiscountMode, l.lineDiscountValue));
      const pct = l.lineDiscountMode === "pct" ? Math.min(100, l.lineDiscountValue ?? 0) : l.unitPrice > 0 ? Math.round((1 - price / l.unitPrice) * 100) : 0;
      return { price, pct };
    }
    return { price: l.unitPrice, pct: 0 };
  }

  /** Sửa giá/giảm giá 1 dòng (từ popup). */
  function applyLinePrice(key: string, linePriceBook: PriceBook | undefined, unitPrice: number, lineDiscount: number, free: boolean, lineDiscountMode: LineDiscountMode, lineDiscountValue: number) {
    const target = cart.find((line) => line.key === key);
    const requestedPriceBook = linePriceBook ?? priceBook;
    const selectedPrice = target
      ? resolveSelectedPosUnitPrice(target.product, target.unitName, requestedPriceBook, data.priceBooks)
      : null;
    if (target && !selectedPrice) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    setCart((c) => c.map((l) =>
      {
        if (l.key !== key) return l;
        const listing = selectedPrice!;
        const listedPrice = listing.price;
        const effectiveLinePriceBook = listing.priceBookId === requestedPriceBook ? linePriceBook : listing.priceBookId;
        const nextUnitPrice = Math.max(0, unitPrice);
        const nextDiscount = Math.max(0, lineDiscount);
        if (free) {
          return {
            ...l,
            priceBook: effectiveLinePriceBook,
            unitPrice: 0,
            lineDiscount: 0,
            lineDiscountMode: "vnd",
            lineDiscountValue: 0,
            manualPrice: true,
            freeRestore: l.freeRestore ?? {
              unitPrice: l.unitPrice || listedPrice,
              lineDiscount: l.lineDiscount ?? 0,
              lineDiscountMode: l.lineDiscountMode,
              lineDiscountValue: l.lineDiscountValue,
              priceBook: l.priceBook,
            },
          };
        }
        return {
          ...l,
          priceBook: effectiveLinePriceBook,
          unitPrice: nextUnitPrice,
          lineDiscount: nextDiscount,
          lineDiscountMode,
          lineDiscountValue,
          manualPrice: nextUnitPrice !== listedPrice,
          freeRestore: undefined,
        };
      }
    ));
  }

  function applyCompanyDiscount(value: number, mode: LineDiscountMode) {
    setCart((lines) => lines.map((line) => {
      if (!usesCompanyPrice(line) || line.unitPrice === 0) return line;
      const discount = resolveLinePriceEditor(createLinePriceEditorState(line.unitPrice, 0, mode, value));
      return { ...line, lineDiscount: discount.lineDiscount, lineDiscountMode: discount.lineDiscountMode, lineDiscountValue: discount.lineDiscountValue };
    }));
  }

  // Returning from an invoice refunds what the goods really cost the customer
  // (order discount off, VAT on), worked out exactly as the server records it.
  const refundBasis = isReturnDraft ? active.source?.refundBasis ?? null : null;
  const invoiceRefund = refundBasis
    ? calculateRefund(refundBasis, pickReturnLines(refundBasis, cart.map((line) => ({
        productId: line.product.id, unitName: line.unitName, quantity: line.quantity,
      }))).picks)
    : null;
  const subtotal = invoiceRefund?.subtotal ?? cart.reduce((s, l) => s + posLineTotal(l.quantity, effPrice(l).price), 0);
  const orderedBaseQuantityByProduct = useMemo(() => {
    const quantities = new Map<string, number>();
    for (const line of cart) {
      quantities.set(
        line.product.id,
        (quantities.get(line.product.id) ?? 0) + line.quantity * line.unitMultiplier,
      );
    }
    return quantities;
  }, [cart]);
  const returnQuantity = cart.reduce((sum, line) => sum + line.quantity, 0);
  const hasReturnQuantity = returnQuantity > 0;
  const discountVnd = isReturnDraft ? invoiceRefund?.discount ?? 0 : discountMode === "pct" ? Math.round(subtotal * discountInput / 100) : discountInput;
  const taxEnabled = taxPrefs.vatTreatment === "taxable"
    && (taxPrefs.autoApplyDefaultVat || taxRate > 0);
  const taxBreakdown = calculateTaxBreakdown({
    lines: cart.map((line) => ({
      total: posLineTotal(line.quantity, effPrice(line).price),
      vatRate: taxEnabled
        ? line.product.vatRate == null ? null : Number(line.product.vatRate)
        : 0,
    })),
    discount: discountVnd,
    fallbackVatRate: taxEnabled ? taxRate : 0,
    priceIncludesTax: taxPrefs.priceIncludesTax,
  });
  const taxAmount = isReturnDraft ? invoiceRefund?.tax ?? 0 : taxBreakdown.tax;
  const total = isReturnDraft ? invoiceRefund?.total ?? subtotal : Math.max(0, taxBreakdown.totalAfterTax + shippingFee);
  const mixedTaxRates = taxBreakdown.rates.length > 1;
  // Editing a paid invoice keeps what was collected; the cashier only enters
  // money collected now (backend resolveEditSettlement mirrors this).
  const isPaidInvoiceEdit = isInvoiceDraft && sourceInvoice?.mode === "edit" && (sourceInvoice.amountPaid ?? 0) > 0;
  // One choice for any money above the total (KiotViet "Tiền thừa trả khách"):
  // customers keep it as credit by default, walk-in sales always get it back.
  // It covers both money typed above the total and, when an edit lowers the
  // total, money already collected above the new total.
  const overpayChoice: OverpayChoice = customerId ? overpayChoiceInput ?? "credit" : "change";
  const settlement = editSettlement({
    total,
    alreadyPaid: isPaidInvoiceEdit ? sourceInvoice?.amountPaid ?? 0 : 0,
    hasCustomer: Boolean(customerId),
    choice: overpayChoice === "change" ? "refund" : "credit",
  });
  const amountDue = settlement.due;
  // Editing a paid invoice, the field holds the invoice's total paid (like
  // KiotViet "Khách đã trả"): prefilled with what was collected plus what is
  // still due. Only the part above the collected money is a new payment.
  const paidOffset = isPaidInvoiceEdit ? settlement.alreadyPaid : 0;
  const paidFieldDefault = paidOffset + amountDue;
  const paidFieldValue = paidInput ?? paidFieldDefault;
  const paidBelowCollected = isPaidInvoiceEdit && payMethod !== "credit" && paidFieldValue < paidOffset - 0.5;
  const paid = payMethod === "credit" ? 0 : Math.max(0, paidFieldValue - paidOffset);
  const payableAmount = Math.min(Math.max(0, paid), amountDue);
  const remaining = Math.max(0, amountDue - paid);
  // Paid total printed on the edited invoice (carried + new − refunded).
  const invoicePaidTotal = settlement.alreadyPaid + payableAmount - settlement.refund;
  // New money above what is due (sent as payment.excess).
  const overpaid = isInvoiceDraft && payMethod !== "credit"
    ? Math.max(0, paid - amountDue)
    : 0;
  // The invoice's total paid as entered, and everything above its total.
  const enteredTotalPaid = paidOffset + paid;
  const excessOverTotal = isInvoiceDraft ? Math.max(0, enteredTotalPaid - total) : 0;
  // The unpaid part becomes debt, so it needs a saved customer. Existing invoices being edited keep theirs.
  const partialNeedsCustomer = isInvoiceDraft && payMethod !== "credit" && remaining > 0 && !customerId
    && sourceInvoice?.mode !== "edit" && sourceInvoice?.mode !== "draft_edit";
  const owedNotice = payMethod === "credit" || remaining <= 0
    ? null
    : partialNeedsCustomer ? t("pos.errors.partialNeedsCustomer") : t("pos.willOweAmount", { amount: formatCurrency(remaining) });

  function persistPosPrintSettings(templates: PosPrintTemplateSelections) {
    try {
      localStorage.setItem(scopedStorageKey(PRINT_SETTINGS_KEY, storageScope), JSON.stringify({ templates } satisfies SavedPosPrintSettings));
    } catch { /* localStorage unavailable */ }
  }

  function changePrintTemplate(templateId: string) {
    const template = activePrintTemplates.find((candidate) => candidate.id === templateId);
    if (!template) return;
    const nextTemplates = { ...selectedPrintTemplateIds, [activePrintDocType]: template.id };
    setSelectedPrintTemplateIds(nextTemplates);
    persistPosPrintSettings(nextTemplates);
  }

  function startPrint(job: PosPrintJob) {
    if (phone) {
      setPreviewJob(job);
      return;
    }
    printNow(job);
  }

  function printNow(job: PosPrintJob) {
    setPrintJob(job);
    setPrintSize(job.template.paperDefault);
  }

  function renderPrintDoc(job: PosPrintJob, size: PaperSize) {
    return (
      <PrintDoc
        template={job.template}
        size={size}
        title={job.title}
        code={job.code}
        date={job.date}
        partyLabel={t("orders.cols.customer")}
        partyName={job.partyName}
        partyPhone={job.partyPhone}
        projectName={job.projectName || null}
        sellerLabel={t("orders.detail.seller")}
        items={job.items}
        totals={[
          { label: t("pos.subtotal"), value: job.totals.subtotal, kind: "subtotal" },
          ...(job.totals.discount > 0 ? [{ label: t("pos.discount"), value: job.totals.discount, negative: true, kind: "discount" as const }] : []),
          ...(shouldShowPrintTax(job.template.options, job.totals.tax) ? [{ label: t("pos.tax"), value: job.totals.tax, ratePercent: job.totals.taxRate, kind: "tax" as const }] : []),
          ...(job.totals.shipping > 0 ? [{ label: t("pos.shipping"), value: job.totals.shipping, kind: "shipping" as const }] : []),
        ]}
        grandTotalLabel={t(job.template.docType === "return" ? "returns.totalRefund" : "print.grandTotal")}
        grandTotal={job.grandTotal}
        paymentQr={job.paymentQr}
        afterTotals={job.template.options.showDebt && job.showPaymentTotals
          ? [
              { label: t("print.paid"), value: job.paid },
              ...(job.isTemporarySlip || job.remaining > 0
                ? [{ label: t("print.remaining"), value: job.remaining, bold: true }]
                : []),
            ]
          : []}
        inWordsLabel={t("print.inWords")}
        signatures={[t("print.buyerSign"), t("print.delivererSign"), t("print.sellerSign")]}
        signHint={t("print.signHint")}
        note={job.note}
        cols={{
          index: t("print.index"),
          product: t("orders.cols.product"),
          unit: t("orders.cols.unit"),
          qty: t(job.template.docType === "return" ? "returns.cols.returnNow" : "orders.cols.qty"),
          unitPrice: t("orders.cols.unitPrice"),
          discount: t("orders.cols.discount"),
          lineTotal: t("orders.cols.lineTotal"),
        }}
      />
    );
  }

  function buildPrintJob(input: { template: PrintTemplate; title: string; code: string; paymentQr?: PrintPaymentQr | null; isTemporarySlip?: boolean; shareHref?: string | null }): PosPrintJob {
    const printLines = isReturnDraft ? cart.filter((line) => line.quantity > 0) : cart;
    return {
      template: input.template,
      title: input.title,
      code: input.code,
      shareHref: input.shareHref ?? null,
      date: (saleTime ? new Date(saleTime) : new Date()).toISOString(),
      partyName: customer?.name ?? t("pos.walkInCustomer"),
      partyPhone: customer?.phone,
      projectName: projectName || null,
      items: printLines.map((line) => {
        const effective = effPrice(line);
        return {
          id: line.key,
          name: line.product.name,
          variantName: line.product.variantName,
          specs: line.product.specs,
          unitName: line.unitName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: Math.max(0, line.unitPrice * line.quantity - posLineTotal(line.quantity, effective.price)),
          lineDiscountMode: line.lineDiscountMode,
          lineDiscountValue: line.lineDiscountValue,
          total: posLineTotal(line.quantity, effective.price),
          note: line.note?.trim() || null,
        };
      }),
      totals: {
        subtotal,
        discount: discountVnd,
        tax: taxAmount,
        taxRate: isReturnDraft || mixedTaxRates ? undefined : taxBreakdown.rates[0] ?? taxRate,
        shipping: shippingFee,
      },
      grandTotal: total,
      paid: isInvoiceDraft ? invoicePaidTotal + (overpayChoice === "credit" ? overpaid : 0) : 0,
      remaining: isInvoiceDraft ? remaining : total,
      note: orderNote?.trim() || null,
      payMethod: isInvoiceDraft ? payMethod : "credit",
      isTemporarySlip: input.isTemporarySlip === true,
      showPaymentTotals: isInvoiceDraft,
      paymentQr: input.paymentQr !== undefined ? input.paymentQr : buildPrintPaymentQr({
        enabled: input.template.options.showPaymentQr,
        alwaysShow: input.template.options.alwaysShowPaymentQr,
        account: resolvePrintPaymentQrAccount(input.template.options, data.defaultBankAccount),
        amount: remaining > 0 ? remaining : undefined,
        reference: formatPrintPaymentReference(input.template.options.paymentQrContentTemplate, input.code),
        labels: {
          title: t("pos.sepay.title"),
          bank: t("pos.sepay.bank"),
          account: t("pos.sepay.account"),
          name: t("pos.sepay.name"),
          reference: t("pos.sepay.reference"),
        },
      }),
    };
  }

  const addToCart = useCallback((p: PosProduct, selectedUnitName?: string | null) => {
    if (!canAddCatalogProducts) return;
    if (p.isVariantParent) {
      setVariantParent(p);
      return;
    }
    const unitName = selectedUnitName == null
      ? defaultPosSellableUnitName(p.baseUnit, p.baseUnitDirectSale, p.units)
      : selectedUnitName;
    if (unitName == null || !isPosUnitSellable(p.baseUnit, p.baseUnitDirectSale, p.units, unitName)) {
      setError(t("pos.errors.unitUnavailable"));
      return;
    }
    const unit = resolvePosCartUnit(p.baseUnit, p.units, unitName);
    const selectedPrice = resolvePosUnitPrice(p, unit.alternateUnit, priceBook, data.priceBooks);
    if (!selectedPrice) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    const outside = priceBookRules.outsideRule(priceBook, p);
    if (outside === "block") {
      showPriceBookNotice(t("pos.priceBookRules.outsideBlocked", { name: p.name, book: invoiceBookName }));
      return;
    }
    setError("");
    showPriceBookNotice(outside === "warn" ? t("pos.priceBookRules.outsideWarn", { name: p.name, book: invoiceBookName }) : "");
    setCart((c) => {
      return upsertPosCartLine<CartLine>(
        c,
        (line) => line.product.id === p.id && line.unitName === unit.unitName && (line.priceBook ?? priceBook) === selectedPrice.priceBookId,
        () => ({
          key: `${p.id}-${Date.now()}`,
          product: p,
          unitName: unit.unitName,
          unitMultiplier: unit.unitMultiplier,
          unitPrice: selectedPrice.price,
          quantity: 1,
          priceBook: selectedPrice.priceBookId === priceBook ? undefined : selectedPrice.priceBookId,
        }),
        (line) => ({ ...line, quantity: line.quantity + 1 }),
      );
    });
  }, [canAddCatalogProducts, data.priceBooks, invoiceBookName, priceBook, priceBookRules, setCart, setVariantParent, showPriceBookNotice, t]);

  const addQuantityToCart = useCallback((p: PosProduct, quantity: number) => {
    if (!canAddCatalogProducts) return;
    const safeQuantity = positiveQuantityOrDefault(quantity);
    const unitName = defaultPosSellableUnitName(p.baseUnit, p.baseUnitDirectSale, p.units);
    if (unitName == null) {
      setError(t("pos.errors.unitUnavailable"));
      return;
    }
    const unit = resolvePosCartUnit(p.baseUnit, p.units, unitName);
    const selectedPrice = resolvePosUnitPrice(p, unit.alternateUnit, priceBook, data.priceBooks);
    if (!selectedPrice) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    const outside = priceBookRules.outsideRule(priceBook, p);
    if (outside === "block") {
      showPriceBookNotice(t("pos.priceBookRules.outsideBlocked", { name: p.name, book: invoiceBookName }));
      return;
    }
    setError("");
    showPriceBookNotice(outside === "warn" ? t("pos.priceBookRules.outsideWarn", { name: p.name, book: invoiceBookName }) : "");
    setCart((c) => {
      return upsertPosCartLine<CartLine>(
        c,
        (line) => line.product.id === p.id && line.unitName === unit.unitName && (line.priceBook ?? priceBook) === selectedPrice.priceBookId,
        () => ({
          key: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product: p,
          unitName: unit.unitName,
          unitMultiplier: unit.unitMultiplier,
          unitPrice: selectedPrice.price,
          quantity: safeQuantity,
          priceBook: selectedPrice.priceBookId === priceBook ? undefined : selectedPrice.priceBookId,
        }),
        (line) => ({ ...line, quantity: line.quantity + safeQuantity }),
      );
    });
  }, [canAddCatalogProducts, invoiceBookName, priceBook, priceBookRules, setCart, showPriceBookNotice, t, data.priceBooks]);

  const applyRawAiCartItems = useCallback(async (rawItems: unknown[], payload?: Record<string, unknown>) => {
    const { matched, unresolved } = await resolveAiCartDraftItems(
      rawItems,
      searchableProducts,
      async (query) => flattenProducts(await searchPosProducts(query)),
    );
    setAiUnresolvedItems(unresolved);
    if (matched.length === 0) return false;
    for (const line of matched) addQuantityToCart(line.product, line.quantity);
    const productIds = [...new Set(matched.map((line) => line.product.id))];
    setAiHighlightedProductIds(productIds);
    window.setTimeout(() => {
      setAiHighlightedProductIds((current) => current.filter((id) => !productIds.includes(id)));
    }, 3600);
    if (payload) {
      const payment = payload.payment && typeof payload.payment === "object" ? payload.payment as Record<string, unknown> : {};
      patchActive({
        customerId: typeof payload.customerId === "string" ? payload.customerId : "",
        discountInput: Number(payload.discount) || 0,
        discountMode: "vnd",
        taxRate: Number(payload.taxRate) || 0,
        shippingFee: Number(payload.shippingFee) || 0,
        payMethod: payment.method === "credit" || payment.method === "bank_transfer" || payment.method === "cash" ? payment.method : "cash",
        paidInput: Number(payment.amount) || null,
        note: typeof payload.note === "string" ? payload.note : undefined,
      });
    }
    setMobileView("cart");
    setBrowsing(false);
    setSearch("");
    return true;
  }, [addQuantityToCart, patchActive, searchableProducts, setAiHighlightedProductIds, setAiUnresolvedItems, setMobileView, setBrowsing]);

  function applyAiCartPreview(preview: AiActionPreview) {
    if (preview.intent !== "pos_voice_cart_draft" && preview.intent !== "pos_image_cart_draft") return;
    const payload = preview.action.payload;
    const rawItems = [
      ...(Array.isArray(payload.items) ? payload.items : []),
      ...(Array.isArray(payload.unresolvedItems) ? payload.unresolvedItems : []),
    ];
    void applyRawAiCartItems(rawItems);
  }

  useEffect(() => {
    const onAiCartDraft = (event: Event) => {
      const detail = (event as CustomEvent<{ items?: unknown; payload?: Record<string, unknown> }>).detail;
      const payload = detail?.payload && typeof detail.payload === "object" ? detail.payload : {};
      const rawItems = [
        ...(Array.isArray(detail?.items) ? detail.items : []),
        ...(Array.isArray(payload.unresolvedItems) ? payload.unresolvedItems : []),
      ];
      void applyRawAiCartItems(rawItems);
    };
    window.addEventListener("luma:pos-ai-cart-draft", onAiCartDraft);
    return () => window.removeEventListener("luma:pos-ai-cart-draft", onAiCartDraft);
  }, [applyRawAiCartItems]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("aiDraft") !== "1") return;
    let cancelled = false;
    queueMicrotask(() => {
      void (async () => {
        if (cancelled) return;
        let stored: PosAiCartDraftPayload | null = null;
        try {
          stored = JSON.parse(localStorage.getItem(scopedStorageKey(AI_POS_DRAFT_KEY, storageScope)) ?? "null") as PosAiCartDraftPayload | null;
        } catch {
          stored = null;
        }
        const storedItems = Array.isArray(stored?.items) ? stored.items : [];
        const payload = stored?.payload && typeof stored.payload === "object" ? stored.payload : {};
        const payloadUnresolvedItems = Array.isArray(payload.unresolvedItems) ? payload.unresolvedItems : [];
        const rawItems = storedItems.length > 0 ? [...storedItems, ...payloadUnresolvedItems] : aiProductDraftItemsFromQuery(params);
        if (rawItems.length > 0) hydratedScopeRef.current = storageScope;
        const consumed = await applyRawAiCartItems(rawItems, payload);
        if (consumed) localStorage.removeItem(scopedStorageKey(AI_POS_DRAFT_KEY, storageScope));
        params.delete("aiDraft");
        params.delete("aiProducts");
        const query = params.toString();
        window.history.replaceState(null, "", query ? `/pos?${query}` : "/pos");
      })();
    });
    return () => { cancelled = true; };
  }, [applyRawAiCartItems, searchableProducts, storageScope]);

  function selectProduct(p: PosProduct, unitName?: string | null) {
    if (!canAddCatalogProducts) return;
    if (p.isVariantParent && productChildren(p).length > 0) {
      setVariantParent(p);
      return;
    }
    addToCart(p, unitName);
  }

  function addQuickPosLine(input: QuickPosLineInput) {
    const id = `quick-${crypto.randomUUID()}`;
    const priceText = String(input.price);
    const product = {
      id,
      sku: input.sku,
      barcode: null,
      name: input.name,
      productKind: "service",
      imageUrls: [],
      imageUpdatedAt: new Date(),
      specs: {},
      parentProductId: null,
      variantName: null,
      isVariantParent: false,
      baseUnit: input.unit,
      baseUnitDirectSale: true,
      costPrice: "0",
      lastPurchasePrice: null,
      lastPurchaseNetPrice: null,
      retailPrice: priceText,
      wholesalePrice: null,
      contractorPrice: null,
      agentPrice: null,
      priceByWeight: false,
      m2PerUnit: null,
      categoryId: null,
      categoryName: null,
      vatRate: null,
      lastSoldAt: null,
      updatedAt: new Date(),
      totalStock: "0",
      comboItems: [],
      childCount: 0,
      minRetailPrice: priceText,
      maxRetailPrice: priceText,
      stock: "0",
      booked: "0",
      units: [],
      priceBookTypes: Object.fromEntries(data.priceBooks.map((book) => [book.id, book.systemType ?? "retail"])),
      prices: Object.fromEntries(data.priceBooks.map((book) => [book.id, priceText])),
      children: [],
    } as PosProduct;

    setCart((current) => [{
      key: id,
      product,
      unitName: input.unit,
      unitMultiplier: 1,
      unitPrice: input.price,
      quantity: 1,
      manualPrice: true,
      isQuickLine: true,
    }, ...current]);
    setError("");
  }

  const productCreateMenuItems: { kind: ProductKind; label: string; hint: string }[] = [
    { kind: "product", label: t("products.kind.labels.product"), hint: t("products.kind.hints.product") },
    { kind: "service", label: t("products.kind.labels.service"), hint: t("products.kind.hints.service") },
    { kind: "combo", label: t("products.kind.labels.combo"), hint: t("products.kind.hints.combo") },
  ];
  const productCreateMenuActions = [
    {
      id: "quick-line",
      label: t("pos.quickLine.title"),
      hint: t("pos.quickLine.localOnly"),
      mobileHint: t("pos.quickLine.menuHint"),
      icon: ListPlus,
      onSelect: () => setQuickLineOpen(true),
    },
  ];

  // Dashboard "Scan" shortcut: /pos?scan=1 opens the camera scanner once.
  // (Read from the router: the URL bar updates only after the new screen renders.)
  const scanParam = useSearchParams().get("scan") === "1";
  const [openScannerOnStart] = useState(scanParam);
  useEffect(() => {
    if (!openScannerOnStart) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("scan");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [openScannerOnStart]);

  function openProductCreator(productKind: ProductKind) {
    const params = new URLSearchParams(window.location.search);
    for (const key of ["createdProductId", "productModal", "productKind", "returnTo"]) {
      params.delete(key);
    }
    const returnQuery = params.toString();
    const returnTo = `${window.location.pathname}${returnQuery ? `?${returnQuery}` : ""}`;
    params.set("productModal", "create");
    params.set("productKind", productKind);
    params.set("returnTo", returnTo);
    router.push(`${Routes.POS}?${params.toString()}`, { scroll: false });
  }

  useEffect(() => {
    let cancelled = false;
    if (!createdProductId || createdProductHandledRef.current === createdProductId) return;
    if (!draftHydrated) return;
    const product = flattenProducts(data.products).find((item) => item.id === createdProductId);
    if (!product) return;
    createdProductHandledRef.current = createdProductId;
    queueMicrotask(() => {
      if (cancelled) return;
      addToCart(product);
      const params = new URLSearchParams(window.location.search);
      params.delete("createdProductId");
      const query = params.toString();
      window.history.replaceState(null, "", query ? `/pos?${query}` : "/pos");
    });
    return () => { cancelled = true; };
  }, [addToCart, createdProductId, data.products, draftHydrated]);

  /** Di chuyển dòng `from` đến vị trí của dòng `to` (kéo thả hoặc phím mũi tên). */
  function moveLine(from: string, to: string) {
    const position = cart.findIndex((line) => line.key === to);
    const line = cart.find((item) => item.key === from);
    if (!line || position < 0) return;
    // Not setCart: the order changes no price, so a price conflict warning stays.
    patchActive((inv) => ({ cart: movePosCartLine(inv.cart, from, to) }));
    setReorderMessage(t("pos.reorder.moved", {
      name: productDisplayName(line.product),
      position: position + 1,
      total: cart.length,
    }));
  }
  const { listRef: lineListRef, handleProps: lineHandleProps } = useLineReorder({ keys: cart.map((line) => line.key), onMove: moveLine });

  function changeUnit(key: string, unitName: string) {
    const line = cart.find((item) => item.key === key);
    if (line && !isPosUnitSellable(line.product.baseUnit, line.product.baseUnitDirectSale, line.product.units, unitName)) {
      setError(t("pos.errors.unitUnavailable"));
      return;
    }
    const selectedUnit = line ? resolvePosCartUnit(line.product.baseUnit, line.product.units, unitName) : null;
    const requestedPriceBook = line ? line.priceBook ?? priceBook : priceBook;
    const selectedPrice = line && selectedUnit
      ? resolvePosUnitPrice(line.product, selectedUnit.alternateUnit, requestedPriceBook, data.priceBooks)
      : null;
    if (line && !selectedPrice) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    setCart((c) => c.map((l) => {
      if (l.key !== key) return l;
      const unit = resolvePosCartUnit(l.product.baseUnit, l.product.units, unitName);
      const listing = selectedPrice!;
      // đổi đơn vị → tính lại giá niêm yết, bỏ sửa giá tay cũ
      return {
        ...l,
        unitName: unit.unitName,
        unitMultiplier: unit.unitMultiplier,
        unitPrice: listing.price,
        priceBook: listing.priceBookId === requestedPriceBook ? l.priceBook : listing.priceBookId,
        lineDiscount: 0,
        lineDiscountMode: "vnd",
        lineDiscountValue: 0,
        manualPrice: false,
      };
    }));
  }

  function openLineEditorScreen(key: string) {
    setEditScreen(true);
    setEditKey(key);
  }

  function setLineNote(key: string, note: string) {
    setCart((c) => c.map((l) => (l.key === key ? { ...l, note } : l)));
  }

  function changeCustomer(id: string, type = customerOptions.find((option) => option.id === id)?.type) {
    const book = priceBookRules.find(priceBook);
    if (canEditPriceBook && book && !priceBookRules.allowsCustomer(book, type ?? null)) {
      leavePriceBook("pos.priceBookRules.customerMismatch", { customerId: id });
      return;
    }
    patchActive({ customerId: id });
  }

  /** The draft may no longer use its price book: reprice it with the common one and say so. */
  function leavePriceBook(reason: "pos.priceBookRules.customerMismatch" | "pos.priceBookRules.ended", patch: Partial<PosDraft> = {}) {
    const prepared = prepareInvoicePriceBookSwitch(active.cart, "", data.priceBooks);
    patchActive({ ...patch, ...(prepared ? { priceBook: "", cart: prepared.lines } : {}) });
    if (prepared) showPriceBookNotice(t(reason, { book: invoiceBookName, fallback: defaultBook?.name ?? "" }));
  }

  function applyCreatedCustomer(created: CustomerCreateResult) {
    const next: PosCustomer = {
      id: created.id,
      name: created.name,
      phone: created.phone || null,
      type: created.type,
      currentDebt: "0",
      debtLimit: String(created.debtLimit ?? 0),
    };
    setCustomerOptions((list) => [next, ...list.filter((item) => item.id !== next.id)]);
    changeCustomer(next.id, next.type);
    setCustomerCreateOpen(false);
  }

  /** Đổi bảng giá cho đơn đang mở, bỏ mọi bảng giá riêng của dòng và tính lại giá niêm yết. */
  function changePriceBook(pb: PriceBook) {
    const snapshot = active;
    if (snapshot.priceBook === pb) return;
    const outside = snapshot.cart.filter((line) => priceBookRules.outsideRule(pb, line.product));
    const book = priceBookRules.find(pb)?.name ?? "";
    if (outside.length > 0 && priceBookRules.outsideRule(pb, outside[0].product) === "block") {
      showPriceBookNotice(t("pos.priceBookRules.switchBlocked", {
        book, n: outside.length, names: outside.slice(0, 3).map((line) => line.product.name).join(", ") + (outside.length > 3 ? "…" : ""),
      }));
      return;
    }
    const prepared = prepareInvoicePriceBookSwitch(snapshot.cart, pb, data.priceBooks);
    if (!prepared) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    setError("");
    setInvoices((list) => list.map((invoice) => invoice.id === snapshot.id
      ? { ...invoice, priceBook: pb, cart: prepared.lines }
      : invoice));
    if (outside.length > 0) showPriceBookNotice(t("pos.priceBookRules.switchWarn", { n: outside.length, book }));
  }

  function setQty(key: string, qty: number) {
    setCart((c) => c.map((l) => (l.key === key ? { ...l, quantity: clampLineQuantity(l, qty) } : l)).filter((l) => isReturnDraft || l.quantity > 0));
  }

  function clampLineQuantity(line: CartLine, qty: number) {
    const normalized = Math.max(0, qty);
    return line.returnSoldQuantity == null ? normalized : Math.min(normalized, line.returnSoldQuantity);
  }

  function isOfflineQueueableOrder(payload: Parameters<typeof createOrder>[0]) {
    return !payload.source
      && !payload.posDraftId
      && !payload.paymentPending
      && !payload.paymentSessionId
      && Number(payload.discount ?? 0) <= 0
      && ["cash", "credit"].includes(payload.payment.method)
      && payload.items.every((item) => item.manualUnitPrice == null && (item.lineDiscount ?? 0) <= 0);
  }

  async function persistOrderToOutbox(payload: Parameters<typeof createOrder>[0]) {
    try {
      const localId = payload.clientId ?? makeClientId();
      const previous = (await getOutbox(storageScope)).find((item) => item.localId === localId);
      const eventId = previous?.eventId ?? await stableSyncEventId(localId);
      const durablePayload = { ...payload, clientId: localId };
      const saved = await enqueueOrder(storageScope, {
        localId,
        eventId,
        ...(previous?.relayPosition ? { relayPosition: previous.relayPosition } : {}),
        payload: durablePayload,
        savedAt: currentTimestamp(),
      });
      return saved ? { localId, eventId, payload: durablePayload } : null;
    } catch {
      return null;
    }
  }

  /** Lưu đơn vào hàng đợi trên thiết bị trước khi đóng hóa đơn. */
  async function queueOffline(payload: Parameters<typeof createOrder>[0]) {
    if (!offlineSyncEnabled) {
      setSubmittingMode(null);
      setError(t("pos.errors.offlineSyncDisabled"));
      return false;
    }
    if (!isOfflineQueueableOrder(payload)) {
      setSubmittingMode(null);
      setError(t("pos.errors.onlineRequired"));
      return false;
    }
    const saved = await persistOrderToOutbox(payload);
    if (!saved) {
      setSubmittingMode(null);
      setError(t("pos.errors.offlineSaveFailed"));
      return false;
    }
    setSubmittingMode(null);
    await refreshOutboxSummary();
    closeInvoice(activeId, true);
    setOfflineSaved(true);
    setTimeout(() => setOfflineSaved(false), 3500);
    if (navigator.onLine) queueMicrotask(flushOutbox);
    return true;
  }

  async function createOrderThroughSyncRelay(
    payload: Parameters<typeof createOrder>[0],
  ): Promise<Awaited<ReturnType<typeof createOrder>>> {
    const persisted = await persistOrderToOutbox(payload);
    if (!persisted) throw new Error("POS_OUTBOX_WRITE_FAILED");
    const { localId, eventId, payload: relayPayload } = persisted;

    try {
      const submission = await submitSyncRelayEvent({
        eventId,
        storeId,
        deviceId: getOrCreateSyncDeviceId(),
        payload: relayPayload,
      });
      if (submission.eventId !== eventId) throw new Error("SYNC_EVENT_ID_MISMATCH");
      await storeRelaySubmission(storageScope, localId, eventId, submission.position);

      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (!navigator.onLine) throw new Error("SYNC_RELAY_OFFLINE");
        const receipts = await fetchSyncRelayReceipts(storeId, [eventId]);
        const receipt = receipts.find((item) => item.eventId === eventId);
        if (receipt?.status === "accepted") {
          const result = receipt.result as { id?: unknown; code?: unknown } | null;
          if (typeof result?.id !== "string" || typeof result.code !== "string") {
            await markFailed(storageScope, localId, "SYNC_RESULT_INVALID");
            await refreshOutboxSummary();
            return { ok: false, error: "errors.serverError" };
          }
          await removeOutbox(storageScope, localId);
          await refreshOutboxSummary();
          return { ok: true, data: { id: result.id, code: result.code } };
        }
        if (receipt?.status === "rejected" || receipt?.status === "conflict") {
          const error = receipt.errorCode || "errors.serverError";
          const failure = receipt.result as {
            referenceCode?: unknown;
            errorDetails?: { kind?: unknown; column?: unknown };
          } | null;
          const referenceCode = typeof failure?.referenceCode === "string" ? failure.referenceCode : undefined;
          const errorDetails = failure?.errorDetails?.kind === "missingColumn" && typeof failure.errorDetails.column === "string"
            ? { kind: "missingColumn" as const, column: failure.errorDetails.column }
            : undefined;
          await markFailed(storageScope, localId, error);
          await refreshOutboxSummary();
          return {
            ok: false,
            error,
            ...(referenceCode ? { referenceCode } : {}),
            ...(errorDetails ? { errorDetails } : {}),
          };
        }
        if (attempt < 7) await new Promise((resolve) => window.setTimeout(resolve, 750));
      }
      throw new Error("SYNC_RELAY_PENDING");
    } catch (error) {
      if (error instanceof SyncRelayRequestError
        && error.statusCode >= 400
        && error.statusCode < 500
        && ![401, 408, 425, 429].includes(error.statusCode)) {
        const message = error.statusCode === 403 ? "errors.forbidden" : "errors.invalidData";
        await markFailed(storageScope, localId, message);
        await refreshOutboxSummary();
        return { ok: false, error: message };
      }
      throw error;
    }
  }

  async function startSepayCheckout() {
    if (submitting || sepayCheckout || sepayCheckoutLoading) return;
    if (cart.some((line) => line.isQuickLine)) {
      setError(t("pos.quickLine.cannotSubmit"));
      return;
    }
    const amount = Math.min(Math.max(0, paidFieldValue - paidOffset), amountDue);
    // Checked before the customer transfers anything, never after.
    if (amount <= 0) {
      setError(t("pos.sepay.invalidAmount"));
      return;
    }
    if (amount < amountDue && !customerId && sourceInvoice?.mode !== "edit" && sourceInvoice?.mode !== "draft_edit") {
      setError(t("pos.errors.partialNeedsCustomer"));
      return;
    }
    const attempt = ++sepaySetupAttemptRef.current;
    setSepayCheckout(null);
    setSepayCheckoutAmount(amount);
    setSepayCheckoutLoading(true);
    setError("");
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setError(t("pos.sepay.onlineRequired"));
        return;
      }
      const response = await fetch("/api/payments/sepay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amount,
          // Draft ids repeat across reloads and devices, so each QR gets its own id.
          clientRequestId: `web-pos:${makeClientId()}`,
          note: `POS ${activeId}`,
        }),
      });
      const result = await response.json() as {
        ok: boolean;
        data?: Omit<SepayCheckout, "orderId" | "orderCode">;
        error?: string;
      };
      if (sepaySetupAttemptRef.current !== attempt) return;
      if (!response.ok || !result.ok || !result.data) {
        setError(result.error ? t(result.error) : t("pos.sepay.createFailed"));
        return;
      }
      setSepayCheckout({
        ...result.data,
        orderId: null,
        orderCode: `#${activeId}`,
      });
    } catch {
      if (sepaySetupAttemptRef.current === attempt) setError(t("pos.sepay.createFailed"));
    } finally {
      if (sepaySetupAttemptRef.current === attempt) {
        setSepayCheckoutLoading(false);
      }
    }
  }

  /** Current catalog rows of the cart; products no longer for sale are returned by name. */
  async function loadCurrentCartProducts() {
    const selectedProducts = [...new Map(cart.map((line) => [line.product.id, line.product])).values()];
    const discontinued: string[] = [];
    // Cart products may be outside the first 200 POS products. Search each exact SKU.
    const matched = await Promise.all(selectedProducts.map(async (product) => {
      const matches = flattenProducts(await searchPosProducts(product.sku));
      const fresh = matches.find((candidate) => candidate.id === product.id);
      // An edited or merged invoice may keep products that are no longer sold.
      if (!fresh && !sourceInvoice) discontinued.push(productDisplayName(product));
      return fresh;
    }));
    return { rows: matched.filter((row): row is NonNullable<typeof row> => row != null), discontinued };
  }

  /** A discontinued line is rejected like a price change; say which line has to go. */
  async function explainPricingConflict() {
    const { discontinued } = await loadCurrentCartProducts().catch(() => ({ discontinued: [] as string[] }));
    if (discontinued.length > 0) setError(t("pos.pricingConflict.discontinued", { names: discontinued.join(", ") }));
  }

  async function submitOrder(
    mode: "sale" | "quote" | "booking",
    selectedPayMethod = payMethod,
    paymentSessionId?: string,
  ) {
    if (cart.length === 0 || !data.warehouse || submitting || refreshingPricing || pricingRoutePending) return;
    if (cart.some((line) => line.isQuickLine)) {
      setError(t("pos.quickLine.cannotSubmit"));
      return;
    }
    const submitMode = sourceInvoice ? sourceInvoice.kind === "quote" ? "quote" : sourceInvoice.kind === "booking" ? "booking" : mode : mode;
    const invoiceBook = priceBookRules.find(priceBook);
    if (!invoiceBook || cart.some((line) => line.priceBook && !priceBookRules.find(line.priceBook))) {
      setError(t("pos.errors.priceBookUnavailable"));
      return;
    }
    // Stop here so the cashier sees the new total before collecting money.
    if (!paymentSessionId && !priceBookRules.isCurrentNow(invoiceBook)) {
      leavePriceBook("pos.priceBookRules.ended");
      return;
    }
    // Nothing left to collect on an edited paid invoice: no QR to open.
    const nothingToCollect = isPaidInvoiceEdit && amountDue <= 0;
    if (submitMode === "sale" && selectedPayMethod === "bank_transfer" && !paymentSessionId && !nothingToCollect) {
      // Opening the QR flow is a preview-only action. The real sale is sent
      // back through this function only with a confirmed session id.
      await startSepayCheckout();
      return;
    }
    if (cart.some((line) => !Number.isFinite(basePriceFor(line.product, line.priceBook ?? priceBook, data.priceBooks)))) {
      setError(t("pricing.errors.priceUnavailable"));
      return;
    }
    const isCheckoutMode = submitMode === "sale";
    const selectedPaid = selectedPayMethod === "credit" ? 0 : Math.max(0, paidFieldValue - paidOffset);
    const selectedPayableAmount = Math.min(Math.max(0, selectedPaid), amountDue);
    if (submitMode === "sale" && selectedPayMethod === "credit" && !customerId) {
      setError(t("pos.errors.creditNeedsCustomer"));
      return;
    }
    if (submitMode === "sale" && !paymentSessionId && partialNeedsCustomer) {
      setError(t("pos.errors.partialNeedsCustomer"));
      return;
    }
    if (submitMode === "sale" && selectedPayMethod === "bank_transfer" && selectedPayableAmount <= 0 && !nothingToCollect) {
      setError(t("pos.sepay.invalidAmount"));
      return;
    }
    if (sourceInvoice && typeof navigator !== "undefined" && !navigator.onLine) {
      setError(t("pos.invoiceEdit.onlineRequired"));
      return;
    }
    const orderSource = sourceInvoice?.id && sourceInvoice.mode === "edit" && sourceInvoice.mergeOrderIds?.length
      ? { mode: "merge" as const, orderId: sourceInvoice.id, orderIds: sourceInvoice.mergeOrderIds }
      : sourceInvoice?.id && (sourceInvoice.mode === "edit" || sourceInvoice.mode === "draft_edit" || sourceInvoice.mode === "copy")
        ? { mode: sourceInvoice.mode, orderId: sourceInvoice.id }
        : undefined;
    const content = {
      mode: submitMode,
      posDraftId: invoices.some((invoice) => invoice.id === activeId && (invoice.heldAt || serverDraftIdsRef.current.has(activeId)))
        ? activeId
        : undefined,
      source: orderSource,
      customerId: customerId || null,
      warehouseId: data.warehouse.id,
      projectId: projectId || null,
      projectName: projectName || undefined,
      deliveryDate: submitMode === "booking" && deliveryDate ? deliveryDate : undefined,
      saleTime: documentTimePayload(saleTime),
      note: orderNote?.trim() || undefined,
      discount: discountVnd,
      taxEnabled,
      taxRate,
      shippingFee,
      priceBookId: priceBook || null,
      items: cart.map((line) => ({
        ...buildPosOrderItemPayload(line),
        invoiceUnitPrice: line.manualPrice || (line.lineDiscount ?? 0) > 0 || (line.lineDiscountValue ?? 0) > 0 || usesCompanyPrice(line)
          ? line.unitPrice
          : effPrice(line).price,
      })),
      expectedPricing: buildExpectedPosPricing(cart, (line) => effPrice(line).price),
      paymentPending: isCheckoutMode && selectedPayMethod === "bank_transfer" && !paymentSessionId && !nothingToCollect,
      paymentSessionId,
      payment: {
        method: isCheckoutMode && selectedPayMethod === "bank_transfer"
          ? paymentSessionId || nothingToCollect ? "bank_transfer" : "credit"
          : isCheckoutMode ? selectedPayMethod : "credit",
        amount: isCheckoutMode && selectedPayMethod === "bank_transfer"
          ? paymentSessionId ? selectedPayableAmount : 0
          : isCheckoutMode ? (isPaidInvoiceEdit && !(overpaid > 0 && overpayChoice === "credit") ? selectedPayableAmount : paid) : 0,
        ...(isCheckoutMode && selectedPayMethod !== "bank_transfer" && overpaid > 0 ? { excess: overpayChoice } : {}),
        // Edits: the amount is money collected now, on top of what was paid.
        ...(sourceInvoice?.mode === "edit" ? { scope: "additional" as const } : {}),
      },
      ...(isCheckoutMode && settlement.excess > 0 ? { editExcess: settlement.excessChoice } : {}),
    };
    const request = nextRequest(unansweredRequestRef.current, [activeId, content], makeClientId);
    unansweredRequestRef.current = request;
    const payload = { ...content, clientId: request.clientId };
    setSubmittingMode(submitMode);
    setError("");
    setPricingConflictId(null);

    // With offline sync off no order touches the device outbox or the relay.
    const offlineQueueable = offlineSyncEnabled && isOfflineQueueableOrder(payload);
    const relayCompatible = syncRelayEnabled && offlineQueueable;

    // Offline: chỉ xếp những đơn có thể gửi an toàn qua hàng đợi POS.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (selectedPayMethod === "bank_transfer") {
        setSubmittingMode(null);
        setError(t("pos.sepay.onlineRequired"));
        return;
      }
      if (!offlineQueueable) {
        setSubmittingMode(null);
        setError(t(offlineSyncEnabled ? "pos.errors.onlineRequired" : "pos.errors.offlineSyncDisabled"));
        return;
      }
      await queueOffline(payload);
      return;
    }

    // During the relay rollout, keep a local write-ahead copy of supported
    // orders that still use the existing server action. Delete it only after
    // the server returns a definite result; a lost response remains retryable.
    let directOutboxLocalId: string | null = null;
    let submittedPayload: Parameters<typeof createOrder>[0] = payload;
    if (offlineQueueable && !syncRelayEnabled) {
      const persisted = await persistOrderToOutbox(payload);
      if (!persisted) {
        setSubmittingMode(null);
        setError(t("pos.errors.offlineSaveFailed"));
        return;
      }
      directOutboxLocalId = persisted.localId;
      submittedPayload = persisted.payload;
      await refreshOutboxSummary();
    }
    const res = await requestPosOrder(
      submittedPayload,
      relayCompatible ? createOrderThroughSyncRelay : createOrder,
    );
    if (res.kind !== "connection-failed") unansweredRequestRef.current = null;
    if (res.kind === "created") {
      if (directOutboxLocalId) {
        await removeOutbox(storageScope, directOutboxLocalId);
        directOutboxLocalId = null;
        await refreshOutboxSummary();
      }
      try {
        if (sourceInvoice?.mode === "draft_edit" && sourceInvoice.id) {
          setSubmittingMode(null);
          window.location.assign(Routes.salesOrder(sourceInvoice.id, "draft"));
          return;
        }
        void productCatalog.refresh();
        if (submitMode === "sale" && selectedPayMethod === "bank_transfer" && !paymentSessionId && !nothingToCollect) {
          const paymentRes = await fetch("/api/payments/sepay", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              orderId: res.data.id,
              amount: selectedPayableAmount,
              note: res.data.code,
            }),
          });
          const paymentJson = await paymentRes.json() as {
            ok: boolean;
            data?: Omit<SepayCheckout, "orderId" | "orderCode">;
            error?: string;
          };
          setSubmittingMode(null);
          if (!paymentJson.ok || !paymentJson.data) {
            setError(paymentJson.error ? t(paymentJson.error) : t("pos.sepay.createFailed"));
            return;
          }
          const paymentQr: PrintPaymentQr = {
            title: t("pos.sepay.title"),
            qrImageUrl: sameOriginVietQrImageUrl(paymentJson.data.qrImageUrl),
            bankLabel: t("pos.sepay.bank"),
            accountLabel: t("pos.sepay.account"),
            nameLabel: t("pos.sepay.name"),
            referenceLabel: t("pos.sepay.reference"),
            bankName: paymentJson.data.bankAccount.gateway ?? paymentJson.data.bankAccount.bankCode,
            accountNumber: paymentJson.data.bankAccount.accountNumber,
            accountName: paymentJson.data.bankAccount.accountName,
            reference: paymentJson.data.reference,
          };
          const printJob = buildPrintJob({
            template: printTemplateForType("order"),
            title: t("print.titles.order"),
            code: res.data.code,
            paymentQr,
            shareHref: `${Routes.order(res.data.id)}/print`,
          });
          closeInvoice(activeId);
          finishSourceSession(activeId);
          setSepayCheckout({ ...paymentJson.data, orderId: res.data.id, orderCode: res.data.code, });
          startPrint(printJob);
          return;
        }
        const submittedPrintType: PosPrintDocType = submitMode === "quote" ? "quote" : submitMode === "booking" ? "booking" : "order";
        const submittedTemplate = printTemplateForType(submittedPrintType);
        const printJob = buildPrintJob({
          template: submittedTemplate,
          title: submitMode === "quote" ? t("print.titles.quote") : submitMode === "booking" ? t("print.titles.booking") : t("print.titles.order"),
          code: res.data.code,
          shareHref: `${Routes.order(res.data.id)}/print`,
        });
        setSubmittingMode(null);
        if (paymentSessionId) {
          setSepayFinalizing(false);
          setSepayCheckout(null);
          setSepayCheckoutLoading(false);
        }
        closeInvoice(activeId);
        finishSourceSession(activeId);
        startPrint(printJob);
      } catch {
        // The server already created the order. Never enqueue it again after a payment/print error.
        setSubmittingMode(null);
        setError(t(selectedPayMethod === "bank_transfer" ? "pos.sepay.createFailed" : "errors.serverError"));
      }
    } else if (res.kind === "rejected") {
      if (directOutboxLocalId) {
        await removeOutbox(storageScope, directOutboxLocalId);
        directOutboxLocalId = null;
        await refreshOutboxSummary();
      }
      setSubmittingMode(null);
      if (res.referenceCode && t.has(res.error)) {
        setError(t(res.error, {
          reference: res.referenceCode,
          ...(res.errorDetails?.kind === "missingColumn" ? { column: res.errorDetails.column } : {}),
        }));
      } else if (res.referenceCode) {
        const columnDetail = res.errorDetails?.kind === "missingColumn" ? ` (${res.errorDetails.column})` : "";
        setError(`${t("errors.serverError")}${columnDetail} · ${res.referenceCode}`);
      } else if (["errors.serverErrorWithReference", "errors.missingDatabaseColumn", "errors.schemaOutOfDate"].includes(res.error)) {
        // These messages interpolate {reference}; never show the raw placeholder.
        setError(t("errors.serverError"));
      } else {
        setError(t(res.error));
      }
      if (res.error === "pos.errors.pricingChanged") {
        setPricingConflictId(activeId);
        void explainPricingConflict();
      }
    } else {
      if (selectedPayMethod === "bank_transfer") {
        setSubmittingMode(null);
        setError(t("pos.sepay.createFailed"));
        return;
      }
      // mất mạng giữa chừng → xếp hàng offline
      await queueOffline(submittedPayload);
    }
  }

  useEffect(() => {
    submitOrderRef.current = submitOrder;
  });

  /** Stops watching the QR. The order stays an unpaid draft. */
  function closeSepayCheckout() {
    if (sepayFinalizing) return;
    if (sepayCheckoutLoading) sepaySetupAttemptRef.current += 1;
    setSepayCheckoutLoading(false);
    setSepayCheckout(null);
  }

  async function selectPayMethod(method: PayMethod) {
    if (submitting) return;
    if (sepayCheckout || sepayCheckoutLoading) {
      // Phones show the QR in the page, so another method can be picked while it waits.
      if (!phone || method === "bank_transfer" || sepayReceived) return;
      closeSepayCheckout();
    }
    setError("");
    setPayMethod(method);
    if (method === "bank_transfer" && isInvoiceDraft && !(isPaidInvoiceEdit && amountDue <= 0)) {
      await startSepayCheckout();
    }
  }

  async function confirmSepayPaymentManually() {
    const checkout = sepayCheckout;
    if (!checkout || ["confirmed", "reconciled", "manual_confirmed"].includes(checkout.status)) return null;
    try {
      const response = await fetch(`/api/payments/sepay/${checkout.paymentId}/confirm`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "pos_manual_confirmation" }),
      });
      const result = await response.json() as { ok: boolean; data?: unknown; error?: string };
      if (!result.ok) return result.error ? t(result.error) : t("pos.sepay.confirmFailed");
      const confirmedCheckout = { ...checkout, status: "manual_confirmed" };
      setSepayCheckout((current) => current?.paymentId === checkout.paymentId ? confirmedCheckout : current);
      void finalizeSepayCheckout(confirmedCheckout);
      return null;
    } catch {
      return t("pos.sepay.confirmFailed");
    }
  }

  /** Refresh choices only. The cashier explicitly reselects a unit/book; manual prices remain untouched. */
  async function refreshCheckoutPricing() {
    if (refreshingPricing || pricingRoutePending || submitting || !navigator.onLine) return;
    const draftId = activeId;
    setRefreshingPricing(true);
    try {
      const { rows, discontinued } = await loadCurrentCartProducts();
      setInvoices((list) => list.map((invoice) => invoice.id === draftId
        ? { ...invoice, cart: rehydrateCartProducts(invoice.cart, rows) }
        : invoice));
      void productCatalog.refresh();
      // Fetch current price-book definitions without remounting the cart.
      startPricingRefresh(() => router.refresh());
      setError(discontinued.length > 0
        ? t("pos.pricingConflict.discontinued", { names: discontinued.join(", ") })
        : t("pos.pricingConflict.reselect"));
    } catch {
      setError(t("pos.pricingConflict.refreshFailed"));
    } finally {
      setRefreshingPricing(false);
    }
  }

  async function submitReturn() {
    if (!hasReturnQuantity || !data.warehouse || submitting) return;
    if (isReturnInvoiceDraft && !returnOrderId) {
      setError(t("pos.returns.sourceRequired"));
      return;
    }
    if (payMethod === "credit" && !customerId) {
      setError(t("returns.errors.debtNeedsCustomer"));
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError(t("pos.returns.onlineRequired"));
      return;
    }

    setSubmittingMode("return");
    setError("");
    try {
      const content = {
        orderId: isReturnInvoiceDraft ? returnOrderId : undefined,
        customerId: customerId || null,
        warehouseId: data.warehouse.id,
        priceBookId: priceBook || null,
        reason: "other",
        refundMethod: payMethod === "credit" ? "debt_deduct" as const : payMethod,
        note: orderNote || undefined,
        occurredAt: documentTimeDate(saleTime),
        items: cart.filter((l) => l.quantity > 0).map((l) => ({
          ...buildPosOrderItemPayload(l),
          restock: true,
        })),
      };
      const request = nextRequest(unansweredRequestRef.current, [activeId, content], makeClientId);
      unansweredRequestRef.current = request;
      const res = await createPosReturn({ ...content, clientId: request.clientId });
      unansweredRequestRef.current = null;
      if (res.ok) {
        void productCatalog.refresh();
        const printJob = buildPrintJob({
          template: printTemplateForType("return"),
          title: t("print.titles.return"),
          code: returnOrderCode ? `${res.data.code} ← ${returnOrderCode}` : res.data.code,
        });
        setSubmittingMode(null);
        closeInvoice(activeId);
        finishSourceSession(activeId);
        startPrint(printJob);
      } else {
        setSubmittingMode(null);
        setError(t(res.error));
      }
    } catch {
      setSubmittingMode(null);
      setError(t("errors.serverError"));
    }
  }

  const submitActiveDraft = () => {
    return isReturnDraft
      ? submitReturn()
      : submitOrder(isQuoteDraft ? "quote" : isBookingDraft ? "booking" : "sale");
  };

  /** Mở in phiếu tạm theo khổ của mẫu in. */
  const doPrint = () => {
    const code = makeTempSlipCode();
    startPrint(buildPrintJob({
      template: printTemplateForType(activePrintDocType),
      title: t("pos.tempSlipTitle"),
      code,
      isTemporarySlip: true,
    }));
  };

  const closeSearch = () => { setBrowsing(false); setSearch(""); };
  const isDraftEditMode = sourceInvoice?.mode === "draft_edit";
  const isEditMode = sourceInvoice?.mode === "edit" || isDraftEditMode;
  const isCopyMode = sourceInvoice?.mode === "copy";
  const showSourceInvoiceBanner = Boolean(sourceInvoice && sourceInvoice.mode !== "return");
  const sourceKind = sourceInvoice?.kind ?? "invoice";
  const isMergeMode = Boolean(sourceInvoice?.mode === "edit" && sourceInvoice.mergeOrderIds?.length);
  const sourceTitleTx = isMergeMode
    ? "pos.invoiceEdit.mergingFrom"
    : isDraftEditMode
    ? "pos.invoiceEdit.editingDraftFrom"
    : sourceKind === "quote"
    ? isEditMode ? "pos.invoiceEdit.editingQuoteFrom" : "pos.invoiceEdit.copyingQuoteFrom"
    : sourceKind === "booking"
      ? isEditMode ? "pos.invoiceEdit.editingBookingFrom" : "pos.invoiceEdit.copyingBookingFrom"
      : isEditMode ? "pos.invoiceEdit.editingFrom" : "pos.invoiceEdit.copyingFrom";
  const sourceDescriptionTx = isMergeMode
    ? "pos.invoiceEdit.mergeDescription"
    : isDraftEditMode
    ? "pos.invoiceEdit.editDraftDescription"
    : sourceKind === "quote"
    ? isEditMode ? "pos.invoiceEdit.editQuoteDescription" : "pos.invoiceEdit.copyQuoteDescription"
    : sourceKind === "booking"
      ? isEditMode ? "pos.invoiceEdit.editBookingDescription" : "pos.invoiceEdit.copyBookingDescription"
      : isEditMode ? "pos.invoiceEdit.editDescription" : "pos.invoiceEdit.copyDescription";
  const sourcePrimaryLabel = isMergeMode
    ? t("pos.invoiceEdit.saveMerged")
    : isDraftEditMode
    ? t("pos.invoiceEdit.saveEditedDraft")
    : isEditMode
      ? sourceKind === "quote" ? t("pos.invoiceEdit.saveEditedQuote") : sourceKind === "booking" ? t("pos.invoiceEdit.saveEditedBooking") : t("pos.invoiceEdit.saveEdited")
    : isCopyMode
      ? sourceKind === "quote" ? t("pos.invoiceEdit.createQuoteCopy") : sourceKind === "booking" ? t("pos.invoiceEdit.createBookingCopy") : t("pos.invoiceEdit.createCopy")
      : null;
  const primaryActionLabel = sourcePrimaryLabel
    ? sourcePrimaryLabel
    : isQuoteDraft
      ? t("pos.saveQuote")
      : isBookingDraft
        ? t("pos.placeBooking")
        : isReturnDraft
          ? t("returns.submit")
          : t("pos.checkout");

  // Native iOS uses a compact current-order picker on iPhone. Reuse the same
  // draft list and action menus in its sheet, while retaining desktop tabs.
  const invoiceTabs = (
    <>
      {/* iOS: current-order picker capsule with a "+" new-order button beside it. */}
      <div className="flex items-center gap-[18px] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileInvoicePickerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={mobileInvoicePickerOpen}
          className="flex h-ios-compact min-w-0 flex-1 items-center gap-2 rounded-[15px] border border-ios-stroke/50 bg-surface px-3 text-left"
        >
          <span className="min-w-0 flex-1 truncate text-[17px] font-bold">
            {draftDisplayLabel(active, Math.max(0, invoices.findIndex((inv) => inv.id === activeId)))}
          </span>
          {invoices.length > 1 && (
            <span className="shrink-0 rounded-full bg-primary-600 px-2 py-0.5 text-xs font-bold tabular-nums text-white">
              {invoices.length}
            </span>
          )}
          <ChevronDown className="size-5 shrink-0 text-ios-label-secondary" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={(event) => toggleAddMenu(event.currentTarget)}
          aria-label={t("pos.draftTabs.addLabel")}
          aria-haspopup="menu"
          aria-expanded={addMenuOpen}
          data-button-radius="pill"
          className="grid size-ios-compact shrink-0 place-items-center rounded-[14px] border border-ios-stroke/50 bg-surface text-ios-accent active:opacity-60"
        >
          <Plus className="size-6" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      {mobileInvoicePickerOpen && (
        <button
          type="button"
          onClick={() => setMobileInvoicePickerOpen(false)}
          aria-label={t("common.close")}
          className="fixed inset-0 z-[65] bg-black/40 lg:hidden"
        />
      )}
      <div ref={mobileInvoicePickerRef}
        role={mobileInvoicePickerOpen ? "dialog" : undefined}
        aria-modal={mobileInvoicePickerOpen ? true : undefined}
        aria-label={mobileInvoicePickerOpen ? t("pos.order") : undefined}
                className={cn(
          "flex items-stretch gap-1.5 overflow-x-auto",
          mobileInvoicePickerOpen
            ? "fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-[66] max-h-[65dvh] flex-col overflow-y-auto rounded-2xl border border-border bg-surface p-3 shadow-e2"
            : "hidden",
          "lg:static lg:flex lg:max-h-none lg:flex-row lg:overflow-x-auto lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-1 pb-2 lg:hidden">
          <span className="text-base font-bold">{t("pos.order")}</span>
          <button type="button" onClick={() => setMobileInvoicePickerOpen(false)}
            aria-label={t("common.close")}
            className="grid h-11 w-11 place-items-center rounded-full text-slate-500">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      {invoices.map((inv, idx) => {
        const count = inv.cart.reduce((s, l) => s + l.quantity, 0);
        const isActive = inv.id === activeId;
        const kind = inv.kind ?? "invoice";
        const TabIcon = isReturnKind(kind) ? RotateCcw : kind === "quote" ? FileText : kind === "booking" ? ClipboardList : ShoppingCart;
        return (
          <div
            key={inv.id}
            onClick={() => { setActiveId(inv.id); setError(""); setMobileInvoicePickerOpen(false); }}
            role="button"
            tabIndex={0}
            aria-pressed={isActive}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setActiveId(inv.id);
                setError("");
                setMobileInvoicePickerOpen(false);
              }
            }}
            className={cn(
              "group flex min-h-12 items-center gap-2 rounded-lg border py-2.5 pl-4 pr-2 text-sm transition-colors cursor-pointer whitespace-normal lg:min-h-0 lg:whitespace-nowrap",
              isActive
                ? "bg-primary-50 border-primary-300 text-primary-700 font-semibold dark:bg-primary-950/50 dark:border-primary-800 dark:text-primary-300"
                : "bg-surface border-border text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            )}
          >
            <TabIcon className={cn("w-4 h-4 shrink-0", isActive ? "text-primary-600" : "text-slate-400")} />
            <span>{draftDisplayLabel(inv, idx)}</span>
            {count > 0 && (
              <span className={cn(
                "min-w-[20px] text-center rounded-full px-1.5 text-xs font-bold",
                isActive ? "bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300" : "bg-slate-200 dark:bg-slate-700"
              )}>{formatNumber(count)}</span>
            )}
            <div onClick={(event) => event.stopPropagation()}>
              <LumaActionMenu
                label={t("pos.draftActions.menu")}
                ariaLabel={t("pos.draftActions.menuFor", { name: draftDisplayLabel(inv, idx) })}
                icon={MoreHorizontal}
                iconOnly
                className="-my-2 -mr-1 grid h-11 w-11 place-items-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700"
                items={[
                  { key: "rename", label: t("pos.draftActions.rename"), icon: Pencil, onSelect: () => { setMobileInvoicePickerOpen(false); openRenameDraft(inv, idx); } },
                  {
                    key: "change-type",
                    label: t("pos.draftActions.changeType"),
                    icon: RefreshCw,
                    disabled: !canChangeDraftKind(inv),
                    onSelect: () => { setMobileInvoicePickerOpen(false); openDraftKindPicker(inv); },
                  },
                  { key: "delete", label: t("pos.draftActions.delete"), icon: Trash2, onSelect: () => { setMobileInvoicePickerOpen(false); void requestDeleteDraft(inv, idx); } },
                ]}
              />
            </div>
          </div>
        );
      })}
      <div className="relative shrink-0">
        <button
          ref={addMenuButtonRef}
          type="button"
          onClick={() => { toggleAddMenu(); setMobileInvoicePickerOpen(false); }}
          title={t("pos.draftTabs.addLabel")}
          aria-label={t("pos.draftTabs.addLabel")}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-primary-600 hover:border-primary-300 lg:grid lg:h-11 lg:w-11 lg:place-items-center lg:text-slate-400"
        >
          <Plus className="h-4 w-4" />
          <span className="text-sm font-semibold lg:hidden">{t("pos.draftTabs.addLabel")}</span>
        </button>
      </div>
    </div>
    </>
  );

  // Danh sách dòng hàng đã chọn — hiển thị ở khu chính (giống KiotViet).
  const orderLinesPanel = (
    <div className="mb-16 flex flex-1 flex-col min-h-0 overflow-hidden rounded-xl border border-border bg-surface lg:mb-0 max-lg:mb-20 max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent">
      <div className="px-3 py-2 border-b border-border flex items-center max-lg:hidden">
        <h2 className="font-semibold text-sm">
          {isReturnInvoiceDraft
            ? t("pos.returns.itemsTitle", { count: cart.length })
            : `${isCameraQuoteDraft ? t("pos.cameraQuote.lineItems") : t("pos.order")} (${cart.length})`}
        </h2>
      </div>
      <span className="sr-only" role="status">{reorderMessage}</span>
      <div ref={lineListRef} className="flex-1 overflow-auto">
        {cart.length === 0 && (
          /* iOS empty order: accent magnifier, heavy title; tapping focuses search. */
          <button
            type="button"
            onClick={() => document.querySelector<HTMLInputElement>("[data-pos-catalog] input[role=combobox]")?.focus()}
            className="flex min-h-[50dvh] w-full flex-col items-center justify-center gap-3 px-8 text-center lg:hidden"
          >
            <Search className="size-8 text-ios-accent" strokeWidth={2.4} aria-hidden="true" />
            <span className="text-[17px] font-extrabold">{t("mobile.pos.emptyTitle")}</span>
            <span className="text-[15px] text-ios-label-secondary">{t("mobile.pos.emptyMessage")}</span>
          </button>
        )}
        {cart.length === 0 && (
          <div className="grid min-h-52 place-items-center px-6 py-12 text-center max-lg:hidden">
            <div>
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300">
                <Search className="h-6 w-6" />
              </span>
              <div className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">{t("pos.noItems")}</div>
              <div className="mx-auto mt-1 max-w-56 text-xs leading-5 text-slate-400">{t("pos.emptyHint")}</div>
            </div>
          </div>
        )}
        {cart.map((l, idx) => {
          const m2 = l.product.m2PerUnit ? Number(l.product.m2PerUnit) * l.unitMultiplier * l.quantity : 0;
          const eff = effPrice(l);
          const purchaseUnitPrice = purchasePriceForSoldUnit(l.product, data.priceBooks, l.unitMultiplier);
          // Return tickets refund the customer; a below-cost sale warning does not apply.
          const belowPurchasePrice = !isReturnDraft && isSellPriceBelowPurchase(eff.price, purchaseUnitPrice);
          const stockManaged = isProductStockManaged(l.product.categoryName, l.product.productKind);
          const ordered = orderedBaseQuantityByProduct.get(l.product.id) ?? 0;
          const { stock: lineStock, onHand: lineOnHand, returned: lineReturned, booked: lineBooked } = cartLineStock({
            kind: sourceInvoice?.kind,
            stock: currentStockById.get(l.product.id) ?? Number(l.product.stock),
            booked: Number(l.product.booked),
            held: heldStockById.get(l.product.id) ?? 0,
          });
          const stockInsufficient = exceedsAvailableStock(stockManaged, lineStock, ordered + lineBooked, isReturnDraft);
          const unitOptions = buildPosUnitOptions(l.product.baseUnit, l.product.units, {
            baseUnitDirectSale: l.product.baseUnitDirectSale,
            selectedUnitName: l.unitName,
            unavailableLabel: t("products.units.stoppedSale"),
          });
          // Like KiotViet: show the line discount under the unit price, as the
          // percentage or the per-unit amount the cashier entered.
          const lineDiscountPerUnit = Math.max(0, l.unitPrice - eff.price);
          const lineDiscountLabel = lineDiscountPerUnit <= 0
            ? null
            : l.lineDiscountMode === "pct" && (l.lineDiscountValue ?? 0) > 0
              ? `− ${formatNumber(Math.round(Math.min(100, l.lineDiscountValue ?? 0) * 100) / 100)}%`
              : `− ${formatNumber(Math.round(lineDiscountPerUnit))}`;
          const linePriceBookName = l.isQuickLine || l.priceBook === undefined
            ? null
            : data.priceBooks.find((book) => (book.isDefault ? "" : book.id) === l.priceBook)?.name ?? "Giá Chung";
          return (
            <div
              key={l.key}
              data-line={l.key}
              className={cn(
                "border-b border-border-soft last:border-0 transition-colors max-lg:border-0",
                aiHighlightedProductIds.includes(l.product.id) && "bg-primary-50/80 shadow-[inset_3px_0_0_var(--primary-500)] dark:bg-primary-950/30",
                "data-dragging:relative data-dragging:z-20 data-dragging:rounded-lg data-dragging:border-transparent data-dragging:bg-surface data-dragging:shadow-lg data-dragging:ring-1 data-dragging:ring-inset data-dragging:ring-primary-500",
              )}
            >
              {/* iOS POSSelectedLine: thumbnail, name and stock with delete; then price, unit,
                  stepper and line total. Tapping the line opens the full-screen line editor. */}
              <div className={cn("mx-ios-inset border-b border-border py-3.5 lg:hidden", idx === cart.length - 1 && "border-b-0")}>
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    disabled={isCameraQuoteDraft}
                    onClick={() => openLineEditorScreen(l.key)}
                    aria-label={t("mobile.pos.editLine", { name: productDisplayName(l.product) })}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:cursor-default"
                  >
                    <PosLineThumbnail product={l.product} />
                    <span className="min-w-0 flex-1">
                      <FitText className={cn("line-clamp-2 text-[15px] font-semibold leading-5", stockInsufficient && "text-ios-red")}>
                        {productDisplayName(l.product)}
                        {l.isQuickLine && (
                          <span className="ml-1.5 inline-flex rounded-full bg-ios-orange/12 px-1.5 py-0.5 align-middle text-[11px] font-semibold text-ios-orange">{t("pos.quickLine.badge")}</span>
                        )}
                      </FitText>
                      <span className={cn("mt-1 block text-[13px]", stockManaged && (stockInsufficient || lineStock <= 0) ? "text-ios-red" : "text-ios-label-secondary")}>
                        {stockManaged
                          ? t("mobile.pos.stock", { stock: formatNumber(lineOnHand / (l.unitMultiplier || 1)), unit: l.unitName })
                          : l.product.productKind === "service" ? t("mobile.pos.service") : (l.product.sku ?? "")}
                      </span>
                      {linePriceBookName && (
                        <span className="mt-1 inline-flex rounded-full bg-ios-accent/10 px-1.5 py-0.5 text-[11px] font-semibold text-ios-accent">{linePriceBookName}</span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isCameraQuoteDraft}
                    onClick={() => setCart((current) => current.filter((item) => item.key !== l.key))}
                    className="-mr-3 -mt-2.5 grid size-11 shrink-0 place-items-center text-ios-label/70 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={t("mobile.pos.removeLine")}
                  >
                    <Trash2 className="size-[19px]" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isCameraQuoteDraft}
                    onClick={() => openLineEditorScreen(l.key)}
                    className={cn("min-w-0 flex-1 text-left text-[15px] font-bold tabular-nums", belowPurchasePrice && "text-ios-red")}
                  >
                    <FitText className="block truncate" minScale={0.85}>{formatCurrency(eff.price)}</FitText>
                  </button>
                  <button
                    type="button"
                    disabled={isCameraQuoteDraft}
                    onClick={() => openLineEditorScreen(l.key)}
                    className="w-[74px] shrink-0 truncate text-center text-[13px] text-ios-label-secondary"
                  >
                    {l.unitName}
                  </button>
                  <PosLineStepper
                    value={l.quantity}
                    max={l.returnSoldQuantity}
                    disabled={isCameraQuoteDraft}
                    invalid={stockInsufficient}
                    onChange={(quantity) => setQty(l.key, quantity)}
                    decreaseLabel={l.quantity <= 1 && !isReturnDraft ? t("mobile.pos.removeLine") : t("mobile.pos.decrease")}
                    increaseLabel={t("mobile.pos.increase")}
                    quantityLabel={t("mobile.pos.quantity")}
                  />
                  <FitText className="block min-w-0 flex-1 truncate text-right text-[15px] font-bold tabular-nums" minScale={0.85}>{formatCurrency(posLineTotal(l.quantity, eff.price))}</FitText>
                </div>
              </div>
              {/* Below 1440px the name keeps its own line; the controls wrap under it. */}
              <div className="hidden items-center gap-2 px-3 py-2 lg:flex max-[1439px]:flex-wrap max-[1439px]:justify-end max-[1439px]:gap-y-1">
                <span className="w-5 text-center text-xs text-slate-400 shrink-0 tabular-nums">{idx + 1}</span>
                <button disabled={isCameraQuoteDraft} onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))} className="text-slate-400 hover:text-er shrink-0 disabled:cursor-not-allowed disabled:opacity-40">
                  <Trash2 className="w-4 h-4" />
                </button>
                <span className="w-24 text-sm text-slate-400 shrink-0 truncate">{l.product.sku ?? ""}</span>
                <div className="min-w-0 flex-1 flex items-center gap-1.5 max-[1439px]:basis-[calc(100%-11rem)]">
                  {/* The padding is the hit area; the negative margins keep the columns in place. */}
                  <button
                    type="button"
                    {...lineHandleProps}
                    disabled={isCameraQuoteDraft || cart.length < 2}
                    title={t("pos.reorder.hint")}
                    aria-label={t("pos.reorder.handle", { name: productDisplayName(l.product), position: idx + 1, total: cart.length })}
                    className="-ml-2 -mr-1.5 grid h-11 shrink-0 cursor-grab touch-none select-none place-items-center rounded pl-2 pr-1.5 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:cursor-grabbing disabled:cursor-default disabled:opacity-40 disabled:hover:text-slate-400 dark:hover:text-slate-200"
                  >
                    <GripVertical className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {l.isQuickLine ? (
                    <span className={cn("inline-flex min-h-11 min-w-11 items-center gap-2 text-left text-sm font-medium whitespace-normal break-words", stockInsufficient && "text-er")}>
                      {productDisplayName(l.product)}
                      <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{t("pos.quickLine.badge")}</span>
                    </span>
                  ) : (
                    <Link
                      href={Routes.productDetail(l.product.id, l.unitName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        "inline-flex min-h-11 min-w-11 items-center text-left text-sm font-medium whitespace-normal break-words hover:text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                        stockInsufficient && "text-er",
                      )}
                    >
                      {productDisplayName(l.product)}
                    </Link>
                  )}
                  {m2 > 0 && <span className="shrink-0 text-xs text-primary-600">≈{m2.toFixed(1)}m²</span>}
                </div>
                {unitOptions.length > 0 && (
                  <Select
                    value={l.unitName}
                    onChange={(e) => changeUnit(l.key, e.target.value)}
                    disabled={isCameraQuoteDraft}
                    size="sm"
                    options={unitOptions}
                    menuMinWidth={192}
                    className="min-w-20 shrink-0 font-medium text-slate-700 dark:text-slate-200"
                  />
                )}
                <PosQuantitySlot>
                  <QuantityInput
                    value={l.quantity}
                    onChange={(quantity) => setQty(l.key, quantity)}
                    min={0}
                    max={l.returnSoldQuantity}
                    suffix={isReturnDraft && l.returnSoldQuantity != null ? `/${formatNumber(l.returnSoldQuantity)}` : undefined}
                    suffixBelow={isReturnDraft && l.returnSoldQuantity != null}
                    clearZeroOnFocus={isReturnDraft && l.returnSoldQuantity != null}
                    readOnly={isCameraQuoteDraft}
                    size="sm"
                    className={cn("w-full", stockInsufficient && "border-er text-er focus-within:border-er")}
                    inputClassName={cn(stockInsufficient && "border-er text-er")}
                  />
                  {stockManaged && (
                    <PosStockQuantityTooltip
                      onHand={lineOnHand}
                      returned={lineReturned}
                      ordered={ordered}
                      reserved={lineBooked}
                      unit={l.unitName}
                      unitMultiplier={l.unitMultiplier}
                    />
                  )}
                </PosQuantitySlot>
                <div className="relative flex h-8 w-28 shrink-0 items-center justify-end">
                  <button
                    disabled={isCameraQuoteDraft}
                    onClick={() => { setEditScreen(false); setEditKey(editKey === l.key ? null : l.key); }}
                    title={t("pos.priceEditor.editHint")}
                    className={cn("w-full text-right text-base leading-6 tabular-nums hover:text-primary-600", belowPurchasePrice ? "font-semibold text-er" : "text-slate-500")}
                  >
                    {formatCurrency(eff.price)}
                  </button>
                  {(lineDiscountLabel || linePriceBookName) && (
                    <span className="absolute right-0 top-7 flex flex-col items-end gap-0.5">
                      {lineDiscountLabel && (
                        <span className="text-xs font-medium leading-4 tabular-nums text-er">{lineDiscountLabel}</span>
                      )}
                      {linePriceBookName && (
                        <span className="rounded bg-sky-50 px-1.5 py-0 text-[11px] font-semibold leading-4 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
                          {linePriceBookName}
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <span className="w-28 shrink-0 text-right text-base font-bold leading-6 tabular-nums">{formatCurrency(posLineTotal(l.quantity, eff.price))}</span>
              </div>
              <div className={cn(
                "hidden items-start gap-2 px-3 pb-0 lg:flex",
                // A return line shows the sold quantity below its stepper.
                // Reserve that vertical space here instead of making the stepper
                // wrapper taller, which would misalign it with the unit picker.
                isReturnDraft ? "mt-2" : "-mt-2 max-[1439px]:mt-0",
              )}>
                <span className="w-5 shrink-0" />
                <span className="w-4 shrink-0" />
                <span className="w-24 shrink-0 max-[1439px]:hidden" />
                <div className={cn(
                  "min-w-0 flex flex-1 items-start gap-1.5",
                  // Keep a line note clear of the returned-quantity suffix.
                  isReturnDraft ? "min-[1440px]:pr-[21.5rem]" : "min-[1440px]:pr-[17rem]",
                )}>
                  <span className="w-3.5 shrink-0" />
                  <textarea
                    rows={1}
                    value={l.note ?? ""}
                    onChange={(e) => setLineNote(l.key, e.target.value)}
                    onInput={(e) => {
                      const el = e.currentTarget;
                      el.style.height = "auto";
                      // scrollHeight excludes the border; border-box height must include it
                      // or the field shrinks by 2px on the first keystroke.
                      const border = el.offsetHeight - el.clientHeight;
                      el.style.height = `${Math.min(el.scrollHeight + border, 64)}px`;
                    }}
                    placeholder={t("pos.lineNotePlaceholder")}
                    className="block min-h-4 max-h-16 min-w-0 max-w-xl flex-1 resize-none overflow-y-auto rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-left text-xs leading-4 text-slate-400 outline-none [scrollbar-width:none] focus:border-primary-600 focus:bg-primary-50/30 [&::-webkit-scrollbar]:hidden dark:focus:bg-primary-950/20 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                  />
                </div>
              </div>
              {editKey === l.key && (
                <LinePriceEditor
                  line={l}
                  invoicePriceBook={priceBook}
                  priceBooks={data.priceBooks}
                  canUseBook={(book) => priceBookRules.canUse(book) && priceBookRules.outsideRule(book.isDefault ? "" : book.id, l.product) !== "block"}
                  isReturn={isReturnDraft}
                  onChange={(book, price, disc, free, mode, value) => applyLinePrice(l.key, book, price, disc, free, mode, value)}
                  onClose={() => setEditKey(null)}
                  screen={editScreen ? {
                    thumbnail: <PosLineThumbnail product={l.product} size="large" />,
                    code: l.product.sku ?? "",
                    quantity: l.quantity,
                    maxQuantity: l.returnSoldQuantity,
                    onQuantityChange: (quantity) => setQty(l.key, quantity),
                    stockSummary: stockManaged
                      ? stockLines({
                        onHand: lineOnHand,
                        returned: lineReturned,
                        ordered,
                        reserved: lineBooked,
                        unit: l.unitName,
                        unitMultiplier: l.unitMultiplier,
                      }).join(" · ")
                      : null,
                    stockInsufficient,
                    unitOptions,
                    unitName: l.unitName,
                    onUnitChange: (unitName) => changeUnit(l.key, unitName),
                    note: l.note ?? "",
                    onNoteChange: (note) => setLineNote(l.key, note),
                    onRemove: () => {
                      setCart((current) => current.filter((item) => item.key !== l.key));
                      setEditKey(null);
                    },
                  } : undefined}
                />
              )}
            </div>
          );
        })}
        {/* Phones: the order note scrolls after the last line instead of covering the list. */}
        {(mobileNoteOpen || orderNote) && (
          <div className="px-ios-inset pb-3 pt-2 lg:hidden">
            <input
              ref={orderNoteInputRef}
              type="text"
              value={orderNote ?? ""}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder={t("pos.orderNotePlaceholder")}
              aria-label={t("pos.orderNotePlaceholder")}
              className="min-h-11 w-full rounded-md border border-border bg-surface px-3 py-2 text-base outline-none placeholder:text-slate-400"
            />
          </div>
        )}
      </div>
      <div className="border-t border-border p-2 max-lg:hidden">
        <input
          type="text"
          value={orderNote ?? ""}
          onChange={(e) => setOrderNote(e.target.value)}
          placeholder={t("pos.orderNotePlaceholder")}
          className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none placeholder:text-slate-400"
        />
      </div>
    </div>
  );

  const draftKindPickerDraft = draftKindPickerId == null
    ? null
    : invoices.find((inv) => inv.id === draftKindPickerId) ?? null;

  const saleTimeField = (
    <DocumentTimeField
      label={isReturnDraft ? t("documentTime.return") : t("pos.saleTime")}
      value={saleTime ?? ""}
      placeholder={(sourceInvoice?.mode === "edit" || sourceInvoice?.mode === "draft_edit") && sourceInvoice.saleTime ? sourceInvoice.saleTime : undefined}
      onChange={setSaleTime}
    />
  );
  const checkoutExtras = (
    <>
          {!isReturnDraft && cart.some(usesCompanyPrice) && (
            <CompanyLineDiscount count={cart.filter((line) => usesCompanyPrice(line) && line.unitPrice > 0).length} onApply={applyCompanyDiscount} />
          )}
          {customer && Number(customer.currentDebt) > 0 && (
            <p className="text-xs text-warn">
              {t("pos.customerDebt", { debt: formatCurrency(Number(customer.currentDebt)) })}
            </p>
          )}
          {isReturnInvoiceDraft && (
            <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
              <div className="text-sm font-semibold">
                {t("pos.returns.invoiceSource", { code: returnOrderCode ?? "—" })}
              </div>
            </div>
          )}
          {posPrefs.showProjectFields && !isReturnDraft && (
            <div className="flex gap-2">
              <div className="flex-1">
                <Combobox
                  value={projectId}
                  onChange={(id) => { setProjectId(id); const pj = data.projects.find((p) => p.id === id); if (pj) setProjectName(pj.name); }}
                  placeholder={t("pos.noProject")}
                  options={data.projects.filter((p) => !customerId || !p.customerId || p.customerId === customerId).map((p) => ({ value: p.id, label: p.name }))}
                />
              </div>
              <input
                value={projectName}
                onChange={(e) => { setProjectName(e.target.value); setProjectId(""); }}
                placeholder={t("pos.projectPlaceholder")}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-base lg:text-sm"
              />
            </div>
          )}
          {!phone && saleTimeField}
          {isBookingDraft && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{t("pos.deliveryTime")}</label>
              <DateInput
                type="datetime-local"
                value={deliveryDate ?? ""}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
            </div>
          )}
    </>
  );
  const pricingConflictAction = pricingConflictId === activeId ? (
    <button
      type="button"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full whitespace-normal")}
      disabled={refreshingPricing || pricingRoutePending || submitting || !online}
      onClick={() => void refreshCheckoutPricing()}
    >
      <RefreshCw className={cn("h-4 w-4 shrink-0", (refreshingPricing || pricingRoutePending) && "animate-spin")} />
      {t("pos.pricingConflict.refresh")}
    </button>
  ) : null;
  // Leaving an empty cart (order completed or parked) returns to the catalog, like iOS dismissing CheckoutSheet.
  if (mobileView === "cart" && cart.length === 0) setMobileView("catalog");
  const showMobileCheckout = phone && mobileView === "cart" && cart.length > 0;

  return (
    <div
      className="relative flex h-full min-h-0 overflow-hidden"
      style={keyboardInset > 0 ? { height: `calc(100% - ${keyboardInset}px)` } : undefined}
    >
      {/* trạng thái offline / đồng bộ */}
      {heldSaved && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-ok px-4 py-3 text-sm font-semibold text-white shadow-e2" role="status">
          <CheckCircle2 className="h-4 w-4" />
          {t("pos.held.savedToast")}
        </div>
      )}
      {priceBookNotice && (
        <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[95] flex justify-center" role="status">
          <button type="button" onClick={() => setPriceBookNotice("")} className="pointer-events-auto flex max-w-lg items-start gap-2 rounded-xl border border-warn/40 bg-surface px-4 py-3 text-left text-sm font-medium shadow-e2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
            {priceBookNotice}
          </button>
        </div>
      )}
      {(!online || pending > 0 || pricingConflicts > 0 || syncing || offlineSaved) && (
        <div className="absolute top-2 left-1/2 w-max -translate-x-1/2 z-50 text-xs font-medium" style={{ maxWidth: "calc(100% - 1rem)" }} role="status">
          <span className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full",
            !online || pricingConflicts > 0 ? "bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-300"
              : "bg-sky-100 text-sky-800 border border-sky-300 dark:bg-sky-950/70 dark:text-sky-300"
          )}>
            {!online ? <><WifiOff className="w-3.5 h-3.5" />{t(offlineSyncEnabled ? "pos.offline.banner" : "pos.offline.bannerDirect")}</>
              : syncing ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" />{t("pos.offline.syncing")}</>
              : pricingConflicts > 0 ? <>{t("pos.pricingConflict.queued", { count: pricingConflicts })}</>
              : pending > 0 ? <><RefreshCw className="w-3.5 h-3.5" />{t("pos.offline.pending", { n: pending })}</>
              : <>{t("pos.offline.savedToast")}</>}
          </span>
        </div>
      )}

      {/* left: catalog */}
      <div className={cn("flex-1 flex flex-col p-3 sm:p-4 min-w-0 min-h-0 overflow-y-auto overscroll-contain max-lg:bg-canvas max-lg:p-0", mobileView === "cart" && "hidden lg:flex")} data-pos-catalog>
        {/* iOS POSBottomBar: count and total, "More" (order note), and the primary action. */}
        <div className={cn("fixed inset-x-0 bottom-(--mobile-tabbar-space) z-50 flex items-center gap-2 border-t border-border bg-surface px-ios-inset py-3 lg:hidden", keyboardInset > 0 && "hidden")}>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-ios-label-secondary">{t("mobile.pos.itemCount", { count: cart.length })}</div>
            <div className="truncate text-[20px] font-bold leading-7 tabular-nums">{formatCurrency(total)}</div>
          </div>
          <span className="h-[52px] w-px shrink-0 bg-border" aria-hidden="true" />
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMobileMoreOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={mobileMoreOpen}
              className="flex size-[54px] flex-col items-center justify-center gap-0.5 rounded-[14px] border border-border bg-surface text-ios-label"
            >
              <MoreHorizontal className="size-5" strokeWidth={2.6} aria-hidden="true" />
              <span className="text-[13px] font-semibold leading-4">{t("nav.more")}</span>
            </button>
            {mobileMoreOpen && (
              <>
                <button type="button" aria-label={t("common.close")} onClick={() => setMobileMoreOpen(false)} className="fixed inset-0 z-40 cursor-default" />
                <div role="menu" className="absolute bottom-[calc(100%+10px)] left-1/2 z-50 w-64 -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-surface shadow-e2">
                  {([
                    { key: "note", icon: FileText, label: t("mobile.pos.addNote"), run: () => setMobileNoteOpen(true), disabled: cart.length === 0 },
                    { key: "product", icon: PackagePlus, label: t("pos.addProduct"), run: () => openProductCreator("product"), disabled: false },
                    { key: "quick", icon: ListPlus, label: t("pos.quickLine.title"), run: () => setQuickLineOpen(true), disabled: isCameraQuoteDraft || !canAddCatalogProducts },
                    { key: "ai", icon: Sparkles, label: t("aiQuick.pos.open"), run: () => setAiQuickOpen(true), disabled: false },
                  ] as const).map(({ key, icon: ItemIcon, label, run, disabled }) => (
                    <button
                      key={key}
                      type="button"
                      role="menuitem"
                      disabled={disabled}
                      onClick={() => { setMobileMoreOpen(false); run(); }}
                      className="flex min-h-12 w-full items-center gap-3 border-b border-border px-4 text-left text-[17px] last:border-b-0 active:bg-black/[0.05] disabled:text-ios-label-tertiary"
                    >
                      <ItemIcon className="size-5 shrink-0 text-ios-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              // Like CheckoutSheet.swift: checkout opens on cash unless a QR payment is still waiting.
              if (!sepayActive && payMethod !== "cash") setPayMethod("cash");
              setMobileView("cart");
            }}
            className="flex h-[54px] min-w-0 flex-[1.2] items-center justify-center rounded-[14px] bg-ios-accent px-3 text-[17px] font-bold text-white disabled:bg-black/[0.06] disabled:text-ios-label-secondary dark:disabled:bg-white/[0.1]"
          >
            <span className="truncate">{isQuoteDraft ? t("common.confirm") : primaryActionLabel}</span>
          </button>
        </div>
        <div className="mb-3 space-y-2 max-lg:mb-0 max-lg:space-y-3 max-lg:bg-surface max-lg:px-ios-inset max-lg:pt-3">
          {invoiceTabs}
          {canRecoverLegacyOutbox && legacyOutboxCount > 0 && (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold">{t("pos.offline.legacyOutboxTitle", { count: legacyOutboxCount })}</p>
                  <p className="mt-1">{t("pos.offline.legacyOutboxBody")}</p>
                  <p className="mt-1 text-xs opacity-80">{t("pos.offline.legacyOutboxPrivacy")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void exportLegacyOutboxRecoveryCopy()}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "h-9 shrink-0 gap-2 border-amber-500/50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-100 dark:hover:bg-amber-900/60",
                  )}
                >
                  <FileText className="h-4 w-4" />
                  {t("pos.offline.legacyOutboxExport")}
                </button>
              </div>
            </div>
          )}
          {showSourceInvoiceBanner && sourceInvoice && (
            <div className={cn(
              "grid min-w-0 gap-2 rounded-xl border p-3 max-lg:px-3 max-lg:py-2",
              isEditMode
                ? "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/20"
                : "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/20"
            )}>
              <div className="flex min-w-0 flex-row items-center justify-between gap-2 text-sm">
                <div className="min-w-0 flex-1">
                  <Text
                    as="div"
                    weight="bold"
                    size="sm"
                    className="max-lg:truncate"
                    tx={sourceTitleTx}
                    txOptions={{ code: sourceInvoice.code }}
                  />
                  <Text
                    as="div"
                    variant="muted"
                    size="xs"
                    className="mt-0.5 max-lg:truncate"
                    tx={sourceDescriptionTx}
                    txOptions={{ dateTime: sourceInvoice.saleTime ?? "—", count: sourceInvoice.mergeOrderIds?.length ?? 0 }}
                  />
                </div>
                <div className="flex gap-2 shrink-0">
                  <Link
                    href={isMergeMode
                      ? `/orders/merge?${new URLSearchParams((sourceInvoice.mergeOrderIds ?? []).map((id) => ["ids", id])).toString()}`
                      : sourceInvoice.id ? Routes.salesOrder(sourceInvoice.id, sourceInvoice.kind === "quote" ? "quote" : sourceInvoice.kind === "booking" ? "confirmed" : "completed") : Routes.Sales}
                    target="_blank"
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 px-3 text-xs font-semibold text-slate-600 max-lg:h-8 max-lg:px-2.5")}
                  >
                    {t(isMergeMode ? "pos.invoiceEdit.viewMergeSources" : "pos.invoiceEdit.viewOriginal")}
                  </Link>
                </div>
              </div>
              {(sourceInvoice.missingLineCount ?? 0) > 0 && (
                <p role="alert" className="text-xs font-medium text-er">
                  {t("pos.invoiceEdit.missingLines", { count: sourceInvoice.missingLineCount ?? 0 })}
                </p>
              )}
            </div>
          )}
          {aiUnresolvedItems.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-amber-800 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-300">
              <div className="text-xs font-bold uppercase tracking-wide">AI chưa tìm thấy sản phẩm trong danh mục active</div>
              <div className="mt-1 text-xs">
                Những dòng này chưa được thêm vào POS. Kiểm tra SKU/tên sản phẩm hoặc bật/tạo sản phẩm active trước khi bán.
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {aiUnresolvedItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => { setBrowsing(true); setSearch(item.sku ?? item.label); }}
                    className="max-w-full rounded-full border border-amber-300 bg-white px-2.5 py-1 text-left text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30"
                    title={item.reason}
                  >
                    <span className="block max-w-[360px] truncate">
                      {item.sku ? `${item.sku} · ` : ""}{item.label} · SL {item.quantity}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {isCameraQuoteDraft && (
            <CameraQuotePanel
              products={searchableProducts}
              packages={cameraPackages}
              priceBook={priceBook}
              cameraQuoteSettings={cameraQuoteSettings}
              onChange={setCameraPackages}
            />
          )}
          {isReturnInvoiceDraft && (
            <div className="flex min-h-[50px] items-center rounded-xl border border-primary-200 bg-primary-50/70 px-4 text-sm text-primary-800 dark:border-primary-900 dark:bg-primary-950/30 dark:text-primary-200">
              {t("pos.returns.invoiceCatalogLocked")}
            </div>
          )}
          {!isCameraQuoteDraft && canAddCatalogProducts && <div className="relative flex gap-2">
            <ProductSearchPicker
              query={search}
              onQueryChange={setSearch}
              browseItems={browseSearchResults}
              loadItems={loadPosSearchResults}
              itemKey={(result) => `${result.product.id}:${result.unitName ?? "variants"}`}
              scan={unitResultScanFields}
              initialScanOpen={openScannerOnStart}
              onSelect={(result) => selectProduct(result.product, result.unitName)}
              isItemDisabled={(result) => cart.some((line) => line.product.id === result.product.id && (result.unitName == null || line.unitName === result.unitName))}
              keepOpenOnSelect
              open={browsing}
              onOpenChange={setBrowsing}
              placeholder={t("mobile.pos.searchPrompt")}
              mobileFullScreen={{
                title: t("mobile.pos.productSearchTitle"),
                subtitle: t("mobile.pos.productSearchSubtitle"),
                backLabel: t("common.back"),
                doneLabel: t("mobile.invoices.selectDone"),
                selectedCount: cart.length,
                // iOS POSProductSearchView: "+" beside the search field opens the product kind picker.
                trailingActions: (
                  <ProductCreateMenu
                    label={t("pos.addProduct")}
                    showLabel={false}
                    nativeMobile
                    triggerClassName="max-lg:size-[52px] max-lg:rounded-[15px]"
                    onOpen={() => (document.activeElement as HTMLElement | null)?.blur()}
                    onSelect={openProductCreator}
                    items={productCreateMenuItems}
                    additionalActions={productCreateMenuActions}
                  />
                ),
              }}
              emptyMessage={search.trim() ? t("pos.noSearchResults") : t("pos.noProducts")}
              loadingMessage={t("common.loading")}
              unavailableMessage={t("common.error")}
              closeLabel={t("common.close")}
              debounceMs={PRODUCT_SEARCH_DEBOUNCE_MS}
              className="flex-1"
              surfaceClassName="lg:min-w-[520px]"
              inputClassName="max-lg:h-14 max-lg:rounded-2xl max-lg:border-ios-stroke/50 max-lg:pl-12 max-lg:text-[17px] max-lg:placeholder:text-ios-label-secondary"
              renderItem={(result) => {
                const p = result.product;
                const resultUnit = result.unitName;
                const { stock, onHand, booked } = cartLineStock({
                  kind: sourceInvoice?.kind,
                  stock: Number(p.stock),
                  booked: Number(p.booked),
                  held: heldStockById.get(p.id) ?? 0,
                });
                const stockManaged = isProductStockManaged(p.categoryName, p.productKind);
                const line = cart.find((item) => item.product.id === p.id && (resultUnit == null || item.unitName === resultUnit));
                const ordered = orderedBaseQuantityByProduct.get(p.id) ?? 0;
                const stockInsufficient = exceedsAvailableStock(stockManaged, stock, ordered + booked, isReturnDraft);
                const children = productChildren(p);
                const resultPriceLabel = line
                  ? `${formatCurrency(effPrice(line).price)}${posUnitSuffix(line.unitName)}`
                  : p.isVariantParent || resultUnit == null
                    ? priceLabelFor(p, priceBook)
                    : `${formatCurrency(unitPriceFor(p, result.alternateUnit, priceBook, data.priceBooks))}${posUnitSuffix(resultUnit)}`;
                return (
                  <ProductSearchResultLayout
                    selected={Boolean(line)}
                    leading={<PosProductThumbnail product={p} />}
                    summary={(
                      <>
                        <div className={cn(productSearchNameClass, "whitespace-normal break-words font-medium")}>{productDisplayName(p)}{resultUnit == null ? "" : ` · ${resultUnit}`}</div>
                        {p.isVariantParent ? (
                          <div className={productSearchMetaClass}>{children.length} SKU con</div>
                        ) : null}
                        {stockManaged && <ProductSearchStockLabel
                          quantity={onHand}
                          unit={resultUnit ?? p.baseUnit}
                          unitMultiplier={Number(result.alternateUnit?.multiplier) || 1}
                          label={t("pos.stockLabel")}
                          className={cn(stockInsufficient && "text-er", stock <= 0 && "max-lg:text-ios-red")}
                        />}
                      </>
                    )}
                    desktopPriceWithControls
                    addTileIcon={p.isVariantParent ? "chevron" : "plus"}
                    price={<div className={cn(productSearchPriceClass, "w-24 text-right sm:w-32 max-lg:w-auto")}>{resultPriceLabel}</div>}
                    controls={line ? (
                      <>
                        {line && (
                          <PosQuantitySlot onClick={(event) => event.stopPropagation()} className="max-lg:w-auto">
                            <PosLineStepper
                              size="search"
                              className="lg:hidden"
                              value={line.quantity}
                              max={line.returnSoldQuantity}
                              invalid={stockInsufficient}
                              onChange={(quantity) => setQty(line.key, quantity)}
                              decreaseLabel={line.quantity <= 1 && !isReturnDraft ? t("mobile.pos.removeLine") : t("mobile.pos.decrease")}
                              increaseLabel={t("mobile.pos.increase")}
                              quantityLabel={t("mobile.pos.quantity")}
                            />
                            <QuantityInput
                              value={line.quantity}
                              onChange={(quantity) => setQty(line.key, quantity)}
                              min={0}
                              max={line.returnSoldQuantity}
                              suffix={isReturnDraft && line.returnSoldQuantity != null ? `/${formatNumber(line.returnSoldQuantity)}` : undefined}
                              suffixBelow={isReturnDraft && line.returnSoldQuantity != null}
                              clearZeroOnFocus={isReturnDraft && line.returnSoldQuantity != null}
                              size="sm"
                              className={cn("w-full max-lg:hidden", stockInsufficient && "border-er text-er focus-within:border-er")}
                              inputClassName={cn(stockInsufficient && "border-er text-er")}
                            />
                          </PosQuantitySlot>
                        )}
                      </>
                    ) : undefined}
                  />
                );
              }}
            />
            {showPriceComparison && (
              <div ref={posPriceFilterRef} className="relative shrink-0 max-lg:hidden">
                <button
                  type="button"
                  aria-label={t("inventory.priceFilter.title")}
                  aria-haspopup="dialog"
                  aria-expanded={posPriceFilterOpen}
                  onClick={() => setPosPriceFilterOpen((open) => !open)}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl border transition-colors lg:h-10 lg:w-10",
                    hasPosPriceComparison
                      ? "border-primary-500 bg-primary-50 text-primary-700"
                      : "border-border bg-surface text-slate-500 hover:bg-surface-2",
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
                {posPriceFilterOpen && (
                  <div
                    role="dialog"
                    aria-label={t("inventory.priceFilter.title")}
                    className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-4 shadow-2xl"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="font-bold">{t("inventory.priceFilter.title")}</h3>
                      <button
                        type="button"
                        aria-label={t("common.close")}
                        onClick={() => setPosPriceFilterOpen(false)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-surface-2"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="space-y-3">
                      <LumaWebPicker
                        ariaLabel={t("inventory.priceFilter.condition")}
                        name="pos-price-condition"
                        value={posPriceCondition}
                        options={[
                          { value: "", label: t("inventory.priceFilter.chooseCondition") },
                          { value: "lt", label: t("inventory.priceFilter.lt") },
                          { value: "lte", label: t("inventory.priceFilter.lte") },
                          { value: "eq", label: t("inventory.priceFilter.eq") },
                          { value: "gte", label: t("inventory.priceFilter.gte") },
                          { value: "gt", label: t("inventory.priceFilter.gt") },
                        ]}
                        onChange={setPosPriceCondition}
                      />
                      <LumaWebPicker
                        ariaLabel={t("inventory.priceFilter.against")}
                        name="pos-price-against"
                        value={posPriceAgainst}
                        options={[
                          { value: "", label: t("inventory.priceFilter.chooseAgainst") },
                          { value: "cost", label: t("inventory.priceFilter.cost") },
                          { value: "lastPurchase", label: t("inventory.priceFilter.lastPurchase") },
                        ]}
                        onChange={setPosPriceAgainst}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPosPriceCondition("");
                        setPosPriceAgainst("");
                      }}
                      className="mt-4 min-h-10 w-full rounded-lg border border-primary-500 font-semibold text-primary-700 hover:bg-primary-50"
                    >
                      {t("common.clear")}
                    </button>
                  </div>
                )}
              </div>
            )}
            {/* Phones reach these through the bottom bar's "More" menu, as on iOS. */}
            <div className="contents max-lg:hidden">
            <ProductCreateMenu
              label={t("pos.addProduct")}
              showLabel={false}
              onSelect={openProductCreator}
              items={productCreateMenuItems}
              additionalActions={productCreateMenuActions}
            />
            <AiQuickActionButton
              onClick={() => setAiQuickOpen(true)}
              label={t("aiQuick.pos.open")}
              className="h-11 w-11 lg:h-10 lg:w-10 lg:min-h-0 lg:min-w-0"
            />
            </div>
          </div>}
          {/* iOS CustomerAndPriceBookPicker: borderless customer and price-book triggers. */}
          <div className="-mx-ios-inset flex items-center gap-[18px] border-b border-border px-ios-inset pb-1 lg:hidden">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <UserRound className="size-5 shrink-0 text-ios-label-secondary" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <Combobox
                  value={customerId}
                  onChange={changeCustomer}
                  placeholder={t("pos.walkInCustomer")}
                  ariaLabel={t("orders.cols.customer")}
                  triggerClassName={nativePickerTrigger}
                  options={customerOptions.map((c) => ({ value: c.id, label: c.name, hint: c.phone ?? undefined }))}
                  actionLabel={t("customers.createNew")}
                  actionIcon={<UserPlus className="h-4 w-4" />}
                  onAction={() => setCustomerCreateOpen(true)}
                />
                {customer && Number(customer.currentDebt) > 0 && (
                  <div className="-mt-2 pb-1 text-[12px] font-bold tabular-nums text-ios-red">
                    {t("mobile.pos.debtBadge", { debt: formatCurrency(Number(customer.currentDebt)) })}
                  </div>
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <Combobox
                value={priceBook || defaultBook?.id || ""}
                onChange={(id) => {
                  const pb = data.priceBooks.find((book) => book.id === id);
                  changePriceBook(!pb || pb.isDefault ? "" : pb.id);
                }}
                placeholder={t("pos.priceBook.title")}
                ariaLabel={t("pos.priceBook.title")}
                allowClear={false}
                showSearch={false}
                disabled={!canEditPriceBook}
                triggerClassName={nativePickerTrigger}
                options={priceBookOptions}
              />
            </div>
          </div>
        </div>

        {!isCameraQuoteDraft && orderLinesPanel}
      </div>

      {/* right: cart — rộng hơn để thao tác đơn thoải mái */}
      <PosCartScrollSurface className="max-lg:hidden">
        {/* customer + bảng giá */}
        <div className="p-3 border-b border-border space-y-2">
          <div className="flex gap-2">
            <div className="flex flex-1 min-w-0">
              <Combobox
                value={customerId}
                onChange={changeCustomer}
                placeholder={t("pos.walkInCustomer")}
                className="min-w-0 flex-1"
                options={customerOptions.map((c) => ({ value: c.id, label: c.name, hint: c.phone ?? undefined }))}
                actionLabel={t("customers.createNew")}
                actionIcon={<UserPlus className="h-4 w-4" />}
                onAction={() => setCustomerCreateOpen(true)}
              />
            </div>
            <Combobox
              value={priceBook || defaultBook?.id || ""}
              onChange={(id) => {
                const pb = data.priceBooks.find((book) => book.id === id);
                changePriceBook(!pb || pb.isDefault ? "" : pb.id);
              }}
              placeholder={t("pos.priceBook.title")}
              allowClear={false}
              showSearch={false}
              disabled={!canEditPriceBook}
              className={cn("w-48 shrink-0", !isDefaultBook && "[&_button]:border-primary-500 [&_button]:text-primary-700 dark:[&_button]:text-primary-300")}
              options={priceBookOptions}
            />
          </div>
          {checkoutExtras}
        </div>

        <div className="p-3 border-t border-border space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-slate-500">{t("pos.subtotal")}</span>
            <span className="tabular-nums">{formatCurrency(subtotal)}</span>
          </div>
          {isReturnDraft && discountVnd > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500">{t("pos.discount")}</span>
              <span className="tabular-nums">− {formatCurrency(discountVnd)}</span>
            </div>
          )}
          {isReturnDraft && taxAmount > 0 && (
            <div className="flex justify-between items-center">
              <span className="text-slate-500">{t("pos.tax")}</span>
              <span className="tabular-nums">+ {formatCurrency(taxAmount)}</span>
            </div>
          )}
          {!isReturnDraft && (
            <>
              <PosSummaryAdjustRow
                label={t("pos.discount")}
                hint={`− ${formatCurrency(discountVnd)}`}
                hintVisible={discountMode === "pct" && discountInput > 0}
              >
                <PosAmountModeInput
                  value={discountInput}
                  mode={discountMode}
                  onValueChange={setDiscountInput}
                  onModeChange={setDiscountMode}
                />
              </PosSummaryAdjustRow>
              {taxPrefs.vatTreatment === "taxable" && (
                <PosSummaryAdjustRow
                  label={`${t("pos.tax")}${mixedTaxRates ? " · nhiều mức" : ""}`}
                  hint={`${taxPrefs.priceIncludesTax ? "=" : "+"} ${formatCurrency(taxAmount)}`}
                  hintVisible
                >
                  <PosAmountModeInput value={taxRate} mode="pct" onValueChange={setTaxRate} />
                </PosSummaryAdjustRow>
              )}
              <PosSummaryAdjustRow label={t("pos.shipping")}>
                <PosAmountModeInput value={shippingFee} mode="vnd" onValueChange={setShippingFee} />
              </PosSummaryAdjustRow>
            </>
          )}
          <div className="flex justify-between text-base font-semibold pt-1">
            <span>{t(isReturnDraft ? "returns.totalRefund" : "pos.total")}</span>
            <span className="text-primary-600 tabular-nums">{formatCurrency(total)}</span>
          </div>
        </div>

        <div className="flex-1" />

        {/* phương thức + nút — ghim đáy panel */}
        <div className="p-3 border-t border-border space-y-2 text-sm">
          {isDraftEditMode ? (
            <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs text-slate-500">
              {t("pos.invoiceEdit.draftPaymentHint")}
            </div>
          ) : isReturnDraft ? (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {(["cash", "bank_transfer", "credit"] as PayMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void selectPayMethod(m)}
                    className={cn(
                      "py-1.5 rounded-lg text-xs font-medium border",
                      payMethod === m
                        ? "bg-primary-600 text-white border-primary-600"
                        : "border-border text-slate-600 dark:text-slate-300"
                    )}
                  >
                    {t(m === "credit" ? "returns.refundMethods.debt_deduct" : `returns.refundMethods.${m}`)}
                  </button>
                ))}
              </div>
              <div className="flex justify-between rounded-lg border border-border bg-surface-2 px-3 py-2">
                <span className="text-slate-500">{t("returns.totalRefund")}</span>
                <span className="font-semibold tabular-nums text-er">{formatCurrency(total)}</span>
              </div>
            </>
          ) : isInvoiceDraft ? (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {(["cash", "bank_transfer", "credit"] as PayMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void selectPayMethod(m)}
                    className={cn(
                      "py-1.5 rounded-lg text-xs font-medium border",
                      payMethod === m
                        ? "bg-primary-600 text-white border-primary-600"
                        : "border-border text-slate-600 dark:text-slate-300"
                    )}
                  >
                    {t(`pos.payMethods.${m}`)}
                  </button>
                ))}
              </div>

              {/* Sửa hóa đơn dùng đúng UI như tạo hóa đơn: ô "khách trả" là tổng khách đã trả */}
              <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">
                    {payMethod === "credit" ? t("pos.payMethods.credit") : t("pos.paidAmount")}
                  </span>
                  {payMethod !== "credit" ? (
                    <MoneyInput
                      value={paidFieldValue}
                      onChange={(v) => setPaidInput(v ?? 0)}
                      className="no-spinner min-h-11 w-36 rounded-md border border-border bg-surface px-2 py-1 text-right text-base lg:min-h-0 lg:text-sm"
                    />
                  ) : (
                    <span className="w-36 px-2 py-1 text-right text-sm font-semibold text-warn tabular-nums border border-transparent">
                      {formatCurrency(amountDue)}
                    </span>
                  )}
                </div>
              {owedNotice && <p className="text-xs text-warn text-right">{owedNotice}</p>}
              {paidBelowCollected && (
                <p className="text-xs text-warn text-right">{t("pos.invoiceEdit.paidBelowCollected", { amount: formatCurrency(paidOffset) })}</p>
              )}
              {excessOverTotal > 0 && (
                <OverpaySummary
                  paid={enteredTotalPaid}
                  excess={excessOverTotal}
                  choice={overpayChoice}
                  hasCustomer={Boolean(customerId)}
                  onChoice={setOverpayChoice}
                />
              )}
            </>
          ) : (
            <div className="flex justify-between rounded-lg border border-border bg-surface-2 px-3 py-2">
              <span className="text-slate-500">{t(isQuoteDraft ? "pos.quoteAmount" : "pos.customerDue")}</span>
              <span className="font-semibold tabular-nums">{formatCurrency(total)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">{t("pos.printTemplate")}</span>
            <Select
              aria-label={`${t("pos.printTemplate")}: ${activePrintTemplate.name}${activePrintTemplate.isDefault ? `, ${t("pos.printTemplateDefaultBadge")}` : ""}`}
              value={activePrintTemplate.id}
              onValueChange={changePrintTemplate}
              options={activePrintTemplates.map((template) => ({
                value: template.id,
                label: template.name,
                labelIcon: template.isDefault ? (
                  <>
                    <Star className="h-3.5 w-3.5 fill-current text-primary-600" aria-hidden="true" />
                    <span className="sr-only">{t("pos.printTemplateDefaultBadge")}</span>
                  </>
                ) : undefined,
              }))}
              searchable
              searchPlaceholder={t("pos.searchPrintTemplates")}
              size="sm"
              rootClassName="w-44 shrink-0"
              className="w-full min-w-0"
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          {pricingConflictAction}

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 lg:flex">
            {!initialSourceInvoice && !initialContext && (
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => void parkActiveDraft()}
                title={t("pos.held.holdHint")}
                className="px-3 py-3 rounded-xl border border-border text-sm font-medium disabled:opacity-50 whitespace-nowrap"
              >
                {t("pos.held.hold")}
              </button>
            )}
            <div className="relative">
              <button
                disabled={(isReturnDraft ? !hasReturnQuantity : cart.length === 0) || submitting}
                onClick={() => doPrint()}
                title={t("pos.printSlip")}
                className="h-full px-3 py-3 rounded-xl border border-border text-sm font-medium disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                {t("pos.printSlip")}
              </button>
            </div>
            <button
              disabled={(isReturnDraft ? !hasReturnQuantity : cart.length === 0) || submitting || refreshingPricing || pricingRoutePending || !data.warehouse || !!sepayCheckout || sepayCheckoutLoading}
              onClick={submitActiveDraft}
              className="col-span-2 flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-primary-600 px-2 py-3 text-center text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 lg:col-span-1 lg:min-h-0 lg:px-0 lg:text-base"
            >
              {submittingMode !== null && <Loader2 className="w-4 h-4 animate-spin" />}
                {primaryActionLabel} · {formatCurrency(total)}
            </button>
          </div>
          {isEditMode && (
            <Text as="p" variant="muted" className="text-[11px] text-right" tx={isMergeMode ? "pos.invoiceEdit.mergeFootnote" : isDraftEditMode ? "pos.invoiceEdit.editDraftFootnote" : "pos.invoiceEdit.editFootnote"} />
          )}
        </div>
      </PosCartScrollSurface>

      <AiQuickActionModal
        open={aiQuickOpen}
        title={t("aiQuick.pos.title")}
        description={t("aiQuick.pos.description")}
        placeholder={t("aiQuick.pos.placeholder")}
        submitLabel={t("aiQuick.pos.submit")}
        applyLabel={t("aiQuick.pos.apply")}
        preset="pos_voice_cart_draft"
        surface="pos"
        acceptedIntents={["pos_voice_cart_draft", "pos_image_cart_draft"]}
        hasExistingData={false}
        existingDataLabel={t("aiQuick.pos.existingData")}
        onClose={() => setAiQuickOpen(false)}
        onApply={applyAiCartPreview}
      />
      {quickLineOpen && (
        <PosQuickLineDialog
          onClose={() => setQuickLineOpen(false)}
          onAdd={addQuickPosLine}
        />
      )}
      <CustomerCreateDialog
        open={customerCreateOpen}
        onOpenChange={setCustomerCreateOpen}
        onCreated={applyCreatedCustomer}
        createAction={createPosCustomer}
      />
      {showMobileCheckout && (
        <PosMobileCheckout
          title={t(isQuoteDraft ? "mobile.checkout.quoteTitle" : "mobile.checkout.title")}
          subtitle={[draftDisplayLabel(active, Math.max(0, invoices.findIndex((inv) => inv.id === activeId))), customer?.name].filter(Boolean).join(" · ")}
          locked={sepayActive}
          onBack={async () => {
            if (sepayFinalizing) return;
            if (sepayActive) {
              if (!await confirm({ title: t("mobile.checkout.pendingCloseTitle"), description: t("mobile.checkout.pendingCloseMessage"), confirmLabel: t("mobile.checkout.pendingCloseConfirm"), variant: "warning" })) return;
              closeSepayCheckout();
            }
            setMobileView("catalog");
          }}
          pricing={{
            heading: t(isQuoteDraft ? "pos.quotePricingDetails" : "pos.paymentDetails"),
            subtotal,
            total,
            refund: isReturnDraft ? { discount: discountVnd, tax: taxAmount } : null,
            adjustments: isReturnDraft ? null : {
              discountInput,
              discountMode,
              discountAmount: discountVnd,
              onDiscountInput: setDiscountInput,
              onDiscountMode: setDiscountMode,
              tax: taxPrefs.vatTreatment === "taxable" ? {
                rate: taxRate,
                amount: taxAmount,
                label: mixedTaxRates ? t("mobile.checkout.vatMixed") : t("mobile.checkout.vat", { rate: taxRate }),
                onRate: setTaxRate,
              } : null,
              shippingFee,
              onShippingFee: setShippingFee,
            },
          }}
          payment={isDraftEditMode || !(isReturnDraft || isInvoiceDraft) ? null : {
            methods: (["cash", "bank_transfer", "credit"] as const).map((key) => ({
              key,
              label: isReturnDraft && key === "credit" ? t("returns.refundMethods.debt_deduct") : t(`mobile.checkout.${key}`),
            })),
            selected: payMethod,
            onSelect: (method) => void selectPayMethod(method),
            paid: isReturnDraft ? null : {
              value: paidFieldValue,
              // Typing the full amount makes the field follow the total again.
              onChange: (value) => setPaidInput(value === paidFieldDefault ? null : value),
              // Change/remaining compare the entered total paid with the invoice total.
              due: total,
              // On "Ghi nợ" the amount row is hidden, so the excess choice sits on top.
              settlement: payMethod === "credit" && excessOverTotal > 0 ? (
                <OverpaySummary
                  paid={enteredTotalPaid}
                  excess={excessOverTotal}
                  choice={overpayChoice}
                  hasCustomer={Boolean(customerId)}
                  onChoice={setOverpayChoice}
                />
              ) : null,
              overpay: excessOverTotal > 0 ? (
                <OverpaySummary
                  variant="mobile"
                  paid={enteredTotalPaid}
                  excess={excessOverTotal}
                  choice={overpayChoice}
                  hasCustomer={Boolean(customerId)}
                  onChoice={setOverpayChoice}
                />
              ) : null,
              isCredit: payMethod === "credit",
              owedNotice,
            },
            qr: sepayActive ? {
              amount: sepayCheckout?.amount ?? sepayCheckoutAmount,
              imageUrl: sepayCheckout?.qrImageUrl ?? null,
              bankName: sepayCheckout ? sepayCheckout.bankAccount.gateway ?? sepayCheckout.bankAccount.bankCode : "",
              accountName: sepayCheckout?.bankAccount.accountName ?? "",
              accountNumber: sepayCheckout?.bankAccount.accountNumber ?? "",
              reference: sepayCheckout?.reference ?? "",
              received: sepayReceived,
              autoConfirm: sepayCheckout?.autoConfirm !== false,
              owedNotice,
              onManualConfirm: confirmSepayPaymentManually,
            } : null,
          }}
          notice={isDraftEditMode ? t("pos.invoiceEdit.draftPaymentHint") : isMergeMode ? t("pos.invoiceEdit.mergeFootnote") : isEditMode ? t("pos.invoiceEdit.editFootnote") : undefined}
          timeField={saleTimeField}
          extras={(
            <>
              {checkoutExtras}
              {!initialSourceInvoice && !initialContext && (
                <button type="button" disabled={submitting} onClick={() => void parkActiveDraft()} className="flex min-h-11 w-full items-center text-left text-[17px] text-ios-accent disabled:opacity-50">
                  {t("pos.held.hold")}
                </button>
              )}
            </>
          )}
          printTemplates={activePrintTemplates}
          printTemplateId={activePrintTemplate.id}
          onPrintTemplate={changePrintTemplate}
          error={error || pricingConflictId === activeId ? <>{error}{pricingConflictAction}</> : null}
          onPrint={() => doPrint()}
          printDisabled={(isReturnDraft && !hasReturnQuantity) || submitting}
          confirmLabel={sepayActive
            ? t(sepayReceived ? "mobile.checkout.confirm" : "mobile.checkout.closePending")
            : sourcePrimaryLabel ?? (isInvoiceDraft && payMethod === "bank_transfer"
              ? t("mobile.checkout.createQr")
              : isInvoiceDraft || isReturnDraft ? t("mobile.checkout.confirm") : primaryActionLabel)}
          confirmTone={sepayActive && !sepayReceived ? "tinted" : "primary"}
          confirmDisabled={(isReturnDraft && !hasReturnQuantity) || submitting || sepayFinalizing || refreshingPricing || pricingRoutePending || !data.warehouse || partialNeedsCustomer}
          submitting={submittingMode !== null || sepayFinalizing}
          onConfirm={() => {
            if (!sepayActive) return void submitActiveDraft();
            // Money already arrived but saving the order failed: save again with the same session.
            if (sepayReceived && sepayCheckout) return void finalizeSepayCheckout(sepayCheckout);
            closeSepayCheckout();
          }}
        />
      )}
      {sepayActive && !showMobileCheckout && (
        <SepayCheckoutModal
          checkout={sepayCheckout}
          amount={sepayCheckout?.amount ?? sepayCheckoutAmount}
          loading={sepayCheckoutLoading}
          saving={sepayFinalizing}
          error={error || null}
          onSave={() => { if (sepayCheckout) void finalizeSepayCheckout(sepayCheckout); }}
          onManualConfirm={confirmSepayPaymentManually}
          onClose={closeSepayCheckout}
        />
      )}

      {/* Modal chọn bảng giá áp cho đơn đang mở */}
      {variantParent && (
        <VariantPickerModal
          parent={variantParent}
          priceBook={priceBook}
          usableStock={(child) => cartLineStock({
            kind: sourceInvoice?.kind,
            stock: Number(child.stock),
            booked: Number(child.booked),
            held: heldStockById.get(child.id) ?? 0,
          }).stock}
          onClose={() => setVariantParent(null)}
          onSelect={(child) => {
            addToCart(child);
            setVariantParent(null);
            closeSearch();
          }}
        />
      )}

      {addMenuOpen && addMenuPosition && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAddMenuOpen(false)} />
          <div
            className="fixed z-50 min-w-[190px] overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-e2"
            style={{ top: addMenuPosition.top, left: addMenuPosition.left }}
          >
            {(["invoice", "quote", "booking", "return_quick"] as PosDraftKind[]).map((kind) => {
              const ItemIcon = isReturnKind(kind) ? RotateCcw : kind === "quote" ? FileText : kind === "booking" ? ClipboardList : ShoppingCart;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => addDraft(kind)}
                  className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                >
                  <ItemIcon className="h-4 w-4 text-slate-400" />
                  {t(`pos.draftTabs.add.${kind}`)}
                </button>
              );
            })}
          </div>
        </>,
        document.body
      )}

      {draftKindPickerDraft && (
        <RowPreviewModal
          open
          onClose={() => setDraftKindPickerId(null)}
          title={t("pos.draftActions.changeTypeTitle")}
          subtitle={t("pos.draftActions.changeTypeDescription")}
          size="md"
          closeLabel={t("common.close")}
          footer={(
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDraftKindPickerId(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                disabled={draftKindSelection === draftKindPickerDraft.kind}
                onClick={() => void applyDraftKindChange()}
              >
                {t("pos.draftActions.changeTypeConfirm")}
              </Button>
            </div>
          )}
        >
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
              <span className="text-slate-500">{t("pos.draftActions.changeTypeCurrent")}</span>{" "}
              <span className="font-semibold">{t(`pos.draftActions.kind.${draftKindPickerDraft.kind}`)}</span>
            </div>
            <div
              role="listbox"
              aria-label={t("pos.draftActions.changeTypeTitle")}
              className="grid gap-2"
            >
              {SWITCHABLE_POS_DRAFT_KINDS.map((kind) => {
                const selected = draftKindSelection === kind;
                const ItemIcon = kind === "invoice" ? ShoppingCart : kind === "quote" ? FileText : ClipboardList;
                return (
                  <button
                    key={kind}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => setDraftKindSelection(kind)}
                    className={cn(
                      "flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors",
                      selected
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-700 dark:bg-primary-950/40 dark:text-primary-300"
                        : "border-border hover:border-primary-300 hover:bg-surface-2",
                    )}
                  >
                    <span className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
                      selected ? "bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300" : "bg-surface-2 text-slate-500",
                    )}>
                      <ItemIcon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{t(`pos.draftActions.kind.${kind}`)}</span>
                      <span className="block text-xs text-slate-500">{t(`pos.draftActions.kindDescription.${kind}`)}</span>
                    </span>
                    {selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-600" />}
                  </button>
                );
              })}
            </div>
          </div>
        </RowPreviewModal>
      )}

      <RowPreviewModal
        open={renameDraftId != null}
        onClose={() => setRenameDraftId(null)}
        title={t("pos.draftActions.renameTitle")}
        subtitle={t("pos.draftActions.renameDescription")}
        size="md"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRenameDraftId(null)}>{t("common.cancel")}</Button>
            <Button type="button" disabled={!renameDraftValue.trim()} onClick={saveDraftName}>{t("pos.draftActions.saveName")}</Button>
          </div>
        )}
      >
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          {t("pos.draftActions.nameLabel")}
          <Input
            autoFocus
            className="mt-1"
            value={renameDraftValue}
            maxLength={60}
            onChange={(event) => setRenameDraftValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveDraftName();
              }
            }}
          />
        </label>
      </RowPreviewModal>

      {/* Phiếu tạm để in (ẩn trên màn hình, chỉ hiện khi in) */}
      {previewJob && (
        <PosPrintPreviewScreen
          onClose={() => setPreviewJob(null)}
          onPrint={() => printNow(previewJob)}
          shareUrl={previewJob.shareHref}
          shareTitle={`${previewJob.title} ${previewJob.code}`}
        >
          {renderPrintDoc(previewJob, previewJob.template.paperDefault)}
        </PosPrintPreviewScreen>
      )}
      {printSize && printJob && createPortal(
        <div className="pos-print-root">
          {renderPrintDoc(printJob, printSize)}
        </div>,
        document.body
      )}
    </div>
  );
}

function SepayCheckoutModal({
  checkout,
  amount,
  loading,
  saving,
  error,
  onSave,
  onManualConfirm,
  onClose,
}: {
  checkout: SepayCheckout | null;
  amount: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onManualConfirm: () => Promise<string | null>;
  onClose: () => void;
}) {
  const t = useTranslations();
  const confirmed = checkout != null && ["confirmed", "reconciled", "manual_confirmed"].includes(checkout.status);
  const manuallyConfirmed = checkout?.status === "manual_confirmed";
  const sepayDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: sepayDialogRef });
  const autoConfirm = checkout?.autoConfirm !== false;
  const [manualConfirming, setManualConfirming] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  async function confirmManually() {
    if (!checkout || manualConfirming || confirmed) return;
    setManualConfirming(true);
    setManualError(null);
    const error = await onManualConfirm();
    if (error) setManualError(error);
    setManualConfirming(false);
  }

  return (
    <>
      <div className="fixed inset-0 z-[90] bg-slate-950/45" />
      <div ref={sepayDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-sepay-title"
        className="fixed inset-x-3 top-1/2 z-[100] mx-auto max-h-[min(92dvh,720px)] max-w-xl -translate-y-1/2 overflow-auto rounded-2xl border border-border bg-surface shadow-e2 sm:inset-x-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-600">{t("pos.sepay.paymentMethod")}</div>
            <div id="pos-sepay-title" className="text-base font-bold">{t("pos.sepay.title")}</div>
            <div className="mt-1 text-xs text-slate-500">
              {loading ? t("pos.sepay.preparing") : checkout ? t("pos.sepay.invoice", { code: checkout.orderCode }) : null}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-600 lg:h-8 lg:w-8">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-5 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] sm:p-5">
          <div className="space-y-3">
            <div className="rounded-2xl border border-primary-100 bg-primary-50/60 p-3 dark:border-primary-900/50 dark:bg-primary-950/20">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-primary-700 dark:text-primary-300">
                <span>{t("pos.sepay.scanHint")}</span>
                <span className="rounded-full bg-white px-2 py-1 text-[11px] tabular-nums text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200">{formatCurrency(amount)}</span>
              </div>
              <div className="mx-auto grid max-w-[260px] place-items-center rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                {checkout ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={checkout.qrImageUrl} alt={t("pos.sepay.qrAlt")} className="aspect-square w-full object-contain" />
                ) : (
                  <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 text-sm text-slate-500">
                    <Loader2 className="h-7 w-7 animate-spin text-primary-600" />
                    <span>{t("pos.sepay.preparing")}</span>
                  </div>
                )}
              </div>
            </div>
            <div className={cn(
              "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold",
              confirmed ? "bg-ok-soft text-ok" : autoConfirm || loading ? "bg-in-soft text-in" : "bg-surface-2 text-slate-600 dark:text-slate-300"
            )}>
              {confirmed ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : autoConfirm || loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Clock3 className="h-4 w-4 shrink-0" />}
              <span>{loading ? t("pos.sepay.preparing") : manuallyConfirmed ? t("pos.sepay.manualConfirmed") : confirmed ? t("pos.sepay.confirmed") : autoConfirm ? t("pos.sepay.waiting") : t("pos.sepay.waitingManual")}</span>
            </div>
          </div>

          <div className="space-y-3">
            {checkout ? (
              <>
                <div className="rounded-xl border border-border bg-canvas p-3 text-xs">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t("pos.sepay.transferDetails")}</div>
                  <div className="flex justify-between gap-3 border-t border-border/70 py-2"><span className="text-slate-500">{t("pos.sepay.bank")}</span><span className="text-right font-semibold">{checkout.bankAccount.gateway ?? checkout.bankAccount.bankCode}</span></div>
                  <div className="flex justify-between gap-3 border-t border-border/70 py-2"><span className="text-slate-500">{t("pos.sepay.account")}</span><span className="text-right font-mono font-semibold">{checkout.bankAccount.accountNumber}</span></div>
                  <div className="flex justify-between gap-3 border-t border-border/70 py-2"><span className="text-slate-500">{t("pos.sepay.name")}</span><span className="text-right font-semibold">{checkout.bankAccount.accountName}</span></div>
                  <div className="flex justify-between gap-3 border-t border-border/70 py-2"><span className="text-slate-500">{t("pos.sepay.reference")}</span><span className="text-right font-mono font-semibold">{checkout.reference}</span></div>
                </div>
                {!confirmed && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                    <div className="flex gap-2 text-xs leading-5 text-amber-900 dark:text-amber-100">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{t("pos.sepay.manualConfirmHint")}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void confirmManually()}
                      disabled={manualConfirming}
                      className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                    >
                      {manualConfirming && <Loader2 className="h-4 w-4 animate-spin" />}
                      {manualConfirming ? t("pos.sepay.manualConfirming") : t("pos.sepay.manualConfirm")}
                    </button>
                    {manualError && <div className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{manualError}</div>}
                  </div>
                )}
                {!confirmed && autoConfirm && <div className="text-xs leading-5 text-slate-500">{t("pos.sepay.checkingHint")}</div>}
              </>
            ) : (
              <div className="flex min-h-32 items-center justify-center rounded-xl border border-border bg-canvas p-4 text-center text-sm text-slate-500">
                {t("pos.sepay.preparing")}
              </div>
            )}
          </div>

          {/* Money arrived but the invoice was not saved: keep the payment and save again. */}
          {confirmed && !saving && error && (
            <div className="space-y-3 sm:col-span-2">
              <div role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</div>
              <button type="button" onClick={onSave} className="min-h-11 w-full rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
                {t("pos.sepay.saveAgain")}
              </button>
            </div>
          )}
          <button className={cn(
            "sm:col-span-2 min-h-11 w-full rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-2",
            confirmed ? "bg-surface-2" : "bg-surface"
          )} type="button" onClick={onClose}>
            {t("pos.sepay.trackLater")}
          </button>
        </div>
      </div>
    </>
  );
}

function VariantPickerModal({
  parent,
  priceBook,
  usableStock,
  onSelect,
  onClose,
}: {
  parent: PosProduct;
  priceBook: PriceBook;
  /** Warehouse stock plus what the invoice being edited gives back. */
  usableStock: (product: PosProduct) => number;
  onSelect: (product: PosProduct) => void;
  onClose: () => void;
}) {
  const t = useTranslations();
  const children = productChildren(parent);
  const variantDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: variantDialogRef });

  return (
    <>
      <div className="fixed inset-0 z-55 bg-slate-950/30" onClick={onClose} />
      <div ref={variantDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-variant-picker-title"
        className="fixed left-1/2 top-1/2 z-60 max-h-[min(80dvh,640px)] w-[560px] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-border bg-surface shadow-e2"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <div id="pos-variant-picker-title" className="whitespace-normal break-words font-semibold">{productDisplayName(parent)}</div>
            <div className="mt-0.5 text-xs text-slate-500">{children.length} SKU con · {priceLabelFor(parent, priceBook)}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-600 lg:h-8 lg:w-8">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[calc(min(80dvh,640px)-64px)] overflow-auto p-2">
          {children.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-400">{t("pos.noProducts")}</div>
          ) : (
            <div className="grid gap-2">
              {children.map((child) => {
                const stock = Number(child.stock);
                const stockManaged = isProductStockManaged(child.categoryName, child.productKind);
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onSelect(child)}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left hover:border-primary-300 hover:bg-primary-50/50 dark:hover:bg-primary-950/20"
                  >
                    <span className="min-w-0">
                      <span className="block whitespace-normal break-words text-sm font-semibold">{productDisplayName(child)}</span>
                      <span className="block text-xs text-slate-500">{child.sku}{child.barcode ? ` · ${child.barcode}` : ""}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold text-primary-600 tabular-nums">{priceLabelFor(child, priceBook)}</span>
                      {stockManaged && (
                        <span className={cn("block text-xs", usableStock(child) <= 0 ? "text-er" : "text-slate-500")}>{formatNumber(stock)} {child.baseUnit}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function CompanyLineDiscount({ count, onApply }: { count: number; onApply: (value: number, mode: LineDiscountMode) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(0);
  const [mode, setMode] = useState<LineDiscountMode>("pct");
  return (
    <div className="rounded-lg border border-border bg-surface-2 p-2.5 text-xs">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-9 w-full text-left font-semibold text-primary-700 dark:text-primary-300">
        Chiết khấu {count} dòng giá công ty
      </button>
      {open && (
        <div className="space-y-2 pt-1">
          <p className="text-slate-500">Áp dụng cho các dòng dùng Giá chưa chiết khấu. Số tiền tính trên mỗi đơn vị.</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PosAmountModeInput value={value} mode={mode} onValueChange={setValue} onModeChange={setMode} />
            <button type="button" disabled={count === 0} onClick={() => { onApply(value, mode); setOpen(false); }} className="min-h-11 rounded-lg bg-primary-600 px-3 font-semibold text-white hover:bg-primary-700 disabled:opacity-50">Áp dụng</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Popup sửa đơn giá + giảm giá (VND/%) cho 1 dòng — giống KiotViet. */
type LineEditorScreenProps = {
  thumbnail: React.ReactNode;
  code: string;
  quantity: number;
  maxQuantity?: number;
  onQuantityChange: (quantity: number) => void;
  stockSummary: string | null;
  stockInsufficient: boolean;
  unitOptions: { value: string; label: string; disabled?: boolean }[];
  unitName: string;
  onUnitChange: (unitName: string) => void;
  note: string;
  onNoteChange: (note: string) => void;
  onRemove: () => void;
};

function LinePriceEditor({
  line, invoicePriceBook, priceBooks, canUseBook, isReturn = false, onChange, onClose, screen,
}: {
  line: CartLine;
  /** Return tickets refund the customer, so the below-cost warning is suppressed. */
  isReturn?: boolean;
  invoicePriceBook: PriceBook;
  priceBooks: PosData["priceBooks"];
  /** Price book rules: validity, customer group, products outside the book. */
  canUseBook: (book: PosData["priceBooks"][number]) => boolean;
  onChange: (priceBook: PriceBook | undefined, unitPrice: number, lineDiscount: number, free: boolean, discountMode: LineDiscountMode, discountValue: number) => void;
  onClose: () => void;
  /** Full-screen phone layout mirroring the native POS line editor. */
  screen?: LineEditorScreenProps;
}) {
  const t = useTranslations();
  const defaultBook = priceBooks.find((book) => book.isDefault) ?? priceBooks[0];
  const lineEditorRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: lineEditorRef });
  const inheritedValue = "__invoice_price_book__";
  const [selectedBook, setSelectedBook] = useState(
    line.freeRestore
      ? inheritedValue
      : line.priceBook === undefined ? inheritedValue : line.priceBook || defaultBook?.id || inheritedValue,
  );
  const bookOptions = priceBooks
    .filter((book) => book.id === selectedBook || canUseBook(book))
    .map((book) => ({ value: book.id, label: book.name }));
  const editablePrice = line.freeRestore?.unitPrice ?? line.unitPrice;
  const editableDiscount = line.freeRestore?.lineDiscount ?? line.lineDiscount ?? 0;
  const editableDiscountValue = line.freeRestore?.lineDiscountValue ?? line.lineDiscountValue ?? editableDiscount;
  // A line without a discount opens in % mode; an existing discount keeps the
  // unit it was entered in.
  const editableDiscountMode: LineDiscountMode = editableDiscountValue > 0
    ? line.freeRestore?.lineDiscountMode ?? line.lineDiscountMode ?? "vnd"
    : "pct";
  const [editor, setEditor] = useState(() => {
    // Only a line switched to free carries freeRestore. A product whose price is
    // simply 0 must stay editable, so it does not open as "free" (which would
    // disable the price field and re-mark itself free when switched off).
    if (!line.freeRestore) return { ...createLinePriceEditorState(editablePrice, editableDiscount, editableDiscountMode, editableDiscountValue), free: false };
    return {
      ...createLinePriceEditorState(0, 0),
      restore: {
        price: String(editablePrice),
        discount: String(editableDiscountValue),
        discountMode: editableDiscountMode,
      },
    };
  });
  const [priceError, setPriceError] = useState("");
  const priceInputRef = useRef<HTMLInputElement>(null);
  // Native iOS presents the editor sheet before raising the keyboard.
  // Keep desktop's existing focus-on-open behavior; on iPhone wait for a tap.
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      priceInputRef.current?.focus({ preventScroll: true });
    }
  }, []);
  const changedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const resolved = resolveLinePriceEditor(editor);
  const purchaseUnitPrice = purchasePriceForSoldUnit(line.product, priceBooks, line.unitMultiplier);
  const belowPurchasePrice = !isReturn && isSellPriceBelowPurchase(resolved.sellPrice, purchaseUnitPrice);
  const discountInput = Math.max(0, Number(editor.discount) || 0);

  function selectedPriceBook() {
    return selectedBook === inheritedValue
      ? undefined
      : selectedBook === defaultBook?.id ? "" : selectedBook;
  }

  useEffect(() => {
    if (!changedRef.current) return;
    onChangeRef.current(selectedPriceBook(), resolved.unitPrice, resolved.lineDiscount, editor.free, resolved.lineDiscountMode, resolved.lineDiscountValue);
  // selectedPriceBook is derived only from the listed dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, selectedBook]);

  function markChanged() {
    changedRef.current = true;
  }

  function changeBook(value: string) {
    if (value === selectedBook) return;
    const selected = value === inheritedValue
      ? undefined
      : value === defaultBook?.id ? "" : value;
    const prepared = prepareLinePriceBookSwitch(line, selected ?? invoicePriceBook, editor, priceBooks);
    if (!prepared) {
      setPriceError(t("pricing.errors.priceUnavailable"));
      return;
    }
    setPriceError("");
    markChanged();
    setSelectedBook(prepared.priceBookId === "" ? defaultBook?.id ?? inheritedValue : value);
    setEditor(prepared.editor);
  }

  function changeFree(free: boolean) {
    if (!Number.isFinite(basePriceFor(line.product, free ? invoicePriceBook : selectedPriceBook() ?? invoicePriceBook, priceBooks))) {
      setPriceError(t("pricing.errors.priceUnavailable"));
      return;
    }
    markChanged();
    // Miễn phí luôn theo bảng giá của hóa đơn; lúc bật lại sẽ khôi phục giá theo bảng này.
    if (free) setSelectedBook(inheritedValue);
    setEditor((state) => {
      const next = setLineFree(state, free);
      // Dòng miễn phí cũ chưa có freeRestore: lấy lại giá niêm yết theo bảng giá đang chọn.
      if (!free && !state.restore && Number(next.price) === 0) {
        const selected = selectedBook === inheritedValue
          ? undefined
          : selectedBook === defaultBook?.id ? "" : selectedBook;
        return { ...createLinePriceEditorState(selectedPosUnitPrice(line.product, line.unitName, selected ?? invoicePriceBook, priceBooks) ?? Number.NaN, 0), free: false };
      }
      return next;
    });
  }

  function setPrice(value: number | null) {
    markChanged();
    setEditor((state) => setLinePriceInput(state, value == null ? "" : String(value)));
  }

  function setDiscount(value: number) {
    markChanged();
    setEditor((state) => setLineDiscountInput(state, String(value)));
  }

  function setDiscountMode(mode: "vnd" | "pct") {
    markChanged();
    setEditor((state) => setLineDiscountMode(state, mode));
  }

  if (screen) {
    const invoiceBookName = priceBooks.find((book) => (book.isDefault ? "" : book.id) === invoicePriceBook)?.name ?? "Giá Chung";
    const label = "mb-2 block text-[17px] font-semibold";
    const card = "rounded-[14px] bg-surface";
    return (
      <div ref={lineEditorRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-line-screen-title"
        className="fixed inset-0 z-[90] flex flex-col bg-canvas pt-[env(safe-area-inset-top)]"
      >
        <div className="relative flex h-14 shrink-0 items-center justify-center px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            data-button-radius="pill"
            className="absolute left-4 grid size-11 place-items-center rounded-full border border-border bg-surface text-ios-accent shadow-sm"
          >
            <X className="size-6" strokeWidth={2.2} aria-hidden="true" />
          </button>
          <h2 id="pos-line-screen-title" className="text-[17px] font-semibold">{t("mobile.pos.editLineTitle")}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-3.5 border-b border-border px-5 pb-4 pt-2">
          {screen.thumbnail}
          <div className="min-w-0 flex-1">
            <FitText className="line-clamp-2 text-[17px] font-bold leading-[22px]">{productDisplayName(line.product)}</FitText>
            {screen.code && <div className="mt-1 truncate font-mono text-[13px] font-semibold text-ios-label-secondary">{screen.code}</div>}
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-6 pt-5">
          {priceError && <p role="alert" className="text-[15px] font-semibold text-ios-red">{priceError}</p>}
          <section>
            <span className={label}>{t("mobile.pos.quantity")}</span>
            <QuantityInput
              value={screen.quantity}
              onChange={screen.onQuantityChange}
              min={0}
              max={screen.maxQuantity}
              touchTargets
              className={cn("h-[52px] w-full rounded-[14px] border-ios-stroke/50 [&_button]:text-ios-red", screen.stockInsufficient && "text-ios-red")}
              inputClassName={cn("![font-family:ui-monospace,SFMono-Regular,Menlo,monospace] !text-[22px] font-extrabold", screen.stockInsufficient && "text-ios-red")}
            />
            {screen.stockSummary && (
              <p className={cn("mt-2 text-[15px]", screen.stockInsufficient ? "font-bold text-ios-red" : "font-semibold text-ios-label/75")}>{screen.stockSummary}</p>
            )}
            {screen.stockInsufficient && (
              <p className="mt-1 flex items-center gap-2 text-[15px] font-bold text-ios-red">
                <AlertTriangle className="size-[18px] fill-current text-ios-red [&>path:not(:first-child)]:stroke-white" aria-hidden="true" />
                {t("mobile.pos.stockWarning")}
              </p>
            )}
          </section>
          {screen.unitOptions.length > 1 && (
            <section>
              <span className={label}>{t("mobile.pos.unit")}</span>
              <div className="inline-flex max-w-full gap-0 overflow-x-auto rounded-full bg-ios-accent/[0.075] p-[3px]">
                {screen.unitOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => screen.onUnitChange(option.value)}
                    aria-pressed={option.value === screen.unitName}
                    data-button-radius="pill"
                    className={cn(
                      "min-h-[42px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-[17px] font-semibold disabled:opacity-40",
                      option.value === screen.unitName ? "bg-ios-accent text-white" : "text-ios-label/85",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <span className={label}>{t("mobile.pos.priceBook")}</span>
            <div className={cn(card, "p-3.5")}>
              <Select
                value={selectedBook}
                wrapLabel
                menuMinWidth={240}
                onChange={(event) => { void changeBook(event.target.value); }}
                disabled={editor.free || line.isQuickLine}
                rootClassName="w-full"
                className="w-full text-[17px]"
                options={[
                  { value: inheritedValue, label: t("mobile.pos.followInvoice", { name: invoiceBookName }) },
                  ...bookOptions,
                ]}
              />
            </div>
          </section>
          <section>
            <span className={label}>{t("pos.priceEditor.unitPrice")}</span>
            <MoneyInput
              ref={priceInputRef}
              value={editor.price}
              onChange={setPrice}
              disabled={editor.free}
              aria-invalid={belowPurchasePrice}
              className={cn(
                "no-spinner h-[52px] w-full rounded-[14px] border-0 bg-surface px-3.5 text-right ![font-family:ui-monospace,SFMono-Regular,Menlo,monospace] !text-[29px] !font-extrabold",
                belowPurchasePrice && "text-ios-red",
              )}
            />
            {belowPurchasePrice && purchaseUnitPrice != null && (
              <p role="alert" className="mt-2 text-[12px] font-semibold text-ios-orange">
                {t("mobile.pos.priceBelowPurchase", { price: formatCurrency(resolved.sellPrice), purchase: formatCurrency(purchaseUnitPrice) })}
              </p>
            )}
          </section>
          <section className={cn(card, "flex items-center gap-3 p-3.5")}>
            <div className="min-w-0 flex-1">
              <div className="text-[17px] font-semibold">{t("mobile.pos.freeItem")}</div>
              <div className="text-[13px] text-ios-label/70">{t("mobile.pos.freeItemHint")}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={editor.free}
              aria-label={t("mobile.pos.freeItem")}
              onClick={() => changeFree(!editor.free)}
              data-button-radius="pill"
              className={cn("relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors", editor.free ? "bg-ios-accent" : "bg-[rgb(120_120_128/0.16)] dark:bg-[rgb(120_120_128/0.32)]")}
            >
              <span className={cn("absolute top-[2px] size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)] transition-[left]", editor.free ? "left-[22px]" : "left-[2px]")} />
            </button>
          </section>
          <section>
            <span className={label}>{t("mobile.pos.discountPerUnit", { unit: screen.unitName })}</span>
            <fieldset disabled={editor.free} className="m-0 flex min-w-0 items-center gap-2 border-0 p-0 disabled:opacity-50">
              <div className="grid min-w-0 flex-1 grid-cols-2 rounded-full bg-ios-accent/[0.075] p-[3px]" role="radiogroup" aria-label={t("pos.priceEditor.discount")}>
                {(["pct", "vnd"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={editor.discountMode === mode}
                    onClick={() => setDiscountMode(mode)}
                    data-button-radius="pill"
                    className={cn("grid h-11 w-full place-items-center rounded-full text-[15px] font-semibold transition-colors", editor.discountMode === mode ? "bg-ios-accent text-white" : "text-ios-label/85")}
                  >
                    {mode === "pct" ? "%" : "₫"}
                  </button>
                ))}
              </div>
              {editor.discountMode === "vnd" ? (
                <MoneyInput
                  value={discountInput}
                  onChange={(value) => setDiscount(value ?? 0)}
                  aria-label={t("pos.priceEditor.discount")}
                  className="no-spinner h-12 min-w-0 flex-1 rounded-[12px] border-0 bg-surface px-3 text-right ![font-family:ui-monospace,SFMono-Regular,Menlo,monospace] !text-[20px] !font-bold"
                />
              ) : (
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={t("pos.priceEditor.discount")}
                  value={discountInput ? String(discountInput) : ""}
                  placeholder="0"
                  onChange={(event) => {
                    const parsed = Number(event.target.value.replace(",", "."));
                    if (Number.isFinite(parsed)) setDiscount(Math.min(100, Math.max(0, parsed)));
                  }}
                  className="h-12 min-w-0 flex-1 rounded-[12px] border-0 bg-surface px-3 text-right ![font-family:ui-monospace,SFMono-Regular,Menlo,monospace] text-[20px] font-bold outline-none placeholder:text-ios-label/75"
                />
              )}
            </fieldset>
          </section>
          <section>
            <label htmlFor="pos-line-screen-note" className={label}>{t("mobile.pos.note")}</label>
            <textarea
              id="pos-line-screen-note"
              rows={3}
              value={screen.note}
              placeholder={t("mobile.pos.note")}
              onChange={(event) => screen.onNoteChange(event.target.value)}
              className="block w-full resize-none rounded-[8px] border border-ios-stroke/50 bg-surface px-3.5 py-3 text-[17px] outline-none placeholder:text-ios-label-tertiary focus:border-ios-accent"
            />
          </section>
        </div>
        <div className="shrink-0 space-y-3 border-t border-border bg-canvas px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex min-h-14 items-center justify-between gap-2.5 rounded-[14px] border border-ios-accent/20 bg-ios-accent/12 px-4 text-ios-accent">
            <span className="text-[17px] font-bold">{t("mobile.pos.lineTotal")}</span>
            <span className="text-[20px] font-extrabold tabular-nums">{formatCurrency(posLineTotal(screen.quantity, resolved.sellPrice))}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={screen.onRemove}
              className="flex min-h-12 flex-1 items-center gap-2 text-[17px] font-semibold text-ios-red"
            >
              <Trash2 className="size-5" aria-hidden="true" />
              {t("mobile.pos.removeLine")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-12 min-w-[126px] rounded-[14px] bg-ios-accent px-6 text-[17px] font-bold text-white"
            >
              {t("common.done")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* lớp nền để click ra ngoài đóng popup */}
      <div className="fixed inset-0 z-55" onClick={onClose} />
      <div ref={lineEditorRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-price-editor-title"
        className="fixed inset-x-0 bottom-0 z-60 max-h-[calc(100dvh-env(safe-area-inset-top))] w-full space-y-3 overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-surface px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-sm shadow-e2 lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-100 lg:max-w-[calc(100vw-32px)] lg:max-h-none lg:-translate-x-1/2 lg:-translate-y-1/2 lg:overflow-visible lg:rounded-xl lg:p-4"
      >
        {priceError && <p role="alert" className="text-sm text-red-600">{priceError}</p>}
        <div className="flex items-start justify-between gap-3 lg:block">
          <div id="pos-price-editor-title" className="mb-1 min-w-0 flex-1 break-words text-base font-semibold">
            {productDisplayName(line.product)}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border text-slate-500 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 shrink-0">{t("pos.priceBook.title")}</span>
          <Select
            value={selectedBook}
            wrapLabel
            menuMinWidth={240}
            onChange={(event) => { void changeBook(event.target.value); }}
            disabled={editor.free || line.isQuickLine}
            size="sm"
            className="w-40"
            options={[
              { value: inheritedValue, label: `Theo hóa đơn (${priceBooks.find((book) => (book.isDefault ? "" : book.id) === invoicePriceBook)?.name ?? "Giá Chung"})` },
              ...bookOptions,
            ]}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 shrink-0">{t("pos.priceEditor.unitPrice")}</span>
          <MoneyInput
            ref={priceInputRef}
            value={editor.price}
            onChange={setPrice}
            aria-invalid={belowPurchasePrice}
            className={cn(
              "no-spinner min-h-11 w-40 rounded-md border bg-surface px-2 py-1.5 text-right text-base lg:text-sm",
              belowPurchasePrice ? "border-er bg-red-50 text-er focus:border-er dark:bg-red-950/20" : "border-border",
            )}
          />
        </div>
        {belowPurchasePrice && purchaseUnitPrice != null && (
          <p role="alert" className="rounded-md bg-red-50 px-2.5 py-2 text-xs font-semibold text-er dark:bg-red-950/30">
            Giá bán đang nhỏ hơn Giá nhập cuối ({formatCurrency(purchaseUnitPrice)} / {line.unitName}).
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500 shrink-0">{t("pos.priceEditor.discount")}</span>
          <fieldset disabled={editor.free} className="m-0 min-w-0 border-0 p-0 disabled:opacity-50">
            <PosAmountModeInput
              value={discountInput}
              mode={editor.discountMode}
              onValueChange={setDiscount}
              onModeChange={setDiscountMode}
            />
          </fieldset>
        </div>
        <FreeLinePriceControl
          checked={editor.free}
          label={t("pos.priceEditor.free")}
          onCheckedChange={changeFree}
        />
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="text-slate-500 shrink-0">{t("pos.priceEditor.sellPrice")}</span>
          <span className={cn("font-bold tabular-nums", belowPurchasePrice ? "text-er" : "text-primary-600")}>{formatCurrency(resolved.sellPrice)}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-primary-600 px-4 text-base font-bold text-white lg:hidden"
        >
          {t("common.done")}
        </button>
      </div>
    </>
  );
}
