"use client";

import { DocumentTimeField, documentTimeDate } from "@/components/document-time-field";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { productDisplayName } from "@/lib/products/variant-presentation";

import { getCatalogWarehouseStock } from "@/lib/product-catalog";
import { positiveQuantityOrDefault } from "@/lib/quantity";
import { Checkbox } from "@/components/ui/checkbox";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ModalCloseLink } from "@/components/ui/modal-close-link";
import { Search, Trash2 } from "lucide-react";
import { AiQuickActionButton } from "@/components/ai-quick-actions/ai-quick-action-button";
import { AiQuickActionModal } from "@/components/ai-quick-actions/ai-quick-action-modal";
import type { AiQuickActionApplyMode } from "@/components/ai-quick-actions/types";
import { Combobox } from "@/components/combobox";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { ProductRecordLink } from "@/components/product-record-link";
import { MobileFormLineCard, TouchTargetToggle } from "@/components/mobile-ui";
import { Button } from "@/components/ui/button";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { Textarea } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { NumberInput } from "@/components/ui/number-input";
import { QuantityInput } from "@/components/ui/quantity-input";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { transferAccountOption, useTransferAccounts } from "@/components/use-transfer-accounts";
import { createPurchaseReturn, updatePurchaseReturn } from "@/lib/actions/purchase-returns";
import type { AiActionPreview } from "@/lib/ai/actions";
import type { PurchaseFormOptions } from "@/lib/data/inventory";
import type { getPurchaseReturn, PurchaseReturnProductRow } from "@/lib/data/purchase-returns";
import type { getPurchase } from "@/lib/data/inventory";
import { withListFilters } from "@/lib/list-return-navigation";
import { Routes } from "@/lib/routes";
import { documentLineSku, productUnitCodes } from "@/lib/product-unit-projection";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { catalogItemToPurchaseReturnProduct } from "@/lib/inventory/product-catalog-adapter";
import { ProductSearchPicker } from "@/components/product-search/product-search-picker";
import { ProductSearchResultLayout, ProductSearchStockLabel, productSearchMetaClass, productSearchNameClass, productSearchPriceClass } from "@/components/product-search/product-search-layout";
import { ProductSearchThumbnail } from "@/components/product-search/product-search-thumbnail";
import { setSelectedProductQuantity } from "@/components/product-search/product-search-state";
import { expandProductSearchUnitResults, rankProductSearchUnitResults } from "@/lib/pos/search-unit-results";
import { isCatalogProductSellable } from "@/lib/pos/product-catalog-adapter";
import { unitResultScanFields } from "@/lib/scan-match";
import { DocumentLineUnitPicker } from "@/components/document-line-unit-picker";
import { baseQuantityLeftForLine, documentLineUnits, quantityWithinBase, replaceOrFoldLine, withLineUnit } from "@/lib/products/document-line-unit";

type Line = {
  key: string;
  purchaseOrderItemId?: string;
  unitMultiplier: number;
  productId: string;
  sku: string;
  name: string;
  unitName: string;
  stock: number;
  quantity: number;
  unitCost: number;
  returnUnitCost: number;
};

function productToLine(product: PurchaseReturnProductRow): Line {
  const cost = Number(product.costPrice) || 0;
  return {
    key: product.id,
    unitMultiplier: 1,
    productId: product.id,
    sku: product.sku,
    name: productDisplayName(product),
    unitName: product.baseUnit,
    stock: Number(product.totalStock) || 0,
    quantity: 1,
    unitCost: cost,
    returnUnitCost: cost,
  };
}

export function PurchaseReturnForm({ options, initial, initialPurchase }: { options: PurchaseFormOptions; initial?: NonNullable<Awaited<ReturnType<typeof getPurchaseReturn>>>; initialPurchase?: NonNullable<Awaited<ReturnType<typeof getPurchase>>> | null }) {
  const phone = usePhoneLayout();
  const t = useTranslations();
  const catalog = useProductCatalog();
  const [documentDate] = useState(() => (initial ? new Date(initial.createdAt) : new Date()).toLocaleDateString("vi-VN"));
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? initialPurchase?.supplierId ?? "");
  const [warehouseId] = useState(initial?.warehouseId ?? initialPurchase?.warehouseId ?? options.warehouses[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<Line[]>(() => (initial?.items ?? initialPurchase?.items ?? []).map((item) => {
    const raw = item as unknown as Record<string, unknown>;
    const productId = String(raw.productId ?? "");
    const product = catalog.products.find((p) => p.id === productId);
    const sourceQuantity = Number(raw.quantity ?? 0);
    const quantity = initialPurchase && !initial ? 0 : sourceQuantity;
    const unitCost = Number(raw.unitCost ?? raw.cost ?? 0);
    const total = Number(raw.total ?? sourceQuantity * unitCost);
    return {
      key: String(raw.id ?? productId), productId, sku: String(raw.sku ?? ""), name: String(raw.productName ?? raw.name ?? ""),
      purchaseOrderItemId: raw.purchaseOrderItemId ? String(raw.purchaseOrderItemId) : !initial && initialPurchase && raw.id ? String(raw.id) : undefined,
      unitName: String(raw.unitName ?? raw.baseUnit ?? "Cái"), unitMultiplier: Number(raw.unitMultiplier) || 1,
      quantity, unitCost,
      returnUnitCost: sourceQuantity > 0 ? total / sourceQuantity : Number(raw.returnUnitCost ?? unitCost),
      stock: product ? getCatalogWarehouseStock(product, initial?.warehouseId ?? initialPurchase?.warehouseId ?? warehouseId) : Number.POSITIVE_INFINITY,
    };
  }) ?? []);
  const [discount, setDiscount] = useState(Number(initial?.discount ?? 0));
  const [vatRate, setVatRate] = useState(Number(initial?.vatRate ?? 0));
  const [refundAmount, setRefundAmount] = useState(Number(initial?.refundAmount ?? 0));
  const [refundMethod, setRefundMethod] = useState<"cash" | "bank_transfer">(initial?.refundMethod === "bank_transfer" ? "bank_transfer" : "cash");
  const [chosenAccountId, setChosenAccountId] = useState(initial?.refundBankAccountId ?? "");
  const { accounts } = useTransferAccounts(refundMethod === "bank_transfer");
  const bankAccountId = (accounts?.find((account) => account.id === chosenAccountId) ?? accounts?.find((account) => account.isDefault) ?? accounts?.[0])?.id ?? "";
  const [applyDebt, setApplyDebt] = useState(initial ? Number(initial.debtAmount) > 0 : true);
  const [editedDebt, setEditedDebt] = useState(Number(initial?.debtAmount ?? 0));
  const [note, setNote] = useState(initial?.note ?? "");
  const [occurredAt, setOccurredAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedHref, setSavedHref] = useState<string | null>(null);
  const submitInFlightRef = useRef(false);
  const newLineCountRef = useRef(0);
  const [error, setError] = useState("");
  const [aiQuickOpen, setAiQuickOpen] = useState(false);
  // Phones follow the iOS return editor: pick items first, then payment and tax.
  const [mobileStep, setMobileStep] = useState<"items" | "payment">("items");

  const linkedProductIds = useMemo(
    () => initialPurchase ? new Set(initialPurchase.items.map((item) => item.productId)) : null,
    [initialPurchase],
  );
  // Saved lines carry the bare product name; show the catalog name with its
  // attributes (e.g. "Chếch PPR · 32") like the rest of the app.
  const catalogProductsById = useMemo(
    () => new Map(catalog.products.map((product) => [product.id, product] as const)),
    [catalog.products],
  );
  const lineName = (line: Line) => {
    const product = catalogProductsById.get(line.productId);
    return product ? productDisplayName(product) : line.name;
  };
  const lineSku = (line: Line) => {
    const product = catalogProductsById.get(line.productId);
    return product ? documentLineSku(product, line.unitName) : line.sku;
  };
  const remainingBySourceLine = useMemo(
    () => new Map(initialPurchase?.items.map((item) =>
      [item.id, Number(item.remainingReturnBaseQuantity)] as const) ?? []),
    [initialPurchase],
  );
  const sourceBaseQuantityByLine = useMemo(
    () => new Map(initialPurchase?.items.map((item) =>
      [item.id, Number(item.quantity) * (Number(item.unitMultiplier) || 1)] as const) ?? []),
    [initialPurchase],
  );
  const browseProducts = useMemo(
    () => catalog.products.filter((product) =>
      product.isStockManaged && isCatalogProductSellable(product) && (!linkedProductIds || linkedProductIds.has(product.id))),
    [catalog.products, linkedProductIds],
  );
  const browseSearchResults = useMemo(
    () => expandProductSearchUnitResults(browseProducts),
    [browseProducts],
  );
  const searchProducts = useCallback((query: string) => {
    return rankProductSearchUnitResults(expandProductSearchUnitResults(catalog.search(query, {
      stockManagedOnly: true,
      limit: catalog.products.length,
    }).filter((product) => !linkedProductIds || linkedProductIds.has(product.id))), query, productDisplayName);
  }, [catalog, linkedProductIds]);

  const selectedLines = lines.filter((line) => line.quantity > 0);
  const subtotal = selectedLines.reduce((sum, line) => sum + line.quantity * line.returnUnitCost, 0);
  const afterDiscount = Math.max(0, subtotal - discount);
  const tax = Math.round((afterDiscount * vatRate) / 100);
  const totalRefund = afterDiscount + tax;
  const clampedRefund = Math.min(refundAmount, totalRefund);
  const debtAmount = applyDebt ? Math.min(initial ? editedDebt : Infinity, Math.max(0, totalRefund - clampedRefund)) : 0;
  const unsettled = Math.max(0, totalRefund - clampedRefund - debtAmount);

  /** Lines are told apart by key: one product can be returned in several units. */
  function newLineKey() {
    newLineCountRef.current += 1;
    return `new-${newLineCountRef.current}`;
  }

  /** The receipt line a product is returned from: the one in the same unit if any, else one with goods left. */
  function receiptLineFor(productId: string, unitName: string) {
    const candidates = initialPurchase?.items.filter((item) =>
      item.productId === productId && Number(item.remainingReturnBaseQuantity) > 0) ?? [];
    const hasRoom = (id: string) => baseQuantityLeftForLine(
      remainingBySourceLine.get(id) ?? 0, lines, { purchaseOrderItemId: id, quantity: 0, unitMultiplier: 1 }) > 0;
    return candidates.find((item) => item.unitName === unitName)
      ?? candidates.find((item) => hasRoom(item.id))
      ?? candidates[0];
  }

  function addProduct(product: PurchaseReturnProductRow, unitName = product.baseUnit, multiplier = 1) {
    const receiptLine = receiptLineFor(product.id, unitName);
    if (initialPurchase && !receiptLine) return;
    let line: Line = { ...productToLine(product), key: newLineKey() };
    if (receiptLine) {
      // Goods from a receipt go back at the price they were received at.
      const received = Number(receiptLine.quantity);
      const unitCost = Number(receiptLine.unitCost);
      line = {
        ...line,
        purchaseOrderItemId: receiptLine.id,
        unitMultiplier: Number(receiptLine.unitMultiplier) || 1,
        quantity: 0,
        unitCost,
        returnUnitCost: received > 0 ? Number(receiptLine.total) / received : unitCost,
      };
    }
    const nextLine = { ...withLineUnit(line, { unitName, unitMultiplier: multiplier }), quantity: line.quantity };
    setLines((current) => {
      const existing = current.find((item) => item.productId === product.id && item.unitName === unitName);
      return existing
        ? [existing, ...current.filter((item) => item !== existing)]
        : [nextLine, ...current];
    });
    // Keep the query and results open, so several products or units can be
    // added from one search, as on the receipt form.
  }

  async function applyAiPreview(preview: AiActionPreview, applyMode: AiQuickActionApplyMode) {
    const payload = preview.action?.payload && typeof preview.action.payload === "object" ? preview.action.payload as Record<string, unknown> : {};
    const itemRows = Array.isArray(payload.items)
      ? payload.items.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
      : [];
    const lookups = [
      typeof payload.sku === "string" || typeof payload.productName === "string"
        ? { sku: payload.sku, productName: payload.productName, text: payload.text, quantity: payload.quantity, unitCost: payload.unitCost }
        : null,
      ...itemRows,
    ].filter((item): item is Record<string, unknown> => Boolean(item));
    const seen = new Set(applyMode === "replace" ? [] : lines.map((line) => line.productId));
    const nextLines: Line[] = [];

    for (const item of lookups) {
      const query = [item.sku, item.productName, item.text].find((value) => typeof value === "string" && value.trim()) as string | undefined;
      if (!query) continue;
      const matches = catalog.search(query, { stockManagedOnly: true, limit: 30 })
        .map((product) => catalogItemToPurchaseReturnProduct(product, warehouseId));
      const product = matches.find((row) => row.sku.toLowerCase() === query.toLowerCase()) ?? matches[0];
      if (!product || seen.has(product.id)) continue;
      seen.add(product.id);
      const quantity = positiveQuantityOrDefault(item.quantity);
      const unitCost = Number(item.unitCost) || Number(product.costPrice) || 0;
      const sourceLine = initialPurchase?.items.find((line) =>
        line.productId === product.id && Number(line.remainingReturnBaseQuantity) > 0);
      if (initialPurchase && !sourceLine) continue;
      nextLines.push({ ...productToLine(product), key: newLineKey(), purchaseOrderItemId: sourceLine?.id,
        quantity: initialPurchase ? 0 : quantity, returnUnitCost: unitCost });
    }

    if (nextLines.length) setLines((current) => applyMode === "replace" ? nextLines : [...nextLines, ...current]);
    else {
      const query = [lookups[0]?.sku, lookups[0]?.productName, lookups[0]?.text].find((value) => typeof value === "string" && value.trim()) as string | undefined;
      if (query) setSearch(query);
    }
  }

  function patch(key: string, next: Partial<Line>) {
    setLines((current) => next.quantity == null
      ? current.map((line) => line.key === key ? { ...line, ...next } : line)
      : setSelectedProductQuantity(
          current,
          next.quantity,
          (line) => line.key === key,
          (line, quantity) => ({ ...line, ...next, quantity }),
        ));
  }

  /** Changes the unit of one line, keeping the same goods and line total. */
  function changeUnit(key: string, unitName: string) {
    setLines((current) => {
      const line = current.find((item) => item.key === key);
      const unit = line && lineUnits(line).find((item) => item.unitName === unitName);
      if (!line || !unit || line.unitName === unitName) return current;
      const next = withLineUnit(line, unit, remainingBaseQuantity(line, current));
      const priceKept = (item: Line) => item.returnUnitCost === item.unitCost;
      // Lines with a return price of their own stay apart, so no amount changes.
      return replaceOrFoldLine(current, line, next, (item) => item.productId === next.productId
        && item.unitName === next.unitName
        && item.purchaseOrderItemId === next.purchaseOrderItemId
        && (item.returnUnitCost === next.returnUnitCost || (priceKept(item) && priceKept(line))));
    });
  }

  function lineUnits(line: Line) {
    return documentLineUnits(catalogProductsById.get(line.productId), line);
  }

  function unitPicker(line: Line, size?: "sm") {
    return (
      <DocumentLineUnitPicker units={lineUnits(line)} value={line.unitName} productName={lineName(line)} size={size} onChange={(unitName) => changeUnit(line.key, unitName)} />
    );
  }

  /** Base quantity the source receipt still allows; undefined for a return without a receipt. */
  function remainingBaseQuantity(line: Line, current = lines) {
    if (!initialPurchase) return undefined;
    const receiptRemaining = (line.purchaseOrderItemId ? remainingBySourceLine.get(line.purchaseOrderItemId) : undefined) ?? 0;
    return baseQuantityLeftForLine(receiptRemaining, current, line);
  }

  function remainingFromSource(line: Line) {
    return quantityWithinBase(remainingBaseQuantity(line) ?? 0, line.unitMultiplier);
  }

  /** Quantity received on the source purchase line, in the line's selected unit. */
  function purchasedFromSource(line: Line) {
    if (!initialPurchase || !line.purchaseOrderItemId) return null;
    const baseQuantity = sourceBaseQuantityByLine.get(line.purchaseOrderItemId);
    return baseQuantity == null ? null : baseQuantity / (line.unitMultiplier || 1);
  }

  /** Informational warehouse stock; supplier returns may exceed it (stock goes negative). */
  function availableStock(line: Line) {
    // Return quantities are recorded in their selected unit; inventory is in base units.
    const restored = initial?.status === "completed" ? initial.items.reduce((sum, item) =>
      item.productId === line.productId ? sum + Number(item.quantity) * (Number(item.unitMultiplier) || 1) : sum, 0) : 0;
    const otherLines = lines.reduce((sum, item) => item.productId === line.productId && item.key !== line.key
      ? sum + item.quantity * item.unitMultiplier : sum, 0);
    const currentStock = Number.isFinite(line.stock) ? line.stock : 0;
    return (currentStock + restored - otherLines) / line.unitMultiplier;
  }

  /** A linked supplier return cannot exceed the receipt's unreturned quantity; unlinked returns are unbounded. */
  function returnLimit(line: Line) {
    return initialPurchase ? remainingFromSource(line) : undefined;
  }

  function exceedsLimit(line: Line) {
    const limit = returnLimit(line);
    return limit != null && line.quantity > limit + 1e-9;
  }

  async function submit() {
    if (busy || submitInFlightRef.current || !supplierId || !warehouseId || selectedLines.length === 0) return;
    const invalid = lines.some((line) => !Number.isFinite(line.quantity) || line.quantity < 0)
      || selectedLines.some((line) => line.returnUnitCost < 0 || exceedsLimit(line));
    if (invalid) {
      setError(t(lines.some(exceedsLimit) ? "purchaseReturns.errors.qtyExceedsSource" : "errors.invalidData"));
      return;
    }
    submitInFlightRef.current = true;
    setBusy(true);
    setError("");
    const payload = {
      purchaseOrderId: initial?.purchaseOrderId ?? initialPurchase?.id,
      supplierId,
      warehouseId,
      discount,
      vatRate,
      refundAmount: clampedRefund,
      refundMethod: clampedRefund > 0 ? refundMethod : null,
      ...(clampedRefund > 0 && refundMethod === "bank_transfer" && bankAccountId ? { bankAccountId } : {}),
      debtAmount,
      note: note || undefined,
      occurredAt: documentTimeDate(occurredAt),
      items: selectedLines.map((line) => ({
        purchaseOrderItemId: line.purchaseOrderItemId ?? null,
        productId: line.productId,
        unitName: line.unitName,
        unitMultiplier: line.unitMultiplier,
        quantity: line.quantity,
        unitCost: line.unitCost,
        returnUnitCost: line.returnUnitCost,
      })),
    };
    let savedSuccessfully = false;
    try {
    const res = await (initial ? updatePurchaseReturn(initial.id, payload) : createPurchaseReturn(payload));
    if (res.ok) {
      savedSuccessfully = true;
      void catalog.refresh();
      // Editing returns to the list the user came from; new records show unfiltered.
        const destination = initial ? withListFilters(Routes.purchaseReturnDetail(res.data.id)) : Routes.purchaseReturnDetail(res.data.id);
      setSavedHref(destination);
      // A client-side push right after the save can be dropped, leaving the
      // saved form on screen; load the return directly, as the receipt form does.
      window.location.assign(destination);
    }
    else setError(t(res.error as never));
    } catch {
      if (!savedSuccessfully) setError("Không thể lưu phiếu. Vui lòng thử lại.");
    }
    finally {
      if (!savedSuccessfully) submitInFlightRef.current = false;
      setBusy(false);
    }
  }

  const numCls = "no-spinner min-h-11 w-full px-2 py-1.5 text-right text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-surface tabular-nums lg:min-h-0";

  const backHref = `${Routes.Inventory}?tab=purchase-returns`;
  const formTitle = initial ? `Sửa phiếu ${initial.code}` : t("purchaseReturns.createTitle");
  const supplierPicker = (
    <Combobox
      value={supplierId}
      onChange={setSupplierId}
      allowClear={false}
      placeholder={t("purchaseReturns.supplierPlaceholder")}
      options={options.suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
    />
  );

  return (
    <div className="min-h-full flex flex-col lg:h-dvh max-lg:bg-canvas">
      {/* Phones: iOS navigation bar — Cancel / Back, centred title per step. */}
      <div className="sticky top-(--keyboard-pan) z-30 flex items-center gap-2 bg-canvas/85 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] backdrop-blur-xl lg:hidden">
        {mobileStep === "payment" ? (
          <button type="button" onClick={() => setMobileStep("items")} className="inline-flex min-h-11 w-20 shrink-0 items-center text-[17px] text-ios-accent">
            {t("common.back")}
          </button>
        ) : (
          <ModalCloseLink href={backHref} anyOpener className="inline-flex min-h-11 w-20 shrink-0 items-center text-[17px] text-ios-accent">
            {t("common.cancel")}
          </ModalCloseLink>
        )}
        <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{mobileStep === "payment" ? t("purchaseReturns.mobilePaymentTitle") : formTitle}</h1>
        <span className="w-20 shrink-0" aria-hidden="true" />
      </div>
      <MobileDetailHeader
        flush
        backHref={backHref}
        returnToOpener
        backLabel={t("common.back")}
        title={formTitle}
        className="max-lg:hidden"
      />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-visible lg:overflow-hidden bg-canvas">
        <div className={cn(
          "flex-1 min-w-0 min-h-[420px] lg:min-h-0 flex flex-col p-3 sm:p-4",
          "max-lg:min-h-0 max-lg:px-ios-inset max-lg:pb-[calc(env(safe-area-inset-bottom)+6.5rem)] max-lg:pt-1",
          mobileStep === "payment" && "max-lg:hidden",
        )}>
          <div className="relative mb-3">
            <div className="flex gap-2">
              <ProductSearchPicker
                query={search}
                onQueryChange={setSearch}
                browseItems={browseSearchResults}
                loadItems={searchProducts}
                itemKey={(result) => `${result.product.id}:${result.unitName ?? "variants"}`}
              scan={unitResultScanFields}
                onSelect={(result) => addProduct(
                  catalogItemToPurchaseReturnProduct(result.product, warehouseId),
                  result.unitName ?? result.product.baseUnit,
                  Number(result.alternateUnit?.multiplier) || 1,
                )}
                isItemSelected={(result) => lines.some((line) =>
                  line.productId === result.product.id && line.unitName === (result.unitName ?? result.product.baseUnit),
                )}
                keepOpenOnSelect
                placeholder={t(phone ? "purchaseReturns.searchProductPhone" : "purchaseReturns.searchProduct")}
                mobileFullScreen={{
                  title: t("mobile.pos.productSearchTitle"),
                  subtitle: t("mobile.pos.productSearchSubtitle"),
                  backLabel: t("common.back"),
                  doneLabel: t("mobile.invoices.selectDone"),
                  selectedCount: lines.length,
                }}
                emptyMessage={t("common.noResults")}
                loadingMessage={t("common.loading")}
                unavailableMessage={t("common.error")}
                closeLabel={t("common.close")}
                catalogStatus={catalog.status === "loading" ? "loading" : catalog.status === "unavailable" ? "unavailable" : "ready"}
                className="flex-1"
                renderItem={(result, { selected }) => {
                  const { product, unitName, alternateUnit } = result;
                  const selectedUnit = unitName ?? product.baseUnit;
                  const warehouse = options.warehouses.find((item) => item.id === warehouseId);
                  const stock = warehouseId
                    ? getCatalogWarehouseStock(product, warehouseId)
                    : product.warehouseStock.reduce((sum, item) => sum + Number(item.quantity), 0);
                  const line = lines.find((item) => item.productId === product.id && item.unitName === selectedUnit);
                  const multiplier = Number(alternateUnit?.multiplier) || 1;
                  return (
                    <ProductSearchResultLayout
                      selected={selected}
                      leading={<ProductSearchThumbnail product={product} />}
                      summary={<>
                        <div className={productSearchNameClass}>{productDisplayName(product)} · {selectedUnit}</div>
                        <div className={cn(productSearchMetaClass, "font-mono")}>{productUnitCodes(product, alternateUnit ?? undefined).sku}</div>
                        {product.isStockManaged && <ProductSearchStockLabel
                          quantity={stock}
                          unit={selectedUnit}
                          unitMultiplier={multiplier}
                          label={warehouseId ? t("pos.stockLabel") : t("products.variants.totalStock")}
                          location={warehouse?.name}
                        />}
                      </>}
                      price={<span className={productSearchPriceClass}>{formatCurrency(Number(product.costPrice ?? 0) * multiplier)}/{selectedUnit}</span>}
                      controls={line ? (
                        <div onClick={(event) => event.stopPropagation()}>
                          <QuantityInput
                            size="sm"
                            className="w-[8.25rem] max-lg:w-[124px]"
                            min={0}
                            max={returnLimit(line)}
                            value={line.quantity}
                            onChange={(quantity) => patch(line.key, { quantity })}
                            inputLabel={t("common.productQuantity", { product: product.name })}
                          />
                        </div>
                      ) : undefined}
                    />
                  );
                }}
              />
              <AiQuickActionButton onClick={() => setAiQuickOpen(true)} label={t("aiQuick.purchase.open")} className="h-11 w-12" />
            </div>
          </div>

          {/* Phones: supplier card above the items, like the iOS return editor. */}
          <div className="mb-ios-section rounded-[22px] bg-surface p-ios-inset lg:hidden">
            <span className="mb-1.5 block text-[15px] text-ios-label-secondary">{t("purchases.cols.supplier")} *</span>
            {supplierPicker}
          </div>

          <div className="flex-1 min-h-[320px] overflow-visible bg-surface border border-border rounded-card lg:overflow-auto max-lg:min-h-0 max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent">
            <div className="lg:hidden">
              {lines.length === 0 ? (
                <div className="flex flex-col items-center px-8 pb-6 pt-14 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-surface text-ios-label-secondary"><Search className="size-6" aria-hidden="true" /></span>
                  <p className="mt-4 text-[17px] font-semibold">{t("purchaseReturns.emptyLinesTitle")}</p>
                  <p className="mt-1 text-[15px] text-ios-label-secondary">{t("purchaseReturns.emptyLinesHint")}</p>
                </div>
              ) : (
                <div className="space-y-ios-section">
                  {lines.map((line) => {
                    const overStock = exceedsLimit(line);
                    const purchased = purchasedFromSource(line);
                    return (
                      <MobileFormLineCard
                        key={line.key}
                        title={(
                          <ProductRecordLink
                            productId={line.productId}
                            unitName={line.unitName}
                            deleted={isDeletedProductName(line.name)}
                            newTab
                            className="inline-flex min-h-11 min-w-11 max-w-full items-center font-semibold"
                            linkClassName="text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                          >
                            <span className="min-w-0 break-words">{lineName(line)}</span>
                          </ProductRecordLink>
                        )}
                        subtitle={lineSku(line)}
                        amount={formatCurrency(line.quantity * line.returnUnitCost)}
                        actions={(
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                            className="min-h-11 text-er"
                          >
                            <Trash2 className="h-4 w-4" />
                            {t("common.delete")}
                          </Button>
                        )}
                      >
                        <div className="grid grid-cols-2 gap-3 [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-1.5 [&>div]:space-y-0 [&>div]:text-[13px] [&>div]:font-normal [&>div]:text-ios-label-secondary">
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-slate-500 max-lg:text-[13px] max-lg:font-normal max-lg:text-ios-label-secondary">{t(initialPurchase ? "purchaseReturns.remainingToReturn" : "purchaseReturns.availableStock", { stock: formatNumber(initialPurchase ? remainingFromSource(line) : availableStock(line)), unit: line.unitName })}</div>
                            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200 max-lg:text-[17px] max-lg:font-normal max-lg:text-ios-label">{unitPicker(line)}</div>
                          </div>
                          <div className="col-span-2 space-y-1 text-xs font-semibold text-slate-500">
                            <span>{t("purchaseReturns.cols.qty")}</span>
                            <QuantityInput
                              min={0}
                              max={returnLimit(line)}
                              value={line.quantity}
                              onChange={(quantity) => patch(line.key, { quantity })}
                              touchTargets
                              decrementLabel={t("common.decreaseProductQuantity", { product: lineName(line) })}
                              inputLabel={t("common.productQuantity", { product: lineName(line) })}
                              incrementLabel={t("common.increaseProductQuantity", { product: lineName(line) })}
                              className={cn("min-h-11", overStock && "border-er text-er")}
                              inputClassName={cn(overStock && "border-er text-er")}
                            />
                            {purchased != null && <span className="block text-right tabular-nums text-slate-500" title={t("purchaseReturns.purchasedQuantity", { qty: formatNumber(purchased), unit: line.unitName })}>/{formatNumber(purchased)}</span>}
                            {overStock && <span className="block text-er">{t("purchaseReturns.errors.qtyExceedsSource")}</span>}
                          </div>
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-slate-500 max-lg:text-[13px] max-lg:font-normal max-lg:text-ios-label-secondary">{t("purchaseReturns.cols.unitCost")}</div>
                            <div className="flex h-11 items-center justify-end rounded-md bg-canvas px-3 text-sm tabular-nums text-slate-500">{formatCurrency(line.unitCost)}</div>
                          </div>
                          <div className="space-y-1 text-xs font-semibold text-slate-500">
                            <span>{t("purchaseReturns.cols.returnUnitCost")}</span>
                            <MoneyInput aria-label={t("purchaseReturns.cols.returnUnitCost")} value={line.returnUnitCost} onChange={(value) => patch(line.key, { returnUnitCost: value ?? 0 })} className={cn(numCls, "h-11")} />
                          </div>
                        </div>
                      </MobileFormLineCard>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="hidden lg:block">
              <table className="w-full min-w-[968px] table-fixed text-sm">
              <colgroup>
                <col className="w-12" />
                <col className="w-60" />
                <col className="w-34" />
                <col className="w-32" />
                <col className="w-28" />
                <col className="w-30" />
                <col className="w-32" />
                <col className="w-14" />
              </colgroup>
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/80">
                <tr className="text-left text-xs text-slate-700 dark:text-slate-200">
                  <th className="px-3 py-3 font-semibold text-center">{t("purchaseReturns.cols.index")}</th>
                  <th className="px-3 py-3 font-semibold">{t("purchaseReturns.cols.productName")}</th>
                  <th className="px-3 py-3 font-semibold">{t("purchaseReturns.cols.unit")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("purchaseReturns.cols.qty")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("purchaseReturns.cols.unitCost")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("purchaseReturns.cols.returnUnitCost")}</th>
                  <th className="px-3 py-3 font-semibold text-right">{t("orders.cols.lineTotal")}</th>
                  <th className="sticky right-0 bg-slate-50 dark:bg-slate-800/80" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="h-[420px] text-center text-slate-400">
                      <div className="font-semibold text-slate-700 dark:text-slate-200">{t("purchaseReturns.emptyLinesTitle")}</div>
                      <div className="mt-2 text-sm">{t("purchaseReturns.emptyLinesHint")}</div>
                    </td>
                  </tr>
                ) : lines.map((line, index) => {
                  const overStock = exceedsLimit(line);
                    const purchased = purchasedFromSource(line);
                  return (
                    <tr key={line.key}>
                      <td className="px-3 py-2 text-center text-slate-500">{index + 1}</td>
                      <td className="px-3 py-2">
                        {/* New tab: opening the product must not lose the unsaved return. */}
                        <ProductRecordLink
                          productId={line.productId}
                          unitName={line.unitName}
                          deleted={isDeletedProductName(line.name)}
                          newTab
                          className="block truncate font-medium"
                          linkClassName="text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          {lineName(line)}
                        </ProductRecordLink>
                        <div className={cn("text-xs", overStock ? "text-er" : "text-slate-400")}>
                          {t(initialPurchase ? "purchaseReturns.remainingToReturn" : "purchaseReturns.availableStock", { stock: formatNumber(initialPurchase ? remainingFromSource(line) : availableStock(line)), unit: line.unitName })}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{unitPicker(line, "sm")}</td>
                      <td className="px-3 py-2">
                        <QuantityInput
                          min={0}
                          max={returnLimit(line)}
                          value={line.quantity}
                          onChange={(quantity) => patch(line.key, { quantity })}
                          size="sm"
                          className={cn("w-28", overStock && "border-er text-er")}
                          inputClassName={cn(overStock && "border-er text-er")}
                        />
                        {purchased != null && (
                          <div className="mt-1 w-28 text-right text-xs tabular-nums text-slate-500" title={t("purchaseReturns.purchasedQuantity", { qty: formatNumber(purchased), unit: line.unitName })}>
                            /{formatNumber(purchased)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-500">{formatCurrency(line.unitCost)}</td>
                      <td className="px-3 py-2">
                        <MoneyInput value={line.returnUnitCost} onChange={(value) => patch(line.key, { returnUnitCost: value ?? 0 })} className={numCls} />
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatCurrency(line.quantity * line.returnUnitCost)}</td>
                      <td className="sticky right-0 bg-surface px-3 py-2 text-right shadow-[-10px_0_18px_rgba(15,23,42,0.04)]">
                        <Button type="button" variant="ghost" size="iconSm" aria-label={t("common.delete")} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))} className="text-slate-400 hover:text-er">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className={cn(
          "w-full lg:w-[390px] shrink-0 bg-surface border-t lg:border-t-0 lg:border-l border-border flex flex-col p-3 sm:p-4 gap-3 overflow-visible lg:overflow-auto",
          "max-lg:mx-ios-inset max-lg:mb-[calc(env(safe-area-inset-bottom)+7rem)] max-lg:mt-1 max-lg:w-auto max-lg:rounded-[22px] max-lg:border-0 max-lg:p-ios-inset",
          mobileStep === "items" && "max-lg:hidden",
        )}>
          <DocumentTimeField
            label={t("documentTime.purchaseReturn")}
            value={occurredAt}
            placeholder={initial ? documentDate : undefined}
            onChange={setOccurredAt}
          />

          <div className="max-lg:hidden">{supplierPicker}</div>

          <div className="space-y-2 pt-2 text-sm">
            <SummaryLine label={t("purchaseReturns.code")} value={initial?.code ?? t("purchaseReturns.autoCode")} />
            <SummaryLine label={t("orders.cols.status")} value={t(initial?.status === "completed" ? "purchaseReturns.status.completed" : "purchaseReturns.status.draft")} />
            <SummaryLine label={t("purchaseReturns.cols.subtotal")} value={formatCurrency(subtotal)} />
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-500">{t("purchaseReturns.cols.discount")}</span>
              <MoneyInput value={discount || ""} placeholder="0" onChange={(value) => setDiscount(value ?? 0)} className={cn(numCls, "w-36")} />
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="text-slate-500">{t("purchaseReturns.vatRefund")}</span>
              <div className="flex items-center gap-2">
                <NumberInput min={0} max={100} value={vatRate} placeholder="0" suffix="%" thousandSeparator={false} onChange={(value) => setVatRate(value ?? 0)} className={cn(numCls, "w-20")} />
                <span className="tabular-nums text-slate-500 w-24 text-right">{formatCurrency(tax)}</span>
              </div>
            </div>
            <SummaryLine label={t("purchaseReturns.supplierNeedReturn")} value={formatCurrency(totalRefund)} strong tone="er" />
            <div className="flex justify-between items-center gap-2">
              <div>
                <div className="text-slate-500">{t("purchaseReturns.refundAmount")}</div>
                <Select
                  size="sm"
                  value={refundMethod}
                  onChange={(event) => setRefundMethod(event.target.value as "cash" | "bank_transfer")}
                  options={[
                    { value: "cash", label: t("purchaseReturns.refundMethods.cash") },
                    { value: "bank_transfer", label: t("purchaseReturns.refundMethods.bank_transfer") },
                  ]}
                  className="mt-1 w-36"
                />
              </div>
              <MoneyInput value={refundAmount || ""} placeholder="0" onChange={(value) => setRefundAmount(value ?? 0)} className={cn(numCls, "w-36")} />
            </div>
            {refundMethod === "bank_transfer" && accounts && accounts.length > 1 && (
              <div className="space-y-1">
                <span className="block text-slate-500">{t("pos.transfer.account")}</span>
                <Select
                  size="sm"
                  aria-label={t("pos.transfer.account")}
                  value={bankAccountId}
                  onValueChange={setChosenAccountId}
                  options={accounts.map(transferAccountOption)}
                  rootClassName="w-full"
                  className="w-full min-w-0"
                />
              </div>
            )}
            <label className="flex min-h-11 min-w-11 items-center justify-between gap-3 rounded-lg border border-border-soft px-3 py-2 max-lg:hidden lg:min-h-0 lg:min-w-0">
              <span className="text-slate-600 dark:text-slate-300">{t("purchaseReturns.applyDebt")}</span>
              <Checkbox checked={applyDebt} onChange={(event) => setApplyDebt(event.target.checked)}  />
            </label>
            <div className="flex min-h-[52px] items-center justify-between gap-3 lg:hidden">
              <span className="text-[17px]">{t("purchaseReturns.applyDebt")}</span>
              <TouchTargetToggle checked={applyDebt} onChange={setApplyDebt} aria-label={t("purchaseReturns.applyDebt")} />
            </div>
            {initial && applyDebt ? <label className="flex items-center justify-between gap-3"><span>{t("purchaseReturns.debtAmount")}</span><MoneyInput aria-label={t("purchaseReturns.debtAmount")} value={editedDebt} onChange={(value) => setEditedDebt(value ?? 0)} className={cn(numCls, "w-36")} /></label> : <SummaryLine label={t("purchaseReturns.debtAmount")} value={formatCurrency(debtAmount)} />}
            {unsettled > 0 && <SummaryLine label={t("purchaseReturns.unsettledAmount")} value={formatCurrency(unsettled)} tone="warn" />}
          </div>

          <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("orders.detail.notePlaceholder")} rows={3} className="resize-none" />
          {error && <Text as="p" variant="destructive" text={error} />}

          <div className="sticky bottom-(--keyboard-inset) z-10 -mx-3 mt-auto grid grid-cols-2 gap-3 bg-surface px-3 pt-3 pb-[calc(var(--bottom-safe)+0.75rem)] lg:static lg:mx-0 lg:bg-transparent lg:p-0 max-lg:fixed max-lg:inset-x-0 max-lg:z-30 max-lg:mx-0 max-lg:border-t max-lg:border-black/[0.08] max-lg:bg-surface/90 max-lg:px-ios-inset max-lg:backdrop-blur-xl dark:max-lg:border-white/10">
              {savedHref ? (
                <div role="status" className="col-span-2 rounded-card border border-primary-600/20 bg-primary-600/5 p-3">
                  <p className="text-sm font-semibold text-primary-700 dark:text-primary-300">{t("purchaseReturns.savedMessage")}</p>
                  <a href={savedHref} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-card bg-primary-600 px-4 text-sm font-semibold text-white hover:brightness-110">
                    {t("purchaseReturns.openSavedReturn")}
                  </a>
                </div>
              ) : (
                <>
                  {!initial && <Button type="button" variant="outline" disabled title={t("purchaseReturns.draftTodo")} className="h-12 rounded-card font-semibold">
                    {t("purchaseReturns.saveDraft")}
                  </Button>}
                  <Button type="button" onClick={submit} disabled={selectedLines.length === 0 || !supplierId || !warehouseId} loading={busy} className="h-12 rounded-card font-semibold">
                    {initial ? (initial.status === "draft" ? "Hoàn tất phiếu trả" : "Lưu thay đổi") : t("purchaseReturns.complete")}
                  </Button>
                </>
              )}
          </div>
        </aside>
      </div>

      {/* Phones, step 1: refund total and Continue, like the iOS return editor's action bar. */}
      {mobileStep === "items" && !savedHref && (
        <div className="keyboard-bar fixed inset-x-0 bottom-(--keyboard-inset) z-30 flex items-center gap-3 border-t border-black/[0.08] bg-surface/90 px-ios-inset pb-[calc(var(--bottom-safe)+0.75rem)] pt-3 backdrop-blur-xl dark:border-white/10 lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-ios-label-secondary">{t("purchaseReturns.supplierNeedReturn")} · {selectedLines.length}</p>
            <p className="truncate text-[17px] font-semibold tabular-nums">{formatCurrency(totalRefund)}</p>
          </div>
          <Button
            type="button"
            onClick={() => { setMobileStep("payment"); window.scrollTo({ top: 0 }); }}
            disabled={selectedLines.length === 0 || !supplierId}
            className="h-[50px] min-w-[9rem] shrink-0 !rounded-[14px] bg-ios-accent px-6 text-[17px] font-semibold"
          >
            {t("purchases.mobileContinue")}
          </Button>
        </div>
      )}

      <AiQuickActionModal
        open={aiQuickOpen}
        title={t("aiQuick.purchase.title")}
        description={t("aiQuick.purchase.description")}
        placeholder={t("aiQuick.purchase.placeholder")}
        submitLabel={t("aiQuick.purchase.submit")}
        applyLabel={t("aiQuick.purchase.apply")}
        preset="create_inventory_inbound"
        surface="web"
        acceptedIntents={["create_inventory_inbound", "create_draft_purchase_order", "create_draft_purchase_order_from_restocking"]}
        hasExistingData={lines.length > 0}
        existingDataLabel={t("aiQuick.purchase.existingData")}
        onClose={() => setAiQuickOpen(false)}
        onApply={applyAiPreview}
      />
    </div>
  );
}

function SummaryLine({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "er" | "warn" }) {
  return (
    <div className={cn("flex justify-between items-center gap-3", strong && "text-base font-semibold")}>
      <span className="text-slate-500">{label}</span>
      <span className={cn("tabular-nums text-right", strong && "font-semibold", tone === "er" && "text-er", tone === "warn" && "text-warn")}>{value}</span>
    </div>
  );
}
